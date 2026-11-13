import { sql } from 'drizzle-orm';
import {
  char,
  check,
  foreignKey,
  index,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  ACCEPTANCE_STATUSES,
  ACCEPTANCE_TYPES,
  LIBRARY_CATEGORIES,
  LIBRARY_STATUSES,
  MAINTENANCE_STATUSES,
  MAINTENANCE_TYPES,
  WARRANTY_STATUSES,
  WARRANTY_TYPES,
} from '@p01/shared';
import { auditActorColumns, auditColumns, deletedAt, primaryId } from './columns';
import { documents, files } from './documents';
import { snags } from './field';
import { tenants, users } from './identity';
import { stakeholders } from './parties';
import { buildings, lots, projects, zones } from './projects';
import { equipment } from './resources';

export const acceptanceTypeEnum = pgEnum('acceptance_type', ACCEPTANCE_TYPES);
export const acceptanceStatusEnum = pgEnum('acceptance_status', ACCEPTANCE_STATUSES);
export const warrantyTypeEnum = pgEnum('warranty_type', WARRANTY_TYPES);
export const warrantyStatusEnum = pgEnum('warranty_status', WARRANTY_STATUSES);
export const maintenanceTypeEnum = pgEnum('maintenance_type', MAINTENANCE_TYPES);
export const maintenanceStatusEnum = pgEnum('maintenance_status', MAINTENANCE_STATUSES);
export const libraryCategoryEnum = pgEnum('library_category', LIBRARY_CATEGORIES);
export const libraryStatusEnum = pgEnum('library_status', LIBRARY_STATUSES);

export const acceptances = pgTable(
  'acceptances',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    reference: text('reference').notNull(),
    title: text('title').notNull(),
    type: acceptanceTypeEnum('type').notNull().default('provisional'),
    status: acceptanceStatusEnum('status').notNull().default('planned'),
    buildingId: uuid('building_id'),
    zoneId: uuid('zone_id'),
    lotId: uuid('lot_id'),
    plannedDate: timestamp('planned_date', { withTimezone: true, mode: 'date' }),
    actualDate: timestamp('actual_date', { withTimezone: true, mode: 'date' }),
    participants: jsonb('participants')
      .$type<readonly Record<string, unknown>[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    notes: text('notes'),
    protocolDocumentId: uuid('protocol_document_id'),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'acceptances_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.buildingId],
      foreignColumns: [buildings.tenantId, buildings.projectId, buildings.id],
      name: 'acceptances_building_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.zoneId],
      foreignColumns: [zones.tenantId, zones.projectId, zones.id],
      name: 'acceptances_zone_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.lotId],
      foreignColumns: [lots.tenantId, lots.projectId, lots.id],
      name: 'acceptances_lot_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.protocolDocumentId],
      foreignColumns: [documents.tenantId, documents.projectId, documents.id],
      name: 'acceptances_protocol_document_fk',
    }).onDelete('restrict'),
    uniqueIndex('acceptances_tenant_project_reference_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.reference})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('acceptances_tenant_project_id_uq').on(
      table.tenantId,
      table.projectId,
      table.id,
    ),
    index('acceptances_tenant_project_status_idx').on(
      table.tenantId,
      table.projectId,
      table.status,
    ),
    index('acceptances_tenant_project_planned_idx').on(
      table.tenantId,
      table.projectId,
      table.plannedDate,
    ),
  ],
);

export const acceptanceSnags = pgTable(
  'acceptance_snags',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    acceptanceId: uuid('acceptance_id').notNull(),
    snagId: uuid('snag_id').notNull(),
    ...auditActorColumns(),
    ...auditColumns(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId, table.acceptanceId],
      foreignColumns: [acceptances.tenantId, acceptances.projectId, acceptances.id],
      name: 'acceptance_snags_acceptance_fk',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.snagId],
      foreignColumns: [snags.tenantId, snags.projectId, snags.id],
      name: 'acceptance_snags_snag_fk',
    }).onDelete('restrict'),
    uniqueIndex('acceptance_snags_tenant_acceptance_snag_uq').on(
      table.tenantId,
      table.acceptanceId,
      table.snagId,
    ),
    index('acceptance_snags_tenant_project_idx').on(
      table.tenantId,
      table.projectId,
      table.acceptanceId,
    ),
  ],
);

export const warranties = pgTable(
  'warranties',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    reference: text('reference').notNull(),
    title: text('title').notNull(),
    type: warrantyTypeEnum('type').notNull().default('perfect_completion'),
    status: warrantyStatusEnum('status').notNull().default('active'),
    buildingId: uuid('building_id'),
    lotId: uuid('lot_id'),
    equipmentId: uuid('equipment_id'),
    stakeholderId: uuid('stakeholder_id'),
    startDate: timestamp('start_date', { withTimezone: true, mode: 'date' }).notNull(),
    endDate: timestamp('end_date', { withTimezone: true, mode: 'date' }).notNull(),
    documentId: uuid('document_id'),
    notes: text('notes'),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'warranties_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.buildingId],
      foreignColumns: [buildings.tenantId, buildings.projectId, buildings.id],
      name: 'warranties_building_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.lotId],
      foreignColumns: [lots.tenantId, lots.projectId, lots.id],
      name: 'warranties_lot_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.equipmentId],
      foreignColumns: [equipment.tenantId, equipment.projectId, equipment.id],
      name: 'warranties_equipment_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.stakeholderId],
      foreignColumns: [stakeholders.tenantId, stakeholders.id],
      name: 'warranties_stakeholder_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.documentId],
      foreignColumns: [documents.tenantId, documents.projectId, documents.id],
      name: 'warranties_document_fk',
    }).onDelete('restrict'),
    uniqueIndex('warranties_tenant_project_reference_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.reference})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('warranties_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('warranties_tenant_project_status_idx').on(
      table.tenantId,
      table.projectId,
      table.status,
    ),
    index('warranties_tenant_project_end_idx').on(table.tenantId, table.projectId, table.endDate),
    check('warranties_period_ck', sql`${table.endDate} >= ${table.startDate}`),
  ],
);

