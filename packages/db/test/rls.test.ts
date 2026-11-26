import { newId } from '@p01/shared';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { users } from '../src/schema';
import { listAuditEntries, verifyAuditChain } from '../src/services/audit';
import { listMembershipsForUser } from '../src/services/context';
import { createTenant, type TenantRecord } from '../src/services/tenants';

const appDatabaseUrl = process.env.DATABASE_URL;
const authDatabaseUrl = process.env.AUTH_DATABASE_URL;
if (!appDatabaseUrl || !authDatabaseUrl) {
  throw new Error('DATABASE_URL and AUTH_DATABASE_URL must be configured for tests');
}

const db = new Database({ appDatabaseUrl, authDatabaseUrl, maxConnections: 4 });

const runId = newId().replace(/-/g, '').slice(0, 12);

async function createUser(label: string): Promise<string> {
  const [created] = await db.auth
    .insert(users)
    .values({
      name: `RLS ${label}`,
      email: `rls-${label}-${runId}@p01.test`,
      emailVerified: true,
    })
    .returning({ id: users.id });
  if (!created) {
    throw new Error(`Failed to create test user ${label}`);
  }
  return created.id;
}

let userA: string;
let userB: string;
let tenantA: TenantRecord;
let tenantB: TenantRecord;

beforeAll(async () => {
  userA = await createUser('a');
  userB = await createUser('b');

  tenantA = await createTenant(db, {
    userId: userA,
    name: `Alpha RLS ${runId}`,
    slug: `alpha-rls-${runId}`,
    defaultLocale: 'ar',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });

  tenantB = await createTenant(db, {
    userId: userB,
    name: `Beta RLS ${runId}`,
    slug: `beta-rls-${runId}`,
    defaultLocale: 'fr',
    currency: 'EUR',
    timezone: 'Europe/Paris',
  });
});

afterAll(async () => {
  await db.close();
});

describe('tenant creation', () => {
  it('provisions the owner membership, departments, roles and audit entry', async () => {
    const memberships = await listMembershipsForUser(db, userA);
    const membership = memberships.find((item) => item.tenantId === tenantA.id);

    expect(membership).toBeDefined();
    expect(membership?.roles).toContain('owner');
    expect(membership?.permissions).toContain('tenant:update');
    expect(membership?.permissions).toContain('admin:manage');

    const departments = await db.withTenant(tenantA.id, userA, async (tx) => {
      const result = await tx.execute(sql`select count(*)::int as count from departments`);
      return (result.rows[0] as { count: number }).count;
    });
    expect(departments).toBe(20);

    const roles = await db.withTenant(tenantA.id, userA, async (tx) => {
      const result = await tx.execute(sql`select count(*)::int as count from roles`);
      return (result.rows[0] as { count: number }).count;
    });
    expect(roles).toBeGreaterThanOrEqual(12);

    const audit = await listAuditEntries(db, tenantA.id, userA, { page: 1, pageSize: 10 });
    expect(audit.items.some((entry) => entry.action === 'tenant.created')).toBe(true);

    const chain = await verifyAuditChain(db, tenantA.id, userA);
    expect(chain).toEqual({ valid: true, brokenEntryId: null });
  });
});

