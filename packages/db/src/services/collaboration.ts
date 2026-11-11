import {
  DomainError,
  newId,
  type DecisionStatus,
  type MeetingStatus,
  type MeetingType,
  type TaskPriority,
  type TaskSource,
  type TaskStatus,
} from '@p01/shared';
import { and, desc, eq, ilike, isNull, lt, ne, or, sql } from 'drizzle-orm';
import type { AppTransaction, Database } from '../database';
import { decisions, memberships, meetings, tasks } from '../schema';
import { appendAudit } from './audit';
import { loadDocumentRow } from './documents';
import { createNotification } from './notifications';
import { isUniqueViolation, loadProjectRow } from './projects';

export interface CreateMeetingInput {
  readonly reference: string;
  readonly title: string;
  readonly type?: MeetingType;
  readonly status?: MeetingStatus;
  readonly scheduledAt: Date;
  readonly location?: string | null;
  readonly agenda?: string | null;
  readonly attendees?: readonly Record<string, unknown>[];
  readonly notes?: string | null;
  readonly minutesDocumentId?: string | null;
}

export interface UpdateMeetingInput {
  readonly reference?: string;
  readonly title?: string;
  readonly type?: MeetingType;
  readonly status?: MeetingStatus;
  readonly scheduledAt?: Date;
  readonly location?: string | null;
  readonly agenda?: string | null;
  readonly attendees?: readonly Record<string, unknown>[];
  readonly notes?: string | null;
  readonly minutesDocumentId?: string | null;
}

export interface DecisionTaskInput {
  readonly title?: string;
  readonly description?: string | null;
  readonly assigneeId: string;
  readonly dueDate: Date;
  readonly priority?: TaskPriority;
}

export interface CreateDecisionInput {
  readonly reference: string;
  readonly title: string;
  readonly description?: string | null;
  readonly status?: DecisionStatus;
  readonly meetingId?: string | null;
  readonly ownerId?: string | null;
  readonly dueDate?: Date | null;
  readonly decidedAt?: Date | null;
  readonly task?: DecisionTaskInput | null;
}

export interface UpdateDecisionInput {
  readonly reference?: string;
  readonly title?: string;
  readonly description?: string | null;
  readonly status?: DecisionStatus;
  readonly meetingId?: string | null;
  readonly ownerId?: string | null;
  readonly dueDate?: Date | null;
  readonly decidedAt?: Date;
}

export interface CreateTaskInput {
  readonly reference: string;
  readonly title: string;
  readonly description?: string | null;
  readonly status?: TaskStatus;
  readonly priority?: TaskPriority;
  readonly assigneeId?: string | null;
  readonly dueDate?: Date | null;
  readonly source?: TaskSource;
  readonly sourceId?: string | null;
  readonly meetingId?: string | null;
  readonly decisionId?: string | null;
}

export interface UpdateTaskInput {
  readonly reference?: string;
  readonly title?: string;
  readonly description?: string | null;
  readonly status?: TaskStatus;
  readonly priority?: TaskPriority;
  readonly assigneeId?: string | null;
  readonly dueDate?: Date | null;
}

export interface MeetingRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly reference: string;
  readonly title: string;
  readonly type: MeetingType;
  readonly status: MeetingStatus;
  readonly scheduledAt: string;
  readonly location: string | null;
  readonly agenda: string | null;
  readonly attendees: readonly Record<string, unknown>[];
  readonly notes: string | null;
  readonly minutesDocumentId: string | null;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface DecisionRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly meetingId: string | null;
  readonly reference: string;
  readonly title: string;
  readonly description: string | null;
  readonly status: DecisionStatus;
  readonly ownerId: string | null;
  readonly dueDate: string | null;
  readonly decidedAt: string;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface TaskRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly reference: string;
  readonly title: string;
  readonly description: string | null;
  readonly status: TaskStatus;
  readonly priority: TaskPriority;
  readonly assigneeId: string | null;
  readonly dueDate: string | null;
  readonly completedAt: string | null;
  readonly source: TaskSource;
  readonly sourceId: string | null;
  readonly meetingId: string | null;
  readonly decisionId: string | null;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface DecisionDetail extends DecisionRecord {
  readonly tasks: readonly TaskRecord[];
}

