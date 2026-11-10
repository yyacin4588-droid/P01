import { Client } from 'pg';
import { loadRootEnv, requireEnv, targetDatabaseUrl } from '../env';
import { syncPermissions } from '../seed/permissions';

async function main(): Promise<void> {
  loadRootEnv('development');
  const targetUrl = targetDatabaseUrl(
    requireEnv('MIGRATION_DATABASE_URL'),
    requireEnv('APP_DB_NAME'),
  );
  const client = new Client({ connectionString: targetUrl });
  await client.connect();
  try {
    const count = await syncPermissions(client);
    process.stdout.write(`Synchronized ${count} permissions.\n`);
  } finally {
    await client.end();
  }
}

void main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});
