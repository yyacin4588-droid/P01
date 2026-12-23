import {
  authAccounts,
  authRateLimits,
  authSessions,
  authTwoFactors,
  authVerifications,
  users,
  type Database,
} from '@p01/db';
import { newId } from '@p01/shared';
import { normalizeMailLocale } from '../mail/mail-templates.js';
import type { MailerService } from '../mail/mailer.service.js';
import { hashPassword, verifyPassword } from './password.js';

export interface AuthFactoryConfig {
  readonly baseUrl: string;
  readonly secret: string;
  readonly totpIssuer: string;
  readonly trustedOrigins: readonly string[];
  readonly isProduction: boolean;
  readonly mailer: MailerService;
}

const authSchema = {
  user: users,
  session: authSessions,
  account: authAccounts,
  verification: authVerifications,
  twoFactor: authTwoFactors,
  rateLimit: authRateLimits,
};

export async function createAuth(db: Database, config: AuthFactoryConfig) {
  const [{ betterAuth }, { drizzleAdapter }, { twoFactor }, { bearer }] = await Promise.all([
    import('better-auth'),
    import('better-auth/adapters/drizzle'),
    import('better-auth/plugins/two-factor'),
    import('better-auth/plugins/bearer'),
  ]);

  return betterAuth({
    appName: 'P01 Platform',
    baseURL: config.baseUrl,
    basePath: '/api/auth',
    secret: config.secret,
    database: drizzleAdapter(db.auth, {
      provider: 'pg',
      schema: authSchema,
    }),
    trustedOrigins: [...new Set(config.trustedOrigins)],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      password: {
        hash: hashPassword,
        verify: ({ hash, password }) => verifyPassword(hash, password),
      },
      sendResetPassword: async ({ user, url }) => {
        await config.mailer.sendPasswordResetEmail({
          to: user.email,
          name: user.name,
          url,
          locale: normalizeMailLocale((user as { locale?: string | null }).locale),
        });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      expiresIn: 60 * 60 * 24,
      sendVerificationEmail: async ({ user, url }) => {
        await config.mailer.sendVerificationEmail({
          to: user.email,
          name: user.name,
          url,
          locale: normalizeMailLocale((user as { locale?: string | null }).locale),
        });
      },
    },
    user: {
      additionalFields: {
        phoneNumber: { type: 'string', required: false },
        phoneNumberVerified: { type: 'boolean', required: false, defaultValue: false },
        locale: { type: 'string', required: false, defaultValue: 'ar' },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      cookieCache: {
        enabled: true,
        maxAge: 5 * 60,
      },
    },
    advanced: {
      // Explicitly keep Origin/CSRF validation active even when NODE_ENV=test;
      // Better Auth otherwise skips it silently during tests.
      disableOriginCheck: false,
      database: {
        generateId: () => newId(),
      },
      ipAddress: {
        ipAddressHeaders: ['x-forwarded-for'],
      },
      defaultCookieAttributes: {
        httpOnly: true,
        secure: config.isProduction,
        sameSite: 'lax',
        path: '/',
      },
    },
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 100,
      customRules: {
        '/sign-in/email': { window: 60, max: 5 },
        '/sign-up/email': { window: 300, max: 5 },
        '/send-verification-email': { window: 300, max: 3 },
        '/request-password-reset': { window: 300, max: 3 },
        '/reset-password': { window: 300, max: 5 },
        '/two-factor/enable': { window: 60, max: 5 },
        '/two-factor/verify-totp': { window: 60, max: 5 },
        '/two-factor/verify-backup-code': { window: 60, max: 5 },
      },
    },
    plugins: [
      twoFactor({
        issuer: config.totpIssuer,
        totpOptions: {
          digits: 6,
          period: 30,
        },
        accountLockout: {
          enabled: true,
          maxFailedAttempts: 10,
          durationSeconds: 900,
        },
      }),
      // Mobile clients store the signed opaque session token returned in
      // `set-auth-token` and send it as `Authorization: Bearer`.
      bearer(),
    ],
  });
}
