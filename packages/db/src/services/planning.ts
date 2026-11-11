import {
  CRITICAL_PATH_TOLERANCE_DAYS,
  DomainError,
  newId,
  type DependencyType,
  type ScheduleActivityStatus,
} from '@p01/shared';
import { and, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import type { AppTransaction, Database } from '../database';
import {
  buildings,
  floors,
  lots,
  rooms,
  scheduleActivities,
  scheduleDependencies,
} from '../schema';
import { appendAudit } from './audit';
import { isUniqueViolation, loadProjectRow } from './projects';
import type { PageResult } from './pagination';

export interface CreateScheduleActivityInput {
  readonly code: string;
  readonly name: string;
  readonly description?: string | null;
  readonly parentId?: string | null;
  readonly lotId?: string | null;
  readonly buildingId?: string | null;
  readonly floorId?: string | null;
  readonly roomId?: string | null;
  readonly startDate: Date;
  readonly endDate: Date;
  readonly progress?: string;
  readonly status?: ScheduleActivityStatus;
  readonly isMilestone?: boolean;
  readonly sortOrder?: number;
}

export interface UpdateScheduleActivityInput {
  readonly code?: string;
  readonly name?: string;
  readonly description?: string | null;
  readonly parentId?: string | null;
  readonly lotId?: string | null;
  readonly buildingId?: string | null;
  readonly floorId?: string | null;
  readonly roomId?: string | null;
  readonly startDate?: Date;
  readonly endDate?: Date;
  readonly progress?: string;
  readonly status?: ScheduleActivityStatus;
  readonly isMilestone?: boolean;
  readonly sortOrder?: number;
}

export interface CreateScheduleDependencyInput {
  readonly predecessorId: string;
  readonly successorId: string;
  readonly type?: DependencyType;
  readonly lagDays?: number;
}

export interface ScheduleActivityRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly parentId: string | null;
  readonly lotId: string | null;
  readonly buildingId: string | null;
  readonly floorId: string | null;
  readonly roomId: string | null;
  readonly code: string;
  readonly name: string;
  readonly description: string | null;
  readonly startDate: string;
  readonly endDate: string;
  readonly progress: string;
  readonly status: ScheduleActivityStatus;
  readonly isMilestone: boolean;
  readonly sortOrder: number;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ScheduleDependencyRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly predecessorId: string;
  readonly successorId: string;
  readonly type: DependencyType;
  readonly lagDays: number;
  readonly createdAt: string;
}

export interface CriticalPathActivity extends ScheduleActivityRecord {
  readonly durationDays: number;
  readonly earlyStart: number;
  readonly earlyFinish: number;
  readonly lateStart: number;
  readonly lateFinish: number;
  readonly totalFloat: number;
  readonly isCritical: boolean;
}

export interface CriticalPathResult {
  readonly activities: readonly CriticalPathActivity[];
  readonly dependencies: readonly ScheduleDependencyRecord[];
  readonly projectDurationDays: number;
  readonly criticalPath: readonly string[];
  readonly generatedAt: string;
}

export interface ListScheduleActivitiesOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly search?: string;
  readonly status?: ScheduleActivityStatus;
  readonly lotId?: string;
  readonly buildingId?: string;
}

type ActivityRow = typeof scheduleActivities.$inferSelect;
type DependencyRow = typeof scheduleDependencies.$inferSelect;

const DAY_MS = 86_400_000;

function mapActivity(row: ActivityRow): ScheduleActivityRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    parentId: row.parentId,
    lotId: row.lotId,
    buildingId: row.buildingId,
    floorId: row.floorId,
    roomId: row.roomId,
    code: row.code,
    name: row.name,
    description: row.description,
    startDate: row.startDate.toISOString(),
    endDate: row.endDate.toISOString(),
    progress: row.progress,
    status: row.status,
    isMilestone: row.isMilestone,
    sortOrder: row.sortOrder,
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapDependency(row: DependencyRow): ScheduleDependencyRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    predecessorId: row.predecessorId,
    successorId: row.successorId,
    type: row.type,
    lagDays: row.lagDays,
    createdAt: row.createdAt.toISOString(),
  };
}

