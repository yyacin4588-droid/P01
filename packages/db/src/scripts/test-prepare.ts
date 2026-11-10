import { Client } from 'pg';
import { loadRootEnv, requireEnv, targetDatabaseUrl } from '../env';
import { syncPermissions } from '../seed/permissions';
import { bootstrapDatabase } from './bootstrap';
import { runMigrations } from './migrate-helper';

async function main(): Promise<void> {
  loadRootEnv('test');
  const adminDatabaseUrl = requireEnv('MIGRATION_DATABASE_URL');
  const databaseName = requireEnv('APP_DB_NAME');

  await bootstrapDatabase({
    adminDatabaseUrl,
    databaseName,
    appPassword: requireEnv('APP_DB_PASSWORD'),
    authPassword: requireEnv('AUTH_DB_PASSWORD'),
  });

  const targetUrl = targetDatabaseUrl(adminDatabaseUrl, databaseName);
  const client = new Client({ connectionString: targetUrl });
  await client.connect();
  try {
    await client.query('drop schema if exists public cascade');
    await client.query('drop schema if exists auth cascade');
    await client.query('drop schema if exists app cascade');
    await client.query('drop schema if exists drizzle cascade');
    await client.query('create schema public');
    await client.query('revoke create on schema public from public');
    await client.query('grant usage on schema public to app_user, app_auth');
  } finally {
    await client.end();
  }

  await runMigrations(targetUrl);

  const permissionClient = new Client({ connectionString: targetUrl });
  await permissionClient.connect();
  try {
    const count = await syncPermissions(permissionClient);
    process.stdout.write(`Test database prepared. Synchronized ${count} permissions.\n`);
  } finally {
    await permissionClient.end();
  }
}

void main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});
