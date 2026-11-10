import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createAgent,
  registerUserWithTotp,
  startTestApp,
  uniqueRunId,
  type RegisteredUser,
  type TestAgent,
} from './support.js';

const runId = uniqueRunId();

interface TenantFixture {
  readonly agent: TestAgent;
  readonly user: RegisteredUser;
  readonly tenantId: string;
}

let app: INestApplication;
let alpha: TenantFixture;
let beta: TenantFixture;
let projectManager: TenantFixture;
let projectId: string;
let projectManagerMembershipId: string;
let projectManagerUserId: string;

async function createTenant(
  agent: TestAgent,
  input: { readonly name: string; readonly slug: string; readonly currency: string },
): Promise<string> {
  const response = await agent
    .post('/api/v1/tenants')
    .send({
      name: input.name,
      slug: input.slug,
      defaultLocale: 'ar',
      currency: input.currency,
      timezone: 'Africa/Casablanca',
    })
    .expect(201);

  const tenantId = response.body.tenant.id as unknown;
  if (typeof tenantId !== 'string') {
    throw new Error('Tenant creation response did not contain an id');
  }
  return tenantId;
}

beforeAll(async () => {
  app = await startTestApp();

  const alphaUser = await registerUserWithTotp(app, {
    email: `project-alpha-${runId}@p01.test`,
    name: 'Alpha Owner',
    ip: '10.30.0.1',
  });
  alpha = {
    agent: alphaUser.agent,
    user: alphaUser.user,
    tenantId: await createTenant(alphaUser.agent, {
      name: `Alpha Projects ${runId}`,
      slug: `project-alpha-${runId}`,
      currency: 'MAD',
    }),
  };

  const betaUser = await registerUserWithTotp(app, {
    email: `project-beta-${runId}@p01.test`,
    name: 'Beta Owner',
    ip: '10.30.0.2',
  });
  beta = {
    agent: betaUser.agent,
    user: betaUser.user,
    tenantId: await createTenant(betaUser.agent, {
      name: `Beta Projects ${runId}`,
      slug: `project-beta-${runId}`,
      currency: 'EUR',
    }),
  };

  const managerUser = await registerUserWithTotp(app, {
    email: `project-manager-${runId}@p01.test`,
    name: 'Project Manager',
    ip: '10.30.0.3',
  });
  projectManager = { agent: managerUser.agent, user: managerUser.user, tenantId: alpha.tenantId };
  projectManagerUserId = managerUser.user.id;

  const added = await alpha.agent
    .post(`/api/v1/tenants/${alpha.tenantId}/members`)
    .send({
      email: projectManager.user.email,
      roleCodes: ['project_manager'],
      departmentCode: 'planning',
    })
    .expect(201);
  projectManagerMembershipId = added.body.member.id as string;
});

afterAll(async () => {
  await app.close();
});

