import { sql } from 'drizzle-orm';
import { DomainError, newId } from '@p01/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { users } from '../src/schema';
import { findMembership, getMembershipContext } from '../src/services/context';
import { createNotification, listNotificationsSince } from '../src/services/notifications';
import { createTenant, getTenant, listTenantsForUser, updateTenant } from '../src/services/tenants';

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
      name: `Db context ${label}`,
      email: `db-context-${label}-${runId}@p01.test`,
      emailVerified: true,
    })
    .returning({ id: users.id });
  if (!created) {
    throw new Error(`Failed to create test user ${label}`);
  }
  return created.id;
}

let ownerA: string;
let outsider: string;
let tenantAId: string;

beforeAll(async () => {
  ownerA = await createUser('owner-a');
  outsider = await createUser('outsider');
  const tenant = await createTenant(db, {
    userId: ownerA,
    name: `Db Context Alpha ${runId}`,
    slug: `db-context-alpha-${runId}`,
    defaultLocale: 'fr',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });
  tenantAId = tenant.id;
});

afterAll(async () => {
  await db.close();
});

describe('Database options and uuid guards', () => {
  it('honours explicit pool sizing, statement timeout and error handler', async () => {
    const errors: unknown[] = [];
    const custom = new Database({
      appDatabaseUrl,
      authDatabaseUrl,
      maxConnections: 3,
      statementTimeoutMs: 1234,
      onPoolError: (error) => {
        errors.push(error);
      },
    });
    try {
      expect(custom.appPool.options.max).toBe(3);
      expect(custom.authPool.options.max).toBeLessThanOrEqual(3);
      expect(await custom.healthCheck()).toBe(true);
    } finally {
      await custom.close();
    }
    expect(errors).toEqual([]);
  });

  it('rejects malformed ids before opening a transaction', async () => {
    await expect(db.withUser('not-a-uuid', async () => 1)).rejects.toThrow(
      'userId must be a valid UUID',
    );
    await expect(db.withTenant('nope', ownerA, async () => 1)).rejects.toThrow(
      'tenantId must be a valid UUID',
    );
    await expect(db.withTenant(tenantAId, 'nope', async () => 1)).rejects.toThrow(
      'userId must be a valid UUID',
    );
    await expect(db.withTenantScope('nope', async () => 1)).rejects.toThrow(
      'tenantId must be a valid UUID',
    );
  });

  it('sets local user and tenant config inside the transaction', async () => {
    const seen = await db.withUser(ownerA, async (tx) => {
      const result = await tx.execute(sql`select current_setting('app.user_id', true) as user_id`);
      return result.rows[0] as { user_id: string };
    });
    expect(seen.user_id).toBe(ownerA);

    const scopedTenant = await db.withTenantScope(tenantAId, async (tx) => {
      const result = await tx.execute(
        sql`select current_setting('app.tenant_id', true) as tenant_id`,
      );
      return (result.rows[0] as { tenant_id: string }).tenant_id;
    });
    expect(scopedTenant).toBe(tenantAId);

    expect(await db.healthCheck()).toBe(true);
  });
});

describe('membership context branches', () => {
  it('finds the owner membership and returns null for outsiders', async () => {
    const found = await findMembership(db, tenantAId, ownerA);
    expect(found?.id).toBeTruthy();
    expect(await findMembership(db, tenantAId, outsider)).toBeNull();
    expect(await findMembership(db, newId(), ownerA)).toBeNull();
  });

  it('resolves the owner context and rejects non-members', async () => {
    const context = await getMembershipContext(db, tenantAId, ownerA);
    expect(context.tenantId).toBe(tenantAId);
    expect(context.userId).toBe(ownerA);

    let failure: unknown;
    try {
      await getMembershipContext(db, tenantAId, outsider);
    } catch (error) {
      failure = error;
    }
    expect(failure).toBeInstanceOf(DomainError);
    expect((failure as DomainError).code).toBe('MEMBERSHIP_NOT_FOUND');
    expect((failure as DomainError).statusCode).toBe(403);
  });
});

describe('tenant read/update branches', () => {
  it('loads and updates every tenant profile field', async () => {
    const loaded = await getTenant(db, tenantAId, ownerA);
    expect(loaded.id).toBe(tenantAId);

    const updated = await updateTenant(db, tenantAId, ownerA, {
      name: `Db Context Renamed ${runId}`,
      legalName: 'SARL Contexte',
      registrationNumber: 'RC-2026-1',
      taxId: 'TAX-1',
      defaultLocale: 'ar',
      currency: 'EUR',
      timezone: 'Europe/Paris',
      settings: { featureFlags: { beta: true } },
    });
    expect(updated.name).toContain('Renamed');
    expect(updated.legalName).toBe('SARL Contexte');
    expect(updated.registrationNumber).toBe('RC-2026-1');
    expect(updated.taxId).toBe('TAX-1');
    expect(updated.defaultLocale).toBe('ar');
    expect(updated.currency).toBe('EUR');
    expect(updated.timezone).toBe('Europe/Paris');
  });

  it('rejects unknown tenants on read and update', async () => {
    const check = async (action: Promise<unknown>): Promise<void> => {
      let failure: unknown;
      try {
        await action;
      } catch (error) {
        failure = error;
      }
      expect(failure).toBeInstanceOf(DomainError);
      expect((failure as DomainError).code).toBe('TENANT_NOT_FOUND');
    };
    await check(getTenant(db, newId(), ownerA));
    await check(updateTenant(db, newId(), ownerA, { name: 'Ghost' }));
  });

  it('lists tenants for a user through their memberships', async () => {
    const tenants = await listTenantsForUser(db, ownerA);
    expect(tenants.some((tenant) => tenant.tenantId === tenantAId)).toBe(true);
    expect(await listTenantsForUser(db, outsider)).toEqual([]);
  });
});

describe('notifications since cursor', () => {
  it('returns notifications at or after the watermark, limited', async () => {
    await db.withTenant(tenantAId, ownerA, async (tx) => {
      await createNotification(tx, {
        tenantId: tenantAId,
        userId: ownerA,
        type: 'mention',
        title: `Hello ${runId}`,
        body: 'Watermark probe',
      });
      await createNotification(tx, {
        tenantId: tenantAId,
        userId: ownerA,
        type: 'system',
        title: `Second ${runId}`,
        severity: 'warning',
      });
    });

    const sincePast = await listNotificationsSince(db, tenantAId, ownerA, new Date(0));
    expect(sincePast.some((n) => n.title === `Hello ${runId}`)).toBe(true);
    expect(sincePast.some((n) => n.title === `Second ${runId}`)).toBe(true);

    const limited = await listNotificationsSince(db, tenantAId, ownerA, new Date(0), 1);
    expect(limited).toHaveLength(1);

    const sinceFuture = await listNotificationsSince(
      db,
      tenantAId,
      ownerA,
      new Date(Date.now() + 86_400_000),
    );
    expect(sinceFuture).toEqual([]);
  });
});
