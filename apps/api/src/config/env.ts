import { config as loadEnv } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const currentDirectory = dirname(fileURLToPath(import.meta.url));

loadEnv({
  path: resolve(currentDirectory, '../../../..', '.env'),
  override: false,
  quiet: true,
});

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  API_PUBLIC_URL: z.url(),
  WEB_ORIGIN: z.url(),
  CORS_ORIGINS: z.string().default(''),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  BETTER_AUTH_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  TOTP_ISSUER: z.string().min(1).max(80),
  DATA_ENCRYPTION_KEY: z.string().min(1),
  DATABASE_URL: z.string().min(1),
  AUTH_DATABASE_URL: z.string().min(1),
  SEED_DEV_DATA: z.enum(['true', 'false']).default('false'),
});

const parsed = environmentSchema.safeParse(process.env);
if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('; ');
  throw new Error(`Invalid environment configuration: ${details}`);
}

const values = parsed.data;

export const env = {
  nodeEnv: values.NODE_ENV,
  isProduction: values.NODE_ENV === 'production',
  isTest: values.NODE_ENV === 'test',
  port: values.PORT,
  apiPublicUrl: values.API_PUBLIC_URL,
  webOrigin: values.WEB_ORIGIN,
  corsOrigins: values.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0),
  logLevel: values.LOG_LEVEL,
  betterAuthUrl: values.BETTER_AUTH_URL,
  betterAuthSecret: values.BETTER_AUTH_SECRET,
  totpIssuer: values.TOTP_ISSUER,
  databaseUrl: values.DATABASE_URL,
  authDatabaseUrl: values.AUTH_DATABASE_URL,
} as const;