describe('row-level security', () => {
  it('only exposes rows of the current tenant', async () => {
    const visibleTenants = await db.withTenant(tenantA.id, userA, async (tx) => {
      const result = await tx.execute(sql`select id from tenants`);
      return result.rows as { id: string }[];
    });
    expect(visibleTenants).toHaveLength(1);
    expect(visibleTenants[0]?.id).toBe(tenantA.id);

    const crossTenantMemberships = await db.withTenant(tenantA.id, userA, async (tx) => {
      const result = await tx.execute(
        sql`select id from memberships where tenant_id = ${tenantB.id}`,
      );
      return result.rows;
    });
    expect(crossTenantMemberships).toHaveLength(0);
  });

  it('fails closed when no tenant context is set', async () => {
    const tenants = await db.app.execute(sql`select id from tenants`);
    expect(tenants.rows).toHaveLength(0);

    const memberships = await db.app.execute(sql`select id from memberships`);
    expect(memberships.rows).toHaveLength(0);
  });

  it('rejects writes that target another tenant', async () => {
    let failure: unknown;
    try {
      await db.withTenant(tenantA.id, userA, async (tx) => {
        await tx.execute(sql`
          insert into departments (tenant_id, code, name, created_by, updated_by)
          values (${tenantB.id}, 'cross_tenant', 'Cross tenant', ${userA}, ${userA})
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

  it('only exposes users that share a tenant or the current user', async () => {
    const visibleUsers = await db.withTenant(tenantA.id, userA, async (tx) => {
      return tx.select({ id: users.id }).from(users);
    });
    const ids = visibleUsers.map((row) => row.id);
    expect(ids).toContain(userA);
    expect(ids).not.toContain(userB);
  });

  it('prevents app_user from mutating the audit log directly', async () => {
    await expect(db.appPool.query('delete from audit_log')).rejects.toThrow(
      /permission denied|append-only/i,
    );
    await expect(db.appPool.query("update audit_log set action = 'tampered'")).rejects.toThrow(
      /permission denied|append-only/i,
    );
  });
});

describe('schema invariants', () => {
  it('enables and forces RLS on every public table', async () => {
    const result = await db.appPool.query<{
      table_name: string;
      row_security: boolean;
      force_rls: boolean;
    }>(`
      select c.relname as table_name,
             c.relrowsecurity as row_security,
             c.relforcerowsecurity as force_rls
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relkind = 'r'
      order by c.relname
    `);

    expect(result.rows.length).toBeGreaterThanOrEqual(9);
    for (const row of result.rows) {
      expect(row.row_security, `${row.table_name} must enable RLS`).toBe(true);
      expect(row.force_rls, `${row.table_name} must force RLS`).toBe(true);
    }
  });

  it('refreshes updated_at on every table through a trigger', async () => {
    const result = await db.appPool.query<{ table_name: string }>(`
      select c.relname as table_name
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relkind = 'r'
        and exists (
          select 1
          from information_schema.columns col
          where col.table_schema = 'public'
            and col.table_name = c.relname
            and col.column_name = 'updated_at'
        )
        and not exists (
          select 1
          from pg_trigger t
          where t.tgrelid = c.oid
            and t.tgname = 'set_updated_at'
            and not t.tgisinternal
        )
      order by c.relname
    `);

    expect(result.rows).toEqual([]);
  });

  it('starts every tenant_id index with tenant_id', async () => {
    const result = await db.appPool.query<{ table_name: string }>(`
      select c.relname as table_name
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public'
        and c.relkind = 'r'
        and exists (
          select 1
          from information_schema.columns col
          where col.table_schema = 'public'
            and col.table_name = c.relname
            and col.column_name = 'tenant_id'
        )
        and not exists (
          select 1
          from pg_index i
          join pg_attribute a
            on a.attrelid = i.indrelid
           and a.attnum = i.indkey[0]
          where i.indrelid = c.oid
            and a.attname = 'tenant_id'
        )
      order by c.relname
    `);

    expect(result.rows).toEqual([]);
  });

  it('keeps audit entries hash-chained per tenant', async () => {
    const entries = await db.withTenant(tenantA.id, userA, async (tx) => {
      return tx.execute(sql`
        select prev_hash, hash
        from audit_log
        where tenant_id = ${tenantA.id}
        order by created_at asc, id asc
      `);
    });

    let previous = '';
    for (const entry of entries.rows as { prev_hash: string; hash: string }[]) {
      expect(entry.prev_hash).toBe(previous);
      previous = entry.hash;
    }
    expect(previous).toMatch(/^[0-9a-f]{64}$/);
  });
});