export interface ListMeetingsOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly status?: MeetingStatus;
  readonly type?: MeetingType;
  readonly from?: Date;
  readonly to?: Date;
  readonly search?: string;
}

export interface ListDecisionsOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly status?: DecisionStatus;
  readonly meetingId?: string;
  readonly ownerId?: string;
  readonly search?: string;
}

export interface ListTasksOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly status?: TaskStatus;
  readonly priority?: TaskPriority;
  readonly assigneeId?: string;
  readonly meetingId?: string;
  readonly decisionId?: string;
  readonly overdue?: boolean;
  readonly search?: string;
}

export interface CollaborationPage<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
}

type MeetingRow = typeof meetings.$inferSelect;
type DecisionRow = typeof decisions.$inferSelect;
type TaskRow = typeof tasks.$inferSelect;

function mapMeeting(row: MeetingRow): MeetingRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    reference: row.reference,
    title: row.title,
    type: row.type,
    status: row.status,
    scheduledAt: row.scheduledAt.toISOString(),
    location: row.location,
    agenda: row.agenda,
    attendees: row.attendees,
    notes: row.notes,
    minutesDocumentId: row.minutesDocumentId,
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapDecision(row: DecisionRow): DecisionRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    meetingId: row.meetingId,
    reference: row.reference,
    title: row.title,
    description: row.description,
    status: row.status,
    ownerId: row.ownerId,
    dueDate: row.dueDate?.toISOString() ?? null,
    decidedAt: row.decidedAt.toISOString(),
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapTask(row: TaskRow): TaskRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    reference: row.reference,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    assigneeId: row.assigneeId,
    dueDate: row.dueDate?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    source: row.source,
    sourceId: row.sourceId,
    meetingId: row.meetingId,
    decisionId: row.decisionId,
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function loadMeetingRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  meetingId: string,
): Promise<MeetingRow> {
  const [meeting] = await tx
    .select()
    .from(meetings)
    .where(
      and(
        eq(meetings.tenantId, tenantId),
        eq(meetings.projectId, projectId),
        eq(meetings.id, meetingId),
        isNull(meetings.deletedAt),
      ),
    )
    .limit(1);
  if (!meeting) {
    throw new DomainError('MEETING_NOT_FOUND', 'Meeting not found', 404);
  }
  return meeting;
}

async function loadDecisionRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  decisionId: string,
): Promise<DecisionRow> {
  const [decision] = await tx
    .select()
    .from(decisions)
    .where(
      and(
        eq(decisions.tenantId, tenantId),
        eq(decisions.projectId, projectId),
        eq(decisions.id, decisionId),
        isNull(decisions.deletedAt),
      ),
    )
    .limit(1);
  if (!decision) {
    throw new DomainError('DECISION_NOT_FOUND', 'Decision not found', 404);
  }
  return decision;
}

async function loadTaskRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  taskId: string,
): Promise<TaskRow> {
  const [task] = await tx
    .select()
    .from(tasks)
    .where(
      and(
        eq(tasks.tenantId, tenantId),
        eq(tasks.projectId, projectId),
        eq(tasks.id, taskId),
        isNull(tasks.deletedAt),
      ),
    )
    .limit(1);
  if (!task) {
    throw new DomainError('TASK_NOT_FOUND', 'Task not found', 404);
  }
  return task;
}

async function assertActiveTenantUser(
  tx: AppTransaction,
  tenantId: string,
  targetUserId: string,
): Promise<void> {
  const [membership] = await tx
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      and(
        eq(memberships.tenantId, tenantId),
        eq(memberships.userId, targetUserId),
        eq(memberships.status, 'active'),
        isNull(memberships.deletedAt),
      ),
    )
    .limit(1);
  if (!membership) {
    throw new DomainError('USER_NOT_FOUND', 'User is not an active member of this tenant', 404);
  }
}

