import { DomainError, type MembershipStatus } from '@p01/shared';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { sql } from 'drizzle-orm';
import type { AppTransaction, Database } from '../database';
import {
  departments,
  membershipRoles,
  memberships,
  roles,
} from '../schema';
import { appendAudit } from './audit';
import { getMembershipRoleCodes } from './context';

export interface AddMemberInput {
  readonly email: string;
  readonly roleCodes: readonly string[];
  readonly departmentCode?: string | null;
  readonly jobTitle?: string | null;
}

export interface UpdateMemberInput {
  readonly status?: MembershipStatus;
  readonly roleCodes?: readonly string[];
  readonly departmentCode?: string | null;
  readonly jobTitle?: string | null;
}

export interface MemberRecord {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly email: string;
  readonly image: string | null;
  readonly status: string;
  readonly jobTitle: string | null;
  readonly department: { id: string; code: string; name: string } | null;
  readonly roles: readonly string[];
  readonly joinedAt: string | null;
  readonly createdAt: string;
}

interface MemberRow {
  id: string;
  user_id: string;
  name: string;
  email: string;
  image: string | null;
  status: string;
  job_title: string | null;
  department_id: string | null;
  department_code: string | null;
  department_name: string | null;
  roles: string[];
  joined_at: Date | string | null;
  created_at: Date | string;
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toNullableIsoString(value: Date | string | null): string | null {
  return value === null ? null : toIsoString(value);
}

function mapMemberRow(row: MemberRow): MemberRecord {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    email: row.email,
    image: row.image,
    status: row.status,
    jobTitle: row.job_title,
    department:
      row.department_id && row.department_code && row.department_name
        ? { id: row.department_id, code: row.department_code, name: row.department_name }
        : null,
    roles: row.roles,
    joinedAt: toNullableIsoString(row.joined_at),
    createdAt: toIsoString(row.created_at),
  };
}

const MEMBER_SELECT = sql`
  select
    m.id,
    m.user_id,
    u.name,
    u.email,
    u.image,
    m.status,
    m.job_title,
    m.department_id,
    d.code as department_code,
    d.name as department_name,
    coalesce(
      json_agg(distinct r.code) filter (where r.code is not null),
      '[]'::json
    ) as roles,
    m.joined_at,
    m.created_at
  from memberships m
  join users u on u.id = m.user_id
  left join departments d on d.id = m.department_id and d.deleted_at is null
  left join membership_roles mr on mr.membership_id = m.id and mr.tenant_id = m.tenant_id
  left join roles r on r.id = mr.role_id and r.deleted_at is null
`;

async function loadMember(
  tx: AppTransaction,
  tenantId: string,
  membershipId: string,
): Promise<MemberRecord> {
  const result = await tx.execute(sql`
    ${MEMBER_SELECT}
    where m.tenant_id = ${tenantId}
      and m.id = ${membershipId}
      and m.deleted_at is null
    group by m.id, u.name, u.email, u.image, d.code, d.name
    limit 1
  `);
  const row = result.rows[0] as MemberRow | undefined;
  if (!row) {
    throw new DomainError('MEMBERSHIP_NOT_FOUND', 'Membership not found', 404);
  }
  return mapMemberRow(row);
}

export async function listMembers(
  db: Database,
  tenantId: string,
  userId: string,
): Promise<MemberRecord[]> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const result = await tx.execute(sql`
      ${MEMBER_SELECT}
      where m.tenant_id = ${tenantId}
        and m.deleted_at is null
      group by m.id, u.name, u.email, u.image, d.code, d.name
      order by u.name asc
    `);
    return (result.rows as unknown as MemberRow[]).map(mapMemberRow);
  });
}

async function resolveRoleIds(
  tx: AppTransaction,
  tenantId: string,
  roleCodes: readonly string[],
): Promise<{ id: string; code: string }[]> {
  if (roleCodes.length === 0) {
    throw new DomainError('VALIDATION_FAILED', 'At least one role is required', 400);
  }
  const uniqueCodes = [...new Set(roleCodes)];
  const rows = await tx
    .select({ id: roles.id, code: roles.code })
    .from(roles)
    .where(
      and(
        eq(roles.tenantId, tenantId),
        inArray(roles.code, uniqueCodes),
        isNull(roles.deletedAt),
      ),
    );
  if (rows.length !== uniqueCodes.length) {
    const found = new Set(rows.map((row) => row.code));
    const missing = uniqueCodes.filter((code) => !found.has(code));
    throw new DomainError('ROLE_NOT_FOUND', `Unknown roles: ${missing.join(', ')}`, 400, {
      missing,
    });
  }
  return rows;
}

