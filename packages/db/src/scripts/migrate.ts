import { loadRootEnv, requireEnv, targetDatabaseUrl } from '../env';
import { runMigrations } from './migrate-helper';

async function main(): Promise<void> {
  loadRootEnv('development');
  const targetUrl = targetDatabaseUrl(
    requireEnv('MIGRATION_DATABASE_URL'),
    requireEnv('APP_DB_NAME'),
  );
  await runMigrations(targetUrl);
  process.stdout.write(`Database migrations applied to ${requireEnv('APP_DB_NAME')}.\n`);
}

void main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});
