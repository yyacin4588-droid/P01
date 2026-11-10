import { DomainError } from '@p01/shared';
import { and, eq, isNull } from 'drizzle-orm';
import { sql } from 'drizzle-orm';
import type { Database, AppTransaction } from '../database';
import { memberships } from '../schema';

export interface MembershipSummary {
  readonly id: string;
  readonly tenantId: string;
  readonly tenantName: string;
  readonly tenantSlug: string;
  readonly status: string;
  readonly jobTitle: string | null;
  readonly roles: readonly string[];
  readonly permissions: readonly string[];
}

export interface MembershipContext extends MembershipSummary {
  readonly userId: string;
  readonly departmentId: string | null;
  readonly tenantStatus: string;
}

interface MembershipRow {
  id: string;
  tenant_id: string;
  tenant_name: string;
  tenant_slug: string;
  status: string;
  job_title: string | null;
  department_id: string | null;
  tenant_status: string;
  roles: string[];
  permissions: string[];
}

function mapMembershipRow(row: MembershipRow): MembershipContext {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    tenantName: row.tenant_name,
    tenantSlug: row.tenant_slug,
    status: row.status,
    jobTitle: row.job_title,
    departmentId: row.department_id,
    tenantStatus: row.tenant_status,
    roles: row.roles,
    permissions: row.permissions,
    userId: '',
  };
}

export async function findMembership(
  db: Database,
  tenantId: string,
  userId: string,
): Promise<{ id: string } | null> {
  return db.withUser(userId, async (tx) => {
    const [row] = await tx
      .select({ id: memberships.id })
      .from(memberships)
      .where(
        and(
          eq(memberships.tenantId, tenantId),
          eq(memberships.userId, userId),
          eq(memberships.status, 'active'),
          isNull(memberships.deletedAt),
        ),
      )
      .limit(1);
    return row ?? null;
  });
}

export async function getMembershipContext(
  db: Database,
  tenantId: string,
  userId: string,
): Promise<MembershipContext> {
  const membership = await findMembership(db, tenantId, userId);
  if (!membership) {
    throw new DomainError('MEMBERSHIP_NOT_FOUND', 'You are not a member of this tenant', 403);
  }

  return db.withTenant(tenantId, userId, async (tx) => {
    const result = await tx.execute(sql`
      select
        m.id,
        m.tenant_id,
        t.name as tenant_name,
        t.slug as tenant_slug,
        m.status,
        m.job_title,
        m.department_id,
        t.status as tenant_status,
        coalesce(
          json_agg(distinct r.code) filter (where r.code is not null),
          '[]'::json
        ) as roles,
        coalesce(
          json_agg(distinct p.key) filter (where p.key is not null),
          '[]'::json
        ) as permissions
      from memberships m
      join tenants t on t.id = m.tenant_id
      left join membership_roles mr on mr.membership_id = m.id and mr.tenant_id = m.tenant_id
      left join roles r on r.id = mr.role_id and r.deleted_at is null
      left join role_permissions rp on rp.role_id = r.id and rp.tenant_id = m.tenant_id
      left join permissions p on p.id = rp.permission_id
      where m.tenant_id = ${tenantId}
        and m.user_id = ${userId}
        and m.deleted_at is null
      group by m.id, t.name, t.slug, t.status
      limit 1
    `);

    const row = result.rows[0] as MembershipRow | undefined;
    if (!row) {
      throw new DomainError('MEMBERSHIP_NOT_FOUND', 'You are not a member of this tenant', 403);
    }
    return { ...mapMembershipRow(row), userId };
  });
}

export async function listMembershipsForUser(
  db: Database,
  userId: string,
): Promise<MembershipSummary[]> {
  return db.withUser(userId, async (tx) => {
    const result = await tx.execute(sql`
      select
        m.id,
        m.tenant_id,
        t.name as tenant_name,
        t.slug as tenant_slug,
        m.status,
        m.job_title,
        m.department_id,
        coalesce(
          json_agg(distinct r.code) filter (where r.code is not null),
          '[]'::json
        ) as roles,
        coalesce(
          json_agg(distinct p.key) filter (where p.key is not null),
          '[]'::json
        ) as permissions
      from memberships m
      join tenants t on t.id = m.tenant_id
      left join membership_roles mr on mr.membership_id = m.id and mr.tenant_id = m.tenant_id
      left join roles r on r.id = mr.role_id and r.deleted_at is null
      left join role_permissions rp on rp.role_id = r.id and rp.tenant_id = m.tenant_id
      left join permissions p on p.id = rp.permission_id
      where m.user_id = ${userId}
        and m.deleted_at is null
        and t.deleted_at is null
      group by m.id, t.name, t.slug
      order by t.name asc
    `);

    return (result.rows as unknown as MembershipRow[]).map((row) => {
      const context = mapMembershipRow(row);
      return {
        id: context.id,
        tenantId: context.tenantId,
        tenantName: context.tenantName,
        tenantSlug: context.tenantSlug,
        status: context.status,
        jobTitle: context.jobTitle,
        roles: context.roles,
        permissions: context.permissions,
      };
    });
  });
}

export async function getMembershipRoleCodes(
  tx: AppTransaction,
  tenantId: string,
  membershipId: string,
): Promise<string[]> {
  const result = await tx.execute(sql`
    select r.code
    from membership_roles mr
    join roles r on r.id = mr.role_id and r.deleted_at is null
    where mr.tenant_id = ${tenantId}
      and mr.membership_id = ${membershipId}
  `);
  return (result.rows as { code: string }[]).map((row) => row.code);
}
