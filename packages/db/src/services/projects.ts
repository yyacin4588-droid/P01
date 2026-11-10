import { DomainError, newId, type ProjectRole, type ProjectStatus } from '@p01/shared';
import { and, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import type { AppTransaction, Database } from '../database';
import {
  buildings,
  floors,
  lots,
  memberships,
  projectMemberships,
  projects,
  rooms,
  tenants,
  zones,
} from '../schema';
import { appendAudit } from './audit';
import { createNotification } from './notifications';

export { PROJECT_ROLES, PROJECT_STATUSES } from '@p01/shared';
export type { ProjectRole, ProjectStatus } from '@p01/shared';

export interface CreateProjectInput {
  readonly code: string;
  readonly name: string;
  readonly description?: string | null;
  readonly clientName?: string | null;
  readonly clientContact?: string | null;
  readonly status?: ProjectStatus;
  readonly plannedStartDate?: Date | null;
  readonly plannedEndDate?: Date | null;
  readonly budget?: string | null;
  readonly currency?: string;
  readonly siteAddress?: string | null;
  readonly siteLatitude?: string | null;
  readonly siteLongitude?: string | null;
  readonly siteBoundary?: Record<string, unknown> | null;
}

export interface UpdateProjectInput {
  readonly code?: string;
  readonly name?: string;
  readonly description?: string | null;
  readonly clientName?: string | null;
  readonly clientContact?: string | null;
  readonly status?: ProjectStatus;
  readonly plannedStartDate?: Date | null;
  readonly plannedEndDate?: Date | null;
  readonly budget?: string | null;
  readonly currency?: string;
  readonly siteAddress?: string | null;
  readonly siteLatitude?: string | null;
  readonly siteLongitude?: string | null;
  readonly siteBoundary?: Record<string, unknown> | null;
}

export interface ProjectRecord {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly description: string | null;
  readonly clientName: string | null;
  readonly clientContact: string | null;
  readonly status: string;
  readonly plannedStartDate: string | null;
  readonly plannedEndDate: string | null;
  readonly budget: string | null;
  readonly currency: string;
  readonly siteAddress: string | null;
  readonly siteLatitude: string | null;
  readonly siteLongitude: string | null;
  readonly siteBoundary: Record<string, unknown> | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ListProjectsOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly status?: ProjectStatus;
  readonly search?: string;
}

export interface ProjectPage {
  readonly items: readonly ProjectRecord[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
}

export interface ProjectMemberRecord {
  readonly id: string;
  readonly membershipId: string;
  readonly userId: string;
  readonly name: string;
  readonly email: string;
  readonly projectRole: string;
  readonly createdAt: string;
}

export interface BuildingRecord {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly description: string | null;
  readonly floorCount: number;
  readonly sortOrder: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface FloorRecord {
  readonly id: string;
  readonly buildingId: string;
  readonly code: string;
  readonly name: string;
  readonly level: number;
  readonly elevation: string | null;
  readonly area: string | null;
  readonly sortOrder: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ZoneRecord {
  readonly id: string;
  readonly floorId: string;
  readonly code: string;
  readonly name: string;
  readonly usage: string | null;
  readonly area: string | null;
  readonly sortOrder: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface RoomRecord {
  readonly id: string;
  readonly floorId: string;
  readonly zoneId: string | null;
  readonly code: string;
  readonly name: string;
  readonly usage: string | null;
  readonly area: string | null;
  readonly sortOrder: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface LotRecord {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly category: string | null;
  readonly description: string | null;
  readonly budget: string | null;
  readonly currency: string | null;
  readonly sortOrder: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ProjectStructure {
  readonly project: ProjectRecord;
  readonly buildings: readonly (BuildingRecord & {
    readonly floors: readonly (FloorRecord & {
      readonly zones: readonly ZoneRecord[];
      readonly rooms: readonly RoomRecord[];
    })[];
  })[];
  readonly lots: readonly LotRecord[];
}

type ProjectRow = typeof projects.$inferSelect;

function mapProject(row: ProjectRow): ProjectRecord {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    clientName: row.clientName,
    clientContact: row.clientContact,
    status: row.status,
    plannedStartDate: row.plannedStartDate?.toISOString() ?? null,
    plannedEndDate: row.plannedEndDate?.toISOString() ?? null,
    budget: row.budget,
    currency: row.currency,
    siteAddress: row.siteAddress,
    siteLatitude: row.siteLatitude,
    siteLongitude: row.siteLongitude,
    siteBoundary: row.siteBoundary,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function isUniqueViolation(error: unknown, constraint: string): boolean {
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

export function isForeignKeyViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 5; depth += 1) {
    if (typeof current !== 'object' || current === null) {
      return false;
    }
    const candidate = current as { code?: string; cause?: unknown };
    if (candidate.code === '23503') {
      return true;
    }
    current = candidate.cause;
  }
  return false;
}

export async function loadProjectRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
): Promise<ProjectRow> {
  const [project] = await tx
    .select()
    .from(projects)
    .where(
      and(eq(projects.tenantId, tenantId), eq(projects.id, projectId), isNull(projects.deletedAt)),
    )
    .limit(1);
  if (!project) {
    throw new DomainError('PROJECT_NOT_FOUND', 'Project not found', 404);
  }
  return project;
}

export async function listProjects(
  db: Database,
  tenantId: string,
  userId: string,
  options: ListProjectsOptions,
): Promise<ProjectPage> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const conditions = [eq(projects.tenantId, tenantId), isNull(projects.deletedAt)];
    if (options.status) {
      conditions.push(eq(projects.status, options.status));
    }
    if (options.search) {
      const pattern = `%${options.search}%`;
      const searchCondition = or(ilike(projects.name, pattern), ilike(projects.code, pattern));
      if (searchCondition) {
        conditions.push(searchCondition);
      }
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;

    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(projects)
        .where(where)
        .orderBy(sql`${projects.createdAt} desc`, projects.id)
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(projects)
        .where(where),
    ]);

    return {
      items: rows.map(mapProject),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

async function resolveTenantCurrency(tx: AppTransaction, tenantId: string): Promise<string> {
  const [tenant] = await tx
    .select({ currency: tenants.currency })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  if (!tenant) {
    throw new DomainError('TENANT_NOT_FOUND', 'Tenant not found', 404);
  }
  return tenant.currency;
}

async function loadActorMembershipId(
  tx: AppTransaction,
  tenantId: string,
  userId: string,
): Promise<string> {
  const [membership] = await tx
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
  if (!membership) {
    throw new DomainError('MEMBERSHIP_NOT_FOUND', 'Membership not found', 403);
  }
  return membership.id;
}

export async function createProject(
  db: Database,
  tenantId: string,
  userId: string,
  input: CreateProjectInput,
): Promise<ProjectRecord> {
  const projectId = newId();
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const currency = input.currency ?? (await resolveTenantCurrency(tx, tenantId));

      await tx.insert(projects).values({
        id: projectId,
        tenantId,
        code: input.code,
        name: input.name,
        description: input.description ?? null,
        clientName: input.clientName ?? null,
        clientContact: input.clientContact ?? null,
        status: input.status ?? 'design',
        plannedStartDate: input.plannedStartDate ?? null,
        plannedEndDate: input.plannedEndDate ?? null,
        budget: input.budget ?? null,
        currency,
        siteAddress: input.siteAddress ?? null,
        siteLatitude: input.siteLatitude ?? null,
        siteLongitude: input.siteLongitude ?? null,
        siteBoundary: input.siteBoundary ?? null,
        createdBy: userId,
        updatedBy: userId,
      });

      const membershipId = await loadActorMembershipId(tx, tenantId, userId);
      await tx.insert(projectMemberships).values({
        tenantId,
        projectId,
        membershipId,
        projectRole: 'manager',
        createdBy: userId,
        updatedBy: userId,
      });

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'project.created',
        resourceType: 'project',
        resourceId: projectId,
        after: {
          code: input.code,
          name: input.name,
          status: input.status ?? 'design',
          currency,
        },
      });

      const project = await loadProjectRow(tx, tenantId, projectId);
      return mapProject(project);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'projects_tenant_code_uq')) {
      throw new DomainError('PROJECT_CODE_TAKEN', 'Project code is already in use', 409);
    }
    throw error;
  }
}

export async function getProject(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<ProjectRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const project = await loadProjectRow(tx, tenantId, projectId);
    return mapProject(project);
  });
}

