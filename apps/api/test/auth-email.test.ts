import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { env } from '../src/config/env.js';
import { MailerService, type OutboxMessage } from '../src/mail/mailer.service.js';
import {
  TEST_PASSWORD,
  createAgent,
  registerUser,
  startTestApp,
  uniqueRunId,
  type TestAgent,
} from './support.js';

const runId = uniqueRunId();
const NEW_PASSWORD = 'P01-New-Password-2026!';

let app: INestApplication;

function mailer(): MailerService {
  return app.get(MailerService);
}

function mailsFor(email: string, kind: OutboxMessage['kind']): readonly OutboxMessage[] {
  return mailer()
    .getOutbox()
    .filter((entry) => entry.to.toLowerCase() === email.toLowerCase() && entry.kind === kind);
}

function tokenFromMail(message: OutboxMessage): string {
  const url = new URL(message.url);
  const token = url.searchParams.get('token');
  if (!token) {
    throw new Error('Mail URL did not contain a token query parameter');
  }
  return token;
}

async function signUpUnverified(
  agent: TestAgent,
  input: { readonly email: string; readonly name: string; readonly ip: string },
): Promise<void> {
  await agent
    .post('/api/auth/sign-up/email')
    .set('x-forwarded-for', input.ip)
    .send({ email: input.email, password: TEST_PASSWORD, name: input.name })
    .expect(200);
}

beforeAll(async () => {
  app = await startTestApp();
});

afterAll(async () => {
  await app.close();
});

describe('email verification', () => {
  it('sends a localized verification email on sign-up and gates workspace endpoints', async () => {
    const agent = createAgent(app);
    const email = `verify-gate-${runId}@p01.test`;
    const ip = '10.30.0.1';

    await signUpUnverified(agent, { email, name: 'Verify Gate', ip });

    const me = await agent.get('/api/v1/me').expect(200);
    expect(me.body.user.email).toBe(email);
    expect(me.body.user.emailVerified).toBe(false);

    const blocked = await agent.get('/api/v1/tenants').expect(403);
    expect(blocked.body.error.code).toBe('EMAIL_VERIFICATION_REQUIRED');

    await agent.get('/api/v1/permissions').expect(200);

    const mails = mailsFor(email, 'verification');
    expect(mails).toHaveLength(1);
    const mail = mails[0]!;
    expect(mail.from).toBe(env.mail.from);
    expect(mail.locale).toBe('ar');
    expect(mail.subject).toContain('P01 Platform');
    expect(mail.text).toContain('تأكيد البريد الإلكتروني');
    expect(mail.html).toContain('dir="rtl"');
    expect(mail.url).toContain('/api/auth/verify-email?token=');
  });

  it('verifies the email through the emailed link and unlocks the workspace', async () => {
    const agent = createAgent(app);
    const email = `verify-link-${runId}@p01.test`;
    const ip = '10.30.0.2';

    await signUpUnverified(agent, { email, name: 'Verify Link', ip });
    const mail = mailsFor(email, 'verification')[0]!;
    const url = new URL(mail.url);

    const callback = await request(app.getHttpServer())
      .get(`${url.pathname}${url.search}`)
      .expect(302);
    expect(callback.headers.location).toBe('/');

    const me = await agent.get('/api/v1/me').expect(200);
    expect(me.body.user.emailVerified).toBe(true);

    const tenants = await agent.get('/api/v1/tenants').expect(200);
    expect(tenants.body.items).toEqual([]);

    const reuse = await request(app.getHttpServer())
      .get(`/api/auth/verify-email?token=${encodeURIComponent(tokenFromMail(mail))}`)
      .expect(200);
    expect(reuse.body.status).toBe(true);
  });

  it('resends verification emails for signed-in users without leaking unknown addresses', async () => {
    const agent = createAgent(app);
    const email = `verify-resend-${runId}@p01.test`;
    const ip = '10.30.0.3';

    await signUpUnverified(agent, { email, name: 'Verify Resend', ip });
    expect(mailsFor(email, 'verification')).toHaveLength(1);

    await agent
      .post('/api/auth/send-verification-email')
      .set('x-forwarded-for', ip)
      .send({ email })
      .expect(200);

    const resent = mailsFor(email, 'verification');
    expect(resent).toHaveLength(2);
    expect(tokenFromMail(resent[1]!)).toBeTruthy();

    const anonymous = createAgent(app);
    const unknown = `verify-unknown-${runId}@p01.test`;
    await anonymous
      .post('/api/auth/send-verification-email')
      .set('x-forwarded-for', '10.30.0.4')
      .send({ email: unknown })
      .expect(200);
    expect(mailsFor(unknown, 'verification')).toHaveLength(0);
  });
});