describe('project HTTP workflow', () => {
  it('creates a project and lists it only for permitted tenants', async () => {
    const created = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects`)
      .send({
        code: `PRJ-${runId}`,
        name: 'Residential tower',
        status: 'execution',
        budget: '1500000.0000',
        siteLatitude: '33.573110',
        siteLongitude: '-7.589843',
      })
      .expect(201);

    projectId = created.body.project.id as string;
    expect(created.body.project.code).toBe(`PRJ-${runId}`);
    expect(created.body.project.currency).toBe('MAD');

    const list = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects`)
      .query({ page: 1, pageSize: 10 })
      .expect(200);
    expect(list.body.total).toBe(1);
    expect(list.body.items[0].id).toBe(projectId);

    const betaList = await beta.agent
      .get(`/api/v1/tenants/${beta.tenantId}/projects`)
      .query({ page: 1, pageSize: 10 })
      .expect(200);
    expect(betaList.body.total).toBe(0);

    const crossTenant = await beta.agent
      .get(`/api/v1/tenants/${beta.tenantId}/projects/${projectId}`)
      .expect(404);
    expect(crossTenant.body.error.code).toBe('PROJECT_NOT_FOUND');

    const forbiddenTenant = await beta.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects`)
      .expect(403);
    expect(forbiddenTenant.body.error.code).toBe('MEMBERSHIP_NOT_FOUND');
  });

  it('validates payloads and rejects duplicate project codes', async () => {
    const invalid = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects`)
      .send({ code: 'PRJ INVALID', name: 'x' })
      .expect(400);
    expect(invalid.body.error.code).toBe('VALIDATION_FAILED');

    const duplicate = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects`)
      .send({ code: `PRJ-${runId}`, name: 'Duplicate project' })
      .expect(409);
    expect(duplicate.body.error.code).toBe('PROJECT_CODE_TAKEN');

    const missing = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/00000000-0000-7000-8000-000000000000`)
      .expect(404);
    expect(missing.body.error.code).toBe('PROJECT_NOT_FOUND');
  });

  it('builds the full hierarchy from the API', async () => {
    const building = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/buildings`)
      .send({ code: 'B01', name: 'Main building', floorCount: 3 })
      .expect(201);
    const buildingId = building.body.building.id as string;

    const floor = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/floors`)
      .send({ buildingId, code: 'RDC', name: 'Ground floor', level: 0 })
      .expect(201);
    const floorId = floor.body.floor.id as string;

    const zone = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/zones`)
      .send({ floorId, code: 'Z-NORD', name: 'North wing' })
      .expect(201);
    const zoneId = zone.body.zone.id as string;

    const room = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/rooms`)
      .send({ floorId, zoneId, code: 'R-101', name: 'Meeting room', area: '32.5000' })
      .expect(201);
    expect(room.body.room.zoneId).toBe(zoneId);

    const lot = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/lots`)
      .send({ code: 'LOT-01', name: 'Gros oeuvre' })
      .expect(201);
    expect(lot.body.lot.currency).toBe('MAD');

    const structure = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/structure`)
      .expect(200);

    expect(structure.body.structure.project.id).toBe(projectId);
    expect(structure.body.structure.buildings).toHaveLength(1);
    expect(structure.body.structure.buildings[0].floors).toHaveLength(1);
    expect(structure.body.structure.buildings[0].floors[0].zones).toHaveLength(1);
    expect(structure.body.structure.buildings[0].floors[0].rooms).toHaveLength(1);
    expect(structure.body.structure.lots).toHaveLength(1);

    const renamed = await alpha.agent
      .patch(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/buildings/${buildingId}`)
      .send({ name: 'Main building A', floorCount: 4 })
      .expect(200);
    expect(renamed.body.building.floorCount).toBe(4);

    const duplicateFloor = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/floors`)
      .send({ buildingId, code: 'rdc', name: 'Duplicate floor' })
      .expect(409);
    expect(duplicateFloor.body.error.code).toBe('FLOOR_CODE_TAKEN');

    const invalidRoom = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/rooms`)
      .send({ floorId, zoneId: '00000000-0000-7000-8000-000000000000', code: 'R-102', name: 'Bad' })
      .expect(404);
    expect(invalidRoom.body.error.code).toBe('ZONE_NOT_FOUND');
  });

  it('denies project data to tenant members without a project membership', async () => {
    const list = await projectManager.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects`)
      .query({ page: 1, pageSize: 10 })
      .expect(200);
    expect(list.body.total).toBe(0);

    const hidden = await projectManager.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}`)
      .expect(404);
    expect(hidden.body.error.code).toBe('PROJECT_NOT_FOUND');

    const deniedBuilding = await projectManager.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/buildings`)
      .send({ code: 'B99', name: 'Unauthorized building' })
      .expect(404);
    expect(deniedBuilding.body.error.code).toBe('PROJECT_NOT_FOUND');
  });

  it('grants and revokes project access through project membership', async () => {
    const members = await alpha.agent.get(`/api/v1/tenants/${alpha.tenantId}/members`).expect(200);
    const managerMembership = (members.body.items as { id: string; userId: string }[]).find(
      (entry) => entry.userId === projectManagerUserId,
    );
    expect(managerMembership).toBeDefined();
    expect(managerMembership?.id).toBe(projectManagerMembershipId);

    const assigned = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/members`)
      .send({ membershipId: projectManagerMembershipId, projectRole: 'engineer' })
      .expect(201);
    const projectMembershipId = assigned.body.member.id as string;

    const visible = await projectManager.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}`)
      .expect(200);
    expect(visible.body.project.id).toBe(projectId);

    const building = await projectManager.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/buildings`)
      .send({ code: 'B02', name: 'Manager building' })
      .expect(201);
    expect(building.body.building.code).toBe('B02');

    const roleUpdate = await alpha.agent
      .patch(
        `/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/members/${projectMembershipId}`,
      )
      .send({ projectRole: 'supervisor' })
      .expect(200);
    expect(roleUpdate.body.member.projectRole).toBe('supervisor');

    await alpha.agent
      .delete(
        `/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/members/${projectMembershipId}`,
      )
      .expect(200);

    const revoked = await projectManager.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}`)
      .expect(404);
    expect(revoked.body.error.code).toBe('PROJECT_NOT_FOUND');
  });

  it('archives a project and records the lifecycle in the audit trail', async () => {
    const created = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects`)
      .send({ code: `TMP-${runId}`, name: 'Temporary project' })
      .expect(201);
    const temporaryId = created.body.project.id as string;

    await alpha.agent
      .delete(`/api/v1/tenants/${alpha.tenantId}/projects/${temporaryId}`)
      .expect(200);

    await alpha.agent.get(`/api/v1/tenants/${alpha.tenantId}/projects/${temporaryId}`).expect(404);

    const audit = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/audit`)
      .query({ page: 1, pageSize: 100 })
      .expect(200);
    const actions = (audit.body.items as { action: string }[]).map((entry) => entry.action);
    expect(actions).toContain('project.created');
    expect(actions).toContain('project.archived');
    expect(actions).toContain('building.created');
    expect(actions).toContain('room.created');
  });

  it('requires an authenticated session for project routes', async () => {
    await createAgent(app).get(`/api/v1/tenants/${alpha.tenantId}/projects`).expect(401);
  });
});
