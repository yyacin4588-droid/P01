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
  readonly projectId: string;
}

let app: INestApplication;
let alpha: TenantFixture;
let beta: TenantFixture;
let reportId: string;

async function createTenant(
  agent: TestAgent,
  input: { readonly name: string; readonly slug: string; readonly currency: string },
): Promise<string> {
  const response = await agent
    .post('/api/v1/tenants')
    .send({
      name: input.name,
      slug: input.slug,
      defaultLocale: 'fr',
      currency: input.currency,
      timezone: 'Africa/Casablanca',
    })
    .expect(201);
  return response.body.tenant.id as string;
}

async function createProject(agent: TestAgent, tenantId: string, code: string): Promise<string> {
  const response = await agent
    .post(`/api/v1/tenants/${tenantId}/projects`)
    .send({ code, name: `Daily report project ${code}`, status: 'execution' })
    .expect(201);
  return response.body.project.id as string;
}

function reportsPath(fixture: TenantFixture): string {
  return `/api/v1/tenants/${fixture.tenantId}/projects/${fixture.projectId}/daily-reports`;
}

beforeAll(async () => {
  app = await startTestApp();

  const alphaUser = await registerUserWithTotp(app, {
    email: `daily-alpha-${runId}@p01.test`,
    name: 'Daily Alpha Owner',
    ip: '10.51.0.1',
  });
  const alphaTenantId = await createTenant(alphaUser.agent, {
    name: `Daily Alpha ${runId}`,
    slug: `daily-alpha-${runId}`,
    currency: 'MAD',
  });
  alpha = {
    agent: alphaUser.agent,
    user: alphaUser.user,
    tenantId: alphaTenantId,
    projectId: await createProject(alphaUser.agent, alphaTenantId, `JR-A-${runId}`),
  };

  const betaUser = await registerUserWithTotp(app, {
    email: `daily-beta-${runId}@p01.test`,
    name: 'Daily Beta Owner',
    ip: '10.51.0.2',
  });
  const betaTenantId = await createTenant(betaUser.agent, {
    name: `Daily Beta ${runId}`,
    slug: `daily-beta-${runId}`,
    currency: 'EUR',
  });
  beta = {
    agent: betaUser.agent,
    user: betaUser.user,
    tenantId: betaTenantId,
    projectId: await createProject(betaUser.agent, betaTenantId, `JR-B-${runId}`),
  };
});

afterAll(async () => {
  await app.close();
});