async function nextTaskReference(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  base: string,
): Promise<string> {
  const prefix = base.slice(0, 32);
  for (let attempt = 1; attempt <= 50; attempt += 1) {
    const candidate = attempt === 1 ? `${prefix}-T` : `${prefix}-T${attempt}`;
    const [existing] = await tx
      .select({ id: tasks.id })
      .from(tasks)
      .where(
        and(
          eq(tasks.tenantId, tenantId),
          eq(tasks.projectId, projectId),
          sql`lower(${tasks.reference}) = lower(${candidate})`,
          isNull(tasks.deletedAt),
        ),
      )
      .limit(1);
    if (!existing) {
      return candidate;
    }
  }
  throw new DomainError('CONFLICT', 'Unable to allocate a task reference', 409);
}

async function insertTask(
  tx: AppTransaction,
  tenantId: string,
  userId: string,
  projectId: string,
  input: {
    readonly reference: string;
    readonly title: string;
    readonly description?: string | null;
    readonly status?: TaskStatus;
    readonly priority?: TaskPriority;
    readonly assigneeId?: string | null;
    readonly dueDate?: Date | null;
    readonly source?: TaskSource;
    readonly sourceId?: string | null;
    readonly meetingId?: string | null;
    readonly decisionId?: string | null;
  },
): Promise<TaskRecord> {
  const taskId = newId();
  const status = input.status ?? 'todo';
  await tx.insert(tasks).values({
    id: taskId,
    tenantId,
    projectId,
    reference: input.reference,
    title: input.title,
    description: input.description ?? null,
    status,
    priority: input.priority ?? 'medium',
    assigneeId: input.assigneeId ?? null,
    dueDate: input.dueDate ?? null,
    completedAt: status === 'done' ? new Date() : null,
    source: input.source ?? 'manual',
    sourceId: input.sourceId ?? null,
    meetingId: input.meetingId ?? null,
    decisionId: input.decisionId ?? null,
    createdBy: userId,
    updatedBy: userId,
  });

  if (input.assigneeId && input.assigneeId !== userId) {
    await createNotification(tx, {
      tenantId,
      userId: input.assigneeId,
      projectId,
      type: 'task.assigned',
      data: {
        taskId,
        reference: input.reference,
        title: input.title,
        dueDate: input.dueDate?.toISOString() ?? null,
      },
      severity: 'info',
      actorUserId: userId,
    });
  }

  await appendAudit(tx, {
    tenantId,
    projectId,
    actorUserId: userId,
    action: 'task.created',
    resourceType: 'task',
    resourceId: taskId,
    after: {
      reference: input.reference,
      title: input.title,
      status,
      priority: input.priority ?? 'medium',
      source: input.source ?? 'manual',
      sourceId: input.sourceId ?? null,
      assigneeId: input.assigneeId ?? null,
    },
  });

  return mapTask(await loadTaskRow(tx, tenantId, projectId, taskId));
}

export async function createMeeting(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateMeetingInput,
): Promise<MeetingRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      if (input.minutesDocumentId) {
        await loadDocumentRow(tx, tenantId, projectId, input.minutesDocumentId);
      }

      const meetingId = newId();
      await tx.insert(meetings).values({
        id: meetingId,
        tenantId,
        projectId,
        reference: input.reference,
        title: input.title,
        type: input.type ?? 'coordination',
        status: input.status ?? 'scheduled',
        scheduledAt: input.scheduledAt,
        location: input.location ?? null,
        agenda: input.agenda ?? null,
        attendees: input.attendees ?? [],
        notes: input.notes ?? null,
        minutesDocumentId: input.minutesDocumentId ?? null,
        createdBy: userId,
        updatedBy: userId,
      });

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'meeting.created',
        resourceType: 'meeting',
        resourceId: meetingId,
        after: {
          reference: input.reference,
          title: input.title,
          type: input.type ?? 'coordination',
          scheduledAt: input.scheduledAt.toISOString(),
        },
      });

      return mapMeeting(await loadMeetingRow(tx, tenantId, projectId, meetingId));
    });
  } catch (error) {
    if (isUniqueViolation(error, 'meetings_tenant_project_reference_uq')) {
      throw new DomainError('MEETING_REFERENCE_TAKEN', 'Meeting reference is already in use', 409);
    }
    throw error;
  }
}

