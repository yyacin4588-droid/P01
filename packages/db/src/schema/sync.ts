import { sql } from 'drizzle-orm';
import { index, jsonb, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { auditColumns, primaryId } from './columns';
import { tenants } from './identity';

/**
 * Idempotency ledger for offline push operations. A retried operation returns
 * the stored result instead of creating a duplicate record. The table is
 * append-only for `app_user`: no UPDATE or DELETE grants are issued.
 */
export const syncOperations = pgTable(
  'sync_operations',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    clientOperationId: text('client_operation_id').notNull(),
    entity: text('entity').notNull(),
    entityId: uuid('entity_id').notNull(),
    action: text('action').notNull(),
    result: jsonb('result')
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    ...auditColumns(),
  },
  (table) => [
    uniqueIndex('sync_operations_tenant_project_client_uq').on(
      table.tenantId,
      table.projectId,
      table.clientOperationId,
    ),
    uniqueIndex('sync_operations_tenant_project_id_uq').on(
      table.tenantId,
      table.projectId,
      table.id,
    ),
    index('sync_operations_tenant_project_entity_idx').on(
      table.tenantId,
      table.projectId,
      table.entity,
      table.entityId,
    ),
  ],
);

export type SyncOperationRow = typeof syncOperations.$inferSelect;
