import { sql } from 'drizzle-orm';
import {
  char,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { auditActorColumns, auditColumns, deletedAt, primaryId } from './columns';
import { memberships, tenants } from './identity';

export const projectStatusEnum = pgEnum('project_status', [
  'design',
  'execution',
  'suspended',
  'completed',
  'closed',
]);

export const projectRoleEnum = pgEnum('project_role', [
  'manager',
  'engineer',
  'supervisor',
  'viewer',
]);

export const projects = pgTable(
  'projects',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    clientName: text('client_name'),
    clientContact: text('client_contact'),
    status: projectStatusEnum('status').notNull().default('design'),
    plannedStartDate: timestamp('planned_start_date', { withTimezone: true, mode: 'date' }),
    plannedEndDate: timestamp('planned_end_date', { withTimezone: true, mode: 'date' }),
    budget: numeric('budget', { precision: 18, scale: 4 }),
    currency: char('currency', { length: 3 }).notNull(),
    siteAddress: text('site_address'),
    siteLatitude: numeric('site_latitude', { precision: 9, scale: 6 }),
    siteLongitude: numeric('site_longitude', { precision: 9, scale: 6 }),
    siteBoundary: jsonb('site_boundary').$type<Record<string, unknown> | null>(),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    uniqueIndex('projects_tenant_code_uq')
      .on(table.tenantId, sql`lower(${table.code})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('projects_tenant_id_uq').on(table.tenantId, table.id),
    index('projects_tenant_status_idx').on(table.tenantId, table.status),
    index('projects_tenant_created_idx').on(table.tenantId, table.createdAt),
    check('projects_currency_ck', sql`${table.currency} ~ '^[A-Z]{3}$'`),
    check('projects_budget_ck', sql`${table.budget} is null or ${table.budget} >= 0`),
    check(
      'projects_latitude_ck',
      sql`${table.siteLatitude} is null or ${table.siteLatitude} between -90 and 90`,
    ),
    check(
      'projects_longitude_ck',
      sql`${table.siteLongitude} is null or ${table.siteLongitude} between -180 and 180`,
    ),
    check(
      'projects_dates_ck',
      sql`${table.plannedStartDate} is null
          or ${table.plannedEndDate} is null
          or ${table.plannedEndDate} >= ${table.plannedStartDate}`,
    ),
  ],
);

export const buildings = pgTable(
  'buildings',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    floorCount: integer('floor_count').notNull().default(0),
    sortOrder: integer('sort_order').notNull().default(0),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'buildings_project_fk',
    }).onDelete('restrict'),
    uniqueIndex('buildings_tenant_project_code_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.code})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('buildings_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('buildings_tenant_project_sort_idx').on(table.tenantId, table.projectId, table.sortOrder),
    check('buildings_floor_count_ck', sql`${table.floorCount} >= 0`),
  ],
);

export const floors = pgTable(
  'floors',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    buildingId: uuid('building_id').notNull(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    level: integer('level').notNull().default(0),
    elevation: numeric('elevation', { precision: 8, scale: 3 }),
    area: numeric('area', { precision: 14, scale: 4 }),
    sortOrder: integer('sort_order').notNull().default(0),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId, table.buildingId],
      foreignColumns: [buildings.tenantId, buildings.projectId, buildings.id],
      name: 'floors_building_fk',
    }).onDelete('restrict'),
    uniqueIndex('floors_tenant_building_code_uq')
      .on(table.tenantId, table.buildingId, sql`lower(${table.code})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('floors_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('floors_tenant_building_level_idx').on(
      table.tenantId,
      table.buildingId,
      table.level,
      table.sortOrder,
    ),
    check('floors_area_ck', sql`${table.area} is null or ${table.area} >= 0`),
  ],
);

export const zones = pgTable(
  'zones',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    floorId: uuid('floor_id').notNull(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    usage: text('usage'),
    area: numeric('area', { precision: 14, scale: 4 }),
    sortOrder: integer('sort_order').notNull().default(0),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId, table.floorId],
      foreignColumns: [floors.tenantId, floors.projectId, floors.id],
      name: 'zones_floor_fk',
    }).onDelete('restrict'),
    uniqueIndex('zones_tenant_floor_code_uq')
      .on(table.tenantId, table.floorId, sql`lower(${table.code})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('zones_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('zones_tenant_floor_sort_idx').on(table.tenantId, table.floorId, table.sortOrder),
    check('zones_area_ck', sql`${table.area} is null or ${table.area} >= 0`),
  ],
);

export const rooms = pgTable(
  'rooms',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    floorId: uuid('floor_id').notNull(),
    zoneId: uuid('zone_id'),
    code: text('code').notNull(),
    name: text('name').notNull(),
    usage: text('usage'),
    area: numeric('area', { precision: 14, scale: 4 }),
    sortOrder: integer('sort_order').notNull().default(0),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId, table.floorId],
      foreignColumns: [floors.tenantId, floors.projectId, floors.id],
      name: 'rooms_floor_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.zoneId],
      foreignColumns: [zones.tenantId, zones.projectId, zones.id],
      name: 'rooms_zone_fk',
    }).onDelete('restrict'),
    uniqueIndex('rooms_tenant_floor_code_uq')
      .on(table.tenantId, table.floorId, sql`lower(${table.code})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('rooms_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('rooms_tenant_floor_sort_idx').on(table.tenantId, table.floorId, table.sortOrder),
    index('rooms_tenant_zone_idx').on(table.tenantId, table.zoneId),
    check('rooms_area_ck', sql`${table.area} is null or ${table.area} >= 0`),
  ],
);

export const lots = pgTable(
  'lots',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    category: text('category'),
    description: text('description'),
    budget: numeric('budget', { precision: 18, scale: 4 }),
    currency: char('currency', { length: 3 }),
    sortOrder: integer('sort_order').notNull().default(0),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'lots_project_fk',
    }).onDelete('restrict'),
    uniqueIndex('lots_tenant_project_code_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.code})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('lots_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('lots_tenant_project_sort_idx').on(table.tenantId, table.projectId, table.sortOrder),
    check('lots_budget_ck', sql`${table.budget} is null or ${table.budget} >= 0`),
    check('lots_currency_ck', sql`${table.currency} is null or ${table.currency} ~ '^[A-Z]{3}$'`),
  ],
);

export const projectMemberships = pgTable(
  'project_memberships',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    membershipId: uuid('membership_id')
      .notNull()
      .references(() => memberships.id, { onDelete: 'cascade' }),
    projectRole: projectRoleEnum('project_role').notNull().default('viewer'),
    ...auditActorColumns(),
    ...auditColumns(),
  },
  (table) => [
    uniqueIndex('project_memberships_tenant_project_membership_uq').on(
      table.tenantId,
      table.projectId,
      table.membershipId,
    ),
    index('project_memberships_tenant_membership_idx').on(table.tenantId, table.membershipId),
    index('project_memberships_tenant_project_idx').on(table.tenantId, table.projectId),
  ],
);
