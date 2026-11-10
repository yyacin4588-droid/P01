import { DomainError, type PermissionKey } from '@p01/shared';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { AppTransaction, Database } from '../database';
import { membershipRoles, permissions, rolePermissions, roles } from '../schema';
import { appendAudit } from './audit';

export interface CreateRoleInput {
  readonly code: string;
  readonly name: string;
  readonly description?: string | null;
  readonly permissionKeys: readonly PermissionKey[];
}

export interface UpdateRoleInput {
  readonly name?: string;
  readonly description?: string | null;
  readonly permissionKeys?: readonly PermissionKey[];
}

export interface RoleRecord {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly description: string | null;
  readonly isSystem: boolean;
  readonly permissions: readonly string[];
}

export interface PermissionRecord {
  readonly id: string;
  readonly key: string;
  readonly domain: string;
  readonly description: string;
}

interface RoleRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_system: boolean;
  permissions: string[];
}

function mapRoleRow(row: RoleRow): RoleRecord {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    isSystem: row.is_system,
    permissions: row.permissions,
  };
}

async function loadRole(
  tx: AppTransaction,
  tenantId: string,
  roleId: string,
): Promise<RoleRecord> {
  const result = await tx.execute(sql`
    select
      r.id,
      r.code,
      r.name,
      r.description,
      r.is_system,
      coalesce(
        json_agg(distinct p.key) filter (where p.key is not null),
        '[]'::json
      ) as permissions
    from roles r
    left join role_permissions rp on rp.role_id = r.id and rp.tenant_id = r.tenant_id
    left join permissions p on p.id = rp.permission_id
    where r.tenant_id = ${tenantId}
      and r.id = ${roleId}
      and r.deleted_at is null
    group by r.id
    limit 1
  `);
  const row = result.rows[0] as RoleRow | undefined;
  if (!row) {
    throw new DomainError('ROLE_NOT_FOUND', 'Role not found', 404);
  }
  return mapRoleRow(row);
}

async function resolvePermissionIds(
  tx: AppTransaction,
  permissionKeys: readonly PermissionKey[],
): Promise<string[]> {
  if (permissionKeys.length === 0) {
    throw new DomainError('VALIDATION_FAILED', 'At least one permission is required', 400);
  }
  const uniqueKeys = [...new Set(permissionKeys)];
  const rows = await tx
    .select({ id: permissions.id, key: permissions.key })
    .from(permissions)
    .where(inArray(permissions.key, uniqueKeys));
  if (rows.length !== uniqueKeys.length) {
    const found = new Set(rows.map((row) => row.key));
    const missing = uniqueKeys.filter((key) => !found.has(key));
    throw new DomainError(
      'PERMISSION_NOT_FOUND',
      `Unknown permissions: ${missing.join(', ')}`,
      400,
      { missing },
    );
  }
  return rows.map((row) => row.id);
}

async function replacePermissions(
  tx: AppTransaction,
  tenantId: string,
  roleId: string,
  permissionIds: readonly string[],
): Promise<void> {
  await tx
    .delete(rolePermissions)
    .where(
      and(eq(rolePermissions.tenantId, tenantId), eq(rolePermissions.roleId, roleId)),
    );
  if (permissionIds.length > 0) {
    await tx.insert(rolePermissions).values(
      permissionIds.map((permissionId) => ({
        tenantId,
        roleId,
        permissionId,
      })),
    );
  }
}

export async function listRoles(
  db: Database,
  tenantId: string,
  userId: string,
): Promise<RoleRecord[]> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const result = await tx.execute(sql`
      select
        r.id,
        r.code,
        r.name,
        r.description,
        r.is_system,
        coalesce(
          json_agg(distinct p.key) filter (where p.key is not null),
          '[]'::json
        ) as permissions
      from roles r
      left join role_permissions rp on rp.role_id = r.id and rp.tenant_id = r.tenant_id
      left join permissions p on p.id = rp.permission_id
      where r.tenant_id = ${tenantId}
        and r.deleted_at is null
      group by r.id
      order by r.is_system desc, r.name asc
    `);
    return (result.rows as unknown as RoleRow[]).map(mapRoleRow);
  });
}

export async function listPermissions(
  db: Database,
  userId: string,
): Promise<PermissionRecord[]> {
  return db.withUser(userId, async (tx) => {
    const rows = await tx
      .select({
        id: permissions.id,
        key: permissions.key,
        domain: permissions.domain,
        description: permissions.description,
      })
      .from(permissions)
      .orderBy(permissions.domain, permissions.key);
    return rows;
  });
}

