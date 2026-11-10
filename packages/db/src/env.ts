import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';

export type EnvMode = 'development' | 'test';

export function repositoryRoot(): string {
  return resolve(__dirname, '../../..');
}

export function loadRootEnv(mode: EnvMode = 'development'): void {
  const root = repositoryRoot();
  loadEnv({
    path: resolve(root, mode === 'test' ? '.env.test' : '.env'),
    override: false,
    quiet: true,
  });
}

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function databaseNameFromUrl(url: string): string {
  const parsed = new URL(url);
  const name = parsed.pathname.replace(/^\//, '');
  if (!name) {
    throw new Error('Database URL does not include a database name');
  }
  return name;
}

/**
 * Derives the connection URL for a specific database from an administrative URL.
 * Migration and permission scripts must target the application database, never
 * the maintenance database they authenticate against.
 */
export function targetDatabaseUrl(adminDatabaseUrl: string, databaseName: string): string {
  if (!databaseName) {
    throw new Error('Database name is required');
  }
  const target = new URL(adminDatabaseUrl);
  target.pathname = `/${databaseName}`;
  return target.toString();
}
