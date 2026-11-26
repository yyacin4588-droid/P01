import { sql } from 'drizzle-orm';
import {
  check,
  date,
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
import { documents, files } from './documents';
import { tenants, users } from './identity';
import { stakeholders } from './parties';
import { buildings, floors, lots, projects, rooms, zones } from './projects';

export const visitStatusEnum = pgEnum('visit_status', ['planned', 'completed', 'cancelled']);
export const observationSeverityEnum = pgEnum('observation_severity', [
  'low',
  'medium',
  'high',
  'critical',
]);
export const observationStatusEnum = pgEnum('observation_status', [
  'open',
  'in_progress',
  'resolved',
  'closed',
]);
export const snagPriorityEnum = pgEnum('snag_priority', ['low', 'medium', 'high', 'critical']);
export const snagStatusEnum = pgEnum('snag_status', ['open', 'raised', 'verified', 'closed']);
export const photoRoleEnum = pgEnum('photo_role', ['evidence', 'proof']);
export const qualityCheckResultEnum = pgEnum('quality_check_result', [
  'pending',
  'pass',
  'fail',
  'partial',
]);
export const qualityCheckStatusEnum = pgEnum('quality_check_status', [
  'planned',
  'completed',
  'cancelled',
]);
export const dailyReportStatusEnum = pgEnum('daily_report_status', [
  'draft',
  'submitted',
  'approved',
]);
export const labTestTypeEnum = pgEnum('lab_test_type', ['concrete', 'steel', 'soil', 'other']);
export const labTestResultEnum = pgEnum('lab_test_result', ['pending', 'pass', 'fail']);

export const siteVisits = pgTable(
  'site_visits',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    reference: text('reference').notNull(),
    title: text('title').notNull(),
    purpose: text('purpose'),
    visitDate: timestamp('visit_date', { withTimezone: true, mode: 'date' }).notNull(),
    weather: text('weather'),
    attendees: jsonb('attendees')
      .$type<readonly Record<string, unknown>[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    notes: text('notes'),
    status: visitStatusEnum('status').notNull().default('planned'),
    reportDocumentId: uuid('report_document_id'),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'site_visits_project_fk',
    }).onDelete('restrict'),
    uniqueIndex('site_visits_tenant_project_reference_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.reference})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('site_visits_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('site_visits_tenant_project_date_idx').on(
      table.tenantId,
      table.projectId,
      table.visitDate,
    ),
    index('site_visits_tenant_project_status_idx').on(
      table.tenantId,
      table.projectId,
      table.status,
    ),
  ],
);

export const observations = pgTable(
  'observations',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    visitId: uuid('visit_id'),
    reference: text('reference').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    severity: observationSeverityEnum('severity').notNull().default('medium'),
    status: observationStatusEnum('status').notNull().default('open'),
    buildingId: uuid('building_id'),
    floorId: uuid('floor_id'),
    zoneId: uuid('zone_id'),
    roomId: uuid('room_id'),
    lotId: uuid('lot_id'),
    assignedTo: uuid('assigned_to').references(() => users.id, { onDelete: 'set null' }),
    dueDate: timestamp('due_date', { withTimezone: true, mode: 'date' }),
    resolvedAt: timestamp('resolved_at', { withTimezone: true, mode: 'date' }),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'observations_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.visitId],
      foreignColumns: [siteVisits.tenantId, siteVisits.projectId, siteVisits.id],
      name: 'observations_visit_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.buildingId],
      foreignColumns: [buildings.tenantId, buildings.projectId, buildings.id],
      name: 'observations_building_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.floorId],
      foreignColumns: [floors.tenantId, floors.projectId, floors.id],
      name: 'observations_floor_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.zoneId],
      foreignColumns: [zones.tenantId, zones.projectId, zones.id],
      name: 'observations_zone_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.roomId],
      foreignColumns: [rooms.tenantId, rooms.projectId, rooms.id],
      name: 'observations_room_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.lotId],
      foreignColumns: [lots.tenantId, lots.projectId, lots.id],
      name: 'observations_lot_fk',
    }).onDelete('restrict'),
    uniqueIndex('observations_tenant_project_reference_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.reference})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('observations_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('observations_tenant_project_status_idx').on(
      table.tenantId,
      table.projectId,
      table.status,
    ),
    index('observations_tenant_project_severity_idx').on(
      table.tenantId,
      table.projectId,
      table.severity,
    ),
    index('observations_tenant_project_due_idx').on(table.tenantId, table.projectId, table.dueDate),
  ],
);

