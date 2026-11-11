import { sql } from 'drizzle-orm';
import {
  char,
  check,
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
import { tenants, users } from './identity';
import { contracts, stakeholders } from './parties';
import { lots, projects } from './projects';

export const certificationStatusEnum = pgEnum('certification_status', [
  'draft',
  'submitted',
  'verified',
  'rejected',
  'certified',
]);

export const statementStatusEnum = pgEnum('statement_status', [
  'draft',
  'submitted',
  'approved',
  'paid',
  'rejected',
]);

export const invoiceStatusEnum = pgEnum('invoice_status', [
  'draft',
  'received',
  'approved',
  'paid',
  'disputed',
  'cancelled',
]);

export const paymentMethodEnum = pgEnum('payment_method', [
  'bank_transfer',
  'cheque',
  'cash',
  'other',
]);

export const paymentStatusEnum = pgEnum('payment_status', ['pending', 'completed', 'failed']);

export const retentionStatusEnum = pgEnum('retention_status', ['held', 'released']);

export const penaltyStatusEnum = pgEnum('penalty_status', ['draft', 'applied', 'waived']);

export const quantities = pgTable(
  'quantities',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    lotId: uuid('lot_id'),
    code: text('code').notNull(),
    description: text('description').notNull(),
    unit: text('unit').notNull(),
    contractQuantity: numeric('contract_quantity', { precision: 18, scale: 4 }).notNull(),
    unitPrice: numeric('unit_price', { precision: 18, scale: 4 }).notNull(),
    currency: char('currency', { length: 3 }).notNull(),
    executedQuantity: numeric('executed_quantity', { precision: 18, scale: 4 })
      .notNull()
      .default('0'),
    sortOrder: integer('sort_order').notNull().default(0),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'quantities_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.lotId],
      foreignColumns: [lots.tenantId, lots.projectId, lots.id],
      name: 'quantities_lot_fk',
    }).onDelete('restrict'),
    uniqueIndex('quantities_tenant_project_code_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.code})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('quantities_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('quantities_tenant_project_lot_idx').on(table.tenantId, table.projectId, table.lotId),
    check('quantities_contract_quantity_ck', sql`${table.contractQuantity} > 0`),
    check('quantities_unit_price_ck', sql`${table.unitPrice} >= 0`),
    check('quantities_executed_quantity_ck', sql`${table.executedQuantity} >= 0`),
    check('quantities_currency_ck', sql`${table.currency} ~ '^[A-Z]{3}$'`),
  ],
);

export const workCertifications = pgTable(
  'work_certifications',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    lotId: uuid('lot_id'),
    reference: text('reference').notNull(),
    title: text('title').notNull(),
    periodStart: timestamp('period_start', { withTimezone: true, mode: 'date' }).notNull(),
    periodEnd: timestamp('period_end', { withTimezone: true, mode: 'date' }).notNull(),
    status: certificationStatusEnum('status').notNull().default('draft'),
    totalAmount: numeric('total_amount', { precision: 18, scale: 4 }).notNull().default('0'),
    currency: char('currency', { length: 3 }).notNull().default('MAD'),
    submittedBy: uuid('submitted_by').references(() => users.id, { onDelete: 'set null' }),
    verifiedBy: uuid('verified_by').references(() => users.id, { onDelete: 'set null' }),
    verifiedAt: timestamp('verified_at', { withTimezone: true, mode: 'date' }),
    notes: text('notes'),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'work_certifications_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.lotId],
      foreignColumns: [lots.tenantId, lots.projectId, lots.id],
      name: 'work_certifications_lot_fk',
    }).onDelete('restrict'),
    uniqueIndex('work_certifications_tenant_project_reference_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.reference})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('work_certifications_tenant_project_id_uq').on(
      table.tenantId,
      table.projectId,
      table.id,
    ),
    index('work_certifications_tenant_project_status_idx').on(
      table.tenantId,
      table.projectId,
      table.status,
    ),
    check('work_certifications_dates_ck', sql`${table.periodEnd} >= ${table.periodStart}`),
    check('work_certifications_total_ck', sql`${table.totalAmount} >= 0`),
  ],
);