describe('daily site reports', () => {
  it('creates a draft report prepared by the current user', async () => {
    const response = await alpha.agent
      .post(reportsPath(alpha))
      .send({
        reportDate: '2026-03-02',
        weather: 'Ensoleillé',
        temperatureCelsius: 24.5,
        workforceCount: 42,
        equipmentCount: 6,
        worksExecuted: 'Coulage de la dalle du niveau 1',
        incidents: 'Aucun incident',
        deliveries: 'Béton C25/30 — 18 m³',
        notes: 'Zone B accessible',
      })
      .expect(201);

    const report = response.body.report as Record<string, unknown>;
    reportId = report.id as string;
    expect(report.status).toBe('draft');
    expect(report.reportDate).toBe('2026-03-02');
    expect(report.temperatureCelsius).toBe('24.50');
    expect(report.workforceCount).toBe(42);
    expect(report.equipmentCount).toBe(6);
    expect(report.preparedBy).toBe(alpha.user.id);
    expect(report.tenantId).toBe(alpha.tenantId);
    expect(report.projectId).toBe(alpha.projectId);
  });

  it('rejects a second report for the same date', async () => {
    const response = await alpha.agent
      .post(reportsPath(alpha))
      .send({ reportDate: '2026-03-02' })
      .expect(409);
    expect(response.body.error.code).toBe('DAILY_REPORT_DATE_TAKEN');
  });

  it('validates dates, temperatures and counts', async () => {
    const invalidDate = await alpha.agent
      .post(reportsPath(alpha))
      .send({ reportDate: '2026-02-30' })
      .expect(400);
    expect(invalidDate.body.error.code).toBe('VALIDATION_FAILED');

    const invalidTemperature = await alpha.agent
      .post(reportsPath(alpha))
      .send({ reportDate: '2026-03-03', temperatureCelsius: 120 })
      .expect(400);
    expect(invalidTemperature.body.error.code).toBe('VALIDATION_FAILED');

    const invalidCount = await alpha.agent
      .post(reportsPath(alpha))
      .send({ reportDate: '2026-03-03', workforceCount: -1 })
      .expect(400);
    expect(invalidCount.body.error.code).toBe('VALIDATION_FAILED');

    const emptyUpdate = await alpha.agent.patch(`${reportsPath(alpha)}/${reportId}`).send({}).expect(400);
    expect(emptyUpdate.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('lists and filters reports', async () => {
    const all = await alpha.agent.get(reportsPath(alpha)).expect(200);
    expect(all.body.total).toBe(1);
    expect(all.body.items[0].id).toBe(reportId);

    const byStatus = await alpha.agent
      .get(`${reportsPath(alpha)}?status=draft`)
      .expect(200);
    expect(byStatus.body.total).toBe(1);

    const approvedOnly = await alpha.agent
      .get(`${reportsPath(alpha)}?status=approved`)
      .expect(200);
    expect(approvedOnly.body.total).toBe(0);

    const search = await alpha.agent
      .get(`${reportsPath(alpha)}?search=dalle`)
      .expect(200);
    expect(search.body.total).toBe(1);

    const outsideRange = await alpha.agent
      .get(`${reportsPath(alpha)}?from=2026-04-01`)
      .expect(200);
    expect(outsideRange.body.total).toBe(0);

    const insideRange = await alpha.agent
      .get(`${reportsPath(alpha)}?from=2026-03-01&to=2026-03-31`)
      .expect(200);
    expect(insideRange.body.total).toBe(1);
  });

  it('reads a single report', async () => {
    const response = await alpha.agent
      .get(`${reportsPath(alpha)}/${reportId}`)
      .expect(200);
    expect(response.body.report.id).toBe(reportId);
    expect(response.body.report.worksExecuted).toBe('Coulage de la dalle du niveau 1');
  });

  it('updates content while the report is a draft', async () => {
    const response = await alpha.agent
      .patch(`${reportsPath(alpha)}/${reportId}`)
      .send({ workforceCount: 45, notes: null })
      .expect(200);
    expect(response.body.report.workforceCount).toBe(45);
    expect(response.body.report.notes).toBeNull();
    expect(response.body.report.weather).toBe('Ensoleillé');
  });

  it('enforces the status workflow and locks approved reports', async () => {
    const invalid = await alpha.agent
      .patch(`${reportsPath(alpha)}/${reportId}`)
      .send({ status: 'approved' })
      .expect(409);
    expect(invalid.body.error.code).toBe('DAILY_REPORT_STATUS_INVALID');

    const submitted = await alpha.agent
      .patch(`${reportsPath(alpha)}/${reportId}`)
      .send({ status: 'submitted' })
      .expect(200);
    expect(submitted.body.report.status).toBe('submitted');

    const returned = await alpha.agent
      .patch(`${reportsPath(alpha)}/${reportId}`)
      .send({ status: 'draft' })
      .expect(200);
    expect(returned.body.report.status).toBe('draft');

    await alpha.agent
      .patch(`${reportsPath(alpha)}/${reportId}`)
      .send({ status: 'submitted' })
      .expect(200);

    const approved = await alpha.agent
      .patch(`${reportsPath(alpha)}/${reportId}`)
      .send({ status: 'approved' })
      .expect(200);
    expect(approved.body.report.status).toBe('approved');

    const lockedContent = await alpha.agent
      .patch(`${reportsPath(alpha)}/${reportId}`)
      .send({ notes: 'Tentative de modification' })
      .expect(409);
    expect(lockedContent.body.error.code).toBe('DAILY_REPORT_LOCKED');

    const lockedDelete = await alpha.agent
      .delete(`${reportsPath(alpha)}/${reportId}`)
      .expect(409);
    expect(lockedDelete.body.error.code).toBe('DAILY_REPORT_LOCKED');
  });

  it('deletes a draft and frees its date', async () => {
    const created = await alpha.agent
      .post(reportsPath(alpha))
      .send({ reportDate: '2026-03-05', workforceCount: 8 })
      .expect(201);
    const draftId = created.body.report.id as string;

    await alpha.agent.delete(`${reportsPath(alpha)}/${draftId}`).expect(204);

    const gone = await alpha.agent
      .get(`${reportsPath(alpha)}/${draftId}`)
      .expect(404);
    expect(gone.body.error.code).toBe('DAILY_REPORT_NOT_FOUND');

    const recreated = await alpha.agent
      .post(reportsPath(alpha))
      .send({ reportDate: '2026-03-05', workforceCount: 9 })
      .expect(201);
    expect(recreated.body.report.workforceCount).toBe(9);
  });

  it('requires authentication', async () => {
    const anonymous = await createAgent(app)
      .get(reportsPath(alpha))
      .expect(401);
    expect(anonymous.body.error.code).toBe('AUTH_REQUIRED');
  });

  it('keeps daily reports isolated between tenants', async () => {
    const forbidden = await beta.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/daily-reports`)
      .expect(403);
    expect(forbidden.body.error.code).toBe('MEMBERSHIP_NOT_FOUND');

    const hidden = await beta.agent
      .get(`/api/v1/tenants/${beta.tenantId}/projects/${alpha.projectId}/daily-reports`)
      .expect(404);
    expect(hidden.body.error.code).toBe('PROJECT_NOT_FOUND');

    const own = await beta.agent.get(reportsPath(beta)).expect(200);
    expect(own.body.total).toBe(0);
  });
});
