import { sql } from 'drizzle-orm';
import {
  boolean,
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
import { documentVersions, documents } from './documents';
import { tenants, users } from './identity';
import { projects } from './projects';

export const aiMessageRoleEnum = pgEnum('ai_message_role', ['system', 'user', 'assistant', 'tool']);

export const aiRecommendationTypeEnum = pgEnum('ai_recommendation_type', [
  'alert',
  'prediction',
  'recommendation',
  'anomaly',
  'risk',
]);

export const aiRecommendationSeverityEnum = pgEnum('ai_recommendation_severity', [
  'info',
  'low',
  'medium',
  'high',
  'critical',
]);

export const aiRecommendationStatusEnum = pgEnum('ai_recommendation_status', [
  'new',
  'acknowledged',
  'dismissed',
  'actioned',
]);

export const aiIngestionStatusEnum = pgEnum('ai_ingestion_status', [
  'pending',
  'processing',
  'ready',
  'failed',
]);

export const aiToolCallStatusEnum = pgEnum('ai_tool_call_status', ['success', 'error']);

export const whatsappDirectionEnum = pgEnum('whatsapp_direction', ['inbound', 'outbound']);

export const whatsappMessageStatusEnum = pgEnum('whatsapp_message_status', [
  'queued',
  'sent',
  'delivered',
  'read',
  'failed',
  'received',
]);

export const aiConversations = pgTable(
  'ai_conversations',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id'),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    assistantKey: text('assistant_key').notNull().default('general'),
    title: text('title').notNull(),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'ai_conversations_project_fk',
    }).onDelete('cascade'),
    uniqueIndex('ai_conversations_tenant_id_uq').on(table.tenantId, table.id),
    index('ai_conversations_tenant_project_user_idx').on(
      table.tenantId,
      table.projectId,
      table.userId,
      table.updatedAt,
    ),
    check('ai_conversations_title_ck', sql`length(${table.title}) > 0`),
  ],
);

export const aiMessages = pgTable(
  'ai_messages',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id'),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => aiConversations.id, { onDelete: 'cascade' }),
    role: aiMessageRoleEnum('role').notNull(),
    content: text('content').notNull(),
    language: text('language'),
    provider: text('provider'),
    model: text('model'),
    promptTokens: integer('prompt_tokens').notNull().default(0),
    completionTokens: integer('completion_tokens').notNull().default(0),
    latencyMs: integer('latency_ms').notNull().default(0),
    ...auditActorColumns(),
    ...auditColumns(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'ai_messages_project_fk',
    }).onDelete('cascade'),
    uniqueIndex('ai_messages_tenant_id_uq').on(table.tenantId, table.id),
    index('ai_messages_tenant_conversation_idx').on(
      table.tenantId,
      table.conversationId,
      table.createdAt,
    ),
    check(
      'ai_messages_tokens_ck',
      sql`${table.promptTokens} >= 0 and ${table.completionTokens} >= 0 and ${table.latencyMs} >= 0`,
    ),
  ],
);

export const aiCitations = pgTable(
  'ai_citations',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id'),
    messageId: uuid('message_id')
      .notNull()
      .references(() => aiMessages.id, { onDelete: 'cascade' }),
    sourceType: text('source_type').notNull(),
    sourceId: uuid('source_id'),
    label: text('label').notNull(),
    snippet: text('snippet').notNull(),
    page: integer('page'),
    score: numeric('score', { precision: 6, scale: 4 }),
    metadata: jsonb('metadata')
      .notNull()
      .default(sql`'{}'::jsonb`),
    ...auditColumns(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'ai_citations_project_fk',
    }).onDelete('cascade'),
    index('ai_citations_tenant_message_idx').on(table.tenantId, table.messageId),
    check(
      'ai_citations_source_type_ck',
      sql`${table.sourceType} in ('document','snag','task','meeting','kpi','bim_element','photo','recommendation','tool')`,
    ),
    check('ai_citations_page_ck', sql`${table.page} is null or ${table.page} > 0`),
  ],
);