export const workCertificationLines = pgTable(
  'work_certification_lines',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    certificationId: uuid('certification_id').notNull(),
    quantityId: uuid('quantity_id').notNull(),
    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull(),
    unitPrice: numeric('unit_price', { precision: 18, scale: 4 }).notNull(),
    amount: numeric('amount', { precision: 18, scale: 4 }).notNull(),
    ...auditActorColumns(),
    ...auditColumns(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'work_certification_lines_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.certificationId],
      foreignColumns: [
        workCertifications.tenantId,
        workCertifications.projectId,
        workCertifications.id,
      ],
      name: 'work_certification_lines_certification_fk',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.quantityId],
      foreignColumns: [quantities.tenantId, quantities.projectId, quantities.id],
      name: 'work_certification_lines_quantity_fk',
    }).onDelete('restrict'),
    uniqueIndex('work_certification_lines_certification_quantity_uq').on(
      table.tenantId,
      table.certificationId,
      table.quantityId,
    ),
    check('work_certification_lines_quantity_ck', sql`${table.quantity} > 0`),
    check('work_certification_lines_amount_ck', sql`${table.amount} >= 0`),
  ],
);

export const progressStatements = pgTable(
  'progress_statements',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    reference: text('reference').notNull(),
    periodStart: timestamp('period_start', { withTimezone: true, mode: 'date' }).notNull(),
    periodEnd: timestamp('period_end', { withTimezone: true, mode: 'date' }).notNull(),
    status: statementStatusEnum('status').notNull().default('draft'),
    totalWork: numeric('total_work', { precision: 18, scale: 4 }).notNull().default('0'),
    retentionRate: numeric('retention_rate', { precision: 5, scale: 2 }).notNull().default('5'),
    retentionAmount: numeric('retention_amount', { precision: 18, scale: 4 })
      .notNull()
      .default('0'),
    discountAmount: numeric('discount_amount', { precision: 18, scale: 4 }).notNull().default('0'),
    netAmount: numeric('net_amount', { precision: 18, scale: 4 }).notNull().default('0'),
    currency: char('currency', { length: 3 }).notNull().default('MAD'),
    approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
    approvedAt: timestamp('approved_at', { withTimezone: true, mode: 'date' }),
    notes: text('notes'),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'progress_statements_project_fk',
    }).onDelete('restrict'),
    uniqueIndex('progress_statements_tenant_project_reference_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.reference})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('progress_statements_tenant_project_id_uq').on(
      table.tenantId,
      table.projectId,
      table.id,
    ),
    index('progress_statements_tenant_project_status_idx').on(
      table.tenantId,
      table.projectId,
      table.status,
    ),
    check('progress_statements_dates_ck', sql`${table.periodEnd} >= ${table.periodStart}`),
    check(
      'progress_statements_retention_rate_ck',
      sql`${table.retentionRate} >= 0 and ${table.retentionRate} <= 100`,
    ),
    check('progress_statements_total_ck', sql`${table.totalWork} >= 0`),
    check('progress_statements_net_ck', sql`${table.netAmount} >= 0`),
  ],
);

export const progressStatementLines = pgTable(
  'progress_statement_lines',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    statementId: uuid('statement_id').notNull(),
    certificationId: uuid('certification_id').notNull(),
    amount: numeric('amount', { precision: 18, scale: 4 }).notNull(),
    ...auditActorColumns(),
    ...auditColumns(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'progress_statement_lines_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.statementId],
      foreignColumns: [
        progressStatements.tenantId,
        progressStatements.projectId,
        progressStatements.id,
      ],
      name: 'progress_statement_lines_statement_fk',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.certificationId],
      foreignColumns: [
        workCertifications.tenantId,
        workCertifications.projectId,
        workCertifications.id,
      ],
      name: 'progress_statement_lines_certification_fk',
    }).onDelete('restrict'),
    uniqueIndex('progress_statement_lines_statement_certification_uq').on(
      table.tenantId,
      table.statementId,
      table.certificationId,
    ),
    check('progress_statement_lines_amount_ck', sql`${table.amount} >= 0`),
  ],
);

export const invoices = pgTable(
  'invoices',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    stakeholderId: uuid('stakeholder_id').notNull(),
    statementId: uuid('statement_id'),
    reference: text('reference').notNull(),
    title: text('title').notNull(),
    invoiceDate: timestamp('invoice_date', { withTimezone: true, mode: 'date' }).notNull(),
    dueDate: timestamp('due_date', { withTimezone: true, mode: 'date' }),
    amount: numeric('amount', { precision: 18, scale: 4 }).notNull(),
    currency: char('currency', { length: 3 }).notNull(),
    status: invoiceStatusEnum('status').notNull().default('received'),
    notes: text('notes'),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'invoices_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.stakeholderId],
      foreignColumns: [stakeholders.tenantId, stakeholders.id],
      name: 'invoices_stakeholder_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.statementId],
      foreignColumns: [
        progressStatements.tenantId,
        progressStatements.projectId,
        progressStatements.id,
      ],
      name: 'invoices_statement_fk',
    }).onDelete('restrict'),
    uniqueIndex('invoices_tenant_project_reference_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.reference})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('invoices_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('invoices_tenant_project_status_idx').on(table.tenantId, table.projectId, table.status),
    index('invoices_tenant_stakeholder_idx').on(table.tenantId, table.stakeholderId),
    check('invoices_amount_ck', sql`${table.amount} > 0`),
    check('invoices_currency_ck', sql`${table.currency} ~ '^[A-Z]{3}$'`),
  ],
);