export const snags = pgTable(
  'snags',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    observationId: uuid('observation_id'),
    reference: text('reference').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    priority: snagPriorityEnum('priority').notNull().default('medium'),
    status: snagStatusEnum('status').notNull().default('open'),
    buildingId: uuid('building_id'),
    floorId: uuid('floor_id'),
    zoneId: uuid('zone_id'),
    roomId: uuid('room_id'),
    lotId: uuid('lot_id'),
    assignedTo: uuid('assigned_to').references(() => users.id, { onDelete: 'set null' }),
    stakeholderId: uuid('stakeholder_id'),
    dueDate: timestamp('due_date', { withTimezone: true, mode: 'date' }),
    raisedAt: timestamp('raised_at', { withTimezone: true, mode: 'date' }),
    raisedBy: uuid('raised_by').references(() => users.id, { onDelete: 'set null' }),
    verifiedAt: timestamp('verified_at', { withTimezone: true, mode: 'date' }),
    verifiedBy: uuid('verified_by').references(() => users.id, { onDelete: 'set null' }),
    closedAt: timestamp('closed_at', { withTimezone: true, mode: 'date' }),
    closedBy: uuid('closed_by').references(() => users.id, { onDelete: 'set null' }),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'snags_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.observationId],
      foreignColumns: [observations.tenantId, observations.projectId, observations.id],
      name: 'snags_observation_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.buildingId],
      foreignColumns: [buildings.tenantId, buildings.projectId, buildings.id],
      name: 'snags_building_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.floorId],
      foreignColumns: [floors.tenantId, floors.projectId, floors.id],
      name: 'snags_floor_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.zoneId],
      foreignColumns: [zones.tenantId, zones.projectId, zones.id],
      name: 'snags_zone_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.roomId],
      foreignColumns: [rooms.tenantId, rooms.projectId, rooms.id],
      name: 'snags_room_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.lotId],
      foreignColumns: [lots.tenantId, lots.projectId, lots.id],
      name: 'snags_lot_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.stakeholderId],
      foreignColumns: [stakeholders.tenantId, stakeholders.id],
      name: 'snags_stakeholder_fk',
    }).onDelete('restrict'),
    uniqueIndex('snags_tenant_project_reference_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.reference})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('snags_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('snags_tenant_project_status_idx').on(table.tenantId, table.projectId, table.status),
    index('snags_tenant_project_priority_idx').on(table.tenantId, table.projectId, table.priority),
    index('snags_tenant_project_due_idx').on(table.tenantId, table.projectId, table.dueDate),
    index('snags_tenant_project_lot_idx').on(table.tenantId, table.projectId, table.lotId),
    index('snags_tenant_project_stakeholder_idx').on(
      table.tenantId,
      table.projectId,
      table.stakeholderId,
    ),
  ],
);

export const qualityChecks = pgTable(
  'quality_checks',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    reference: text('reference').notNull(),
    title: text('title').notNull(),
    checklist: jsonb('checklist')
      .$type<readonly Record<string, unknown>[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    result: qualityCheckResultEnum('result').notNull().default('pending'),
    status: qualityCheckStatusEnum('status').notNull().default('planned'),
    checkedAt: timestamp('checked_at', { withTimezone: true, mode: 'date' }),
    inspectorId: uuid('inspector_id').references(() => users.id, { onDelete: 'set null' }),
    closedAt: timestamp('closed_at', { withTimezone: true, mode: 'date' }),
    closedBy: uuid('closed_by').references(() => users.id, { onDelete: 'set null' }),
    buildingId: uuid('building_id'),
    floorId: uuid('floor_id'),
    zoneId: uuid('zone_id'),
    roomId: uuid('room_id'),
    lotId: uuid('lot_id'),
    notes: text('notes'),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'quality_checks_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.buildingId],
      foreignColumns: [buildings.tenantId, buildings.projectId, buildings.id],
      name: 'quality_checks_building_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.floorId],
      foreignColumns: [floors.tenantId, floors.projectId, floors.id],
      name: 'quality_checks_floor_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.zoneId],
      foreignColumns: [zones.tenantId, zones.projectId, zones.id],
      name: 'quality_checks_zone_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.roomId],
      foreignColumns: [rooms.tenantId, rooms.projectId, rooms.id],
      name: 'quality_checks_room_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.lotId],
      foreignColumns: [lots.tenantId, lots.projectId, lots.id],
      name: 'quality_checks_lot_fk',
    }).onDelete('restrict'),
    uniqueIndex('quality_checks_tenant_project_reference_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.reference})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('quality_checks_tenant_project_id_uq').on(
      table.tenantId,
      table.projectId,
      table.id,
    ),
    index('quality_checks_tenant_project_status_idx').on(
      table.tenantId,
      table.projectId,
      table.status,
    ),
    index('quality_checks_tenant_project_result_idx').on(
      table.tenantId,
      table.projectId,
      table.result,
    ),
    index('quality_checks_tenant_project_closed_idx').on(
      table.tenantId,
      table.projectId,
      table.result,
      table.closedAt,
    ),
  ],
);

