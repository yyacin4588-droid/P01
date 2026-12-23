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
  REDIS_URL: z.url().optional(),
  RATE_LIMIT_ENABLED: z.enum(['auto', 'always', 'never']).default('auto'),
  RATE_LIMIT_TTL_MS: z.coerce.number().int().min(1_000).max(3_600_000).default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(1_000_000).default(300),
  RATE_LIMIT_BLOCK_MS: z.coerce.number().int().min(0).max(86_400_000).default(60_000),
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
  AI_PROVIDER: z.enum(['extractive', 'openai-compatible']).default('extractive'),
  AI_BASE_URL: z.url().optional(),
  AI_API_KEY: z.string().min(1).optional(),
  AI_CHAT_MODEL: z.string().min(1).default('gpt-4.1-mini'),
  AI_EMBEDDING_PROVIDER: z.enum(['hashing', 'openai']).default('hashing'),
  AI_EMBEDDING_MODEL: z.string().min(1).default('text-embedding-3-small'),
  AI_EMBEDDING_DIMENSIONS: z.coerce.number().int().min(64).max(4_096).default(384),
  AI_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(128).max(8_192).default(1_200),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(120_000).default(30_000),
  AI_INGESTION_MAX_BYTES: z.coerce.number().int().min(1_024).max(52_428_800).default(10_485_760),
  WHATSAPP_API_VERSION: z.string().min(2).max(20).default('v23.0'),
  WHATSAPP_GRAPH_BASE_URL: z.url().default('https://graph.facebook.com'),
  WHATSAPP_VERIFY_TOKEN: z.string().min(8).optional(),
  WHATSAPP_APP_SECRET: z.string().min(16).optional(),
  FFMPEG_PATH: z.string().min(1).optional(),
  MAIL_DRIVER: z.enum(['smtp', 'memory']).default('memory'),
  MAIL_HOST: z.string().min(1).optional(),
  MAIL_PORT: z.coerce.number().int().min(1).max(65_535).default(465),
  MAIL_SECURE: z.enum(['true', 'false']).default('true'),
  MAIL_USER: z.string().min(1).optional(),
  MAIL_PASSWORD: z.string().min(1).optional(),
  MAIL_FROM: z.string().min(3).default('P01 Platform <no-reply@p01.local>'),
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
  if (value.MAIL_DRIVER === 'smtp') {
    const required = [
      ['MAIL_HOST', value.MAIL_HOST],
      ['MAIL_USER', value.MAIL_USER],
      ['MAIL_PASSWORD', value.MAIL_PASSWORD],
    ] as const;
    for (const [key, configured] of required) {
      if (!configured) {
        context.addIssue({
          code: 'custom',
          path: [key],
          message: `${key} is required when MAIL_DRIVER=smtp`,
        });
      }
    }
  }
  if (value.NODE_ENV === 'production') {
    if (value.MAIL_DRIVER !== 'smtp') {
      context.addIssue({
        code: 'custom',
        path: ['MAIL_DRIVER'],
        message: 'Production requires MAIL_DRIVER=smtp for real email delivery',
      });
    }
    if (!value.REDIS_URL) {
      context.addIssue({
        code: 'custom',
        path: ['REDIS_URL'],
        message: 'Production requires a Redis URL for shared rate limiting',
      });
    }
    if (value.RATE_LIMIT_ENABLED === 'never') {
      context.addIssue({
        code: 'custom',
        path: ['RATE_LIMIT_ENABLED'],
        message: 'Rate limiting cannot be disabled in production',
      });
    }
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
    if (value.AI_PROVIDER === 'openai-compatible' && (!value.AI_BASE_URL || !value.AI_API_KEY)) {
      context.addIssue({
        code: 'custom',
        path: ['AI_BASE_URL'],
        message: 'AI_BASE_URL and AI_API_KEY are required for the hosted AI provider',
      });
    }
    if (value.AI_EMBEDDING_PROVIDER === 'openai' && (!value.AI_BASE_URL || !value.AI_API_KEY)) {
      context.addIssue({
        code: 'custom',
        path: ['AI_EMBEDDING_PROVIDER'],
        message: 'AI_BASE_URL and AI_API_KEY are required for OpenAI embeddings',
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
  redisUrl: values.REDIS_URL ?? '',
  rateLimit: {
    enabled:
      values.RATE_LIMIT_ENABLED === 'always' ||
      (values.RATE_LIMIT_ENABLED === 'auto' && values.NODE_ENV !== 'test'),
    ttlMs: values.RATE_LIMIT_TTL_MS,
    max: values.RATE_LIMIT_MAX,
    blockMs: values.RATE_LIMIT_BLOCK_MS,
  },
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
  ai: {
    provider: values.AI_PROVIDER,
    baseUrl: values.AI_BASE_URL ?? '',
    apiKey: values.AI_API_KEY ?? '',
    chatModel: values.AI_CHAT_MODEL,
    embeddingProvider: values.AI_EMBEDDING_PROVIDER,
    embeddingModel: values.AI_EMBEDDING_MODEL,
    embeddingDimensions: values.AI_EMBEDDING_DIMENSIONS,
    maxOutputTokens: values.AI_MAX_OUTPUT_TOKENS,
    requestTimeoutMs: values.AI_REQUEST_TIMEOUT_MS,
    ingestionMaxBytes: values.AI_INGESTION_MAX_BYTES,
  },
  whatsapp: {
    apiVersion: values.WHATSAPP_API_VERSION,
    graphBaseUrl: values.WHATSAPP_GRAPH_BASE_URL.replace(/\/+$/, ''),
    verifyToken: values.WHATSAPP_VERIFY_TOKEN ?? '',
    appSecret: values.WHATSAPP_APP_SECRET ?? '',
  },
  bim: {
    ffmpegPath: values.FFMPEG_PATH ?? 'ffmpeg',
  },
  mail: {
    driver: values.MAIL_DRIVER === 'smtp' ? ('smtp' as const) : ('memory' as const),
    host: values.MAIL_HOST ?? '',
    port: values.MAIL_PORT,
    secure: values.MAIL_SECURE === 'true',
    user: values.MAIL_USER ?? '',
    password: values.MAIL_PASSWORD ?? '',
    from: values.MAIL_FROM,
  },
} as const;
