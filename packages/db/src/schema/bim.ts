import { sql } from 'drizzle-orm';
import {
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
import { files } from './documents';
import { snags } from './field';
import { tenants } from './identity';
import { scheduleActivities } from './planning';
import { buildings, projects } from './projects';

export interface BimBoundsJson {
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
}

export const bimDisciplineEnum = pgEnum('bim_discipline', [
  'architecture',
  'structure',
  'mep',
  'vrd',
  'other',
]);

export const bimModelStatusEnum = pgEnum('bim_model_status', [
  'uploaded',
  'processing',
  'ready',
  'failed',
]);

export const bimClashSeverityEnum = pgEnum('bim_clash_severity', [
  'low',
  'medium',
  'high',
  'critical',
]);

export const bimClashStatusEnum = pgEnum('bim_clash_status', [
  'open',
  'reviewed',
  'resolved',
  'ignored',
]);

export const bimPointCloudStatusEnum = pgEnum('bim_point_cloud_status', [
  'uploaded',
  'ready',
  'failed',
]);

export const bimProgressRenderStatusEnum = pgEnum('bim_progress_render_status', [
  'processing',
  'ready',
  'failed',
]);

export const bimModels = pgTable(
  'bim_models',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    buildingId: uuid('building_id'),
    fileId: uuid('file_id').notNull(),
    name: text('name').notNull(),
    discipline: bimDisciplineEnum('discipline').notNull().default('other'),
    schema: text('schema'),
    status: bimModelStatusEnum('status').notNull().default('uploaded'),
    projectName: text('project_name'),
    elementCount: integer('element_count').notNull().default(0),
    storeyCount: integer('storey_count').notNull().default(0),
    bounds: jsonb('bounds').$type<BimBoundsJson>(),
    processingError: text('processing_error'),
    processedAt: timestamp('processed_at', { withTimezone: true, mode: 'date' }),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'bim_models_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.buildingId],
      foreignColumns: [buildings.tenantId, buildings.projectId, buildings.id],
      name: 'bim_models_building_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.fileId],
      foreignColumns: [files.tenantId, files.projectId, files.id],
      name: 'bim_models_file_fk',
    }).onDelete('restrict'),
    uniqueIndex('bim_models_tenant_project_file_uq').on(
      table.tenantId,
      table.projectId,
      table.fileId,
    ),
    uniqueIndex('bim_models_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('bim_models_tenant_project_status_idx').on(table.tenantId, table.projectId, table.status),
    index('bim_models_tenant_project_discipline_idx').on(
      table.tenantId,
      table.projectId,
      table.discipline,
    ),
    index('bim_models_tenant_project_created_idx').on(
      table.tenantId,
      table.projectId,
      table.createdAt,
    ),
    check('bim_models_counts_ck', sql`${table.elementCount} >= 0 and ${table.storeyCount} >= 0`),
  ],
);

export const bimElements = pgTable(
  'bim_elements',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    modelId: uuid('model_id').notNull(),
    buildingId: uuid('building_id'),
    expressId: integer('express_id').notNull(),
    globalId: text('global_id'),
    ifcType: text('ifc_type').notNull(),
    name: text('name'),
    storeyExpressId: integer('storey_express_id'),
    storeyName: text('storey_name'),
    quantities: jsonb('quantities')
      .$type<Record<string, number>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    properties: jsonb('properties')
      .$type<Record<string, string | number | boolean | null>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    bounds: jsonb('bounds').$type<BimBoundsJson>(),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId, table.modelId],
      foreignColumns: [bimModels.tenantId, bimModels.projectId, bimModels.id],
      name: 'bim_elements_model_fk',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.buildingId],
      foreignColumns: [buildings.tenantId, buildings.projectId, buildings.id],
      name: 'bim_elements_building_fk',
    }).onDelete('restrict'),
    uniqueIndex('bim_elements_tenant_project_model_express_uq').on(
      table.tenantId,
      table.projectId,
      table.modelId,
      table.expressId,
    ),
    uniqueIndex('bim_elements_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('bim_elements_tenant_project_model_idx').on(
      table.tenantId,
      table.projectId,
      table.modelId,
    ),
    index('bim_elements_tenant_project_type_idx').on(
      table.tenantId,
      table.projectId,
      table.ifcType,
    ),
    index('bim_elements_tenant_project_storey_idx').on(
      table.tenantId,
      table.projectId,
      table.storeyExpressId,
    ),
    index('bim_elements_tenant_project_global_idx').on(
      table.tenantId,
      table.projectId,
      table.globalId,
    ),
    check('bim_elements_express_id_ck', sql`${table.expressId} > 0`),
  ],
);

