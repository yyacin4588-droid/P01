import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  TEST_PORT,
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
    .send({ code, name: `Dashboard stream project ${code}`, status: 'execution' })
    .expect(201);
  return response.body.project.id as string;
}

function cookieHeaderFor(agent: TestAgent): string {
  const cookies = agent.jar.getCookies({
    domain: '127.0.0.1',
    path: '/',
    secure: false,
    script: false,
  });
  return cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join('; ');
}

function projectStreamUrl(fixture: TenantFixture): string {
  return `http://127.0.0.1:${TEST_PORT}/api/v1/tenants/${fixture.tenantId}/projects/${fixture.projectId}/dashboard/stream`;
}

async function readUntil(
  response: Response,
  controller: AbortController,
  predicate: (buffer: string) => boolean,
  timeoutMs = 12_000,
): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('SSE response has no body');
  }
  const decoder = new TextDecoder();
  let buffer = '';
  const abortTimer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    while (!predicate(buffer)) {
      const { value, done } = await reader.read();
      if (done) {
        break;
      }
      buffer += decoder.decode(value, { stream: true });
    }
  } catch (error) {
    if (!(error instanceof Error && error.name === 'AbortError')) {
      throw error;
    }
  } finally {
    clearTimeout(abortTimer);
    controller.abort();
  }
  return buffer;
}

beforeAll(async () => {
  app = await startTestApp();

  const alphaUser = await registerUserWithTotp(app, {
    email: `dashboard-alpha-${runId}@p01.test`,
    name: 'Dashboard Alpha Owner',
    ip: '10.52.0.1',
  });
  const alphaTenantId = await createTenant(alphaUser.agent, {
    name: `Dashboard Alpha ${runId}`,
    slug: `dashboard-alpha-${runId}`,
    currency: 'MAD',
  });
  alpha = {
    agent: alphaUser.agent,
    user: alphaUser.user,
    tenantId: alphaTenantId,
    projectId: await createProject(alphaUser.agent, alphaTenantId, `DS-A-${runId}`),
  };

  const betaUser = await registerUserWithTotp(app, {
    email: `dashboard-beta-${runId}@p01.test`,
    name: 'Dashboard Beta Owner',
    ip: '10.52.0.2',
  });
  const betaTenantId = await createTenant(betaUser.agent, {
    name: `Dashboard Beta ${runId}`,
    slug: `dashboard-beta-${runId}`,
    currency: 'EUR',
  });
  beta = {
    agent: betaUser.agent,
    user: betaUser.user,
    tenantId: betaTenantId,
    projectId: await createProject(betaUser.agent, betaTenantId, `DS-B-${runId}`),
  };
});

afterAll(async () => {
  await app.close();
});

describe('dashboard SSE streams', () => {
  it('streams the affected project sections after a planning change', async () => {
    const controller = new AbortController();
    const response = await fetch(projectStreamUrl(alpha), {
      headers: {
        accept: 'text/event-stream',
        cookie: cookieHeaderFor(alpha.agent),
      },
      signal: controller.signal,
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/event-stream');

    await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/schedule/activities`)
      .send({
        code: `DSS-${runId}`,
        name: 'Dashboard stream activity',
        startDate: '2026-05-04',
        endDate: '2026-05-08',
      })
      .expect(201);

    const buffer = await readUntil(response, controller, (value) =>
      value.includes('"sections":["field"]'),
    );

    expect(buffer).toContain('event: dashboard');
    expect(buffer).toContain('"scope":"project"');
    expect(buffer).toContain('"sections":["field"]');
  });

  it('streams the quality section after a quality check is created', async () => {
    const controller = new AbortController();
    const response = await fetch(projectStreamUrl(alpha), {
      headers: {
        accept: 'text/event-stream',
        cookie: cookieHeaderFor(alpha.agent),
      },
      signal: controller.signal,
    });
    expect(response.status).toBe(200);

    await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/quality-checks`)
      .send({
        reference: `DSQC-${runId}`,
        title: 'Dashboard stream quality check',
        status: 'completed',
        result: 'pass',
        checkedAt: new Date().toISOString(),
        checklist: [{ label: 'Enrobage conforme', result: 'pass' }],
      })
      .expect(201);

    const buffer = await readUntil(response, controller, (value) =>
      value.includes('"sections":["field","quality"]'),
    );

    expect(buffer).toContain('event: dashboard');
    expect(buffer).toContain('"sections":["field","quality"]');
  });

  it('streams the documents section after a document is created', async () => {
    const controller = new AbortController();
    const response = await fetch(projectStreamUrl(alpha), {
      headers: {
        accept: 'text/event-stream',
        cookie: cookieHeaderFor(alpha.agent),
      },
      signal: controller.signal,
    });
    expect(response.status).toBe(200);

    await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/documents`)
      .send({
        code: `DSDOC-${runId}`,
        title: 'Dashboard stream report',
        type: 'report',
        issuedAt: '2026-11-20',
      })
      .expect(201);

    const buffer = await readUntil(response, controller, (value) =>
      value.includes('"sections":["documents"]'),
    );

    expect(buffer).toContain('event: dashboard');
    expect(buffer).toContain('"sections":["documents"]');
  });

  it('streams general dashboard changes at tenant level', async () => {
    const controller = new AbortController();
    const response = await fetch(
      `http://127.0.0.1:${TEST_PORT}/api/v1/tenants/${alpha.tenantId}/dashboard/stream`,
      {
        headers: {
          accept: 'text/event-stream',
          cookie: cookieHeaderFor(alpha.agent),
        },
        signal: controller.signal,
      },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/event-stream');

    await alpha.agent
      .patch(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}`)
      .send({ name: `Renamed dashboard project ${runId}` })
      .expect(200);

    const buffer = await readUntil(response, controller, (value) =>
      value.includes('"sections":["general"]'),
    );

    expect(buffer).toContain('event: dashboard');
    expect(buffer).toContain('"scope":"tenant"');
    expect(buffer).toContain('"sections":["general"]');
  });

  it('keeps dashboard streams inside tenant and project scope', async () => {
    const otherTenant = await fetch(
      `http://127.0.0.1:${TEST_PORT}/api/v1/tenants/${alpha.tenantId}/dashboard/stream`,
      {
        headers: {
          accept: 'text/event-stream',
          cookie: cookieHeaderFor(beta.agent),
        },
      },
    );
    expect(otherTenant.status).toBe(403);
    const forbidden = (await otherTenant.json()) as { error?: { code?: string } };
    expect(forbidden.error?.code).toBe('MEMBERSHIP_NOT_FOUND');

    const otherProject = await fetch(
      `http://127.0.0.1:${TEST_PORT}/api/v1/tenants/${beta.tenantId}/projects/${alpha.projectId}/dashboard/stream`,
      {
        headers: {
          accept: 'text/event-stream',
          cookie: cookieHeaderFor(beta.agent),
        },
      },
    );
    expect(otherProject.status).toBe(404);
    const hidden = (await otherProject.json()) as { error?: { code?: string } };
    expect(hidden.error?.code).toBe('PROJECT_NOT_FOUND');

    const anonymous = await fetch(projectStreamUrl(alpha), {
      headers: { accept: 'text/event-stream' },
    });
    expect(anonymous.status).toBe(401);
  });
});