async function loadActivityRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  activityId: string,
): Promise<ActivityRow> {
  const [row] = await tx
    .select()
    .from(scheduleActivities)
    .where(
      and(
        eq(scheduleActivities.tenantId, tenantId),
        eq(scheduleActivities.projectId, projectId),
        eq(scheduleActivities.id, activityId),
        isNull(scheduleActivities.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('ACTIVITY_NOT_FOUND', 'Schedule activity not found', 404);
  }
  return row;
}

async function assertHierarchy(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  input: {
    readonly parentId?: string | null;
    readonly lotId?: string | null;
    readonly buildingId?: string | null;
    readonly floorId?: string | null;
    readonly roomId?: string | null;
  },
): Promise<void> {
  if (input.parentId) {
    await loadActivityRow(tx, tenantId, projectId, input.parentId);
  }
  if (input.lotId) {
    const [lot] = await tx
      .select({ id: lots.id })
      .from(lots)
      .where(
        and(
          eq(lots.tenantId, tenantId),
          eq(lots.projectId, projectId),
          eq(lots.id, input.lotId),
          isNull(lots.deletedAt),
        ),
      )
      .limit(1);
    if (!lot) {
      throw new DomainError('LOT_NOT_FOUND', 'Lot not found', 404);
    }
  }
  if (input.buildingId) {
    const [building] = await tx
      .select({ id: buildings.id })
      .from(buildings)
      .where(
        and(
          eq(buildings.tenantId, tenantId),
          eq(buildings.projectId, projectId),
          eq(buildings.id, input.buildingId),
          isNull(buildings.deletedAt),
        ),
      )
      .limit(1);
    if (!building) {
      throw new DomainError('BUILDING_NOT_FOUND', 'Building not found', 404);
    }
  }
  if (input.floorId) {
    const [floor] = await tx
      .select({ id: floors.id })
      .from(floors)
      .where(
        and(
          eq(floors.tenantId, tenantId),
          eq(floors.projectId, projectId),
          eq(floors.id, input.floorId),
          isNull(floors.deletedAt),
        ),
      )
      .limit(1);
    if (!floor) {
      throw new DomainError('FLOOR_NOT_FOUND', 'Floor not found', 404);
    }
  }
  if (input.roomId) {
    const [room] = await tx
      .select({ id: rooms.id })
      .from(rooms)
      .where(
        and(
          eq(rooms.tenantId, tenantId),
          eq(rooms.projectId, projectId),
          eq(rooms.id, input.roomId),
          isNull(rooms.deletedAt),
        ),
      )
      .limit(1);
    if (!room) {
      throw new DomainError('ROOM_NOT_FOUND', 'Room not found', 404);
    }
  }
}

export async function listScheduleActivities(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: ListScheduleActivitiesOptions,
): Promise<PageResult<ScheduleActivityRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(scheduleActivities.tenantId, tenantId),
      eq(scheduleActivities.projectId, projectId),
      isNull(scheduleActivities.deletedAt),
    ];
    if (options.status) {
      conditions.push(eq(scheduleActivities.status, options.status));
    }
    if (options.lotId) {
      conditions.push(eq(scheduleActivities.lotId, options.lotId));
    }
    if (options.buildingId) {
      conditions.push(eq(scheduleActivities.buildingId, options.buildingId));
    }
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(
        ilike(scheduleActivities.code, pattern),
        ilike(scheduleActivities.name, pattern),
      );
      if (search) {
        conditions.push(search);
      }
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(scheduleActivities)
        .where(where)
        .orderBy(scheduleActivities.sortOrder, scheduleActivities.startDate, scheduleActivities.id)
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(scheduleActivities)
        .where(where),
    ]);
    return {
      items: rows.map(mapActivity),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function getScheduleActivity(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  activityId: string,
): Promise<ScheduleActivityRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const row = await loadActivityRow(tx, tenantId, projectId, activityId);
    return mapActivity(row);
  });
}

export async function createScheduleActivity(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateScheduleActivityInput,
): Promise<ScheduleActivityRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      await assertHierarchy(tx, tenantId, projectId, input);
      const activityId = newId();
      await tx.insert(scheduleActivities).values({
        id: activityId,
        tenantId,
        projectId,
        parentId: input.parentId ?? null,
        lotId: input.lotId ?? null,
        buildingId: input.buildingId ?? null,
        floorId: input.floorId ?? null,
        roomId: input.roomId ?? null,
        code: input.code,
        name: input.name,
        description: input.description ?? null,
        startDate: input.startDate,
        endDate: input.endDate,
        progress: input.progress ?? '0',
        status: input.status ?? 'not_started',
        isMilestone: input.isMilestone ?? false,
        sortOrder: input.sortOrder ?? 0,
        createdBy: userId,
        updatedBy: userId,
      });
      const row = await loadActivityRow(tx, tenantId, projectId, activityId);
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'schedule_activity.created',
        resourceType: 'schedule_activity',
        resourceId: activityId,
        after: {
          code: input.code,
          name: input.name,
          startDate: input.startDate.toISOString(),
          endDate: input.endDate.toISOString(),
          progress: input.progress ?? '0',
          status: input.status ?? 'not_started',
        },
      });
      return mapActivity(row);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'schedule_activities_tenant_project_code_uq')) {
      throw new DomainError('ACTIVITY_CODE_TAKEN', 'Activity code is already in use', 409);
    }
    throw error;
  }
}