export const aiToolCalls = pgTable(
  'ai_tool_calls',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id'),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => aiConversations.id, { onDelete: 'cascade' }),
    messageId: uuid('message_id').references(() => aiMessages.id, { onDelete: 'set null' }),
    toolName: text('tool_name').notNull(),
    arguments: jsonb('arguments')
      .notNull()
      .default(sql`'{}'::jsonb`),
    resultSummary: jsonb('result_summary'),
    status: aiToolCallStatusEnum('status').notNull().default('success'),
    durationMs: integer('duration_ms').notNull().default(0),
    errorMessage: text('error_message'),
    ...auditColumns(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'ai_tool_calls_project_fk',
    }).onDelete('cascade'),
    index('ai_tool_calls_tenant_conversation_idx').on(
      table.tenantId,
      table.conversationId,
      table.createdAt,
    ),
    check('ai_tool_calls_duration_ck', sql`${table.durationMs} >= 0`),
  ],
);

export const aiDocumentChunks = pgTable(
  'ai_document_chunks',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    documentId: uuid('document_id').notNull(),
    versionId: uuid('version_id').notNull(),
    chunkIndex: integer('chunk_index').notNull(),
    heading: text('heading'),
    page: integer('page'),
    content: text('content').notNull(),
    contentHash: char('content_hash', { length: 64 }).notNull(),
    tokenCount: integer('token_count').notNull().default(0),
    embedding: jsonb('embedding')
      .notNull()
      .default(sql`'[]'::jsonb`),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId, table.documentId],
      foreignColumns: [documents.tenantId, documents.projectId, documents.id],
      name: 'ai_document_chunks_document_fk',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.versionId],
      foreignColumns: [documentVersions.tenantId, documentVersions.projectId, documentVersions.id],
      name: 'ai_document_chunks_version_fk',
    }).onDelete('cascade'),
    uniqueIndex('ai_document_chunks_tenant_version_index_uq')
      .on(table.tenantId, table.versionId, table.chunkIndex)
      .where(sql`${table.deletedAt} is null`),
    index('ai_document_chunks_tenant_project_document_idx').on(
      table.tenantId,
      table.projectId,
      table.documentId,
    ),
    check('ai_document_chunks_index_ck', sql`${table.chunkIndex} >= 0`),
    check('ai_document_chunks_tokens_ck', sql`${table.tokenCount} >= 0`),
    check('ai_document_chunks_embedding_ck', sql`jsonb_typeof(${table.embedding}) = 'array'`),
    check('ai_document_chunks_hash_ck', sql`${table.contentHash} ~ '^[a-f0-9]{64}$'`),
  ],
);

export const aiIngestionJobs = pgTable(
  'ai_ingestion_jobs',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    documentId: uuid('document_id').notNull(),
    versionId: uuid('version_id').notNull(),
    status: aiIngestionStatusEnum('status').notNull().default('pending'),
    chunkCount: integer('chunk_count').notNull().default(0),
    characterCount: integer('character_count').notNull().default(0),
    errorMessage: text('error_message'),
    startedAt: timestamp('started_at', { withTimezone: true, mode: 'date' }),
    completedAt: timestamp('completed_at', { withTimezone: true, mode: 'date' }),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId, table.documentId],
      foreignColumns: [documents.tenantId, documents.projectId, documents.id],
      name: 'ai_ingestion_jobs_document_fk',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.versionId],
      foreignColumns: [documentVersions.tenantId, documentVersions.projectId, documentVersions.id],
      name: 'ai_ingestion_jobs_version_fk',
    }).onDelete('cascade'),
    uniqueIndex('ai_ingestion_jobs_tenant_version_uq').on(table.tenantId, table.versionId),
    index('ai_ingestion_jobs_tenant_project_status_idx').on(
      table.tenantId,
      table.projectId,
      table.status,
    ),
    check(
      'ai_ingestion_jobs_counts_ck',
      sql`${table.chunkCount} >= 0 and ${table.characterCount} >= 0`,
    ),
  ],
);