export const labTests = pgTable(
  'lab_tests',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    reference: text('reference').notNull(),
    title: text('title').notNull(),
    testType: labTestTypeEnum('test_type').notNull().default('concrete'),
    sampleReference: text('sample_reference'),
    sampledAt: timestamp('sampled_at', { withTimezone: true, mode: 'date' }),
    testedAt: timestamp('tested_at', { withTimezone: true, mode: 'date' }),
    laboratoryId: uuid('laboratory_id'),
    result: labTestResultEnum('result').notNull().default('pending'),
    measurements: jsonb('measurements')
      .$type<readonly Record<string, unknown>[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    certificateDocumentId: uuid('certificate_document_id'),
    notes: text('notes'),
    buildingId: uuid('building_id'),
    floorId: uuid('floor_id'),
    zoneId: uuid('zone_id'),
    roomId: uuid('room_id'),
    lotId: uuid('lot_id'),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'lab_tests_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.laboratoryId],
      foreignColumns: [stakeholders.tenantId, stakeholders.id],
      name: 'lab_tests_laboratory_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.certificateDocumentId],
      foreignColumns: [documents.tenantId, documents.projectId, documents.id],
      name: 'lab_tests_certificate_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.buildingId],
      foreignColumns: [buildings.tenantId, buildings.projectId, buildings.id],
      name: 'lab_tests_building_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.floorId],
      foreignColumns: [floors.tenantId, floors.projectId, floors.id],
      name: 'lab_tests_floor_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.zoneId],
      foreignColumns: [zones.tenantId, zones.projectId, zones.id],
      name: 'lab_tests_zone_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.roomId],
      foreignColumns: [rooms.tenantId, rooms.projectId, rooms.id],
      name: 'lab_tests_room_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.lotId],
      foreignColumns: [lots.tenantId, lots.projectId, lots.id],
      name: 'lab_tests_lot_fk',
    }).onDelete('restrict'),
    uniqueIndex('lab_tests_tenant_project_reference_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.reference})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('lab_tests_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('lab_tests_tenant_project_result_idx').on(
      table.tenantId,
      table.projectId,
      table.result,
    ),
    index('lab_tests_tenant_project_type_idx').on(
      table.tenantId,
      table.projectId,
      table.testType,
    ),
    index('lab_tests_tenant_project_lot_idx').on(table.tenantId, table.projectId, table.lotId),
    check(
      'lab_tests_dates_ck',
      sql`${table.testedAt} is null or ${table.sampledAt} is null or ${table.testedAt} >= ${table.sampledAt}`,
    ),
  ],
);

export const photos = pgTable(
  'photos',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    fileId: uuid('file_id').notNull(),
    visitId: uuid('visit_id'),
    observationId: uuid('observation_id'),
    snagId: uuid('snag_id'),
    qualityCheckId: uuid('quality_check_id'),
    role: photoRoleEnum('role').notNull().default('evidence'),
    caption: text('caption'),
    takenAt: timestamp('taken_at', { withTimezone: true, mode: 'date' }),
    gpsLatitude: numeric('gps_latitude', { precision: 9, scale: 6 }),
    gpsLongitude: numeric('gps_longitude', { precision: 9, scale: 6 }),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'photos_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.fileId],
      foreignColumns: [files.tenantId, files.projectId, files.id],
      name: 'photos_file_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.visitId],
      foreignColumns: [siteVisits.tenantId, siteVisits.projectId, siteVisits.id],
      name: 'photos_visit_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.observationId],
      foreignColumns: [observations.tenantId, observations.projectId, observations.id],
      name: 'photos_observation_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.snagId],
      foreignColumns: [snags.tenantId, snags.projectId, snags.id],
      name: 'photos_snag_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.qualityCheckId],
      foreignColumns: [qualityChecks.tenantId, qualityChecks.projectId, qualityChecks.id],
      name: 'photos_quality_check_fk',
    }).onDelete('restrict'),
    uniqueIndex('photos_tenant_file_uq').on(table.tenantId, table.fileId),
    uniqueIndex('photos_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('photos_tenant_project_visit_idx').on(table.tenantId, table.projectId, table.visitId),
    index('photos_tenant_project_observation_idx').on(
      table.tenantId,
      table.projectId,
      table.observationId,
    ),
    index('photos_tenant_project_snag_idx').on(table.tenantId, table.projectId, table.snagId),
    index('photos_tenant_project_quality_idx').on(
      table.tenantId,
      table.projectId,
      table.qualityCheckId,
    ),
    check(
      'photos_context_ck',
      sql`${table.visitId} is not null
          or ${table.observationId} is not null
          or ${table.snagId} is not null
          or ${table.qualityCheckId} is not null`,
    ),
    check(
      'photos_gps_ck',
      sql`(${table.gpsLatitude} is null or ${table.gpsLatitude} between -90 and 90)
          and (${table.gpsLongitude} is null or ${table.gpsLongitude} between -180 and 180)`,
    ),
  ],
);