export async function updateProject(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: UpdateProjectInput,
): Promise<ProjectRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const before = await loadProjectRow(tx, tenantId, projectId);

      const values: Partial<typeof projects.$inferInsert> = { updatedBy: userId };
      if (input.code !== undefined) values.code = input.code;
      if (input.name !== undefined) values.name = input.name;
      if (input.description !== undefined) values.description = input.description;
      if (input.clientName !== undefined) values.clientName = input.clientName;
      if (input.clientContact !== undefined) values.clientContact = input.clientContact;
      if (input.status !== undefined) values.status = input.status;
      if (input.plannedStartDate !== undefined) {
        values.plannedStartDate = input.plannedStartDate;
      }
      if (input.plannedEndDate !== undefined) values.plannedEndDate = input.plannedEndDate;
      if (input.budget !== undefined) values.budget = input.budget;
      if (input.currency !== undefined) values.currency = input.currency;
      if (input.siteAddress !== undefined) values.siteAddress = input.siteAddress;
      if (input.siteLatitude !== undefined) values.siteLatitude = input.siteLatitude;
      if (input.siteLongitude !== undefined) values.siteLongitude = input.siteLongitude;
      if (input.siteBoundary !== undefined) values.siteBoundary = input.siteBoundary;

      const [after] = await tx
        .update(projects)
        .set(values)
        .where(and(eq(projects.tenantId, tenantId), eq(projects.id, projectId)))
        .returning();
      if (!after) {
        throw new DomainError('PROJECT_NOT_FOUND', 'Project not found', 404);
      }

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'project.updated',
        resourceType: 'project',
        resourceId: projectId,
        before: mapProject(before) as unknown as Record<string, unknown>,
        after: mapProject(after) as unknown as Record<string, unknown>,
      });

      return mapProject(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'projects_tenant_code_uq')) {
      throw new DomainError('PROJECT_CODE_TAKEN', 'Project code is already in use', 409);
    }
    throw error;
  }
}