export const aiRecommendations = pgTable(
  'ai_recommendations',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    type: aiRecommendationTypeEnum('type').notNull().default('recommendation'),
    severity: aiRecommendationSeverityEnum('severity').notNull().default('medium'),
    status: aiRecommendationStatusEnum('status').notNull().default('new'),
    title: text('title').notNull(),
    body: text('body').notNull(),
    source: text('source').notNull().default('rule'),
    evidence: jsonb('evidence')
      .notNull()
      .default(sql`'{}'::jsonb`),
    confidence: numeric('confidence', { precision: 5, scale: 4 }),
    dueDate: timestamp('due_date', { withTimezone: true, mode: 'date' }),
    assignedTo: uuid('assigned_to').references(() => users.id, { onDelete: 'set null' }),
    actionUrl: text('action_url'),
    fingerprint: text('fingerprint').notNull(),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'ai_recommendations_project_fk',
    }).onDelete('cascade'),
    uniqueIndex('ai_recommendations_tenant_project_fingerprint_uq')
      .on(table.tenantId, table.projectId, table.fingerprint)
      .where(sql`${table.deletedAt} is null`),
    index('ai_recommendations_tenant_project_status_idx').on(
      table.tenantId,
      table.projectId,
      table.status,
      table.severity,
    ),
    check(
      'ai_recommendations_confidence_ck',
      sql`${table.confidence} is null or (${table.confidence} >= 0 and ${table.confidence} <= 1)`,
    ),
    check('ai_recommendations_title_ck', sql`length(${table.title}) > 0`),
  ],
);

export const whatsappConfigs = pgTable(
  'whatsapp_configs',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    phoneNumberId: text('phone_number_id').notNull(),
    businessAccountId: text('business_account_id').notNull(),
    displayPhone: text('display_phone').notNull(),
    accessTokenCiphertext: text('access_token_ciphertext').notNull(),
    templateNamespace: text('template_namespace'),
    isActive: boolean('is_active').notNull().default(true),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    uniqueIndex('whatsapp_configs_tenant_uq').on(table.tenantId),
    uniqueIndex('whatsapp_configs_phone_uq').on(table.phoneNumberId),
    check('whatsapp_configs_phone_ck', sql`length(${table.phoneNumberId}) > 0`),
  ],
);

export const whatsappMessages = pgTable(
  'whatsapp_messages',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id'),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    direction: whatsappDirectionEnum('direction').notNull(),
    status: whatsappMessageStatusEnum('status').notNull().default('queued'),
    waMessageId: text('wa_message_id'),
    fromPhone: text('from_phone').notNull(),
    toPhone: text('to_phone').notNull(),
    messageType: text('message_type').notNull().default('text'),
    templateName: text('template_name'),
    body: text('body'),
    payload: jsonb('payload')
      .notNull()
      .default(sql`'{}'::jsonb`),
    errorMessage: text('error_message'),
    sentAt: timestamp('sent_at', { withTimezone: true, mode: 'date' }),
    receivedAt: timestamp('received_at', { withTimezone: true, mode: 'date' }),
    ...auditActorColumns(),
    ...auditColumns(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'whatsapp_messages_project_fk',
    }).onDelete('cascade'),
    uniqueIndex('whatsapp_messages_tenant_wa_id_uq')
      .on(table.tenantId, table.waMessageId)
      .where(sql`${table.waMessageId} is not null`),
    index('whatsapp_messages_tenant_created_idx').on(table.tenantId, table.createdAt),
    index('whatsapp_messages_tenant_phone_idx').on(table.tenantId, table.fromPhone, table.toPhone),
    check(
      'whatsapp_messages_phone_ck',
      sql`length(${table.fromPhone}) > 0 and length(${table.toPhone}) > 0`,
    ),
  ],
);