export async function listMeetings(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: ListMeetingsOptions,
): Promise<CollaborationPage<MeetingRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(meetings.tenantId, tenantId),
      eq(meetings.projectId, projectId),
      isNull(meetings.deletedAt),
    ];
    if (options.status) conditions.push(eq(meetings.status, options.status));
    if (options.type) conditions.push(eq(meetings.type, options.type));
    if (options.from) conditions.push(sql`${meetings.scheduledAt} >= ${options.from}`);
    if (options.to) conditions.push(sql`${meetings.scheduledAt} <= ${options.to}`);
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(ilike(meetings.reference, pattern), ilike(meetings.title, pattern));
      if (search) conditions.push(search);
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(meetings)
        .where(where)
        .orderBy(desc(meetings.scheduledAt), desc(meetings.id))
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(meetings)
        .where(where),
    ]);
    return {
      items: rows.map(mapMeeting),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function getMeeting(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  meetingId: string,
): Promise<MeetingRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    return mapMeeting(await loadMeetingRow(tx, tenantId, projectId, meetingId));
  });
}

export async function updateMeeting(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  meetingId: string,
  input: UpdateMeetingInput,
): Promise<MeetingRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const before = await loadMeetingRow(tx, tenantId, projectId, meetingId);
      if (input.minutesDocumentId) {
        await loadDocumentRow(tx, tenantId, projectId, input.minutesDocumentId);
      }

      const values: Partial<typeof meetings.$inferInsert> = { updatedBy: userId };
      if (input.reference !== undefined) values.reference = input.reference;
      if (input.title !== undefined) values.title = input.title;
      if (input.type !== undefined) values.type = input.type;
      if (input.status !== undefined) values.status = input.status;
      if (input.scheduledAt !== undefined) values.scheduledAt = input.scheduledAt;
      if (input.location !== undefined) values.location = input.location;
      if (input.agenda !== undefined) values.agenda = input.agenda;
      if (input.attendees !== undefined) values.attendees = input.attendees;
      if (input.notes !== undefined) values.notes = input.notes;
      if (input.minutesDocumentId !== undefined) {
        values.minutesDocumentId = input.minutesDocumentId;
      }

      const [after] = await tx
        .update(meetings)
        .set(values)
        .where(
          and(
            eq(meetings.tenantId, tenantId),
            eq(meetings.projectId, projectId),
            eq(meetings.id, meetingId),
          ),
        )
        .returning();
      if (!after) {
        throw new DomainError('MEETING_NOT_FOUND', 'Meeting not found', 404);
      }

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'meeting.updated',
        resourceType: 'meeting',
        resourceId: meetingId,
        before: mapMeeting(before) as unknown as Record<string, unknown>,
        after: mapMeeting(after) as unknown as Record<string, unknown>,
      });

      return mapMeeting(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'meetings_tenant_project_reference_uq')) {
      throw new DomainError('MEETING_REFERENCE_TAKEN', 'Meeting reference is already in use', 409);
    }
    throw error;
  }
}

