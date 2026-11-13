import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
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
  readonly projectId: string;
}

let app: INestApplication;
let alpha: TenantFixture;
let beta: TenantFixture;
let acceptanceId: string;
let snagId: string;
let warrantyId: string;
let maintenanceId: string;
let libraryResourceId: string;
let apiKeyId: string;
let apiKeyToken: string;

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

async function createProject(agent: TestAgent, tenantId: string, code: string): Promise<string> {
  const response = await agent
    .post(`/api/v1/tenants/${tenantId}/projects`)
    .send({
      code,
      name: `Project ${code}`,
      status: 'execution',
      budget: '1000000.0000',
      currency: 'MAD',
    })
    .expect(201);

  const projectId = response.body.project.id as unknown;
  if (typeof projectId !== 'string') {
    throw new Error('Project creation response did not contain an id');
  }
  return projectId;
}

beforeAll(async () => {
  app = await startTestApp();

  const alphaUser = await registerUserWithTotp(app, {
    email: `p6-alpha-${runId}@p01.test`,
    name: 'P6 Alpha Admin',
    ip: '10.60.0.1',
  });
  const betaUser = await registerUserWithTotp(app, {
    email: `p6-beta-${runId}@p01.test`,
    name: 'P6 Beta Admin',
    ip: '10.60.0.2',
  });

  const alphaTenantId = await createTenant(alphaUser.agent, {
    name: `P6 API Alpha ${runId}`,
    slug: `p6-api-alpha-${runId}`,
    currency: 'MAD',
  });
  const betaTenantId = await createTenant(betaUser.agent, {
    name: `P6 API Beta ${runId}`,
    slug: `p6-api-beta-${runId}`,
    currency: 'EUR',
  });

  alpha = {
    agent: alphaUser.agent,
    user: alphaUser.user,
    tenantId: alphaTenantId,
    projectId: await createProject(alphaUser.agent, alphaTenantId, `P6AA-${runId}`),
  };
  beta = {
    agent: betaUser.agent,
    user: betaUser.user,
    tenantId: betaTenantId,
    projectId: await createProject(betaUser.agent, betaTenantId, `P6BB-${runId}`),
  };
});

afterAll(async () => {
  await app.close();
});

describe('acceptance API', () => {
  it('creates, reads, updates and links snags', async () => {
    const created = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/acceptances`)
      .send({
        reference: `ACC-API-${runId}`,
        title: 'Réception provisoire API',
        type: 'provisional',
        status: 'planned',
        plannedDate: '2026-12-10T09:00:00.000Z',
        participants: [{ name: 'Alice Martin', organization: 'BET Alpha' }],
      })
      .expect(201);

    acceptanceId = created.body.acceptance.id as string;
    expect(created.body.acceptance.reference).toBe(`ACC-API-${runId}`);
    expect(created.body.acceptance.participants).toHaveLength(1);

    const snag = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/snags`)
      .send({
        reference: `SNG-API-${runId}`,
        title: 'Fissure API',
        priority: 'high',
      })
      .expect(201);
    snagId = snag.body.snag.id as string;

    const linked = await alpha.agent
      .post(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/acceptances/${acceptanceId}/snags`,
      )
      .send({ snagId })
      .expect(201);
    expect(linked.body.acceptance.snagCount).toBe(1);

    const detail = await alpha.agent
      .get(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/acceptances/${acceptanceId}`,
      )
      .expect(200);
    expect(detail.body.acceptance.snags[0].snagId).toBe(snagId);

    const duplicate = await alpha.agent
      .post(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/acceptances/${acceptanceId}/snags`,
      )
      .send({ snagId })
      .expect(409);
    expect(duplicate.body.error.code).toBe('ACCEPTANCE_SNAG_EXISTS');

    const updated = await alpha.agent
      .patch(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/acceptances/${acceptanceId}`,
      )
      .send({ status: 'with_reservations' })
      .expect(200);
    expect(updated.body.acceptance.status).toBe('with_reservations');
    expect(updated.body.acceptance.actualDate).not.toBeNull();

    await alpha.agent
      .delete(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/acceptances/${acceptanceId}/snags/${snagId}`,
      )
      .expect(204);

    const list = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/acceptances`)
      .expect(200);
    expect(list.body.total).toBe(1);
  });

  it('hides acceptance data from another tenant', async () => {
    await beta.agent
      .get(
        `/api/v1/tenants/${beta.tenantId}/projects/${beta.projectId}/acceptances/${acceptanceId}`,
      )
      .expect(404);

    const list = await beta.agent
      .get(`/api/v1/tenants/${beta.tenantId}/projects/${beta.projectId}/acceptances`)
      .expect(200);
    expect(list.body.total).toBe(0);
  });

  it('requires authentication', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/acceptances`)
      .expect(401);
  });
});

describe('warranty API', () => {
  it('creates, lists and updates warranties', async () => {
    const created = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/warranties`)
      .send({
        reference: `WAR-API-${runId}`,
        title: 'Garantie parfait achèvement API',
        type: 'perfect_completion',
        startDate: '2026-11-01T00:00:00.000Z',
        endDate: '2027-11-01T00:00:00.000Z',
      })
      .expect(201);
    warrantyId = created.body.warranty.id as string;
    expect(created.body.warranty.daysRemaining).toBeGreaterThan(0);

    const invalid = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/warranties`)
      .send({
        reference: `WAR-BAD-${runId}`,
        title: 'Invalid warranty',
        startDate: '2027-11-01T00:00:00.000Z',
        endDate: '2026-11-01T00:00:00.000Z',
      })
      .expect(400);
    expect(invalid.body.error.code).toBe('VALIDATION_FAILED');

    const updated = await alpha.agent
      .patch(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/warranties/${warrantyId}`,
      )
      .send({ status: 'claimed' })
      .expect(200);
    expect(updated.body.warranty.status).toBe('claimed');

    const list = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/warranties`)
      .expect(200);
    expect(list.body.total).toBe(1);
  });
});

describe('maintenance API', () => {
  it('creates and completes an intervention', async () => {
    const created = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/maintenance`)
      .send({
        reference: `MNT-API-${runId}`,
        title: 'Maintenance préventive API',
        type: 'preventive',
        scheduledDate: '2026-12-15T08:00:00.000Z',
        technician: 'Technicien Alpha',
        cost: '850.0000',
      })
      .expect(201);
    maintenanceId = created.body.maintenance.id as string;
    expect(created.body.maintenance.currency).toBe('MAD');

    const updated = await alpha.agent
      .patch(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/maintenance/${maintenanceId}`,
      )
      .send({ status: 'completed' })
      .expect(200);
    expect(updated.body.maintenance.completedDate).not.toBeNull();

    const list = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/maintenance`)
      .expect(200);
    expect(list.body.total).toBe(1);
  });
});

