import { sql } from 'drizzle-orm';
import {
  char,
  check,
  date,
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
import { stakeholders } from './parties';
import { projects } from './projects';

export const stockMovementTypeEnum = pgEnum('stock_movement_type', [
  'in',
  'out',
  'adjustment',
  'waste',
]);

export const equipmentStatusEnum = pgEnum('equipment_status', [
  'available',
  'in_use',
  'maintenance',
  'out_of_service',
]);

export const equipmentOwnershipEnum = pgEnum('equipment_ownership', ['owned', 'rented']);

export const workforceStatusEnum = pgEnum('workforce_status', ['planned', 'active', 'demobilized']);

export const materials = pgTable(
  'materials',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    unit: text('unit').notNull(),
    specification: text('specification'),
    unitCost: numeric('unit_cost', { precision: 18, scale: 4 }).notNull().default('0'),
    currency: char('currency', { length: 3 }).notNull(),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'materials_project_fk',
    }).onDelete('restrict'),
    uniqueIndex('materials_tenant_project_code_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.code})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('materials_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    check('materials_unit_cost_ck', sql`${table.unitCost} >= 0`),
    check('materials_currency_ck', sql`${table.currency} ~ '^[A-Z]{3}$'`),
  ],
);

export const stockItems = pgTable(
  'stock_items',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    materialId: uuid('material_id').notNull(),
    location: text('location'),
    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull().default('0'),
    minQuantity: numeric('min_quantity', { precision: 18, scale: 4 }).notNull().default('0'),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'stock_items_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.materialId],
      foreignColumns: [materials.tenantId, materials.projectId, materials.id],
      name: 'stock_items_material_fk',
    }).onDelete('restrict'),
    uniqueIndex('stock_items_tenant_project_material_uq').on(
      table.tenantId,
      table.projectId,
      table.materialId,
    ),
    uniqueIndex('stock_items_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    check('stock_items_quantity_ck', sql`${table.quantity} >= 0`),
    check('stock_items_min_quantity_ck', sql`${table.minQuantity} >= 0`),
  ],
);

export const stockMovements = pgTable(
  'stock_movements',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    stockItemId: uuid('stock_item_id').notNull(),
    type: stockMovementTypeEnum('type').notNull(),
    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull(),
    reference: text('reference'),
    occurredAt: timestamp('occurred_at', { withTimezone: true, mode: 'date' }).notNull(),
    notes: text('notes'),
    ...auditActorColumns(),
    ...auditColumns(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'stock_movements_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.stockItemId],
      foreignColumns: [stockItems.tenantId, stockItems.projectId, stockItems.id],
      name: 'stock_movements_stock_item_fk',
    }).onDelete('restrict'),
    index('stock_movements_tenant_project_item_idx').on(
      table.tenantId,
      table.projectId,
      table.stockItemId,
      table.occurredAt,
    ),
    index('stock_movements_tenant_project_type_idx').on(
      table.tenantId,
      table.projectId,
      table.type,
    ),
    check('stock_movements_quantity_ck', sql`${table.quantity} > 0`),
  ],
);

export const equipment = pgTable(
  'equipment',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    code: text('code').notNull(),
    name: text('name').notNull(),
    category: text('category'),
    status: equipmentStatusEnum('status').notNull().default('available'),
    ownership: equipmentOwnershipEnum('ownership').notNull().default('owned'),
    location: text('location'),
    dailyCost: numeric('daily_cost', { precision: 18, scale: 4 }).notNull().default('0'),
    currency: char('currency', { length: 3 }).notNull(),
    notes: text('notes'),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'equipment_project_fk',
    }).onDelete('restrict'),
    uniqueIndex('equipment_tenant_project_code_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.code})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('equipment_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('equipment_tenant_project_status_idx').on(table.tenantId, table.projectId, table.status),
    check('equipment_daily_cost_ck', sql`${table.dailyCost} >= 0`),
    check('equipment_currency_ck', sql`${table.currency} ~ '^[A-Z]{3}$'`),
  ],
);

export const workforceAssignments = pgTable(
  'workforce_assignments',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    stakeholderId: uuid('stakeholder_id'),
    name: text('name').notNull(),
    role: text('role'),
    headcount: integer('headcount').notNull().default(1),
    startDate: date('start_date', { mode: 'date' }).notNull(),
    endDate: date('end_date', { mode: 'date' }),
    status: workforceStatusEnum('status').notNull().default('planned'),
    notes: text('notes'),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'workforce_assignments_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.stakeholderId],
      foreignColumns: [stakeholders.tenantId, stakeholders.id],
      name: 'workforce_assignments_stakeholder_fk',
    }).onDelete('restrict'),
    uniqueIndex('workforce_assignments_tenant_project_id_uq').on(
      table.tenantId,
      table.projectId,
      table.id,
    ),
    index('workforce_assignments_tenant_project_status_idx').on(
      table.tenantId,
      table.projectId,
      table.status,
    ),
    index('workforce_assignments_tenant_project_dates_idx').on(
      table.tenantId,
      table.projectId,
      table.startDate,
      table.endDate,
    ),
    check('workforce_assignments_headcount_ck', sql`${table.headcount} > 0`),
    check(
      'workforce_assignments_dates_ck',
      sql`${table.endDate} is null or ${table.endDate} >= ${table.startDate}`,
    ),
  ],
);
