import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createAgent,
  registerUser,
  registerUserWithTotp,
  startTestApp,
  uniqueRunId,
  type RegisteredUser,
  type TestAgent,
} from './support.js';

const runId = uniqueRunId();

let app: INestApplication;
let owner: RegisteredUser;
let ownerAgent: TestAgent;
let tenantId: string;
let memberUserId: string;
let membershipId: string;

async function createTenant(agent: TestAgent): Promise<string> {
  const response = await agent
    .post('/api/v1/tenants')
    .send({
      name: `Members ${runId}`,
      slug: `members-${runId}`,
      defaultLocale: 'fr',
      currency: 'MAD',
      timezone: 'Africa/Casablanca',
    })
    .expect(201);
  return response.body.tenant.id as string;
}

beforeAll(async () => {
  app = await startTestApp();

  const registered = await registerUserWithTotp(app, {
    email: `members-owner-${runId}@p01.test`,
    name: 'Members Owner',
    ip: '10.21.0.1',
  });
  owner = registered.user;
  ownerAgent = registered.agent;
  tenantId = await createTenant(ownerAgent);

  const member = await registerUser(createAgent(app), {
    email: `members-user-${runId}@p01.test`,
    name: 'Members User',
    ip: '10.21.0.2',
  });
  memberUserId = member.id;
});

afterAll(async () => {
  await app.close();
});

describe('platform endpoints', () => {
  it('reports database health without authentication', async () => {
    const response = await createAgent(app).get('/health').expect(200);
    expect(response.body).toEqual({ status: 'ok', database: 'up' });
  });

  it('lists the permission catalog and the caller profile', async () => {
    const permissions = await ownerAgent.get('/api/v1/permissions').expect(200);
    expect(permissions.body.items).toHaveLength(57);
    expect(
      (permissions.body.items as { key: string }[]).some((item) => item.key === 'project:read'),
    ).toBe(true);

    const me = await ownerAgent.get('/api/v1/me').expect(200);
    expect(me.body.user.id).toBe(owner.id);
    expect(me.body.user.email).toBe(owner.email);
    expect(me.body.user.twoFactorEnabled).toBe(true);
    expect(me.body.memberships).toHaveLength(1);
    expect(me.body.memberships[0].tenantId).toBe(tenantId);
  });

  it('rejects malformed identifiers and payloads with validation envelopes', async () => {
    const invalidTenant = await ownerAgent.get('/api/v1/tenants/not-a-uuid').expect(400);
    expect(invalidTenant.body.error.code).toBe('VALIDATION_FAILED');

    const emptyUpdate = await ownerAgent.patch(`/api/v1/tenants/${tenantId}`).send({}).expect(400);
    expect(emptyUpdate.body.error.code).toBe('VALIDATION_FAILED');
    expect(emptyUpdate.body.error.details.issues).toBeInstanceOf(Array);

    const invalidPage = await ownerAgent
      .get(`/api/v1/tenants/${tenantId}/audit`)
      .query({ page: 1, pageSize: 500 })
      .expect(400);
    expect(invalidPage.body.error.code).toBe('VALIDATION_FAILED');

    const missingEmail = await ownerAgent
      .post(`/api/v1/tenants/${tenantId}/members`)
      .send({ roleCodes: ['project_manager'] })
      .expect(400);
    expect(missingEmail.body.error.code).toBe('VALIDATION_FAILED');
    expect(missingEmail.body.error.details.issues[0].path).toBe('email');
  });
});