export const maintenanceInterventions = pgTable(
  'maintenance_interventions',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    reference: text('reference').notNull(),
    title: text('title').notNull(),
    type: maintenanceTypeEnum('type').notNull().default('corrective'),
    status: maintenanceStatusEnum('status').notNull().default('planned'),
    buildingId: uuid('building_id'),
    lotId: uuid('lot_id'),
    equipmentId: uuid('equipment_id'),
    scheduledDate: timestamp('scheduled_date', { withTimezone: true, mode: 'date' }),
    completedDate: timestamp('completed_date', { withTimezone: true, mode: 'date' }),
    technician: text('technician'),
    assignedTo: uuid('assigned_to').references(() => users.id, { onDelete: 'set null' }),
    cost: numeric('cost', { precision: 18, scale: 4 }).notNull().default('0'),
    currency: char('currency', { length: 3 }).notNull(),
    description: text('description'),
    reportDocumentId: uuid('report_document_id'),
    notes: text('notes'),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'maintenance_interventions_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.buildingId],
      foreignColumns: [buildings.tenantId, buildings.projectId, buildings.id],
      name: 'maintenance_interventions_building_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.lotId],
      foreignColumns: [lots.tenantId, lots.projectId, lots.id],
      name: 'maintenance_interventions_lot_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.equipmentId],
      foreignColumns: [equipment.tenantId, equipment.projectId, equipment.id],
      name: 'maintenance_interventions_equipment_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.reportDocumentId],
      foreignColumns: [documents.tenantId, documents.projectId, documents.id],
      name: 'maintenance_interventions_report_document_fk',
    }).onDelete('restrict'),
    uniqueIndex('maintenance_interventions_tenant_project_reference_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.reference})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('maintenance_interventions_tenant_project_id_uq').on(
      table.tenantId,
      table.projectId,
      table.id,
    ),
    index('maintenance_interventions_tenant_project_status_idx').on(
      table.tenantId,
      table.projectId,
      table.status,
    ),
    index('maintenance_interventions_tenant_project_scheduled_idx').on(
      table.tenantId,
      table.projectId,
      table.scheduledDate,
    ),
    check('maintenance_interventions_cost_ck', sql`${table.cost} >= 0`),
    check('maintenance_interventions_currency_ck', sql`${table.currency} ~ '^[A-Z]{3}$'`),
  ],
);

export const libraryResources = pgTable(
  'library_resources',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    title: text('title').notNull(),
    reference: text('reference'),
    category: libraryCategoryEnum('category').notNull().default('guide'),
    status: libraryStatusEnum('status').notNull().default('published'),
    issuer: text('issuer'),
    version: text('version'),
    language: char('language', { length: 2 }).notNull().default('fr'),
    tags: jsonb('tags').$type<readonly string[]>().notNull().default(sql`'[]'::jsonb`),
    summary: text('summary'),
    fileId: uuid('file_id'),
    externalUrl: text('external_url'),
    publishedAt: timestamp('published_at', { withTimezone: true, mode: 'date' }),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'library_resources_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.fileId],
      foreignColumns: [files.tenantId, files.projectId, files.id],
      name: 'library_resources_file_fk',
    }).onDelete('restrict'),
    uniqueIndex('library_resources_tenant_project_id_uq').on(
      table.tenantId,
      table.projectId,
      table.id,
    ),
    index('library_resources_tenant_project_category_idx').on(
      table.tenantId,
      table.projectId,
      table.category,
    ),
    index('library_resources_tenant_project_status_idx').on(
      table.tenantId,
      table.projectId,
      table.status,
    ),
    index('library_resources_tenant_project_title_idx').on(
      table.tenantId,
      table.projectId,
      table.title,
    ),
    check('library_resources_language_ck', sql`${table.language} ~ '^(ar|fr|en)$'`),
  ],
);

export const apiKeys = pgTable(
  'api_keys',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    prefix: text('prefix').notNull(),
    keyHash: text('key_hash').notNull(),
    scopes: jsonb('scopes').$type<readonly string[]>().notNull().default(sql`'[]'::jsonb`),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true, mode: 'date' }),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    uniqueIndex('api_keys_prefix_uq').on(table.prefix),
    uniqueIndex('api_keys_tenant_id_uq').on(table.tenantId, table.id),
    index('api_keys_tenant_created_idx').on(table.tenantId, table.createdAt),
  ],
);