export async function updateScheduleActivity(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  activityId: string,
  input: UpdateScheduleActivityInput,
): Promise<ScheduleActivityRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const before = await loadActivityRow(tx, tenantId, projectId, activityId);
      await assertHierarchy(tx, tenantId, projectId, input);
      const values: Partial<typeof scheduleActivities.$inferInsert> = { updatedBy: userId };
      if (input.code !== undefined) values.code = input.code;
      if (input.name !== undefined) values.name = input.name;
      if (input.description !== undefined) values.description = input.description;
      if (input.parentId !== undefined) values.parentId = input.parentId;
      if (input.lotId !== undefined) values.lotId = input.lotId;
      if (input.buildingId !== undefined) values.buildingId = input.buildingId;
      if (input.floorId !== undefined) values.floorId = input.floorId;
      if (input.roomId !== undefined) values.roomId = input.roomId;
      if (input.startDate !== undefined) values.startDate = input.startDate;
      if (input.endDate !== undefined) values.endDate = input.endDate;
      if (input.progress !== undefined) values.progress = input.progress;
      if (input.status !== undefined) values.status = input.status;
      if (input.isMilestone !== undefined) values.isMilestone = input.isMilestone;
      if (input.sortOrder !== undefined) values.sortOrder = input.sortOrder;

      const [after] = await tx
        .update(scheduleActivities)
        .set(values)
        .where(
          and(
            eq(scheduleActivities.tenantId, tenantId),
            eq(scheduleActivities.projectId, projectId),
            eq(scheduleActivities.id, activityId),
          ),
        )
        .returning();
      if (!after) {
        throw new DomainError('ACTIVITY_NOT_FOUND', 'Schedule activity not found', 404);
      }
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'schedule_activity.updated',
        resourceType: 'schedule_activity',
        resourceId: activityId,
        before: {
          progress: before.progress,
          status: before.status,
          startDate: before.startDate.toISOString(),
          endDate: before.endDate.toISOString(),
        },
        after: {
          progress: after.progress,
          status: after.status,
          startDate: after.startDate.toISOString(),
          endDate: after.endDate.toISOString(),
        },
      });
      return mapActivity(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'schedule_activities_tenant_project_code_uq')) {
      throw new DomainError('ACTIVITY_CODE_TAKEN', 'Activity code is already in use', 409);
    }
    throw error;
  }
}

export async function listScheduleDependencies(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<readonly ScheduleDependencyRecord[]> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const rows = await tx
      .select()
      .from(scheduleDependencies)
      .where(
        and(
          eq(scheduleDependencies.tenantId, tenantId),
          eq(scheduleDependencies.projectId, projectId),
        ),
      )
      .orderBy(scheduleDependencies.createdAt);
    return rows.map(mapDependency);
  });
}

export async function createScheduleDependency(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateScheduleDependencyInput,
): Promise<ScheduleDependencyRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      await loadActivityRow(tx, tenantId, projectId, input.predecessorId);
      await loadActivityRow(tx, tenantId, projectId, input.successorId);
      const existing = await tx
        .select({
          predecessorId: scheduleDependencies.predecessorId,
          successorId: scheduleDependencies.successorId,
        })
        .from(scheduleDependencies)
        .where(
          and(
            eq(scheduleDependencies.tenantId, tenantId),
            eq(scheduleDependencies.projectId, projectId),
          ),
        );
      assertNoCycle(existing, input.predecessorId, input.successorId);
      const dependencyId = newId();
      await tx.insert(scheduleDependencies).values({
        id: dependencyId,
        tenantId,
        projectId,
        predecessorId: input.predecessorId,
        successorId: input.successorId,
        type: input.type ?? 'FS',
        lagDays: input.lagDays ?? 0,
        createdBy: userId,
        updatedBy: userId,
      });
      const [row] = await tx
        .select()
        .from(scheduleDependencies)
        .where(eq(scheduleDependencies.id, dependencyId))
        .limit(1);
      if (!row) {
        throw new DomainError('DEPENDENCY_NOT_FOUND', 'Dependency not found', 404);
      }
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'schedule_dependency.created',
        resourceType: 'schedule_dependency',
        resourceId: dependencyId,
        after: {
          predecessorId: input.predecessorId,
          successorId: input.successorId,
          type: input.type ?? 'FS',
          lagDays: input.lagDays ?? 0,
        },
      });
      return mapDependency(row);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'schedule_dependencies_tenant_project_pair_uq')) {
      throw new DomainError('DEPENDENCY_EXISTS', 'This dependency already exists', 409);
    }
    throw error;
  }
}

