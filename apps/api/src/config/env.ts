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
  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  STORAGE_LOCAL_ROOT: z.string().min(1).default('.data/storage'),
  STORAGE_PUBLIC_BASE_URL: z.url().optional(),
  STORAGE_URL_SECRET: z.string().min(32).optional(),
  STORAGE_S3_ENDPOINT: z.url().optional(),
  STORAGE_S3_REGION: z.string().min(1).default('us-east-1'),
  STORAGE_S3_BUCKET: z.string().min(1).optional(),
  STORAGE_S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  STORAGE_S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  STORAGE_S3_FORCE_PATH_STYLE: z.enum(['true', 'false']).default('true'),
  CLAMAV_MODE: z.enum(['clamd', 'none']).default('none'),
  CLAMAV_HOST: z.string().min(1).default('127.0.0.1'),
  CLAMAV_PORT: z.coerce.number().int().min(1).max(65_535).default(3310),
  CLAMAV_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(120_000).default(30_000),
});

const schema = environmentSchema.superRefine((value, context) => {
  if (value.STORAGE_DRIVER === 's3') {
    const required = [
      ['STORAGE_S3_ENDPOINT', value.STORAGE_S3_ENDPOINT],
      ['STORAGE_S3_BUCKET', value.STORAGE_S3_BUCKET],
      ['STORAGE_S3_ACCESS_KEY_ID', value.STORAGE_S3_ACCESS_KEY_ID],
      ['STORAGE_S3_SECRET_ACCESS_KEY', value.STORAGE_S3_SECRET_ACCESS_KEY],
    ] as const;
    for (const [key, configured] of required) {
      if (!configured) {
        context.addIssue({
          code: 'custom',
          path: [key],
          message: `${key} is required when STORAGE_DRIVER=s3`,
        });
      }
    }
  }
  if (value.NODE_ENV === 'production') {
    if (value.STORAGE_DRIVER !== 's3') {
      context.addIssue({
        code: 'custom',
        path: ['STORAGE_DRIVER'],
        message: 'Production requires the S3/MinIO storage driver',
      });
    }
    if (value.CLAMAV_MODE !== 'clamd') {
      context.addIssue({
        code: 'custom',
        path: ['CLAMAV_MODE'],
        message: 'Production requires ClamAV scanning',
      });
    }
  }
});

const parsed = schema.safeParse(process.env);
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
  storage: {
    driver: values.STORAGE_DRIVER,
    localRoot: values.STORAGE_LOCAL_ROOT,
    publicBaseUrl: values.STORAGE_PUBLIC_BASE_URL ?? values.API_PUBLIC_URL,
    urlSecret: values.STORAGE_URL_SECRET ?? values.DATA_ENCRYPTION_KEY,
    s3: {
      endpoint: values.STORAGE_S3_ENDPOINT ?? '',
      region: values.STORAGE_S3_REGION,
      bucket: values.STORAGE_S3_BUCKET ?? '',
      accessKeyId: values.STORAGE_S3_ACCESS_KEY_ID ?? '',
      secretAccessKey: values.STORAGE_S3_SECRET_ACCESS_KEY ?? '',
      forcePathStyle: values.STORAGE_S3_FORCE_PATH_STYLE === 'true',
    },
  },
  clamav: {
    mode: values.CLAMAV_MODE,
    host: values.CLAMAV_HOST,
    port: values.CLAMAV_PORT,
    timeoutMs: values.CLAMAV_TIMEOUT_MS,
  },
} as const;