export async function createDecision(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateDecisionInput,
): Promise<DecisionDetail> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      if (input.meetingId) {
        await loadMeetingRow(tx, tenantId, projectId, input.meetingId);
      }
      if (input.ownerId) {
        await assertActiveTenantUser(tx, tenantId, input.ownerId);
      }
      if (input.task) {
        await assertActiveTenantUser(tx, tenantId, input.task.assigneeId);
      }

      const decisionId = newId();
      await tx.insert(decisions).values({
        id: decisionId,
        tenantId,
        projectId,
        meetingId: input.meetingId ?? null,
        reference: input.reference,
        title: input.title,
        description: input.description ?? null,
        status: input.status ?? 'open',
        ownerId: input.ownerId ?? null,
        dueDate: input.dueDate ?? null,
        decidedAt: input.decidedAt ?? new Date(),
        createdBy: userId,
        updatedBy: userId,
      });

      let createdTask: TaskRecord | null = null;
      if (input.task) {
        const reference = await nextTaskReference(tx, tenantId, projectId, input.reference);
        createdTask = await insertTask(tx, tenantId, userId, projectId, {
          reference,
          title: input.task.title ?? input.title,
          description: input.task.description ?? input.description ?? null,
          priority: input.task.priority ?? 'medium',
          assigneeId: input.task.assigneeId,
          dueDate: input.task.dueDate,
          source: 'decision',
          sourceId: decisionId,
          meetingId: input.meetingId ?? null,
          decisionId,
        });
      }

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'decision.created',
        resourceType: 'decision',
        resourceId: decisionId,
        after: {
          reference: input.reference,
          title: input.title,
          status: input.status ?? 'open',
          meetingId: input.meetingId ?? null,
          ownerId: input.ownerId ?? null,
          taskId: createdTask?.id ?? null,
        },
      });

      if (input.ownerId && input.ownerId !== userId) {
        await createNotification(tx, {
          tenantId,
          userId: input.ownerId,
          projectId,
          type: 'decision.assigned',
          data: {
            decisionId,
            reference: input.reference,
            title: input.title,
            dueDate: input.dueDate?.toISOString() ?? null,
          },
          severity: 'info',
          actorUserId: userId,
        });
      }

      const decision = await loadDecisionRow(tx, tenantId, projectId, decisionId);
      return { ...mapDecision(decision), tasks: createdTask ? [createdTask] : [] };
    });
  } catch (error) {
    if (isUniqueViolation(error, 'decisions_tenant_project_reference_uq')) {
      throw new DomainError(
        'DECISION_REFERENCE_TAKEN',
        'Decision reference is already in use',
        409,
      );
    }
    throw error;
  }
}

export async function listDecisions(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: ListDecisionsOptions,
): Promise<CollaborationPage<DecisionRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(decisions.tenantId, tenantId),
      eq(decisions.projectId, projectId),
      isNull(decisions.deletedAt),
    ];
    if (options.status) conditions.push(eq(decisions.status, options.status));
    if (options.meetingId) conditions.push(eq(decisions.meetingId, options.meetingId));
    if (options.ownerId) conditions.push(eq(decisions.ownerId, options.ownerId));
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(ilike(decisions.reference, pattern), ilike(decisions.title, pattern));
      if (search) conditions.push(search);
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(decisions)
        .where(where)
        .orderBy(desc(decisions.decidedAt), desc(decisions.id))
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(decisions)
        .where(where),
    ]);
    return {
      items: rows.map(mapDecision),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function getDecision(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  decisionId: string,
): Promise<DecisionDetail> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const decision = await loadDecisionRow(tx, tenantId, projectId, decisionId);
    const taskRows = await tx
      .select()
      .from(tasks)
      .where(
        and(
          eq(tasks.tenantId, tenantId),
          eq(tasks.projectId, projectId),
          eq(tasks.decisionId, decisionId),
          isNull(tasks.deletedAt),
        ),
      )
      .orderBy(desc(tasks.createdAt), desc(tasks.id));
    return { ...mapDecision(decision), tasks: taskRows.map(mapTask) };
  });
}

