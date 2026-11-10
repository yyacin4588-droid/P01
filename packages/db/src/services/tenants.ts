import {
  ALL_PERMISSION_KEYS,
  DEFAULT_DEPARTMENTS,
  DEFAULT_ROLES,
  DomainError,
  TENANT_SLUG_PATTERN,
  generateTenantSlug,
  newId,
  type Locale,
} from '@p01/shared';
import { and, eq, isNull } from 'drizzle-orm';
import { sql } from 'drizzle-orm';
import type { Database } from '../database';
import {
  departments,
  membershipRoles,
  permissions,
  rolePermissions,
  roles,
  tenants,
} from '../schema';
import { appendAudit } from './audit';
import { listMembershipsForUser, type MembershipSummary } from './context';

export interface CreateTenantInput {
  readonly userId: string;
  readonly name: string;
  readonly slug?: string;
  readonly defaultLocale: Locale;
  readonly currency: string;
  readonly timezone: string;
}

export interface UpdateTenantInput {
  readonly name?: string;
  readonly legalName?: string | null;
  readonly registrationNumber?: string | null;
  readonly taxId?: string | null;
  readonly defaultLocale?: Locale;
  readonly currency?: string;
  readonly timezone?: string;
  readonly settings?: Record<string, unknown>;
}

export interface TenantRecord {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly legalName: string | null;
  readonly registrationNumber: string | null;
  readonly taxId: string | null;
  readonly currency: string;
  readonly defaultLocale: string;
  readonly timezone: string;
  readonly status: string;
  readonly settings: Record<string, unknown>;
  readonly createdAt: string;
  readonly updatedAt: string;
}

type TenantRow = typeof tenants.$inferSelect;

function mapTenant(row: TenantRow): TenantRecord {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    legalName: row.legalName,
    registrationNumber: row.registrationNumber,
    taxId: row.taxId,
    currency: row.currency,
    defaultLocale: row.defaultLocale,
    timezone: row.timezone,
    status: row.status,
    settings: row.settings,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function isUniqueViolation(error: unknown, constraint: string): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 5; depth += 1) {
    if (typeof current !== 'object' || current === null) {
      return false;
    }
    const candidate = current as { code?: string; constraint?: string; cause?: unknown };
    if (candidate.code === '23505' && candidate.constraint === constraint) {
      return true;
    }
    current = candidate.cause;
  }
  return false;
}

