import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  char,
  check,
  foreignKey,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { auditActorColumns, auditColumns, deletedAt, primaryId } from './columns';
import { tenants, users } from './identity';
import { buildings, lots, projects } from './projects';

export const documentTypeEnum = pgEnum('document_type', [
  'plan',
  'report',
  'minutes',
  'correspondence',
  'technical_sheet',
  'notice',
  'certificate',
  'calculation_note',
  'administrative',
  'contractual',
  'recolement',
  'doe',
  'other',
]);

export const documentStatusEnum = pgEnum('document_status', [
  'draft',
  'in_review',
  'approved',
  'rejected',
  'superseded',
  'archived',
]);

export const documentConfidentialityEnum = pgEnum('document_confidentiality', [
  'internal',
  'restricted',
  'confidential',
]);

export const correspondenceDirectionEnum = pgEnum('correspondence_direction', [
  'incoming',
  'outgoing',
]);

export const fileScanStatusEnum = pgEnum('file_scan_status', [
  'pending_upload',
  'pending_scan',
  'clean',
  'infected',
  'failed',
]);

export const visaDecisionEnum = pgEnum('visa_decision', [
  'approved',
  'rejected',
  'approved_with_comments',
]);

export const files = pgTable(
  'files',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    storageKey: text('storage_key').notNull(),
    originalName: text('original_name').notNull(),
    contentType: text('content_type').notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
    checksumSha256: char('checksum_sha256', { length: 64 }),
    scanStatus: fileScanStatusEnum('scan_status').notNull().default('pending_upload'),
    scanMessage: text('scan_message'),
    scannedAt: timestamp('scanned_at', { withTimezone: true, mode: 'date' }),
    uploadedBy: uuid('uploaded_by').references(() => users.id, { onDelete: 'set null' }),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'files_project_fk',
    }).onDelete('restrict'),
    uniqueIndex('files_tenant_storage_key_uq').on(table.tenantId, table.storageKey),
    uniqueIndex('files_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('files_tenant_project_scan_idx').on(table.tenantId, table.projectId, table.scanStatus),
    index('files_tenant_project_created_idx').on(table.tenantId, table.projectId, table.createdAt),
    check('files_size_bytes_ck', sql`${table.sizeBytes} > 0`),
    check(
      'files_checksum_ck',
      sql`${table.checksumSha256} is null or ${table.checksumSha256} ~ '^[a-f0-9]{64}$'`,
    ),
  ],
);

export const documents = pgTable(
  'documents',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    code: text('code').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    type: documentTypeEnum('type').notNull().default('other'),
    status: documentStatusEnum('status').notNull().default('draft'),
    confidentiality: documentConfidentialityEnum('confidentiality').notNull().default('internal'),
    discipline: text('discipline'),
    category: text('category'),
    planType: text('plan_type'),
    direction: correspondenceDirectionEnum('direction'),
    counterparty: text('counterparty'),
    reference: text('reference'),
    correspondenceDate: timestamp('correspondence_date', { withTimezone: true, mode: 'date' }),
    buildingId: uuid('building_id'),
    lotId: uuid('lot_id'),
    issuedAt: timestamp('issued_at', { withTimezone: true, mode: 'date' }),
    currentVersionId: uuid('current_version_id'),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'documents_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.buildingId],
      foreignColumns: [buildings.tenantId, buildings.projectId, buildings.id],
      name: 'documents_building_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.lotId],
      foreignColumns: [lots.tenantId, lots.projectId, lots.id],
      name: 'documents_lot_fk',
    }).onDelete('restrict'),
    uniqueIndex('documents_tenant_project_code_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.code})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('documents_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('documents_tenant_project_type_idx').on(table.tenantId, table.projectId, table.type),
    index('documents_tenant_project_status_idx').on(table.tenantId, table.projectId, table.status),
    index('documents_tenant_project_created_idx').on(
      table.tenantId,
      table.projectId,
      table.createdAt,
    ),
    check(
      'documents_direction_ck',
      sql`${table.type} <> 'correspondence' or ${table.direction} is not null`,
    ),
  ],
);

export const documentVersions = pgTable(
  'document_versions',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    documentId: uuid('document_id').notNull(),
    fileId: uuid('file_id').notNull(),
    revision: text('revision').notNull(),
    notes: text('notes'),
    isCurrent: boolean('is_current').notNull().default(false),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId, table.documentId],
      foreignColumns: [documents.tenantId, documents.projectId, documents.id],
      name: 'document_versions_document_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.fileId],
      foreignColumns: [files.tenantId, files.projectId, files.id],
      name: 'document_versions_file_fk',
    }).onDelete('restrict'),
    uniqueIndex('document_versions_tenant_project_id_uq').on(
      table.tenantId,
      table.projectId,
      table.id,
    ),
    uniqueIndex('document_versions_tenant_file_uq').on(table.tenantId, table.fileId),
    uniqueIndex('document_versions_tenant_document_revision_uq')
      .on(table.tenantId, table.documentId, sql`lower(${table.revision})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('document_versions_current_uq')
      .on(table.tenantId, table.documentId)
      .where(sql`${table.isCurrent} and ${table.deletedAt} is null`),
    index('document_versions_tenant_document_idx').on(
      table.tenantId,
      table.documentId,
      table.createdAt,
    ),
  ],
);

export const documentVisas = pgTable(
  'document_visas',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    documentId: uuid('document_id').notNull(),
    documentVersionId: uuid('document_version_id').notNull(),
    decision: visaDecisionEnum('decision').notNull(),
    comment: text('comment'),
    fileChecksumSha256: char('file_checksum_sha256', { length: 64 }),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'set null' }),
    decidedAt: timestamp('decided_at', { withTimezone: true, mode: 'date' }).notNull(),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId, table.documentId],
      foreignColumns: [documents.tenantId, documents.projectId, documents.id],
      name: 'document_visas_document_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.documentVersionId],
      foreignColumns: [documentVersions.tenantId, documentVersions.projectId, documentVersions.id],
      name: 'document_visas_version_fk',
    }).onDelete('restrict'),
    uniqueIndex('document_visas_tenant_version_uq').on(table.tenantId, table.documentVersionId),
    index('document_visas_tenant_document_idx').on(
      table.tenantId,
      table.projectId,
      table.documentId,
    ),
    check(
      'document_visas_checksum_ck',
      sql`${table.fileChecksumSha256} is null or ${table.fileChecksumSha256} ~ '^[a-f0-9]{64}$'`,
    ),
  ],
);

export type FileRow = typeof files.$inferSelect;
export type DocumentRow = typeof documents.$inferSelect;
export type DocumentVersionRow = typeof documentVersions.$inferSelect;
export type DocumentVisaRow = typeof documentVisas.$inferSelect;
