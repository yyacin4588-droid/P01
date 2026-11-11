import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { auditActorColumns, auditColumns, deletedAt, primaryId } from './columns';
import { tenants, users } from './identity';
import { projects } from './projects';

export const meetingTypeEnum = pgEnum('meeting_type', [
  'coordination',
  'site',
  'technical',
  'steering',
  'other',
]);
export const meetingStatusEnum = pgEnum('meeting_status', ['scheduled', 'held', 'cancelled']);
export const decisionStatusEnum = pgEnum('decision_status', [
  'open',
  'in_progress',
  'done',
  'cancelled',
]);
export const taskStatusEnum = pgEnum('task_status', [
  'todo',
  'in_progress',
  'blocked',
  'done',
  'cancelled',
]);
export const taskPriorityEnum = pgEnum('task_priority', ['low', 'medium', 'high', 'critical']);
export const taskSourceEnum = pgEnum('task_source', [
  'manual',
  'decision',
  'snag',
  'observation',
  'quality_check',
  'meeting',
]);

export const meetings = pgTable(
  'meetings',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    reference: text('reference').notNull(),
    title: text('title').notNull(),
    type: meetingTypeEnum('type').notNull().default('coordination'),
    status: meetingStatusEnum('status').notNull().default('scheduled'),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true, mode: 'date' }).notNull(),
    location: text('location'),
    agenda: text('agenda'),
    attendees: jsonb('attendees')
      .$type<readonly Record<string, unknown>[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    notes: text('notes'),
    minutesDocumentId: uuid('minutes_document_id'),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'meetings_project_fk',
    }).onDelete('restrict'),
    uniqueIndex('meetings_tenant_project_reference_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.reference})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('meetings_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('meetings_tenant_project_date_idx').on(
      table.tenantId,
      table.projectId,
      table.scheduledAt,
    ),
    index('meetings_tenant_project_status_idx').on(table.tenantId, table.projectId, table.status),
  ],
);

export const decisions = pgTable(
  'decisions',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    meetingId: uuid('meeting_id'),
    reference: text('reference').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    status: decisionStatusEnum('status').notNull().default('open'),
    ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'set null' }),
    dueDate: timestamp('due_date', { withTimezone: true, mode: 'date' }),
    decidedAt: timestamp('decided_at', { withTimezone: true, mode: 'date' }).notNull(),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'decisions_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.meetingId],
      foreignColumns: [meetings.tenantId, meetings.projectId, meetings.id],
      name: 'decisions_meeting_fk',
    }).onDelete('restrict'),
    uniqueIndex('decisions_tenant_project_reference_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.reference})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('decisions_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('decisions_tenant_project_status_idx').on(table.tenantId, table.projectId, table.status),
    index('decisions_tenant_project_meeting_idx').on(
      table.tenantId,
      table.projectId,
      table.meetingId,
    ),
  ],
);

export const tasks = pgTable(
  'tasks',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    reference: text('reference').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    status: taskStatusEnum('status').notNull().default('todo'),
    priority: taskPriorityEnum('priority').notNull().default('medium'),
    assigneeId: uuid('assignee_id').references(() => users.id, { onDelete: 'set null' }),
    dueDate: timestamp('due_date', { withTimezone: true, mode: 'date' }),
    completedAt: timestamp('completed_at', { withTimezone: true, mode: 'date' }),
    source: taskSourceEnum('source').notNull().default('manual'),
    sourceId: uuid('source_id'),
    meetingId: uuid('meeting_id'),
    decisionId: uuid('decision_id'),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'tasks_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.meetingId],
      foreignColumns: [meetings.tenantId, meetings.projectId, meetings.id],
      name: 'tasks_meeting_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.decisionId],
      foreignColumns: [decisions.tenantId, decisions.projectId, decisions.id],
      name: 'tasks_decision_fk',
    }).onDelete('restrict'),
    uniqueIndex('tasks_tenant_project_reference_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.reference})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('tasks_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('tasks_tenant_project_status_idx').on(table.tenantId, table.projectId, table.status),
    index('tasks_tenant_project_assignee_idx').on(
      table.tenantId,
      table.projectId,
      table.assigneeId,
    ),
    index('tasks_tenant_project_due_idx').on(table.tenantId, table.projectId, table.dueDate),
    check(
      'tasks_completion_ck',
      sql`(${table.status} = 'done' and ${table.completedAt} is not null)
          or (${table.status} <> 'done' and ${table.completedAt} is null)`,
    ),
  ],
);

export type MeetingRow = typeof meetings.$inferSelect;
export type DecisionRow = typeof decisions.$inferSelect;
export type TaskRow = typeof tasks.$inferSelect;
