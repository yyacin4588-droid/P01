import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { auditActorColumns, auditColumns, primaryId } from './columns';
import { tenants, users } from './identity';
import { projects } from './projects';

export const notificationSeverityEnum = pgEnum('notification_severity', [
  'info',
  'warning',
  'critical',
]);

export const notifications = pgTable(
  'notifications',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id'),
    type: text('type').notNull(),
    title: text('title'),
    body: text('body'),
    data: jsonb('data')
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    severity: notificationSeverityEnum('severity').notNull().default('info'),
    readAt: timestamp('read_at', { withTimezone: true, mode: 'date' }),
    ...auditActorColumns(),
    ...auditColumns(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'notifications_project_fk',
    }).onDelete('cascade'),
    index('notifications_tenant_user_created_idx').on(
      table.tenantId,
      table.userId,
      table.createdAt,
    ),
    index('notifications_tenant_user_unread_idx')
      .on(table.tenantId, table.userId)
      .where(sql`${table.readAt} is null`),
    check('notifications_type_ck', sql`${table.type} ~ '^[a-z][a-z0-9_.]*$'`),
    check(
      'notifications_content_ck',
      sql`${table.title} is not null or ${table.body} is not null or ${table.data} <> '{}'::jsonb`,
    ),
  ],
);