export async function archiveProject(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<void> {
  await db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadProjectRow(tx, tenantId, projectId);

    const [after] = await tx
      .update(projects)
      .set({ deletedAt: new Date(), status: 'closed', updatedBy: userId })
      .where(and(eq(projects.tenantId, tenantId), eq(projects.id, projectId)))
      .returning();
    if (!after) {
      throw new DomainError('PROJECT_NOT_FOUND', 'Project not found', 404);
    }

    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'project.archived',
      resourceType: 'project',
      resourceId: projectId,
      before: { status: before.status },
      after: { status: 'closed', deletedAt: after.deletedAt?.toISOString() ?? null },
    });
  });
}

export async function getProjectStructure(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<ProjectStructure> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const project = await loadProjectRow(tx, tenantId, projectId);

    const [buildingRows, floorRows, zoneRows, roomRows, lotRows] = await Promise.all([
      tx
        .select()
        .from(buildings)
        .where(
          and(
            eq(buildings.tenantId, tenantId),
            eq(buildings.projectId, projectId),
            isNull(buildings.deletedAt),
          ),
        )
        .orderBy(buildings.sortOrder, buildings.name),
      tx
        .select()
        .from(floors)
        .where(
          and(
            eq(floors.tenantId, tenantId),
            eq(floors.projectId, projectId),
            isNull(floors.deletedAt),
          ),
        )
        .orderBy(floors.level, floors.sortOrder, floors.name),
      tx
        .select()
        .from(zones)
        .where(
          and(
            eq(zones.tenantId, tenantId),
            eq(zones.projectId, projectId),
            isNull(zones.deletedAt),
          ),
        )
        .orderBy(zones.sortOrder, zones.name),
      tx
        .select()
        .from(rooms)
        .where(
          and(
            eq(rooms.tenantId, tenantId),
            eq(rooms.projectId, projectId),
            isNull(rooms.deletedAt),
          ),
        )
        .orderBy(rooms.sortOrder, rooms.name),
      tx
        .select()
        .from(lots)
        .where(
          and(eq(lots.tenantId, tenantId), eq(lots.projectId, projectId), isNull(lots.deletedAt)),
        )
        .orderBy(lots.sortOrder, lots.name),
    ]);

    const zonesByFloor = new Map<string, ZoneRecord[]>();
    for (const zone of zoneRows) {
      const list = zonesByFloor.get(zone.floorId) ?? [];
      list.push({
        id: zone.id,
        floorId: zone.floorId,
        code: zone.code,
        name: zone.name,
        usage: zone.usage,
        area: zone.area,
        sortOrder: zone.sortOrder,
        createdAt: zone.createdAt.toISOString(),
        updatedAt: zone.updatedAt.toISOString(),
      });
      zonesByFloor.set(zone.floorId, list);
    }

    const roomsByFloor = new Map<string, RoomRecord[]>();
    for (const room of roomRows) {
      const list = roomsByFloor.get(room.floorId) ?? [];
      list.push({
        id: room.id,
        floorId: room.floorId,
        zoneId: room.zoneId,
        code: room.code,
        name: room.name,
        usage: room.usage,
        area: room.area,
        sortOrder: room.sortOrder,
        createdAt: room.createdAt.toISOString(),
        updatedAt: room.updatedAt.toISOString(),
      });
      roomsByFloor.set(room.floorId, list);
    }

    const floorsByBuilding = new Map<string, FloorRecord[]>();
    for (const floor of floorRows) {
      const list = floorsByBuilding.get(floor.buildingId) ?? [];
      list.push({
        id: floor.id,
        buildingId: floor.buildingId,
        code: floor.code,
        name: floor.name,
        level: floor.level,
        elevation: floor.elevation,
        area: floor.area,
        sortOrder: floor.sortOrder,
        createdAt: floor.createdAt.toISOString(),
        updatedAt: floor.updatedAt.toISOString(),
      });
      floorsByBuilding.set(floor.buildingId, list);
    }

    return {
      project: mapProject(project),
      buildings: buildingRows.map((building) => ({
        id: building.id,
        code: building.code,
        name: building.name,
        description: building.description,
        floorCount: building.floorCount,
        sortOrder: building.sortOrder,
        createdAt: building.createdAt.toISOString(),
        updatedAt: building.updatedAt.toISOString(),
        floors: (floorsByBuilding.get(building.id) ?? []).map((floor) => ({
          ...floor,
          zones: zonesByFloor.get(floor.id) ?? [],
          rooms: roomsByFloor.get(floor.id) ?? [],
        })),
      })),
      lots: lotRows.map((lot) => ({
        id: lot.id,
        code: lot.code,
        name: lot.name,
        category: lot.category,
        description: lot.description,
        budget: lot.budget,
        currency: lot.currency,
        sortOrder: lot.sortOrder,
        createdAt: lot.createdAt.toISOString(),
        updatedAt: lot.updatedAt.toISOString(),
      })),
    };
  });
}

