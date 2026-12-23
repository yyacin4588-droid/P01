import type { INestApplication } from '@nestjs/common';
import { newId } from '@p01/shared';
import * as OTPAuth from 'otpauth';
import request from 'supertest';
import { createApp } from '../src/bootstrap.js';
import { DatabaseService } from '../src/core/database.service.js';
import { MailerService } from '../src/mail/mailer.service.js';

export const TEST_PORT = 4100;
export const TEST_PASSWORD = 'P01-Test-Password-2026!';

let activeApp: INestApplication | null = null;

export type TestAgent = ReturnType<typeof request.agent>;

export interface RegisteredUser {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly totpUri: string;
  readonly backupCodes: readonly string[];
}

export function uniqueRunId(): string {
  return newId().replace(/-/g, '').slice(0, 12);
}

export async function startTestApp(): Promise<INestApplication> {
  const app = await createApp({ enableSwagger: false });
  await app.listen(TEST_PORT, '127.0.0.1');

  const database = app.get(DatabaseService);
  await database.authPool.query('delete from auth.rate_limits');
  app.get(MailerService).clearOutbox();
  activeApp = app;

  return app;
}

export function requireActiveApp(): INestApplication {
  if (!activeApp) {
    throw new Error('No test app has been started');
  }
  return activeApp;
}

export async function verifyEmailFromOutbox(app: INestApplication, email: string): Promise<void> {
  const mailer = app.get(MailerService);
  const message = [...mailer.getOutbox()]
    .reverse()
    .find(
      (entry) => entry.kind === 'verification' && entry.to.toLowerCase() === email.toLowerCase(),
    );
  if (!message) {
    throw new Error(`No verification email was sent to ${email}`);
  }
  const token = new URL(message.url).searchParams.get('token');
  if (!token) {
    throw new Error('Verification email URL did not contain a token');
  }
  await request(app.getHttpServer())
    .get(`/api/auth/verify-email?token=${encodeURIComponent(token)}`)
    .expect(200);
}

export function createAgent(app: INestApplication): TestAgent {
  // Test agents emulate a same-origin browser session: Better Auth's origin
  // check is always active and rejects cookie-bearing requests without Origin.
  return request.agent(app.getHttpServer()).set('Origin', 'http://localhost:3000');
}

export function generateTotpCode(totpUri: string): string {
  return OTPAuth.URI.parse(totpUri).generate();
}

export async function registerUser(
  agent: TestAgent,
  input: { readonly email: string; readonly name: string; readonly ip: string },
): Promise<{ readonly id: string; readonly email: string; readonly name: string }> {
  const response = await agent
    .post('/api/auth/sign-up/email')
    .set('x-forwarded-for', input.ip)
    .send({ email: input.email, password: TEST_PASSWORD, name: input.name })
    .expect(200);

  const user = response.body.user as { id?: unknown; email?: unknown; name?: unknown } | undefined;
  if (
    !user ||
    typeof user.id !== 'string' ||
    typeof user.email !== 'string' ||
    typeof user.name !== 'string'
  ) {
    throw new Error('Sign-up response did not contain a user');
  }

  await verifyEmailFromOutbox(requireActiveApp(), input.email);

  return { id: user.id, email: user.email, name: user.name };
}

export async function enableTotp(
  agent: TestAgent,
  ip: string,
): Promise<{ readonly totpUri: string; readonly backupCodes: readonly string[] }> {
  const enable = await agent
    .post('/api/auth/two-factor/enable')
    .set('x-forwarded-for', ip)
    .send({ password: TEST_PASSWORD })
    .expect(200);

  const totpUri = enable.body.totpURI as unknown;
  const backupCodes = enable.body.backupCodes as unknown;
  if (typeof totpUri !== 'string' || !Array.isArray(backupCodes)) {
    throw new Error('Two-factor enrollment response is malformed');
  }

  await agent
    .post('/api/auth/two-factor/verify-totp')
    .set('x-forwarded-for', ip)
    .send({ code: generateTotpCode(totpUri) })
    .expect(200);

  return { totpUri, backupCodes: backupCodes as string[] };
}

export async function registerUserWithTotp(
  app: INestApplication,
  input: { readonly email: string; readonly name: string; readonly ip: string },
): Promise<{ readonly agent: TestAgent; readonly user: RegisteredUser }> {
  const agent = createAgent(app);
  const user = await registerUser(agent, input);
  const totp = await enableTotp(agent, input.ip);
  return {
    agent,
    user: { ...user, totpUri: totp.totpUri, backupCodes: totp.backupCodes },
  };
}