export async function deleteScheduleDependency(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  dependencyId: string,
): Promise<void> {
  await db.withTenant(tenantId, userId, async (tx) => {
    const [deleted] = await tx
      .delete(scheduleDependencies)
      .where(
        and(
          eq(scheduleDependencies.tenantId, tenantId),
          eq(scheduleDependencies.projectId, projectId),
          eq(scheduleDependencies.id, dependencyId),
        ),
      )
      .returning();
    if (!deleted) {
      throw new DomainError('DEPENDENCY_NOT_FOUND', 'Dependency not found', 404);
    }
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'schedule_dependency.deleted',
      resourceType: 'schedule_dependency',
      resourceId: dependencyId,
      before: {
        predecessorId: deleted.predecessorId,
        successorId: deleted.successorId,
      },
    });
  });
}

function assertNoCycle(
  edges: readonly { readonly predecessorId: string; readonly successorId: string }[],
  predecessorId: string,
  successorId: string,
): void {
  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    const list = adjacency.get(edge.predecessorId) ?? [];
    list.push(edge.successorId);
    adjacency.set(edge.predecessorId, list);
  }
  const stack = [successorId];
  const visited = new Set<string>();
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) {
      continue;
    }
    if (current === predecessorId) {
      throw new DomainError('DEPENDENCY_CYCLE', 'This dependency would create a cycle', 409);
    }
    if (visited.has(current)) {
      continue;
    }
    visited.add(current);
    stack.push(...(adjacency.get(current) ?? []));
  }
}

function daysBetween(start: Date, end: Date): number {
  return Math.max(1, Math.round((end.getTime() - start.getTime()) / DAY_MS) + 1);
}

function addDays(start: Date, days: number): Date {
  return new Date(start.getTime() + days * DAY_MS);
}

