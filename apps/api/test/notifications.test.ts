import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  TEST_PORT,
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
let manager: TenantFixture;
let managerMembershipId: string;
let projectId: string;
let notificationId: string;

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

function cookieHeaderFor(agent: TestAgent): string {
  const cookies = agent.jar.getCookies({
    domain: '127.0.0.1',
    path: '/',
    secure: false,
    script: false,
  });
  return cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join('; ');
}

beforeAll(async () => {
  app = await startTestApp();

  const alphaUser = await registerUserWithTotp(app, {
    email: `notifications-alpha-${runId}@p01.test`,
    name: 'Notifications Alpha',
    ip: '10.40.0.1',
  });
  alpha = {
    agent: alphaUser.agent,
    user: alphaUser.user,
    tenantId: await createTenant(alphaUser.agent, {
      name: `Notifications Alpha ${runId}`,
      slug: `notifications-alpha-${runId}`,
      currency: 'MAD',
    }),
  };

  const betaUser = await registerUserWithTotp(app, {
    email: `notifications-beta-${runId}@p01.test`,
    name: 'Notifications Beta',
    ip: '10.40.0.2',
  });
  beta = {
    agent: betaUser.agent,
    user: betaUser.user,
    tenantId: await createTenant(betaUser.agent, {
      name: `Notifications Beta ${runId}`,
      slug: `notifications-beta-${runId}`,
      currency: 'EUR',
    }),
  };

  const managerUser = await registerUserWithTotp(app, {
    email: `notifications-manager-${runId}@p01.test`,
    name: 'Notifications Manager',
    ip: '10.40.0.3',
  });
  manager = { agent: managerUser.agent, user: managerUser.user, tenantId: alpha.tenantId };

  const added = await alpha.agent
    .post(`/api/v1/tenants/${alpha.tenantId}/members`)
    .send({ email: manager.user.email, roleCodes: ['project_manager'] })
    .expect(201);
  managerMembershipId = added.body.member.id as string;

  const created = await alpha.agent
    .post(`/api/v1/tenants/${alpha.tenantId}/projects`)
    .send({ code: `NTF-${runId}`, name: 'Notifications tower' })
    .expect(201);
  projectId = created.body.project.id as string;

  await alpha.agent
    .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/members`)
    .send({ membershipId: managerMembershipId, projectRole: 'engineer' })
    .expect(201);
});

afterAll(async () => {
  await app.close();
});

describe('notification HTTP workflow', () => {
  it('lists the assignment notification for the target member only', async () => {
    const list = await manager.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/notifications`)
      .query({ page: 1, pageSize: 20 })
      .expect(200);
    expect(list.body.total).toBe(1);
    expect(list.body.unreadCount).toBe(1);
    const notification = list.body.items[0] as {
      id: string;
      type: string;
      projectId: string;
      data: { projectName: string };
    };
    notificationId = notification.id;
    expect(notification.type).toBe('project.member_added');
    expect(notification.projectId).toBe(projectId);
    expect(notification.data.projectName).toBe('Notifications tower');

    const actorList = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/notifications`)
      .query({ page: 1, pageSize: 20 })
      .expect(200);
    expect(actorList.body.total).toBe(0);

    const foreign = await beta.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/notifications`)
      .expect(403);
    expect(foreign.body.error.code).toBe('MEMBERSHIP_NOT_FOUND');
  });

  it('marks notifications as read and protects other members rows', async () => {
    const denied = await alpha.agent
      .patch(`/api/v1/tenants/${alpha.tenantId}/notifications/${notificationId}/read`)
      .expect(404);
    expect(denied.body.error.code).toBe('NOTIFICATION_NOT_FOUND');

    const marked = await manager.agent
      .patch(`/api/v1/tenants/${alpha.tenantId}/notifications/${notificationId}/read`)
      .expect(200);
    expect(marked.body.notification.readAt).not.toBeNull();

    const unread = await manager.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/notifications`)
      .query({ page: 1, pageSize: 20, unreadOnly: 'true' })
      .expect(200);
    expect(unread.body.total).toBe(0);

    const all = await manager.agent
      .patch(`/api/v1/tenants/${alpha.tenantId}/notifications/read-all`)
      .expect(200);
    expect(all.body.updated).toBe(0);
  });

  it('streams new notifications over SSE', async () => {
    const cookie = cookieHeaderFor(manager.agent);
    expect(cookie.length).toBeGreaterThan(0);

    const controller = new AbortController();
    const response = await fetch(
      `http://127.0.0.1:${TEST_PORT}/api/v1/tenants/${alpha.tenantId}/notifications/stream`,
      {
        headers: { accept: 'text/event-stream', cookie },
        signal: controller.signal,
      },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('SSE response has no body');
    }

    const second = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects`)
      .send({ code: `SSE-${runId}`, name: 'SSE project' })
      .expect(201);
    const secondProjectId = second.body.project.id as string;
    await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${secondProjectId}/members`)
      .send({ membershipId: managerMembershipId, projectRole: 'viewer' })
      .expect(201);

    const decoder = new TextDecoder();
    let buffer = '';
    const abortTimer = setTimeout(() => controller.abort(), 10_000);
    try {
      while (!buffer.includes(secondProjectId)) {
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

    expect(buffer).toContain('event: notification');
    expect(buffer).toContain('project.member_added');
    expect(buffer).toContain(secondProjectId);
  });

  it('requires an authenticated session for notification routes', async () => {
    await createAgent(app).get(`/api/v1/tenants/${alpha.tenantId}/notifications`).expect(401);
  });
});
