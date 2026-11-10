import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  TEST_PASSWORD,
  createAgent,
  enableTotp,
  generateTotpCode,
  registerUser,
  startTestApp,
  uniqueRunId,
} from './support.js';

const runId = uniqueRunId();
const ip = '10.10.0.1';

let app: INestApplication;

beforeAll(async () => {
  app = await startTestApp();
});

afterAll(async () => {
  await app.close();
});

describe('authentication and mandatory TOTP', () => {
  it('signs up, enrolls TOTP, signs out and signs back in with a TOTP code', async () => {
    const agent = createAgent(app);
    const email = `auth-flow-${runId}@p01.test`;

    const user = await registerUser(agent, { email, name: 'Auth Flow User', ip });
    expect(user.email).toBe(email);

    const meAfterSignUp = await agent.get('/api/v1/me').expect(200);
    expect(meAfterSignUp.body.user.email).toBe(email);
    expect(meAfterSignUp.body.user.twoFactorEnabled).toBe(false);

    const totp = await enableTotp(agent, ip);
    expect(totp.totpUri).toMatch(/^otpauth:\/\/totp\//);
    expect(totp.backupCodes).toHaveLength(10);

    const meAfterEnrollment = await agent.get('/api/v1/me').expect(200);
    expect(meAfterEnrollment.body.user.twoFactorEnabled).toBe(true);

    await agent
      .post('/api/auth/sign-out')
      .set('x-forwarded-for', ip)
      .send({})
      .expect(200);

    await agent.get('/api/v1/me').expect(401);

    const signIn = await agent
      .post('/api/auth/sign-in/email')
      .set('x-forwarded-for', ip)
      .send({ email, password: TEST_PASSWORD })
      .expect(200);

    expect(signIn.body.twoFactorRedirect).toBe(true);
    expect(signIn.body.twoFactorMethods).toContain('totp');

    await agent.get('/api/v1/me').expect(401);

    await agent
      .post('/api/auth/two-factor/verify-totp')
      .set('x-forwarded-for', ip)
      .send({ code: generateTotpCode(totp.totpUri) })
      .expect(200);

    const meAfterSignIn = await agent.get('/api/v1/me').expect(200);
    expect(meAfterSignIn.body.user.email).toBe(email);
    expect(meAfterSignIn.body.user.twoFactorEnabled).toBe(true);
  });

  it('rejects invalid TOTP codes', async () => {
    const agent = createAgent(app);
    const email = `auth-invalid-${runId}@p01.test`;
    const invalidIp = '10.10.0.2';

    await registerUser(agent, { email, name: 'Invalid Code User', ip: invalidIp });
    await enableTotp(agent, invalidIp);

    await agent
      .post('/api/auth/sign-out')
      .set('x-forwarded-for', invalidIp)
      .send({})
      .expect(200);

    await agent
      .post('/api/auth/sign-in/email')
      .set('x-forwarded-for', invalidIp)
      .send({ email, password: TEST_PASSWORD })
      .expect(200);

    const rejected = await agent
      .post('/api/auth/two-factor/verify-totp')
      .set('x-forwarded-for', invalidIp)
      .send({ code: '000000' })
      .expect(401);

    expect(rejected.body.code).toBe('INVALID_CODE');
    await agent.get('/api/v1/me').expect(401);
  });
});
