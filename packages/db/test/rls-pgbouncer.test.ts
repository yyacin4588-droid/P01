import { newId } from '@p01/shared';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { users } from '../src/schema';
import { createTenant, type TenantRecord } from '../src/services/tenants';

/**
 * This suite only runs when PGBOUNCER_DATABASE_URL is provided. It proves that
 * tenant context survives transaction pooling without leaking between requests.
 * CI starts PgBouncer in transaction mode and sets the variable; local runs skip it.
 */
const pgbouncerUrl = process.env.PGBOUNCER_DATABASE_URL;
const authDatabaseUrl = process.env.AUTH_DATABASE_URL;

if (!authDatabaseUrl) {
  throw new Error('AUTH_DATABASE_URL must be configured for tests');
}

const runId = newId().replace(/-/g, '').slice(0, 12);

const pooled = pgbouncerUrl
  ? new Database({
      appDatabaseUrl: pgbouncerUrl,
      authDatabaseUrl,
      maxConnections: 4,
    })
  : null;

let userA: string;
let userB: string;
let tenantA: TenantRecord;
let tenantB: TenantRecord;

async function createUser(label: string): Promise<string> {
  if (!pooled) {
    throw new Error('PgBouncer database is not configured');
  }
  const [created] = await pooled.auth
    .insert(users)
    .values({
      name: `PgBouncer ${label}`,
      email: `pgbouncer-${label}-${runId}@p01.test`,
      emailVerified: true,
    })
    .returning({ id: users.id });
  if (!created) {
    throw new Error(`Failed to create test user ${label}`);
  }
  return created.id;
}

describe.skipIf(!pooled)('tenant isolation through PgBouncer transaction pooling', () => {
  beforeAll(async () => {
    if (!pooled) {
      return;
    }
    userA = await createUser('a');
    userB = await createUser('b');

    tenantA = await createTenant(pooled, {
      userId: userA,
      name: `Alpha Pool ${runId}`,
      slug: `alpha-pool-${runId}`,
      defaultLocale: 'ar',
      currency: 'MAD',
      timezone: 'Africa/Casablanca',
    });
    tenantB = await createTenant(pooled, {
      userId: userB,
      name: `Beta Pool ${runId}`,
      slug: `beta-pool-${runId}`,
      defaultLocale: 'fr',
      currency: 'EUR',
      timezone: 'Europe/Paris',
    });
  });

  afterAll(async () => {
    await pooled?.close();
  });

  it('fails closed when no tenant context is set', async () => {
    if (!pooled) {
      return;
    }
    const tenants = await pooled.app.execute(sql`select id from tenants`);
    expect(tenants.rows).toHaveLength(0);
  });

  it('only exposes the active tenant through the pool', async () => {
    if (!pooled) {
      return;
    }
    const visible = await pooled.withTenant(tenantA.id, userA, async (tx) => {
      const result = await tx.execute(sql`select id from tenants`);
      return result.rows as { id: string }[];
    });
    expect(visible).toHaveLength(1);
    expect(visible[0]?.id).toBe(tenantA.id);

    const crossTenant = await pooled.withTenant(tenantA.id, userA, async (tx) => {
      const result = await tx.execute(
        sql`select id from memberships where tenant_id = ${tenantB.id}`,
      );
      return result.rows;
    });
    expect(crossTenant).toHaveLength(0);
  });

  it('keeps concurrent tenant contexts separate', async () => {
    if (!pooled) {
      return;
    }
    const readTenant = (tenant: TenantRecord, user: string, delayMs: number) =>
      pooled.withTenant(tenant.id, user, async (tx) => {
        // Hold the transaction long enough for the other request to interleave
        // on the same pooled server connection.
        await tx.execute(sql`select pg_sleep(${delayMs / 1000})`);
        const result = await tx.execute(sql`select id from tenants`);
        return (result.rows as { id: string }[]).map((row) => row.id);
      });

    const [idsA, idsB] = await Promise.all([
      readTenant(tenantA, userA, 250),
      readTenant(tenantB, userB, 50),
    ]);

    expect(idsA).toEqual([tenantA.id]);
    expect(idsB).toEqual([tenantB.id]);
  });

  it('rejects cross-tenant writes through the pool', async () => {
    if (!pooled) {
      return;
    }
    let failure: unknown;
    try {
      await pooled.withTenant(tenantA.id, userA, async (tx) => {
        await tx.execute(sql`
          insert into departments (tenant_id, code, name, created_by, updated_by)
          values (${tenantB.id}, 'pool_cross_tenant', 'Pool cross tenant', ${userA}, ${userA})
        `);
      });
    } catch (error) {
      failure = error;
    }

    expect(failure).toBeInstanceOf(Error);
    const cause = (failure as { cause?: { code?: string; message?: string } }).cause;
    expect(cause?.code).toBe('42501');
    expect(cause?.message ?? '').toMatch(/row-level security|violates/i);
  });
});