describe('password reset', () => {
  it('resets the password from the emailed link, revokes sessions and rejects token reuse', async () => {
    const agent = createAgent(app);
    const email = `reset-flow-${runId}@p01.test`;
    const ip = '10.30.1.1';

    await registerUser(agent, { email, name: 'Reset Flow', ip });

    const requested = await agent
      .post('/api/auth/request-password-reset')
      .set('x-forwarded-for', ip)
      .send({ email, redirectTo: `${env.webOrigin}/ar/reset-password` })
      .expect(200);
    expect(requested.body.status).toBe(true);

    const mails = mailsFor(email, 'password-reset');
    expect(mails).toHaveLength(1);
    const mail = mails[0]!;
    expect(mail.from).toBe(env.mail.from);
    expect(mail.subject).toContain('إعادة تعيين كلمة المرور');
    expect(mail.html).toContain('dir="rtl"');

    const resetUrl = new URL(mail.url);
    const token = resetUrl.pathname.split('/').pop();
    expect(token).toBeTruthy();

    const callback = await request(app.getHttpServer())
      .get(`${resetUrl.pathname}${resetUrl.search}`)
      .expect(302);
    const location = callback.headers.location as string;
    expect(location.startsWith(`${env.webOrigin}/ar/reset-password`)).toBe(true);
    expect(location).toContain(`token=${encodeURIComponent(token!)}`);

    await agent
      .post('/api/auth/reset-password')
      .set('x-forwarded-for', ip)
      .send({ token, newPassword: NEW_PASSWORD })
      .expect(200);

    await agent.get('/api/v1/me').expect(401);

    const oldPassword = await agent
      .post('/api/auth/sign-in/email')
      .set('x-forwarded-for', ip)
      .send({ email, password: TEST_PASSWORD })
      .expect(401);
    expect(oldPassword.body.code).toBe('INVALID_EMAIL_OR_PASSWORD');

    await agent
      .post('/api/auth/sign-in/email')
      .set('x-forwarded-for', ip)
      .send({ email, password: NEW_PASSWORD })
      .expect(200);

    const reuse = await agent
      .post('/api/auth/reset-password')
      .set('x-forwarded-for', ip)
      .send({ token, newPassword: TEST_PASSWORD })
      .expect(400);
    expect(reuse.body.code).toBe('INVALID_TOKEN');

    const invalid = await agent
      .post('/api/auth/reset-password')
      .set('x-forwarded-for', ip)
      .send({ token: 'not-a-real-token', newPassword: TEST_PASSWORD })
      .expect(400);
    expect(invalid.body.code).toBe('INVALID_TOKEN');
  });

  it('returns the same response for unknown addresses and sends no email', async () => {
    const known = `reset-known-${runId}@p01.test`;
    const knownAgent = createAgent(app);
    const knownIp = '10.30.1.2';

    await registerUser(knownAgent, { email: known, name: 'Reset Known', ip: knownIp });

    const knownResponse = await knownAgent
      .post('/api/auth/request-password-reset')
      .set('x-forwarded-for', knownIp)
      .send({ email: known, redirectTo: `${env.webOrigin}/ar/reset-password` })
      .expect(200);
    expect(mailsFor(known, 'password-reset')).toHaveLength(1);

    const unknown = `reset-unknown-${runId}@p01.test`;
    const anonymous = createAgent(app);
    const unknownResponse = await anonymous
      .post('/api/auth/request-password-reset')
      .set('x-forwarded-for', '10.30.1.3')
      .send({ email: unknown, redirectTo: `${env.webOrigin}/ar/reset-password` })
      .expect(200);

    expect(unknownResponse.body.status).toBe(knownResponse.body.status);
    expect(unknownResponse.body.message).toBe(knownResponse.body.message);
    expect(mailsFor(unknown, 'password-reset')).toHaveLength(0);
  });
});