export const payments = pgTable(
  'payments',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    invoiceId: uuid('invoice_id').notNull(),
    reference: text('reference').notNull(),
    paymentDate: timestamp('payment_date', { withTimezone: true, mode: 'date' }).notNull(),
    amount: numeric('amount', { precision: 18, scale: 4 }).notNull(),
    currency: char('currency', { length: 3 }).notNull(),
    method: paymentMethodEnum('method').notNull().default('bank_transfer'),
    status: paymentStatusEnum('status').notNull().default('completed'),
    notes: text('notes'),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'payments_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.invoiceId],
      foreignColumns: [invoices.tenantId, invoices.projectId, invoices.id],
      name: 'payments_invoice_fk',
    }).onDelete('restrict'),
    uniqueIndex('payments_tenant_project_reference_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.reference})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('payments_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('payments_tenant_project_status_idx').on(table.tenantId, table.projectId, table.status),
    index('payments_tenant_invoice_idx').on(table.tenantId, table.invoiceId),
    check('payments_amount_ck', sql`${table.amount} > 0`),
    check('payments_currency_ck', sql`${table.currency} ~ '^[A-Z]{3}$'`),
  ],
);

export const retentions = pgTable(
  'retentions',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    statementId: uuid('statement_id').notNull(),
    amount: numeric('amount', { precision: 18, scale: 4 }).notNull(),
    currency: char('currency', { length: 3 }).notNull(),
    status: retentionStatusEnum('status').notNull().default('held'),
    releasedAt: timestamp('released_at', { withTimezone: true, mode: 'date' }),
    releasedBy: uuid('released_by').references(() => users.id, { onDelete: 'set null' }),
    notes: text('notes'),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'retentions_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.statementId],
      foreignColumns: [
        progressStatements.tenantId,
        progressStatements.projectId,
        progressStatements.id,
      ],
      name: 'retentions_statement_fk',
    }).onDelete('restrict'),
    uniqueIndex('retentions_statement_uq').on(table.tenantId, table.statementId),
    uniqueIndex('retentions_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('retentions_tenant_project_status_idx').on(table.tenantId, table.projectId, table.status),
    check('retentions_amount_ck', sql`${table.amount} >= 0`),
  ],
);

export const penalties = pgTable(
  'penalties',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    projectId: uuid('project_id').notNull(),
    contractId: uuid('contract_id'),
    stakeholderId: uuid('stakeholder_id').notNull(),
    reference: text('reference').notNull(),
    reason: text('reason').notNull(),
    amount: numeric('amount', { precision: 18, scale: 4 }).notNull(),
    currency: char('currency', { length: 3 }).notNull(),
    appliedDate: timestamp('applied_date', { withTimezone: true, mode: 'date' }).notNull(),
    status: penaltyStatusEnum('status').notNull().default('draft'),
    notes: text('notes'),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.projectId],
      foreignColumns: [projects.tenantId, projects.id],
      name: 'penalties_project_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.projectId, table.contractId],
      foreignColumns: [contracts.tenantId, contracts.projectId, contracts.id],
      name: 'penalties_contract_fk',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.tenantId, table.stakeholderId],
      foreignColumns: [stakeholders.tenantId, stakeholders.id],
      name: 'penalties_stakeholder_fk',
    }).onDelete('restrict'),
    uniqueIndex('penalties_tenant_project_reference_uq')
      .on(table.tenantId, table.projectId, sql`lower(${table.reference})`)
      .where(sql`${table.deletedAt} is null`),
    uniqueIndex('penalties_tenant_project_id_uq').on(table.tenantId, table.projectId, table.id),
    index('penalties_tenant_project_status_idx').on(table.tenantId, table.projectId, table.status),
    check('penalties_amount_ck', sql`${table.amount} > 0`),
  ],
);