describe('technical library API', () => {
  it('creates, searches and archives resources', async () => {
    const created = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/library`)
      .send({
        title: 'Guide de mise en œuvre des enduits API',
        category: 'guide',
        issuer: 'DTR Maroc',
        language: 'fr',
        tags: ['enduit'],
        summary: 'Bonnes pratiques.',
      })
      .expect(201);
    libraryResourceId = created.body.resource.id as string;
    expect(created.body.resource.status).toBe('published');

    const search = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/library`)
      .query({ search: 'enduits' })
      .expect(200);
    expect(search.body.total).toBe(1);

    const updated = await alpha.agent
      .patch(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/library/${libraryResourceId}`,
      )
      .send({ status: 'archived' })
      .expect(200);
    expect(updated.body.resource.status).toBe('archived');

    await alpha.agent
      .delete(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/library/${libraryResourceId}`,
      )
      .expect(204);
  });
});

describe('API keys API', () => {
  it('creates a key and returns the token only once', async () => {
    const created = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/api-keys`)
      .send({ name: 'CI integration', scopes: ['project:read'] })
      .expect(201);
    apiKeyId = created.body.apiKey.id as string;
    apiKeyToken = created.body.token as string;
    expect(apiKeyToken.startsWith(created.body.apiKey.prefix)).toBe(true);

    const list = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/api-keys`)
      .expect(200);
    expect(list.body.items.some((item: { id: string }) => item.id === apiKeyId)).toBe(true);
    expect(JSON.stringify(list.body)).not.toContain(apiKeyToken);
  });

  it('authenticates API key requests and enforces scopes', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}`)
      .set('Authorization', `Bearer ${apiKeyToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/acceptances`)
      .set('X-API-Key', apiKeyToken)
      .expect(403);

    const crossTenant = await request(app.getHttpServer())
      .get(`/api/v1/tenants/${beta.tenantId}/projects/${beta.projectId}`)
      .set('Authorization', `Bearer ${apiKeyToken}`)
      .expect(403);
    expect(crossTenant.body.error.code).toBe('API_KEY_TENANT_MISMATCH');

    await request(app.getHttpServer())
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}`)
      .set('Authorization', 'Bearer p01_invalid_token')
      .expect(401);

    const list = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/api-keys`)
      .expect(200);
    const record = list.body.items.find((item: { id: string }) => item.id === apiKeyId) as
      | { lastUsedAt: string | null }
      | undefined;
    expect(record?.lastUsedAt).not.toBeNull();
  });

  it('revokes the key and rejects it afterwards', async () => {
    const revoked = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/api-keys/${apiKeyId}/revoke`)
      .expect(201);
    expect(revoked.body.apiKey.revokedAt).not.toBeNull();

    await request(app.getHttpServer())
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}`)
      .set('Authorization', `Bearer ${apiKeyToken}`)
      .expect(401);

    const duplicate = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/api-keys/${apiKeyId}/revoke`)
      .expect(409);
    expect(duplicate.body.error.code).toBe('API_KEY_REVOKED');
  });

  it('keeps API keys isolated between tenants', async () => {
    const list = await beta.agent
      .get(`/api/v1/tenants/${beta.tenantId}/api-keys`)
      .expect(200);
    expect(list.body.total).toBe(0);
  });
});

describe('building passport API', () => {
  it('aggregates the project handover data', async () => {
    await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/warranties`)
      .send({
        reference: `WAR-ACTIVE-${runId}`,
        title: 'Garantie biennale active',
        type: 'good_operation',
        startDate: '2026-11-01T00:00:00.000Z',
        endDate: '2028-11-01T00:00:00.000Z',
      })
      .expect(201);

    const response = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/passport`)
      .expect(200);
    const passport = response.body.passport;
    expect(passport.project.id).toBe(alpha.projectId);
    expect(passport.acceptances.length).toBeGreaterThanOrEqual(1);
    expect(passport.warranties.length).toBeGreaterThanOrEqual(1);
    expect(passport.quality.openSnags).toBeGreaterThanOrEqual(1);
  });
});