export async function getCriticalPath(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<CriticalPathResult> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const [activityRows, dependencyRows] = await Promise.all([
      tx
        .select()
        .from(scheduleActivities)
        .where(
          and(
            eq(scheduleActivities.tenantId, tenantId),
            eq(scheduleActivities.projectId, projectId),
            isNull(scheduleActivities.deletedAt),
          ),
        )
        .orderBy(scheduleActivities.sortOrder, scheduleActivities.startDate),
      tx
        .select()
        .from(scheduleDependencies)
        .where(
          and(
            eq(scheduleDependencies.tenantId, tenantId),
            eq(scheduleDependencies.projectId, projectId),
          ),
        ),
    ]);

    const activities = activityRows.filter((activity) => activity.status !== 'cancelled');
    if (activities.length === 0) {
      return {
        activities: [],
        dependencies: [],
        projectDurationDays: 0,
        criticalPath: [],
        generatedAt: new Date().toISOString(),
      };
    }

    const byId = new Map(activities.map((activity) => [activity.id, activity]));
    const durationById = new Map(
      activities.map((activity) => [
        activity.id,
        activity.isMilestone ? 0 : daysBetween(activity.startDate, activity.endDate),
      ]),
    );
    const incoming = new Map<string, DependencyRow[]>();
    const outgoing = new Map<string, DependencyRow[]>();
    for (const activity of activities) {
      incoming.set(activity.id, []);
      outgoing.set(activity.id, []);
    }
    for (const dependency of dependencyRows) {
      if (!byId.has(dependency.predecessorId) || !byId.has(dependency.successorId)) {
        continue;
      }
      incoming.get(dependency.successorId)?.push(dependency);
      outgoing.get(dependency.predecessorId)?.push(dependency);
    }

    const indegree = new Map<string, number>();
    for (const activity of activities) {
      indegree.set(activity.id, incoming.get(activity.id)?.length ?? 0);
    }
    const queue = activities
      .filter((activity) => (indegree.get(activity.id) ?? 0) === 0)
      .map((activity) => activity.id);
    const order: string[] = [];
    while (queue.length > 0) {
      const current = queue.shift();
      if (!current) {
        continue;
      }
      order.push(current);
      for (const dependency of outgoing.get(current) ?? []) {
        const next = indegree.get(dependency.successorId) ?? 0;
        indegree.set(dependency.successorId, next - 1);
        if (next - 1 === 0) {
          queue.push(dependency.successorId);
        }
      }
    }
    if (order.length !== activities.length) {
      throw new DomainError('DEPENDENCY_CYCLE', 'The schedule contains a dependency cycle', 409);
    }

    const earlyStart = new Map<string, number>();
    const earlyFinish = new Map<string, number>();
    for (const activityId of order) {
      const duration = durationById.get(activityId) ?? 0;
      let start = 0;
      for (const dependency of incoming.get(activityId) ?? []) {
        const predecessorStart = earlyStart.get(dependency.predecessorId) ?? 0;
        const predecessorFinish = earlyFinish.get(dependency.predecessorId) ?? 0;
        const candidate =
          dependency.type === 'FS'
            ? predecessorFinish + dependency.lagDays
            : dependency.type === 'SS'
              ? predecessorStart + dependency.lagDays
              : dependency.type === 'FF'
                ? predecessorFinish + dependency.lagDays - duration
                : predecessorStart + dependency.lagDays - duration;
        start = Math.max(start, candidate);
      }
      earlyStart.set(activityId, start);
      earlyFinish.set(activityId, start + duration);
    }

    const projectDuration = Math.max(
      ...activities.map((activity) => earlyFinish.get(activity.id) ?? 0),
    );
    const lateFinish = new Map<string, number>();
    const lateStart = new Map<string, number>();
    for (const activityId of [...order].reverse()) {
      const duration = durationById.get(activityId) ?? 0;
      const successors = outgoing.get(activityId) ?? [];
      let finish = projectDuration;
      for (const dependency of successors) {
        const successorStart = lateStart.get(dependency.successorId) ?? projectDuration;
        const successorFinish = lateFinish.get(dependency.successorId) ?? projectDuration;
        const candidate =
          dependency.type === 'FS'
            ? successorStart - dependency.lagDays
            : dependency.type === 'SS'
              ? successorStart - dependency.lagDays + duration
              : dependency.type === 'FF'
                ? successorFinish - dependency.lagDays
                : successorFinish - dependency.lagDays + duration;
        finish = Math.min(finish, candidate);
      }
      lateFinish.set(activityId, finish);
      lateStart.set(activityId, finish - duration);
    }

    const projectStart = new Date(
      Math.min(...activities.map((activity) => activity.startDate.getTime())),
    );
    const resultActivities = activities.map((activity) => {
      const duration = durationById.get(activity.id) ?? 0;
      const es = earlyStart.get(activity.id) ?? 0;
      const ls = lateStart.get(activity.id) ?? 0;
      const float = ls - es;
      return {
        ...mapActivity(activity),
        durationDays: duration,
        earlyStart: es,
        earlyFinish: earlyFinish.get(activity.id) ?? 0,
        lateStart: ls,
        lateFinish: lateFinish.get(activity.id) ?? 0,
        totalFloat: float,
        isCritical: float <= CRITICAL_PATH_TOLERANCE_DAYS,
        startDate: addDays(projectStart, es).toISOString(),
        endDate: addDays(projectStart, (earlyFinish.get(activity.id) ?? 0) - 1).toISOString(),
      };
    });
    const criticalPath = resultActivities
      .filter((activity) => activity.isCritical)
      .sort((a, b) => a.earlyStart - b.earlyStart)
      .map((activity) => activity.id);

    return {
      activities: resultActivities,
      dependencies: dependencyRows.map(mapDependency),
      projectDurationDays: projectDuration,
      criticalPath,
      generatedAt: new Date().toISOString(),
    };
  });
}

export async function listAllScheduleActivities(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<readonly ScheduleActivityRecord[]> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const rows = await tx
      .select()
      .from(scheduleActivities)
      .where(
        and(
          eq(scheduleActivities.tenantId, tenantId),
          eq(scheduleActivities.projectId, projectId),
          isNull(scheduleActivities.deletedAt),
        ),
      )
      .orderBy(desc(scheduleActivities.startDate), scheduleActivities.id);
    return rows.map(mapActivity);
  });
}
