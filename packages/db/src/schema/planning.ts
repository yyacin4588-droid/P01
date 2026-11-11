import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { auditActorColumns, auditColumns, deletedAt, primaryId } from './columns';
import { tenants } from './identity';
import { buildings, floors, lots, projects, rooms } from './projects';

export const scheduleActivityStatusEnum = pgEnum('schedule_activity_status', [
  'not_started',
  'in_progress',
  'completed',
  'delayed',
  'cancelled',
]);

export const dependencyTypeEnum = pgEnum('dependency_type', ['FS', 'SS', 'FF', 'SF']);

export const scheduleActivities = pgTable(
  'schedule_activities',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    parentId: uuid('parent_id'),
    lotId: uuid('lot_id'),
    buildingId: uuid('building_id'),
    floorId: uuid('floor_id'),
    roomId: uuid('room_id'),
    code: text('code').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    startDate: timestamp('start_date', { withTimezone: true, mode: 'date' }).notNull(),
    endDate: timestamp('end_date', { withTimezone: true, mode: 'date' }).notNull(),
    progress: numeric('progress', { precision: 5, scale: 2 }).notNull().default('0'),
    status: scheduleActivityStatusEnum('status').notNull().default('not_started'),
    isMilestone: boolean('is_milestone').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'schedule_activities_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.parentId],
      foreignColumns: [table.tenantId, table.projectId, table.id],
      name: 'schedule_activities_parent_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.lotId],
      foreignColumns: [lots.tenantId, lots.projectId, lots.id],
      name: 'schedule_activities_lot_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.buildingId],
      foreignColumns: [buildings.tenantId, buildings.projectId, buildings.id],
      name: 'schedule_activities_building_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.floorId],
      foreignColumns: [floors.tenantId, floors.projectId, floors.id],
      name: 'schedule_activities_floor_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.roomId],
      foreignColumns: [rooms.tenantId, rooms.projectId, rooms.id],
      name: 'schedule_activities_room_fk',
    }).onDelete('restrict'),
    uniqueIndex('schedule_activities_tenant_project_code_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.code})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('schedule_activities_tenant_project_id_uq').on(
      table.tenantId,
      table.projectId,
      table.id,
    ),
    index('schedule_activities_tenant_project_dates_idx').on(
      table.tenantId,
      table.projectId,
      table.startDate,
      table.endDate,
    ),
    index('schedule_activities_tenant_project_lot_idx').on(
      table.tenantId,
      table.projectId,
      table.lotId,
    ),
    index('schedule_activities_tenant_project_building_idx').on(
      table.tenantId,
      table.projectId,
      table.buildingId,
    ),
    index('schedule_activities_tenant_project_room_idx').on(
      table.tenantId,
      table.projectId,
      table.roomId,
    ),
    check('schedule_activities_dates_ck', sql`${table.endDate} >= ${table.startDate}`),
    check(
      'schedule_activities_progress_ck',
      sql`${table.progress} >= 0 and ${table.progress} <= 100`,
    ),
  ],
);

export const scheduleDependencies = pgTable(
  'schedule_dependencies',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    predecessorId: uuid('predecessor_id').notNull(),
    successorId: uuid('successor_id').notNull(),
    type: dependencyTypeEnum('type').notNull().default('FS'),
    lagDays: integer('lag_days').notNull().default(0),
    ...auditActorColumns(),
    ...auditColumns(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'schedule_dependencies_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.predecessorId],
      foreignColumns: [
        scheduleActivities.tenantId,
        scheduleActivities.projectId,
        scheduleActivities.id,
      ],
      name: 'schedule_dependencies_predecessor_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.successorId],
      foreignColumns: [
        scheduleActivities.tenantId,
        scheduleActivities.projectId,
        scheduleActivities.id,
      ],
      name: 'schedule_dependencies_successor_fk',
    }).onDelete('restrict'),
    uniqueIndex('schedule_dependencies_tenant_project_pair_uq').on(
      table.tenantId,
      table.projectId,
      table.predecessorId,
      table.successorId,
    ),
    index('schedule_dependencies_tenant_project_successor_idx').on(
      table.tenantId,
      table.projectId,
      table.successorId,
    ),
    check('schedule_dependencies_not_self_ck', sql`${table.predecessorId} <> ${table.successorId}`),
  ],
);