export async function createRole(
  db: Database,
  tenantId: string,
  userId: string,
  input: CreateRoleInput,
): Promise<RoleRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const [existing] = await tx
      .select({ id: roles.id })
      .from(roles)
      .where(and(eq(roles.tenantId, tenantId), eq(roles.code, input.code)))
      .limit(1);
    if (existing) {
      throw new DomainError('ROLE_CODE_TAKEN', 'Role code is already in use', 409);
    }

    const permissionIds = await resolvePermissionIds(tx, input.permissionKeys);
    const [role] = await tx
      .insert(roles)
      .values({
        tenantId,
        code: input.code,
        name: input.name,
        description: input.description ?? null,
        isSystem: false,
        createdBy: userId,
        updatedBy: userId,
      })
      .returning({ id: roles.id });
    if (!role) {
      throw new Error('Role creation failed');
    }
    await replacePermissions(tx, tenantId, role.id, permissionIds);

    await appendAudit(tx, {
      tenantId,
      actorUserId: userId,
      action: 'role.created',
      resourceType: 'role',
      resourceId: role.id,
      after: {
        code: input.code,
        name: input.name,
        permissions: input.permissionKeys,
      },
    });

    return loadRole(tx, tenantId, role.id);
  });
}

export async function updateRole(
  db: Database,
  tenantId: string,
  userId: string,
  roleId: string,
  input: UpdateRoleInput,
): Promise<RoleRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const [role] = await tx
      .select()
      .from(roles)
      .where(
        and(
          eq(roles.tenantId, tenantId),
          eq(roles.id, roleId),
          isNull(roles.deletedAt),
        ),
      )
      .limit(1);
    if (!role) {
      throw new DomainError('ROLE_NOT_FOUND', 'Role not found', 404);
    }
    if (role.isSystem) {
      throw new DomainError('SYSTEM_ROLE_IMMUTABLE', 'System roles cannot be modified', 409);
    }

    const before = await loadRole(tx, tenantId, roleId);
    const values: Partial<typeof roles.$inferInsert> = { updatedBy: userId };
    if (input.name !== undefined) values.name = input.name;
    if (input.description !== undefined) values.description = input.description;

    await tx
      .update(roles)
      .set(values)
      .where(and(eq(roles.tenantId, tenantId), eq(roles.id, roleId)));

    if (input.permissionKeys) {
      const permissionIds = await resolvePermissionIds(tx, input.permissionKeys);
      await replacePermissions(tx, tenantId, roleId, permissionIds);
    }

    const after = await loadRole(tx, tenantId, roleId);
    await appendAudit(tx, {
      tenantId,
      actorUserId: userId,
      action: 'role.updated',
      resourceType: 'role',
      resourceId: roleId,
      before: before as unknown as Record<string, unknown>,
      after: after as unknown as Record<string, unknown>,
    });

    return after;
  });
}

export async function deleteRole(
  db: Database,
  tenantId: string,
  userId: string,
  roleId: string,
): Promise<void> {
  await db.withTenant(tenantId, userId, async (tx) => {
    const [role] = await tx
      .select()
      .from(roles)
      .where(
        and(
          eq(roles.tenantId, tenantId),
          eq(roles.id, roleId),
          isNull(roles.deletedAt),
        ),
      )
      .limit(1);
    if (!role) {
      throw new DomainError('ROLE_NOT_FOUND', 'Role not found', 404);
    }
    if (role.isSystem) {
      throw new DomainError('SYSTEM_ROLE_IMMUTABLE', 'System roles cannot be deleted', 409);
    }

    const assignments = await tx
      .select({ membershipId: membershipRoles.membershipId })
      .from(membershipRoles)
      .where(
        and(
          eq(membershipRoles.tenantId, tenantId),
          eq(membershipRoles.roleId, roleId),
        ),
      )
      .limit(1);
    if (assignments.length > 0) {
      throw new DomainError(
        'ROLE_IN_USE',
        'Role is assigned to at least one member and cannot be deleted',
        409,
      );
    }

    const before = await loadRole(tx, tenantId, roleId);
    await tx
      .update(roles)
      .set({ deletedAt: new Date(), updatedBy: userId })
      .where(and(eq(roles.tenantId, tenantId), eq(roles.id, roleId)));
    await tx
      .delete(rolePermissions)
      .where(
        and(eq(rolePermissions.tenantId, tenantId), eq(rolePermissions.roleId, roleId)),
      );

    await appendAudit(tx, {
      tenantId,
      actorUserId: userId,
      action: 'role.deleted',
      resourceType: 'role',
      resourceId: roleId,
      before: before as unknown as Record<string, unknown>,
    });
  });
}
