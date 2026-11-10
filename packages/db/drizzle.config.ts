import { defineConfig } from 'drizzle-kit';
import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';

loadEnv({ path: resolve(__dirname, '../../.env'), override: false });
loadEnv({ path: resolve(__dirname, '../../.env.test'), override: false });

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema/index.ts',
  out: './drizzle',
  dbCredentials: {
    url:
      process.env.MIGRATION_DATABASE_URL ??
      'postgres://postgres:postgres@127.0.0.1:5433/postgres',
  },
  casing: 'snake_case',
  verbose: true,
  strict: true,
});