async function resolveDepartmentId(
  tx: AppTransaction,
  tenantId: string,
  departmentCode: string | null | undefined,
): Promise<string | null> {
  if (!departmentCode) {
    return null;
  }
  const [department] = await tx
    .select({ id: departments.id })
    .from(departments)
    .where(
      and(
        eq(departments.tenantId, tenantId),
        eq(departments.code, departmentCode),
        isNull(departments.deletedAt),
      ),
    )
    .limit(1);
  if (!department) {
    throw new DomainError('DEPARTMENT_NOT_FOUND', 'Department not found', 400);
  }
  return department.id;
}

async function replaceRoles(
  tx: AppTransaction,
  tenantId: string,
  membershipId: string,
  roleRows: readonly { id: string }[],
): Promise<void> {
  await tx
    .delete(membershipRoles)
    .where(
      and(
        eq(membershipRoles.tenantId, tenantId),
        eq(membershipRoles.membershipId, membershipId),
      ),
    );
  if (roleRows.length > 0) {
    await tx.insert(membershipRoles).values(
      roleRows.map((role) => ({
        tenantId,
        membershipId,
        roleId: role.id,
      })),
    );
  }
}

async function countOtherOwners(
  tx: AppTransaction,
  tenantId: string,
  membershipId: string,
): Promise<number> {
  const result = await tx.execute(sql`
    select count(distinct m.id)::int as count
    from memberships m
    join membership_roles mr on mr.membership_id = m.id and mr.tenant_id = m.tenant_id
    join roles r on r.id = mr.role_id and r.deleted_at is null
    where m.tenant_id = ${tenantId}
      and m.deleted_at is null
      and m.status = 'active'
      and m.id <> ${membershipId}
      and r.code = 'owner'
  `);
  const row = result.rows[0] as { count: number } | undefined;
  return row?.count ?? 0;
}

export async function addMember(
  db: Database,
  tenantId: string,
  actorUserId: string,
  input: AddMemberInput,
): Promise<MemberRecord> {
  return db.withTenant(tenantId, actorUserId, async (tx) => {
    const foundUser = await tx.execute(sql`
      select id, name, email
      from app.find_user_by_email(${input.email})
    `);
    const user = foundUser.rows[0] as { id: string; name: string; email: string } | undefined;
    if (!user) {
      throw new DomainError(
        'USER_NOT_FOUND',
        'No registered user matches this email address',
        404,
      );
    }

    const [existing] = await tx
      .select()
      .from(memberships)
      .where(and(eq(memberships.tenantId, tenantId), eq(memberships.userId, user.id)))
      .limit(1);

    if (existing && !existing.deletedAt) {
      throw new DomainError('MEMBERSHIP_ALREADY_EXISTS', 'User is already a tenant member', 409);
    }

    const departmentId = await resolveDepartmentId(tx, tenantId, input.departmentCode);
    const roleRows = await resolveRoleIds(tx, tenantId, input.roleCodes);

    let membershipId: string;
    if (existing) {
      const [reactivated] = await tx
        .update(memberships)
        .set({
          status: 'active',
          departmentId,
          jobTitle: input.jobTitle ?? null,
          invitedBy: actorUserId,
          invitedAt: new Date(),
          joinedAt: new Date(),
          updatedBy: actorUserId,
          deletedAt: null,
        })
        .where(and(eq(memberships.id, existing.id), eq(memberships.tenantId, tenantId)))
        .returning({ id: memberships.id });
      if (!reactivated) {
        throw new Error('Membership reactivation failed');
      }
      membershipId = reactivated.id;
    } else {
      const [created] = await tx
        .insert(memberships)
        .values({
          tenantId,
          userId: user.id,
          departmentId,
          status: 'active',
          jobTitle: input.jobTitle ?? null,
          invitedBy: actorUserId,
          invitedAt: new Date(),
          joinedAt: new Date(),
          createdBy: actorUserId,
          updatedBy: actorUserId,
        })
        .returning({ id: memberships.id });
      if (!created) {
        throw new Error('Membership creation failed');
      }
      membershipId = created.id;
    }

    await replaceRoles(tx, tenantId, membershipId, roleRows);

    await appendAudit(tx, {
      tenantId,
      actorUserId,
      action: existing ? 'member.reactivated' : 'member.added',
      resourceType: 'membership',
      resourceId: membershipId,
      after: {
        userId: user.id,
        email: user.email,
        roles: roleRows.map((role) => role.code),
        departmentId,
        jobTitle: input.jobTitle ?? null,
      },
    });

    return loadMember(tx, tenantId, membershipId);
  });
}