export async function updateDecision(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  decisionId: string,
  input: UpdateDecisionInput,
): Promise<DecisionRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const before = await loadDecisionRow(tx, tenantId, projectId, decisionId);
      if (input.meetingId) {
        await loadMeetingRow(tx, tenantId, projectId, input.meetingId);
      }
      if (input.ownerId) {
        await assertActiveTenantUser(tx, tenantId, input.ownerId);
      }

      const values: Partial<typeof decisions.$inferInsert> = { updatedBy: userId };
      if (input.reference !== undefined) values.reference = input.reference;
      if (input.title !== undefined) values.title = input.title;
      if (input.description !== undefined) values.description = input.description;
      if (input.status !== undefined) values.status = input.status;
      if (input.meetingId !== undefined) values.meetingId = input.meetingId;
      if (input.ownerId !== undefined) values.ownerId = input.ownerId;
      if (input.dueDate !== undefined) values.dueDate = input.dueDate;
      if (input.decidedAt !== undefined) values.decidedAt = input.decidedAt;

      const [after] = await tx
        .update(decisions)
        .set(values)
        .where(
          and(
            eq(decisions.tenantId, tenantId),
            eq(decisions.projectId, projectId),
            eq(decisions.id, decisionId),
          ),
        )
        .returning();
      if (!after) {
        throw new DomainError('DECISION_NOT_FOUND', 'Decision not found', 404);
      }

      if (input.ownerId && input.ownerId !== before.ownerId && input.ownerId !== userId) {
        await createNotification(tx, {
          tenantId,
          userId: input.ownerId,
          projectId,
          type: 'decision.assigned',
          data: {
            decisionId,
            reference: after.reference,
            title: after.title,
            dueDate: after.dueDate?.toISOString() ?? null,
          },
          severity: 'info',
          actorUserId: userId,
        });
      }

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'decision.updated',
        resourceType: 'decision',
        resourceId: decisionId,
        before: mapDecision(before) as unknown as Record<string, unknown>,
        after: mapDecision(after) as unknown as Record<string, unknown>,
      });

      return mapDecision(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'decisions_tenant_project_reference_uq')) {
      throw new DomainError(
        'DECISION_REFERENCE_TAKEN',
        'Decision reference is already in use',
        409,
      );
    }
    throw error;
  }
}

export async function createDecisionTask(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  decisionId: string,
  input: DecisionTaskInput,
): Promise<TaskRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const decision = await loadDecisionRow(tx, tenantId, projectId, decisionId);
      await assertActiveTenantUser(tx, tenantId, input.assigneeId);
      const reference = await nextTaskReference(tx, tenantId, projectId, decision.reference);
      return insertTask(tx, tenantId, userId, projectId, {
        reference,
        title: input.title ?? decision.title,
        description: input.description ?? decision.description ?? null,
        priority: input.priority ?? 'medium',
        assigneeId: input.assigneeId,
        dueDate: input.dueDate,
        source: 'decision',
        sourceId: decisionId,
        meetingId: decision.meetingId,
        decisionId,
      });
    });
  } catch (error) {
    if (isUniqueViolation(error, 'tasks_tenant_project_reference_uq')) {
      throw new DomainError('TASK_REFERENCE_TAKEN', 'Task reference is already in use', 409);
    }
    throw error;
  }
}

export async function createTask(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateTaskInput,
): Promise<TaskRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      if (input.assigneeId) {
        await assertActiveTenantUser(tx, tenantId, input.assigneeId);
      }
      if (input.meetingId) {
        await loadMeetingRow(tx, tenantId, projectId, input.meetingId);
      }
      if (input.decisionId) {
        await loadDecisionRow(tx, tenantId, projectId, input.decisionId);
      }

      return insertTask(tx, tenantId, userId, projectId, {
        reference: input.reference,
        title: input.title,
        description: input.description ?? null,
        status: input.status ?? 'todo',
        priority: input.priority ?? 'medium',
        assigneeId: input.assigneeId ?? null,
        dueDate: input.dueDate ?? null,
        source: input.source ?? 'manual',
        sourceId: input.sourceId ?? null,
        meetingId: input.meetingId ?? null,
        decisionId: input.decisionId ?? null,
      });
    });
  } catch (error) {
    if (isUniqueViolation(error, 'tasks_tenant_project_reference_uq')) {
      throw new DomainError('TASK_REFERENCE_TAKEN', 'Task reference is already in use', 409);
    }
    throw error;
  }
}

export async function listTasks(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: ListTasksOptions,
): Promise<CollaborationPage<TaskRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(tasks.tenantId, tenantId),
      eq(tasks.projectId, projectId),
      isNull(tasks.deletedAt),
    ];
    if (options.status) conditions.push(eq(tasks.status, options.status));
    if (options.priority) conditions.push(eq(tasks.priority, options.priority));
    if (options.assigneeId) conditions.push(eq(tasks.assigneeId, options.assigneeId));
    if (options.meetingId) conditions.push(eq(tasks.meetingId, options.meetingId));
    if (options.decisionId) conditions.push(eq(tasks.decisionId, options.decisionId));
    if (options.overdue) {
      conditions.push(lt(tasks.dueDate, new Date()));
      conditions.push(sql`${tasks.status} not in ('done', 'cancelled')`);
    }
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(ilike(tasks.reference, pattern), ilike(tasks.title, pattern));
      if (search) conditions.push(search);
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(tasks)
        .where(where)
        .orderBy(desc(tasks.createdAt), desc(tasks.id))
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(tasks)
        .where(where),
    ]);
    return {
      items: rows.map(mapTask),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function getTask(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  taskId: string,
): Promise<TaskRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    return mapTask(await loadTaskRow(tx, tenantId, projectId, taskId));
  });
}