export async function createTenant(
  db: Database,
  input: CreateTenantInput,
): Promise<TenantRecord> {
  const slug = input.slug ?? generateTenantSlug(input.name, newId());
  if (!TENANT_SLUG_PATTERN.test(slug)) {
    throw new DomainError('VALIDATION_FAILED', 'Invalid tenant slug', 400);
  }

  try {
    return await db.withUser(input.userId, async (tx) => {
      const created = await tx.execute(sql`
        select tenant_id, membership_id
        from app.create_tenant(
          ${input.userId}::uuid,
          ${input.name},
          ${slug},
          ${input.defaultLocale},
          ${input.currency},
          ${input.timezone}
        )
      `);
      const createdRow = created.rows[0] as
        | { tenant_id: string; membership_id: string }
        | undefined;
      if (!createdRow) {
        throw new Error('Tenant creation function returned no row');
      }
      const { tenant_id: tenantId, membership_id: membershipId } = createdRow;

      await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`);

      await tx.insert(departments).values(
        DEFAULT_DEPARTMENTS.map((department) => ({
          tenantId,
          code: department.code,
          name: department.name,
          sortOrder: department.sortOrder,
          createdBy: input.userId,
          updatedBy: input.userId,
        })),
      );

      const permissionRows = await tx
        .select({ id: permissions.id, key: permissions.key })
        .from(permissions);
      const permissionIds = new Map(permissionRows.map((row) => [row.key, row.id]));
      const missingPermissions = ALL_PERMISSION_KEYS.filter((key) => !permissionIds.has(key));
      if (missingPermissions.length > 0) {
        throw new Error(
          `Permission catalog is not synchronized. Missing: ${missingPermissions.join(', ')}`,
        );
      }

      let ownerRoleId: string | null = null;
      for (const template of DEFAULT_ROLES) {
        const [role] = await tx
          .insert(roles)
          .values({
            tenantId,
            code: template.code,
            name: template.name,
            description: template.description,
            isSystem: true,
            createdBy: input.userId,
            updatedBy: input.userId,
          })
          .returning({ id: roles.id });
        if (!role) {
          throw new Error(`Failed to create role ${template.code}`);
        }
        const keys =
          template.permissions === 'all' ? ALL_PERMISSION_KEYS : template.permissions;
        const assignments = keys.map((key) => {
          const permissionId = permissionIds.get(key);
          if (!permissionId) {
            throw new Error(`Unknown permission ${key} in role ${template.code}`);
          }
          return { tenantId, roleId: role.id, permissionId };
        });
        if (assignments.length > 0) {
          await tx.insert(rolePermissions).values(assignments);
        }
        if (template.code === 'owner') {
          ownerRoleId = role.id;
        }
      }

      if (!ownerRoleId) {
        throw new Error('Owner role template is missing');
      }
      await tx.insert(membershipRoles).values({ tenantId, membershipId, roleId: ownerRoleId });

      await appendAudit(tx, {
        tenantId,
        actorUserId: input.userId,
        action: 'tenant.created',
        resourceType: 'tenant',
        resourceId: tenantId,
        after: {
          name: input.name,
          slug,
          defaultLocale: input.defaultLocale,
          currency: input.currency,
          timezone: input.timezone,
        },
      });

      const [tenant] = await tx
        .select()
        .from(tenants)
        .where(and(eq(tenants.id, tenantId), isNull(tenants.deletedAt)))
        .limit(1);
      if (!tenant) {
        throw new Error('Created tenant could not be loaded');
      }
      return mapTenant(tenant);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'tenants_slug_uq')) {
      throw new DomainError('TENANT_SLUG_TAKEN', 'Tenant slug is already in use', 409);
    }
    throw error;
  }
}

export async function listTenantsForUser(
  db: Database,
  userId: string,
): Promise<MembershipSummary[]> {
  return listMembershipsForUser(db, userId);
}

export async function getTenant(
  db: Database,
  tenantId: string,
  userId: string,
): Promise<TenantRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const [tenant] = await tx
      .select()
      .from(tenants)
      .where(and(eq(tenants.id, tenantId), isNull(tenants.deletedAt)))
      .limit(1);
    if (!tenant) {
      throw new DomainError('TENANT_NOT_FOUND', 'Tenant not found', 404);
    }
    return mapTenant(tenant);
  });
}

export async function updateTenant(
  db: Database,
  tenantId: string,
  userId: string,
  input: UpdateTenantInput,
): Promise<TenantRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const [before] = await tx
      .select()
      .from(tenants)
      .where(and(eq(tenants.id, tenantId), isNull(tenants.deletedAt)))
      .limit(1);
    if (!before) {
      throw new DomainError('TENANT_NOT_FOUND', 'Tenant not found', 404);
    }

    const values: Partial<typeof tenants.$inferInsert> = { updatedBy: userId };
    if (input.name !== undefined) values.name = input.name;
    if (input.legalName !== undefined) values.legalName = input.legalName;
    if (input.registrationNumber !== undefined) {
      values.registrationNumber = input.registrationNumber;
    }
    if (input.taxId !== undefined) values.taxId = input.taxId;
    if (input.defaultLocale !== undefined) values.defaultLocale = input.defaultLocale;
    if (input.currency !== undefined) values.currency = input.currency;
    if (input.timezone !== undefined) values.timezone = input.timezone;
    if (input.settings !== undefined) values.settings = input.settings;

    const [after] = await tx
      .update(tenants)
      .set(values)
      .where(and(eq(tenants.id, tenantId), isNull(tenants.deletedAt)))
      .returning();
    if (!after) {
      throw new DomainError('TENANT_NOT_FOUND', 'Tenant not found', 404);
    }

    await appendAudit(tx, {
      tenantId,
      actorUserId: userId,
      action: 'tenant.updated',
      resourceType: 'tenant',
      resourceId: tenantId,
      before: mapTenant(before) as unknown as Record<string, unknown>,
      after: mapTenant(after) as unknown as Record<string, unknown>,
    });

    return mapTenant(after);
  });
}