export async function listProjectMembers(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<ProjectMemberRecord[]> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    return queryProjectMembers(tx, tenantId, projectId);
  });
}

async function queryProjectMembers(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
): Promise<ProjectMemberRecord[]> {
  const result = await tx.execute(sql`
    select
      pm.id,
      pm.membership_id,
      m.user_id,
      u.name,
      u.email,
      pm.project_role,
      pm.created_at
    from project_memberships pm
    join memberships m on m.id = pm.membership_id and m.tenant_id = pm.tenant_id
    join users u on u.id = m.user_id
    where pm.tenant_id = ${tenantId}
      and pm.project_id = ${projectId}
    order by u.name asc
  `);
  return (result.rows as unknown as ProjectMemberRow[]).map((row) => ({
    id: row.id,
    membershipId: row.membership_id,
    userId: row.user_id,
    name: row.name,
    email: row.email,
    projectRole: row.project_role,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : new Date(row.created_at).toISOString(),
  }));
}

interface ProjectMemberRow {
  id: string;
  membership_id: string;
  user_id: string;
  name: string;
  email: string;
  project_role: string;
  created_at: Date | string;
}

async function loadTenantMembership(
  tx: AppTransaction,
  tenantId: string,
  membershipId: string,
): Promise<{ id: string; userId: string }> {
  const [membership] = await tx
    .select({ id: memberships.id, userId: memberships.userId })
    .from(memberships)
    .where(
      and(
        eq(memberships.tenantId, tenantId),
        eq(memberships.id, membershipId),
        eq(memberships.status, 'active'),
        isNull(memberships.deletedAt),
      ),
    )
    .limit(1);
  if (!membership) {
    throw new DomainError('MEMBERSHIP_NOT_FOUND', 'Membership not found', 404);
  }
  return membership;
}