export type SiteVisitRow = typeof siteVisits.$inferSelect;
export type ObservationRow = typeof observations.$inferSelect;
export type SnagRow = typeof snags.$inferSelect;
export type QualityCheckRow = typeof qualityChecks.$inferSelect;
export type PhotoRow = typeof photos.$inferSelect;

export const videos = pgTable(
  'videos',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    fileId: uuid('file_id').notNull(),
    visitId: uuid('visit_id'),
    observationId: uuid('observation_id'),
    snagId: uuid('snag_id'),
    qualityCheckId: uuid('quality_check_id'),
    caption: text('caption'),
    recordedAt: timestamp('recorded_at', { withTimezone: true, mode: 'date' }),
    durationSeconds: integer('duration_seconds'),
    gpsLatitude: numeric('gps_latitude', { precision: 9, scale: 6 }),
    gpsLongitude: numeric('gps_longitude', { precision: 9, scale: 6 }),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'videos_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.fileId],
      foreignColumns: [files.tenantId, files.projectId, files.id],
      name: 'videos_file_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.visitId],
      foreignColumns: [siteVisits.tenantId, siteVisits.projectId, siteVisits.id],
      name: 'videos_visit_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.observationId],
      foreignColumns: [observations.tenantId, observations.projectId, observations.id],
      name: 'videos_observation_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.snagId],
      foreignColumns: [snags.tenantId, snags.projectId, snags.id],
      name: 'videos_snag_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.qualityCheckId],
      foreignColumns: [qualityChecks.tenantId, qualityChecks.projectId, qualityChecks.id],
      name: 'videos_quality_check_fk',
    }).onDelete('restrict'),
    uniqueIndex('videos_tenant_file_uq').on(table.tenantId, table.fileId),
    uniqueIndex('videos_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('videos_tenant_project_recorded_idx').on(
      table.tenantId,
      table.projectId,
      table.recordedAt,
    ),
    check(
      'videos_context_ck',
      sql`${table.visitId} is not null
          or ${table.observationId} is not null
          or ${table.snagId} is not null
          or ${table.qualityCheckId} is not null`,
    ),
    check(
      'videos_duration_ck',
      sql`${table.durationSeconds} is null or ${table.durationSeconds} >= 0`,
    ),
    check(
      'videos_gps_ck',
      sql`(${table.gpsLatitude} is null or ${table.gpsLatitude} between -90 and 90)
          and (${table.gpsLongitude} is null or ${table.gpsLongitude} between -180 and 180)`,
    ),
  ],
);

export type VideoRow = typeof videos.$inferSelect;

export const dailyReports = pgTable(
  'daily_reports',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    reportDate: date('report_date', { mode: 'string' }).notNull(),
    weather: text('weather'),
    temperatureCelsius: numeric('temperature_celsius', { precision: 5, scale: 2 }),
    workforceCount: integer('workforce_count').notNull().default(0),
    equipmentCount: integer('equipment_count').notNull().default(0),
    worksExecuted: text('works_executed'),
    incidents: text('incidents'),
    deliveries: text('deliveries'),
    notes: text('notes'),
    status: dailyReportStatusEnum('status').notNull().default('draft'),
    preparedBy: uuid('prepared_by').references(() => users.id, { onDelete: 'set null' }),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'daily_reports_project_fk',
    }).onDelete('restrict'),
    uniqueIndex('daily_reports_tenant_project_date_uq')
      .on(table.tenantId, table.projectId, table.reportDate)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('daily_reports_tenant_project_id_uq').on(
      table.tenantId,
      table.projectId,
      table.id,
    ),
    index('daily_reports_tenant_project_status_idx').on(
      table.tenantId,
      table.projectId,
      table.status,
    ),
    check(
      'daily_reports_counts_ck',
      sql`${table.workforceCount} >= 0 and ${table.equipmentCount} >= 0`,
    ),
    check(
      'daily_reports_temperature_ck',
      sql`${table.temperatureCelsius} is null or ${table.temperatureCelsius} between -80 and 80`,
    ),
  ],
);

export type DailyReportRow = typeof dailyReports.$inferSelect;
export type LabTestRow = typeof labTests.$inferSelect;
