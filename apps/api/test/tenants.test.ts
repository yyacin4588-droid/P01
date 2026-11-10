import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createAgent,
  enableTotp,
  registerUser,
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
    email: `tenant-alpha-${runId}@p01.test`,
    name: 'Alpha Owner',
    ip: '10.20.0.1',
  });
  const alphaTenantId = await createTenant(alphaUser.agent, {
    name: `Alpha Construction ${runId}`,
    slug: `alpha-${runId}`,
    currency: 'MAD',
  });

  const betaUser = await registerUserWithTotp(app, {
    email: `tenant-beta-${runId}@p01.test`,
    name: 'Beta Owner',
    ip: '10.20.0.2',
  });
  const betaTenantId = await createTenant(betaUser.agent, {
    name: `Beta Engineering ${runId}`,
    slug: `beta-${runId}`,
    currency: 'EUR',
  });

  alpha = { agent: alphaUser.agent, user: alphaUser.user, tenantId: alphaTenantId };
  beta = { agent: betaUser.agent, user: betaUser.user, tenantId: betaTenantId };
});

afterAll(async () => {
  await app.close();
});

describe('tenant isolation over HTTP', () => {
  it('lists only the tenants the caller belongs to', async () => {
    const alphaList = await alpha.agent.get('/api/v1/tenants').expect(200);
    expect(alphaList.body.items).toHaveLength(1);
    expect(alphaList.body.items[0].tenantId).toBe(alpha.tenantId);

    const betaList = await beta.agent.get('/api/v1/tenants').expect(200);
    expect(betaList.body.items).toHaveLength(1);
    expect(betaList.body.items[0].tenantId).toBe(beta.tenantId);
  });

  it('returns the caller tenant profile and its twenty departments', async () => {
    const profile = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}`)
      .expect(200);
    expect(profile.body.tenant.id).toBe(alpha.tenantId);
    expect(profile.body.tenant.currency).toBe('MAD');

    const departments = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/departments`)
      .expect(200);
    expect(departments.body.items).toHaveLength(20);
  });

  it('denies reading another tenant profile', async () => {
    const denied = await alpha.agent
      .get(`/api/v1/tenants/${beta.tenantId}`)
      .expect(403);
    expect(denied.body.error.code).toBe('MEMBERSHIP_NOT_FOUND');
  });

  it('denies reading members and updating another tenant', async () => {
    const members = await alpha.agent
      .get(`/api/v1/tenants/${beta.tenantId}/members`)
      .expect(403);
    expect(members.body.error.code).toBe('MEMBERSHIP_NOT_FOUND');

    const update = await alpha.agent
      .patch(`/api/v1/tenants/${beta.tenantId}`)
      .send({ name: 'Hijacked Tenant' })
      .expect(403);
    expect(update.body.error.code).toBe('MEMBERSHIP_NOT_FOUND');

    const audit = await alpha.agent
      .get(`/api/v1/tenants/${beta.tenantId}/audit`)
      .expect(403);
    expect(audit.body.error.code).toBe('MEMBERSHIP_NOT_FOUND');
  });

  it('updates the caller tenant and records an immutable audit entry', async () => {
    const updated = await alpha.agent
      .patch(`/api/v1/tenants/${alpha.tenantId}`)
      .send({ name: `Alpha Construction Renamed ${runId}` })
      .expect(200);
    expect(updated.body.tenant.name).toBe(`Alpha Construction Renamed ${runId}`);

    const audit = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/audit`)
      .query({ page: 1, pageSize: 50 })
      .expect(200);

    const actions = (audit.body.items as { action: string }[]).map((entry) => entry.action);
    expect(actions).toContain('tenant.created');
    expect(actions).toContain('tenant.updated');
    expect(audit.body.items[0].action).toBe('tenant.updated');
  });

  it('requires an authenticated session', async () => {
    await createAgent(app).get('/api/v1/tenants').expect(401);
  });

  it('blocks owner endpoints until the owner enables MFA', async () => {
    const agent = createAgent(app);
    const ip = '10.20.0.3';
    await registerUser(agent, {
      email: `tenant-mfa-${runId}@p01.test`,
      name: 'MFA Pending Owner',
      ip,
    });

    const tenantId = await createTenant(agent, {
      name: `MFA Pending ${runId}`,
      slug: `mfa-pending-${runId}`,
      currency: 'MAD',
    });

    const blocked = await agent.get(`/api/v1/tenants/${tenantId}`).expect(403);
    expect(blocked.body.error.code).toBe('MFA_REQUIRED');

    await enableTotp(agent, ip);

    const allowed = await agent.get(`/api/v1/tenants/${tenantId}`).expect(200);
    expect(allowed.body.tenant.id).toBe(tenantId);
  });
});