describe('member endpoints', () => {
  it('adds a member, lists it and prevents duplicates', async () => {
    const initial = await ownerAgent.get(`/api/v1/tenants/${tenantId}/members`).expect(200);
    expect(initial.body.items).toHaveLength(1);

    const created = await ownerAgent
      .post(`/api/v1/tenants/${tenantId}/members`)
      .send({
        email: `members-user-${runId}@p01.test`,
        roleCodes: ['project_manager'],
        departmentCode: 'suivi_chantier',
        jobTitle: 'Project manager',
      })
      .expect(201);

    membershipId = created.body.member.id as string;
    expect(created.body.member.userId).toBe(memberUserId);
    expect(created.body.member.roles).toEqual(['project_manager']);
    expect(created.body.member.department.code).toBe('suivi_chantier');

    const listed = await ownerAgent.get(`/api/v1/tenants/${tenantId}/members`).expect(200);
    expect(listed.body.items).toHaveLength(2);

    const duplicate = await ownerAgent
      .post(`/api/v1/tenants/${tenantId}/members`)
      .send({ email: `members-user-${runId}@p01.test`, roleCodes: ['project_manager'] })
      .expect(409);
    expect(duplicate.body.error.code).toBe('MEMBERSHIP_ALREADY_EXISTS');
  });

  it('updates and removes a member', async () => {
    const updated = await ownerAgent
      .patch(`/api/v1/tenants/${tenantId}/members/${membershipId}`)
      .send({ status: 'suspended', jobTitle: 'Former project manager' })
      .expect(200);
    expect(updated.body.member.status).toBe('suspended');
    expect(updated.body.member.jobTitle).toBe('Former project manager');

    const removed = await ownerAgent
      .delete(`/api/v1/tenants/${tenantId}/members/${membershipId}`)
      .expect(200);
    expect(removed.body).toEqual({ removed: true });

    const listed = await ownerAgent.get(`/api/v1/tenants/${tenantId}/members`).expect(200);
    expect(listed.body.items).toHaveLength(1);
  });
});

describe('role endpoints', () => {
  it('creates, updates and deletes a custom role', async () => {
    const initial = await ownerAgent.get(`/api/v1/tenants/${tenantId}/roles`).expect(200);
    expect(initial.body.items).toHaveLength(12);

    const created = await ownerAgent
      .post(`/api/v1/tenants/${tenantId}/roles`)
      .send({
        code: 'safety_officer',
        name: 'Safety officer',
        description: 'Owns site safety inspections',
        permissionKeys: ['project:read', 'snag:create'],
      })
      .expect(201);

    const roleId = created.body.role.id as string;
    expect(created.body.role.permissions).toEqual(['project:read', 'snag:create']);

    const updated = await ownerAgent
      .patch(`/api/v1/tenants/${tenantId}/roles/${roleId}`)
      .send({ name: 'Senior safety officer' })
      .expect(200);
    expect(updated.body.role.name).toBe('Senior safety officer');
    expect(updated.body.role.permissions).toEqual(['project:read', 'snag:create']);

    const removed = await ownerAgent
      .delete(`/api/v1/tenants/${tenantId}/roles/${roleId}`)
      .expect(200);
    expect(removed.body).toEqual({ removed: true });

    const listed = await ownerAgent.get(`/api/v1/tenants/${tenantId}/roles`).expect(200);
    expect((listed.body.items as { id: string }[]).some((role) => role.id === roleId)).toBe(false);
  });

  it('rejects unknown permissions and system role mutations', async () => {
    const unknownPermission = await ownerAgent
      .post(`/api/v1/tenants/${tenantId}/roles`)
      .send({
        code: 'broken_role',
        name: 'Broken role',
        permissionKeys: ['does:not_exist'],
      })
      .expect(400);
    expect(unknownPermission.body.error.code).toBe('VALIDATION_FAILED');

    const roles = await ownerAgent.get(`/api/v1/tenants/${tenantId}/roles`).expect(200);
    const systemRole = (roles.body.items as { id: string; isSystem: boolean }[]).find(
      (role) => role.isSystem,
    );
    if (!systemRole) {
      throw new Error('Owner system role was not provisioned');
    }

    const immutable = await ownerAgent
      .patch(`/api/v1/tenants/${tenantId}/roles/${systemRole.id}`)
      .send({ name: 'Renamed system role' })
      .expect(409);
    expect(immutable.body.error.code).toBe('SYSTEM_ROLE_IMMUTABLE');
  });
});
