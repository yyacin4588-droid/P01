import { sql } from 'drizzle-orm';
import {
  boolean,
  char,
  check,
  foreignKey,
  index,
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
import { projects } from './projects';

export const stakeholderTypeEnum = pgEnum('stakeholder_type', [
  'client',
  'bet',
  'contractor',
  'subcontractor',
  'supplier',
  'laboratory',
  'control_body',
  'partner',
]);

export const contractTypeEnum = pgEnum('contract_type', [
  'works',
  'services',
  'supply',
  'consultancy',
]);

export const contractStatusEnum = pgEnum('contract_status', [
  'draft',
  'active',
  'suspended',
  'completed',
  'terminated',
]);

export const stakeholders = pgTable(
  'stakeholders',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    type: stakeholderTypeEnum('type').notNull().default('contractor'),
    legalId: text('legal_id'),
    contactName: text('contact_name'),
    email: text('email'),
    phone: text('phone'),
    address: text('address'),
    notes: text('notes'),
    isActive: boolean('is_active').notNull().default(true),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    uniqueIndex('stakeholders_tenant_code_uq')
      .on(table.tenantId, sql`lower(${table.code})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('stakeholders_tenant_id_uq').on(table.tenantId, table.id),
    index('stakeholders_tenant_type_idx').on(table.tenantId, table.type),
    index('stakeholders_tenant_name_idx').on(table.tenantId, table.name),
  ],
);

export const contracts = pgTable(
  'contracts',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    stakeholderId: uuid('stakeholder_id').notNull(),
    reference: text('reference').notNull(),
    title: text('title').notNull(),
    type: contractTypeEnum('type').notNull().default('works'),
    amount: numeric('amount', { precision: 18, scale: 4 }).notNull(),
    currency: char('currency', { length: 3 }).notNull(),
    startDate: timestamp('start_date', { withTimezone: true, mode: 'date' }).notNull(),
    endDate: timestamp('end_date', { withTimezone: true, mode: 'date' }),
    signedAt: timestamp('signed_at', { withTimezone: true, mode: 'date' }),
    status: contractStatusEnum('status').notNull().default('draft'),
    notes: text('notes'),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'contracts_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.stakeholderId],
      foreignColumns: [stakeholders.tenantId, stakeholders.id],
      name: 'contracts_stakeholder_fk',
    }).onDelete('restrict'),
    uniqueIndex('contracts_tenant_project_reference_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.reference})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('contracts_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('contracts_tenant_project_status_idx').on(table.tenantId, table.projectId, table.status),
    index('contracts_tenant_stakeholder_idx').on(table.tenantId, table.stakeholderId),
    check('contracts_amount_ck', sql`${table.amount} >= 0`),
    check('contracts_currency_ck', sql`${table.currency} ~ '^[A-Z]{3}$'`),
    check(
      'contracts_dates_ck',
      sql`${table.endDate} is null or ${table.endDate} >= ${table.startDate}`,
    ),
  ],
);