export async function updateTask(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  taskId: string,
  input: UpdateTaskInput,
): Promise<TaskRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const before = await loadTaskRow(tx, tenantId, projectId, taskId);
      if (input.assigneeId) {
        await assertActiveTenantUser(tx, tenantId, input.assigneeId);
      }

      const values: Partial<typeof tasks.$inferInsert> = { updatedBy: userId };
      if (input.reference !== undefined) values.reference = input.reference;
      if (input.title !== undefined) values.title = input.title;
      if (input.description !== undefined) values.description = input.description;
      if (input.priority !== undefined) values.priority = input.priority;
      if (input.assigneeId !== undefined) values.assigneeId = input.assigneeId;
      if (input.dueDate !== undefined) values.dueDate = input.dueDate;
      if (input.status !== undefined) {
        values.status = input.status;
        if (input.status === 'done') {
          values.completedAt = before.completedAt ?? new Date();
        } else {
          values.completedAt = null;
        }
      }

      const [after] = await tx
        .update(tasks)
        .set(values)
        .where(
          and(eq(tasks.tenantId, tenantId), eq(tasks.projectId, projectId), eq(tasks.id, taskId)),
        )
        .returning();
      if (!after) {
        throw new DomainError('TASK_NOT_FOUND', 'Task not found', 404);
      }

      if (
        input.assigneeId &&
        input.assigneeId !== before.assigneeId &&
        input.assigneeId !== userId
      ) {
        await createNotification(tx, {
          tenantId,
          userId: input.assigneeId,
          projectId,
          type: 'task.assigned',
          data: {
            taskId,
            reference: after.reference,
            title: after.title,
            dueDate: after.dueDate?.toISOString() ?? null,
          },
          severity: 'info',
          actorUserId: userId,
        });
      }

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'task.updated',
        resourceType: 'task',
        resourceId: taskId,
        before: mapTask(before) as unknown as Record<string, unknown>,
        after: mapTask(after) as unknown as Record<string, unknown>,
      });

      return mapTask(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'tasks_tenant_project_reference_uq')) {
      throw new DomainError('TASK_REFERENCE_TAKEN', 'Task reference is already in use', 409);
    }
    throw error;
  }
}

export async function completeTask(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  taskId: string,
): Promise<TaskRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadTaskRow(tx, tenantId, projectId, taskId);
    if (before.status === 'done') {
      return mapTask(before);
    }
    const now = new Date();
    const [after] = await tx
      .update(tasks)
      .set({ status: 'done', completedAt: now, updatedBy: userId })
      .where(
        and(eq(tasks.tenantId, tenantId), eq(tasks.projectId, projectId), eq(tasks.id, taskId)),
      )
      .returning();
    if (!after) {
      throw new DomainError('TASK_NOT_FOUND', 'Task not found', 404);
    }

    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'task.completed',
      resourceType: 'task',
      resourceId: taskId,
      before: { status: before.status },
      after: { status: 'done', completedAt: now.toISOString() },
    });

    return mapTask(after);
  });
}

export async function countOpenTasksForAssignee(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  assigneeId: string,
): Promise<number> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const [row] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(tasks)
      .where(
        and(
          eq(tasks.tenantId, tenantId),
          eq(tasks.projectId, projectId),
          eq(tasks.assigneeId, assigneeId),
          isNull(tasks.deletedAt),
          ne(tasks.status, 'done'),
          ne(tasks.status, 'cancelled'),
        ),
      );
    return row?.count ?? 0;
  });
}
