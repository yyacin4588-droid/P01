import { Client } from 'pg';
import { loadRootEnv, requireEnv } from '../env';

const APP_ROLE = 'app_user';
const AUTH_ROLE = 'app_auth';
const DATABASE_NAME_PATTERN = /^[a-z][a-z0-9_]{2,40}$/;

interface BootstrapOptions {
  readonly adminDatabaseUrl: string;
  readonly databaseName: string;
  readonly appPassword: string;
  readonly authPassword: string;
}

async function quoteLiteral(client: Client, value: string): Promise<string> {
  const result = await client.query<{ literal: string }>('select quote_literal($1) as literal', [
    value,
  ]);
  const literal = result.rows[0]?.literal;
  if (!literal) {
    throw new Error('Failed to quote database password');
  }
  return literal;
}

async function ensureRole(
  client: Client,
  role: string,
  password: string,
): Promise<void> {
  const exists = await client.query('select 1 from pg_roles where rolname = $1', [role]);
  if (exists.rowCount === 0) {
    await client.query(`create role ${role} login`);
  }
  const passwordLiteral = await quoteLiteral(client, password);
  await client.query(
    `alter role ${role} with login password ${passwordLiteral} ` +
      'nosuperuser nobypassrls nocreatedb nocreaterole noreplication',
  );
}

async function ensureDatabase(client: Client, databaseName: string): Promise<void> {
  const exists = await client.query('select 1 from pg_database where datname = $1', [
    databaseName,
  ]);
  if (exists.rowCount === 0) {
    await client.query(`create database "${databaseName}" owner postgres`);
  }
  await client.query(`revoke all on database "${databaseName}" from public`);
  await client.query(
    `grant connect on database "${databaseName}" to ${APP_ROLE}, ${AUTH_ROLE}`,
  );
  await client.query(`alter database "${databaseName}" set timezone to 'UTC'`);
}

async function configureTargetDatabase(
  adminDatabaseUrl: string,
  databaseName: string,
): Promise<void> {
  const targetUrl = new URL(adminDatabaseUrl);
  targetUrl.pathname = `/${databaseName}`;
  const client = new Client({ connectionString: targetUrl.toString() });
  await client.connect();
  try {
    await client.query('revoke create on schema public from public');
    await client.query(`grant usage on schema public to ${APP_ROLE}, ${AUTH_ROLE}`);
  } finally {
    await client.end();
  }
}

export async function bootstrapDatabase(options: BootstrapOptions): Promise<void> {
  if (!DATABASE_NAME_PATTERN.test(options.databaseName)) {
    throw new Error(`Invalid database name: ${options.databaseName}`);
  }

  const admin = new Client({ connectionString: options.adminDatabaseUrl });
  await admin.connect();
  try {
    await ensureRole(admin, APP_ROLE, options.appPassword);
    await ensureRole(admin, AUTH_ROLE, options.authPassword);
    await ensureDatabase(admin, options.databaseName);
  } finally {
    await admin.end();
  }

  await configureTargetDatabase(options.adminDatabaseUrl, options.databaseName);
}

async function main(): Promise<void> {
  loadRootEnv('development');
  await bootstrapDatabase({
    adminDatabaseUrl: requireEnv('MIGRATION_DATABASE_URL'),
    databaseName: requireEnv('APP_DB_NAME'),
    appPassword: requireEnv('APP_DB_PASSWORD'),
    authPassword: requireEnv('AUTH_DB_PASSWORD'),
  });
  process.stdout.write(
    `Database bootstrap complete for ${process.env.APP_DB_NAME}. ` +
      'Roles app_user and app_auth are configured without superuser or bypassrls.\n',
  );
}

if (require.main === module) {
  void main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
    process.exitCode = 1;
  });
}
