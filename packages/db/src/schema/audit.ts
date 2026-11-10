import { sql } from 'drizzle-orm';
import { check, index, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { createdAt, primaryId } from './columns';

export const auditLog = pgTable(
  'audit_log',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id'),
    projectId: uuid('project_id'),
    actorUserId: uuid('actor_user_id'),
    impersonatorUserId: uuid('impersonator_user_id'),
    action: text('action').notNull(),
    resourceType: text('resource_type').notNull(),
    resourceId: text('resource_id').notNull(),
    before: jsonb('before').$type<Record<string, unknown> | null>(),
    after: jsonb('after').$type<Record<string, unknown> | null>(),
    ip: text('ip'),
    userAgent: text('user_agent'),
    prevHash: text('prev_hash').notNull().default(''),
    hash: text('hash').notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    check('audit_log_hash_ck', sql`${table.hash} ~ '^[0-9a-f]{64}$'`),
    index('audit_log_tenant_created_idx').on(table.tenantId, table.createdAt),
    index('audit_log_tenant_resource_idx').on(
      table.tenantId,
      table.resourceType,
      table.resourceId,
    ),
    index('audit_log_actor_idx').on(table.actorUserId),
  ],
);
