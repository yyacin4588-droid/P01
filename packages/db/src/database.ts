import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

export type AppDatabase = NodePgDatabase<typeof schema>;
export type AppTransaction = Parameters<Parameters<AppDatabase['transaction']>[0]>[0];
export type DatabaseExecutor = AppDatabase | AppTransaction;

export interface DatabaseOptions {
  readonly appDatabaseUrl: string;
  readonly authDatabaseUrl: string;
  readonly maxConnections?: number;
  readonly statementTimeoutMs?: number;
  readonly onPoolError?: (error: Error) => void;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertUuid(value: string, label: string): void {
  if (!UUID_PATTERN.test(value)) {
    throw new Error(`${label} must be a valid UUID`);
  }
}

export class Database {
  readonly appPool: Pool;
  readonly authPool: Pool;
  readonly app: AppDatabase;
  readonly auth: AppDatabase;

  constructor(options: DatabaseOptions) {
    const statementTimeout = options.statementTimeoutMs ?? 15_000;
    this.appPool = new Pool({
      connectionString: options.appDatabaseUrl,
      max: options.maxConnections ?? 10,
      application_name: 'p01-api',
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      statement_timeout: statementTimeout,
    });
    this.authPool = new Pool({
      connectionString: options.authDatabaseUrl,
      max: Math.min(options.maxConnections ?? 10, 5),
      application_name: 'p01-auth',
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      statement_timeout: statementTimeout,
    });

    const onPoolError = options.onPoolError ?? (() => undefined);
    this.appPool.on('error', onPoolError);
    this.authPool.on('error', onPoolError);

    this.app = drizzle(this.appPool, { schema, casing: 'snake_case' });
    this.auth = drizzle(this.authPool, { schema, casing: 'snake_case' });
  }

  async withUser<T>(userId: string, fn: (tx: AppTransaction) => Promise<T>): Promise<T> {
    assertUuid(userId, 'userId');
    return this.app.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
      return fn(tx);
    });
  }

  async withTenant<T>(
    tenantId: string,
    userId: string,
    fn: (tx: AppTransaction) => Promise<T>,
  ): Promise<T> {
    assertUuid(tenantId, 'tenantId');
    assertUuid(userId, 'userId');
    return this.app.transaction(async (tx) => {
      await tx.execute(
        sql`select set_config('app.user_id', ${userId}, true), set_config('app.tenant_id', ${tenantId}, true)`,
      );
      return fn(tx);
    });
  }

  /**
   * Tenant-scoped transaction without an authenticated user. Only for trusted
   * server flows that have already verified the tenant out of band (for
   * example a signed WhatsApp webhook). RLS policies that depend on
   * app.current_user_id() still fail closed.
   */
  async withTenantScope<T>(
    tenantId: string,
    fn: (tx: AppTransaction) => Promise<T>,
  ): Promise<T> {
    assertUuid(tenantId, 'tenantId');
    return this.app.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`);
      return fn(tx);
    });
  }

  async healthCheck(): Promise<boolean> {
    const result = await this.appPool.query<{ ok: number }>('select 1 as ok');
    return result.rows[0]?.ok === 1;
  }

  async close(): Promise<void> {
    await Promise.all([this.appPool.end(), this.authPool.end()]);
  }
}

export { schema };