export async function updateMember(
  db: Database,
  tenantId: string,
  actorUserId: string,
  membershipId: string,
  input: UpdateMemberInput,
): Promise<MemberRecord> {
  return db.withTenant(tenantId, actorUserId, async (tx) => {
    const [membership] = await tx
      .select()
      .from(memberships)
      .where(
        and(
          eq(memberships.tenantId, tenantId),
          eq(memberships.id, membershipId),
          isNull(memberships.deletedAt),
        ),
      )
      .limit(1);
    if (!membership) {
      throw new DomainError('MEMBERSHIP_NOT_FOUND', 'Membership not found', 404);
    }

    const currentRoles = await getMembershipRoleCodes(tx, tenantId, membershipId);
    const nextRoles = input.roleCodes
      ? await resolveRoleIds(tx, tenantId, input.roleCodes)
      : null;
    const nextRoleCodes = nextRoles?.map((role) => role.code) ?? currentRoles;
    const losesOwnerRole =
      currentRoles.includes('owner') && !nextRoleCodes.includes('owner');
    const deactivates = input.status !== undefined && input.status !== 'active';
    const isOwner = currentRoles.includes('owner');

    if ((losesOwnerRole || (isOwner && deactivates)) && (await countOtherOwners(tx, tenantId, membershipId)) === 0) {
      throw new DomainError(
        'LAST_OWNER_REQUIRED',
        'A tenant must retain at least one active owner',
        409,
      );
    }

    const departmentId =
      input.departmentCode !== undefined
        ? await resolveDepartmentId(tx, tenantId, input.departmentCode)
        : membership.departmentId;

    const values: Partial<typeof memberships.$inferInsert> = { updatedBy: actorUserId };
    if (input.status !== undefined) values.status = input.status;
    if (departmentId !== undefined) values.departmentId = departmentId;
    if (input.jobTitle !== undefined) values.jobTitle = input.jobTitle;

    await tx
      .update(memberships)
      .set(values)
      .where(and(eq(memberships.id, membershipId), eq(memberships.tenantId, tenantId)));

    if (nextRoles) {
      await replaceRoles(tx, tenantId, membershipId, nextRoles);
    }

    await appendAudit(tx, {
      tenantId,
      actorUserId,
      action: 'member.updated',
      resourceType: 'membership',
      resourceId: membershipId,
      before: {
        status: membership.status,
        departmentId: membership.departmentId,
        jobTitle: membership.jobTitle,
        roles: currentRoles,
      },
      after: {
        status: input.status ?? membership.status,
        departmentId: departmentId ?? null,
        jobTitle: input.jobTitle !== undefined ? input.jobTitle : membership.jobTitle,
        roles: nextRoleCodes,
      },
    });

    return loadMember(tx, tenantId, membershipId);
  });
}

export async function removeMember(
  db: Database,
  tenantId: string,
  actorUserId: string,
  membershipId: string,
): Promise<void> {
  await db.withTenant(tenantId, actorUserId, async (tx) => {
    const [membership] = await tx
      .select()
      .from(memberships)
      .where(
        and(
          eq(memberships.tenantId, tenantId),
          eq(memberships.id, membershipId),
          isNull(memberships.deletedAt),
        ),
      )
      .limit(1);
    if (!membership) {
      throw new DomainError('MEMBERSHIP_NOT_FOUND', 'Membership not found', 404);
    }

    const currentRoles = await getMembershipRoleCodes(tx, tenantId, membershipId);
    if (
      currentRoles.includes('owner') &&
      (await countOtherOwners(tx, tenantId, membershipId)) === 0
    ) {
      throw new DomainError(
        'LAST_OWNER_REQUIRED',
        'A tenant must retain at least one active owner',
        409,
      );
    }

    await tx
      .update(memberships)
      .set({ deletedAt: new Date(), updatedBy: actorUserId, status: 'suspended' })
      .where(and(eq(memberships.id, membershipId), eq(memberships.tenantId, tenantId)));
    await tx
      .delete(membershipRoles)
      .where(
        and(
          eq(membershipRoles.tenantId, tenantId),
          eq(membershipRoles.membershipId, membershipId),
        ),
      );

    await appendAudit(tx, {
      tenantId,
      actorUserId,
      action: 'member.removed',
      resourceType: 'membership',
      resourceId: membershipId,
      before: {
        userId: membership.userId,
        status: membership.status,
        roles: currentRoles,
      },
    });
  });
}

export async function getMemberByUserId(
  db: Database,
  tenantId: string,
  userId: string,
  targetUserId: string,
): Promise<MemberRecord | null> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const result = await tx.execute(sql`
      ${MEMBER_SELECT}
      where m.tenant_id = ${tenantId}
        and m.user_id = ${targetUserId}
        and m.deleted_at is null
      group by m.id, u.name, u.email, u.image, d.code, d.name
      limit 1
    `);
    const row = result.rows[0] as MemberRow | undefined;
    return row ? mapMemberRow(row) : null;
  });
}