export async function addProjectMember(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: { readonly membershipId: string; readonly projectRole: ProjectRole },
): Promise<ProjectMemberRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const project = await loadProjectRow(tx, tenantId, projectId);
      const membership = await loadTenantMembership(tx, tenantId, input.membershipId);

      const [created] = await tx
        .insert(projectMemberships)
        .values({
          tenantId,
          projectId,
          membershipId: membership.id,
          projectRole: input.projectRole,
          createdBy: userId,
          updatedBy: userId,
        })
        .returning({ id: projectMemberships.id });
      if (!created) {
        throw new Error('Project membership was not created');
      }

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'project.member_added',
        resourceType: 'project_membership',
        resourceId: created.id,
        after: { membershipId: membership.id, projectRole: input.projectRole },
      });

      await createNotification(tx, {
        tenantId,
        userId: membership.userId,
        projectId,
        type: 'project.member_added',
        data: {
          projectId,
          projectName: project.name,
          projectRole: input.projectRole,
        },
        actorUserId: userId,
      });

      const members = await queryProjectMembers(tx, tenantId, projectId);
      const member = members.find((entry) => entry.id === created.id);
      if (!member) {
        throw new Error('Created project membership could not be loaded');
      }
      return member;
    });
  } catch (error) {
    if (isUniqueViolation(error, 'project_memberships_tenant_project_membership_uq')) {
      throw new DomainError(
        'PROJECT_MEMBER_EXISTS',
        'This member is already assigned to the project',
        409,
      );
    }
    throw error;
  }
}

export async function updateProjectMember(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  projectMembershipId: string,
  input: { readonly projectRole: ProjectRole },
): Promise<ProjectMemberRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const [before] = await tx
      .select()
      .from(projectMemberships)
      .where(
        and(
          eq(projectMemberships.tenantId, tenantId),
          eq(projectMemberships.projectId, projectId),
          eq(projectMemberships.id, projectMembershipId),
        ),
      )
      .limit(1);
    if (!before) {
      throw new DomainError('PROJECT_MEMBER_NOT_FOUND', 'Project member not found', 404);
    }

    await tx
      .update(projectMemberships)
      .set({ projectRole: input.projectRole, updatedBy: userId })
      .where(
        and(
          eq(projectMemberships.tenantId, tenantId),
          eq(projectMemberships.projectId, projectId),
          eq(projectMemberships.id, projectMembershipId),
        ),
      );

    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'project.member_updated',
      resourceType: 'project_membership',
      resourceId: projectMembershipId,
      before: { projectRole: before.projectRole },
      after: { projectRole: input.projectRole },
    });

    const members = await queryProjectMembers(tx, tenantId, projectId);
    const member = members.find((entry) => entry.id === projectMembershipId);
    if (!member) {
      throw new Error('Updated project membership could not be loaded');
    }
    return member;
  });
}

export async function removeProjectMember(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  projectMembershipId: string,
): Promise<void> {
  await db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const [before] = await tx
      .select()
      .from(projectMemberships)
      .where(
        and(
          eq(projectMemberships.tenantId, tenantId),
          eq(projectMemberships.projectId, projectId),
          eq(projectMemberships.id, projectMembershipId),
        ),
      )
      .limit(1);
    if (!before) {
      throw new DomainError('PROJECT_MEMBER_NOT_FOUND', 'Project member not found', 404);
    }

    await tx
      .delete(projectMemberships)
      .where(
        and(
          eq(projectMemberships.tenantId, tenantId),
          eq(projectMemberships.projectId, projectId),
          eq(projectMemberships.id, projectMembershipId),
        ),
      );

    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'project.member_removed',
      resourceType: 'project_membership',
      resourceId: projectMembershipId,
      before: { membershipId: before.membershipId, projectRole: before.projectRole },
    });
  });
}