export const bimElementLinks = pgTable(
  'bim_element_links',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    elementId: uuid('element_id').notNull(),
    activityId: uuid('activity_id').notNull(),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId, table.elementId],
      foreignColumns: [bimElements.tenantId, bimElements.projectId, bimElements.id],
      name: 'bim_element_links_element_fk',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.activityId],
      foreignColumns: [
        scheduleActivities.tenantId,
        scheduleActivities.projectId,
        scheduleActivities.id,
      ],
      name: 'bim_element_links_activity_fk',
    }).onDelete('cascade'),
    uniqueIndex('bim_element_links_tenant_project_pair_uq')
      .on(table.tenantId, table.projectId, table.elementId, table.activityId)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('bim_element_links_tenant_project_id_uq').on(
      table.tenantId,
      table.projectId,
      table.id,
    ),
    index('bim_element_links_tenant_project_activity_idx').on(
      table.tenantId,
      table.projectId,
      table.activityId,
    ),
  ],
);

export const bimClashes = pgTable(
  'bim_clashes',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    modelAId: uuid('model_a_id').notNull(),
    modelBId: uuid('model_b_id').notNull(),
    elementAId: uuid('element_a_id').notNull(),
    elementBId: uuid('element_b_id').notNull(),
    overlapVolume: numeric('overlap_volume', { precision: 18, scale: 6 }).notNull(),
    severity: bimClashSeverityEnum('severity').notNull().default('medium'),
    status: bimClashStatusEnum('status').notNull().default('open'),
    snagId: uuid('snag_id'),
    notes: text('notes'),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId, table.modelAId],
      foreignColumns: [bimModels.tenantId, bimModels.projectId, bimModels.id],
      name: 'bim_clashes_model_a_fk',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.modelBId],
      foreignColumns: [bimModels.tenantId, bimModels.projectId, bimModels.id],
      name: 'bim_clashes_model_b_fk',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.elementAId],
      foreignColumns: [bimElements.tenantId, bimElements.projectId, bimElements.id],
      name: 'bim_clashes_element_a_fk',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.elementBId],
      foreignColumns: [bimElements.tenantId, bimElements.projectId, bimElements.id],
      name: 'bim_clashes_element_b_fk',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.snagId],
      foreignColumns: [snags.tenantId, snags.projectId, snags.id],
      name: 'bim_clashes_snag_fk',
    }).onDelete('restrict'),
    uniqueIndex('bim_clashes_tenant_project_pair_uq')
      .on(
        table.tenantId,
        table.projectId,
        table.modelAId,
        table.modelBId,
        table.elementAId,
        table.elementBId,
      )
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('bim_clashes_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('bim_clashes_tenant_project_status_idx').on(
      table.tenantId,
      table.projectId,
      table.status,
    ),
    index('bim_clashes_tenant_project_severity_idx').on(
      table.tenantId,
      table.projectId,
      table.severity,
    ),
    check('bim_clashes_overlap_ck', sql`${table.overlapVolume} >= 0`),
    check('bim_clashes_distinct_elements_ck', sql`${table.elementAId} <> ${table.elementBId}`),
  ],
);

export const bimPointClouds = pgTable(
  'bim_point_clouds',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    fileId: uuid('file_id').notNull(),
    name: text('name').notNull(),
    format: text('format').notNull(),
    pointCount: integer('point_count').notNull().default(0),
    bounds: jsonb('bounds').$type<BimBoundsJson>(),
    status: bimPointCloudStatusEnum('status').notNull().default('uploaded'),
    errorMessage: text('error_message'),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'bim_point_clouds_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.fileId],
      foreignColumns: [files.tenantId, files.projectId, files.id],
      name: 'bim_point_clouds_file_fk',
    }).onDelete('restrict'),
    uniqueIndex('bim_point_clouds_tenant_project_file_uq').on(
      table.tenantId,
      table.projectId,
      table.fileId,
    ),
    uniqueIndex('bim_point_clouds_tenant_project_id_uq').on(
      table.tenantId,
      table.projectId,
      table.id,
    ),
    index('bim_point_clouds_tenant_project_status_idx').on(
      table.tenantId,
      table.projectId,
      table.status,
    ),
    check('bim_point_clouds_format_ck', sql`${table.format} in ('xyz', 'pts')`),
    check('bim_point_clouds_count_ck', sql`${table.pointCount} >= 0`),
  ],
);

export const bimProgressRenders = pgTable(
  'bim_progress_renders',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    name: text('name').notNull(),
    startDate: timestamp('start_date', { withTimezone: true, mode: 'date' }).notNull(),
    endDate: timestamp('end_date', { withTimezone: true, mode: 'date' }).notNull(),
    frameCount: integer('frame_count').notNull().default(0),
    fileId: uuid('file_id'),
    status: bimProgressRenderStatusEnum('status').notNull().default('processing'),
    errorMessage: text('error_message'),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'bim_progress_renders_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.fileId],
      foreignColumns: [files.tenantId, files.projectId, files.id],
      name: 'bim_progress_renders_file_fk',
    }).onDelete('restrict'),
    uniqueIndex('bim_progress_renders_tenant_project_id_uq').on(
      table.tenantId,
      table.projectId,
      table.id,
    ),
    index('bim_progress_renders_tenant_project_status_idx').on(
      table.tenantId,
      table.projectId,
      table.status,
    ),
    check('bim_progress_renders_dates_ck', sql`${table.endDate} >= ${table.startDate}`),
    check('bim_progress_renders_frames_ck', sql`${table.frameCount} >= 0`),
  ],
);
