import type { INestApplication } from '@nestjs/common';
import { newId } from '@p01/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  TEST_PASSWORD,
  generateTotpCode,
  registerUserWithTotp,
  startTestApp,
  uniqueRunId,
  type RegisteredUser,
} from './support.js';

const runId = uniqueRunId();

let app: INestApplication;
let user: RegisteredUser;
let bearerToken: string;
let tenantId: string;
let projectId: string;

function withBearer(): { Authorization: string } {
  return { Authorization: `Bearer ${bearerToken}` };
}

beforeAll(async () => {
  app = await startTestApp();

  const registered = await registerUserWithTotp(app, {
    email: `sync-api-${runId}@p01.test`,
    name: 'Sync Mobile User',
    ip: '10.80.0.1',
  });
  user = registered.user;

  await registered.agent
    .post('/api/auth/sign-out')
    .set('x-forwarded-for', '10.80.0.1')
    .send({})
    .expect(200);

  await registered.agent
    .post('/api/auth/sign-in/email')
    .set('x-forwarded-for', '10.80.0.1')
    .send({ email: user.email, password: TEST_PASSWORD })
    .expect(200);

  const verify = await registered.agent
    .post('/api/auth/two-factor/verify-totp')
    .set('x-forwarded-for', '10.80.0.1')
    .send({ code: generateTotpCode(user.totpUri) })
    .expect(200);

  const token = verify.headers['set-auth-token'];
  if (typeof token !== 'string' || token.length === 0) {
    throw new Error('Better Auth did not expose a bearer token');
  }
  bearerToken = token;

  const tenant = await request(app.getHttpServer())
    .post('/api/v1/tenants')
    .set(withBearer())
    .send({
      name: `Sync API ${runId}`,
      slug: `sync-api-${runId}`,
      defaultLocale: 'ar',
      currency: 'MAD',
      timezone: 'Africa/Casablanca',
    })
    .expect(201);
  tenantId = tenant.body.tenant.id as string;

  const project = await request(app.getHttpServer())
    .post(`/api/v1/tenants/${tenantId}/projects`)
    .set(withBearer())
    .send({
      code: `SYNCAPI-${runId}`,
      name: 'Sync API project',
      status: 'execution',
      currency: 'MAD',
    })
    .expect(201);
  projectId = project.body.project.id as string;
});

afterAll(async () => {
  await app.close();
});

describe('mobile bearer authentication', () => {
  it('accepts the Better Auth session token without a cookie', async () => {
    const me = await request(app.getHttpServer())
      .get('/api/v1/me')
      .set(withBearer())
      .expect(200);
    expect(me.body.user.email).toBe(user.email);
  });

  it('rejects a tampered token', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/me')
      .set('Authorization', `Bearer ${bearerToken}tampered`)
      .expect(401);
  });
});

describe('sync API', () => {
  const entityId = newId();
  const operation = {
    clientOperationId: newId(),
    entity: 'snag',
    action: 'create',
    entityId,
    baseUpdatedAt: null,
    clientUpdatedAt: new Date().toISOString(),
    values: {
      title: 'Offline snag from mobile',
      priority: 'high',
      description: 'Captured without connectivity',
    },
  };

  it('pushes an offline operation and returns the applied record', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/v1/tenants/${tenantId}/projects/${projectId}/sync/push`)
      .set(withBearer())
      .send({ operations: [operation] })
      .expect(201);

    expect(response.body.results[0].status).toBe('applied');
    expect(response.body.results[0].entityId).toBe(entityId);
    expect(response.body.results[0].record.reference).toMatch(/^SNAG-\d{8}-[0-9A-F]{6}$/);
  });

  it('is idempotent when the client retries the same operation', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/v1/tenants/${tenantId}/projects/${projectId}/sync/push`)
      .set(withBearer())
      .send({ operations: [operation] })
      .expect(201);

    expect(response.body.results[0].status).toBe('duplicate');
    expect(response.body.results[0].entityId).toBe(entityId);
  });

  it('pulls the created record for the offline database', async () => {
    const response = await request(app.getHttpServer())
      .get(`/api/v1/tenants/${tenantId}/projects/${projectId}/sync/pull`)
      .set(withBearer())
      .query({ since: new Date(0).toISOString() })
      .expect(200);

    const snag = response.body.changes.find(
      (change: { entity: string; id: string }) =>
        change.entity === 'snag' && change.id === entityId,
    );
    expect(snag).toBeDefined();
    expect(snag.data.title).toBe('Offline snag from mobile');
    expect(response.body.hasMore).toBe(false);
  });

  it('rejects a malformed batch', async () => {
    const response = await request(app.getHttpServer())
      .post(`/api/v1/tenants/${tenantId}/projects/${projectId}/sync/push`)
      .set(withBearer())
      .send({ operations: [{ entity: 'snag' }] })
      .expect(400);
    expect(response.body.error.code).toBe('VALIDATION_FAILED');
  });
});
