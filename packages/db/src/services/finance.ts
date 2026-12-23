import {
  DomainError,
  newId,
  type CertificationFilterStatus,
  type CertificationStatus,
  type InvoiceStatus,
  type PaymentMethod,
  type PaymentStatus,
  type PenaltyStatus,
  type RetentionStatus,
  type StatementStatus,
} from '@p01/shared';
import { and, desc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import type { AppTransaction, Database } from '../database';
import {
  invoices,
  materials,
  payments,
  penalties,
  progressStatementLines,
  progressStatements,
  quantities,
  retentions,
  workCertificationLines,
  workCertifications,
} from '../schema';
import { appendAudit } from './audit';
import { loadContractRow, loadStakeholderRow } from './parties';
import { isUniqueViolation, loadProjectRow } from './projects';
import type { PageResult } from './pagination';

const SCALE = 10_000n;
const HUNDRED = 100n;

function toUnits(value: string): bigint {
  const trimmed = value.trim();
  const negative = trimmed.startsWith('-');
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  const [whole = '0', fraction = ''] = unsigned.split('.');
  const units = BigInt(whole || '0') * SCALE + BigInt(fraction.padEnd(4, '0').slice(0, 4) || '0');
  return negative ? -units : units;
}

function fromUnits(units: bigint): string {
  const negative = units < 0n;
  const absolute = negative ? -units : units;
  const whole = absolute / SCALE;
  const fraction = (absolute % SCALE).toString().padStart(4, '0');
  return `${negative ? '-' : ''}${whole}.${fraction}`;
}

function multiplyAmount(quantity: string, unitPrice: string): string {
  return fromUnits((toUnits(quantity) * toUnits(unitPrice) + SCALE / 2n) / SCALE);
}

function applyRate(amount: string, percent: string): string {
  return fromUnits(
    (toUnits(amount) * toUnits(percent) + (SCALE * HUNDRED) / 2n) / (SCALE * HUNDRED),
  );
}

export interface CreateQuantityInput {
  readonly lotId?: string | null;
  readonly code: string;
  readonly description: string;
  readonly unit: string;
  readonly contractQuantity: string;
  readonly unitPrice: string;
  readonly currency: string;
  readonly executedQuantity?: string;
  readonly sortOrder?: number;
}

export interface UpdateQuantityInput {
  readonly lotId?: string | null;
  readonly code?: string;
  readonly description?: string;
  readonly unit?: string;
  readonly contractQuantity?: string;
  readonly unitPrice?: string;
  readonly currency?: string;
  readonly executedQuantity?: string;
  readonly sortOrder?: number;
}

export interface CertificationLineInput {
  readonly quantityId: string;
  readonly quantity: string;
}

export interface CreateCertificationInput {
  readonly reference: string;
  readonly title: string;
  readonly lotId?: string | null;
  readonly periodStart: Date;
  readonly periodEnd: Date;
  readonly notes?: string | null;
  readonly lines: readonly CertificationLineInput[];
}

export interface UpdateCertificationInput {
  readonly reference?: string;
  readonly title?: string;
  readonly lotId?: string | null;
  readonly periodStart?: Date;
  readonly periodEnd?: Date;
  readonly notes?: string | null;
}

export interface CreateStatementInput {
  readonly reference: string;
  readonly periodStart: Date;
  readonly periodEnd: Date;
  readonly retentionRate: string;
  readonly discountAmount: string;
  readonly certificationIds: readonly string[];
  readonly notes?: string | null;
}

export interface CreateInvoiceInput {
  readonly stakeholderId: string;
  readonly statementId?: string | null;
  readonly reference: string;
  readonly title: string;
  readonly invoiceDate: Date;
  readonly dueDate?: Date | null;
  readonly amount: string;
  readonly currency: string;
  readonly status?: InvoiceStatus;
  readonly notes?: string | null;
}

export interface UpdateInvoiceInput {
  readonly stakeholderId?: string;
  readonly statementId?: string | null;
  readonly reference?: string;
  readonly title?: string;
  readonly invoiceDate?: Date;
  readonly dueDate?: Date | null;
  readonly amount?: string;
  readonly currency?: string;
  readonly status?: InvoiceStatus;
  readonly notes?: string | null;
}

export interface CreatePaymentInput {
  readonly invoiceId: string;
  readonly reference: string;
  readonly paymentDate: Date;
  readonly amount: string;
  readonly currency: string;
  readonly method?: PaymentMethod;
  readonly status?: PaymentStatus;
  readonly notes?: string | null;
}

export interface CreatePenaltyInput {
  readonly contractId?: string | null;
  readonly stakeholderId: string;
  readonly reference: string;
  readonly reason: string;
  readonly amount: string;
  readonly currency: string;
  readonly appliedDate: Date;
  readonly status?: PenaltyStatus;
  readonly notes?: string | null;
}

export interface UpdatePenaltyInput {
  readonly contractId?: string | null;
  readonly stakeholderId?: string;
  readonly reference?: string;
  readonly reason?: string;
  readonly amount?: string;
  readonly currency?: string;
  readonly appliedDate?: Date;
  readonly status?: PenaltyStatus;
  readonly notes?: string | null;
}

export interface QuantityRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly lotId: string | null;
  readonly code: string;
  readonly description: string;
  readonly unit: string;
  readonly contractQuantity: string;
  readonly unitPrice: string;
  readonly currency: string;
  readonly executedQuantity: string;
  readonly sortOrder: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CertificationLineRecord {
  readonly id: string;
  readonly quantityId: string;
  readonly quantity: string;
  readonly unitPrice: string;
  readonly amount: string;
}

export interface CertificationRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly lotId: string | null;
  readonly reference: string;
  readonly title: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly status: CertificationStatus;
  readonly totalAmount: string;
  readonly currency: string;
  readonly verifiedBy: string | null;
  readonly verifiedAt: string | null;
  readonly notes: string | null;
  readonly lines: readonly CertificationLineRecord[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface StatementRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly reference: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly status: StatementStatus;
  readonly totalWork: string;
  readonly retentionRate: string;
  readonly retentionAmount: string;
  readonly discountAmount: string;
  readonly netAmount: string;
  readonly currency: string;
  readonly approvedBy: string | null;
  readonly approvedAt: string | null;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface InvoiceRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly stakeholderId: string;
  readonly statementId: string | null;
  readonly reference: string;
  readonly title: string;
  readonly invoiceDate: string;
  readonly dueDate: string | null;
  readonly amount: string;
  readonly currency: string;
  readonly status: InvoiceStatus;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface PaymentRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly invoiceId: string;
  readonly reference: string;
  readonly paymentDate: string;
  readonly amount: string;
  readonly currency: string;
  readonly method: PaymentMethod;
  readonly status: PaymentStatus;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface RetentionRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly statementId: string;
  readonly amount: string;
  readonly currency: string;
  readonly status: RetentionStatus;
  readonly releasedAt: string | null;
  readonly releasedBy: string | null;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface PenaltyRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly contractId: string | null;
  readonly stakeholderId: string;
  readonly reference: string;
  readonly reason: string;
  readonly amount: string;
  readonly currency: string;
  readonly appliedDate: string;
  readonly status: PenaltyStatus;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

type QuantityRow = typeof quantities.$inferSelect;
type CertificationRow = typeof workCertifications.$inferSelect;
type CertificationLineRow = typeof workCertificationLines.$inferSelect;
type StatementRow = typeof progressStatements.$inferSelect;
type InvoiceRow = typeof invoices.$inferSelect;
type PaymentRow = typeof payments.$inferSelect;
type RetentionRow = typeof retentions.$inferSelect;
type PenaltyRow = typeof penalties.$inferSelect;

function mapQuantity(row: QuantityRow): QuantityRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    lotId: row.lotId,
    code: row.code,
    description: row.description,
    unit: row.unit,
    contractQuantity: row.contractQuantity,
    unitPrice: row.unitPrice,
    currency: row.currency,
    executedQuantity: row.executedQuantity,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapCertificationLine(row: CertificationLineRow): CertificationLineRecord {
  return {
    id: row.id,
    quantityId: row.quantityId,
    quantity: row.quantity,
    unitPrice: row.unitPrice,
    amount: row.amount,
  };
}

function mapCertification(
  row: CertificationRow,
  lines: readonly CertificationLineRow[],
): CertificationRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    lotId: row.lotId,
    reference: row.reference,
    title: row.title,
    periodStart: row.periodStart.toISOString(),
    periodEnd: row.periodEnd.toISOString(),
    status: row.status,
    totalAmount: row.totalAmount,
    currency: row.currency,
    verifiedBy: row.verifiedBy,
    verifiedAt: row.verifiedAt?.toISOString() ?? null,
    notes: row.notes,
    lines: lines.map(mapCertificationLine),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapStatement(row: StatementRow): StatementRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    reference: row.reference,
    periodStart: row.periodStart.toISOString(),
    periodEnd: row.periodEnd.toISOString(),
    status: row.status,
    totalWork: row.totalWork,
    retentionRate: row.retentionRate,
    retentionAmount: row.retentionAmount,
    discountAmount: row.discountAmount,
    netAmount: row.netAmount,
    currency: row.currency,
    approvedBy: row.approvedBy,
    approvedAt: row.approvedAt?.toISOString() ?? null,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapInvoice(row: InvoiceRow): InvoiceRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    stakeholderId: row.stakeholderId,
    statementId: row.statementId,
    reference: row.reference,
    title: row.title,
    invoiceDate: row.invoiceDate.toISOString(),
    dueDate: row.dueDate?.toISOString() ?? null,
    amount: row.amount,
    currency: row.currency,
    status: row.status,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapPayment(row: PaymentRow): PaymentRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    invoiceId: row.invoiceId,
    reference: row.reference,
    paymentDate: row.paymentDate.toISOString(),
    amount: row.amount,
    currency: row.currency,
    method: row.method,
    status: row.status,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapRetention(row: RetentionRow): RetentionRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    statementId: row.statementId,
    amount: row.amount,
    currency: row.currency,
    status: row.status,
    releasedAt: row.releasedAt?.toISOString() ?? null,
    releasedBy: row.releasedBy,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapPenalty(row: PenaltyRow): PenaltyRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    contractId: row.contractId,
    stakeholderId: row.stakeholderId,
    reference: row.reference,
    reason: row.reason,
    amount: row.amount,
    currency: row.currency,
    appliedDate: row.appliedDate.toISOString(),
    status: row.status,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function loadQuantityRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  quantityId: string,
): Promise<QuantityRow> {
  const [row] = await tx
    .select()
    .from(quantities)
    .where(
      and(
        eq(quantities.tenantId, tenantId),
        eq(quantities.projectId, projectId),
        eq(quantities.id, quantityId),
        isNull(quantities.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('QUANTITY_NOT_FOUND', 'Quantity line not found', 404);
  }
  return row;
}

async function loadCertificationRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  certificationId: string,
): Promise<CertificationRow> {
  const [row] = await tx
    .select()
    .from(workCertifications)
    .where(
      and(
        eq(workCertifications.tenantId, tenantId),
        eq(workCertifications.projectId, projectId),
        eq(workCertifications.id, certificationId),
        isNull(workCertifications.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('CERTIFICATION_NOT_FOUND', 'Work certification not found', 404);
  }
  return row;
}

async function loadStatementRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  statementId: string,
): Promise<StatementRow> {
  const [row] = await tx
    .select()
    .from(progressStatements)
    .where(
      and(
        eq(progressStatements.tenantId, tenantId),
        eq(progressStatements.projectId, projectId),
        eq(progressStatements.id, statementId),
        isNull(progressStatements.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('STATEMENT_NOT_FOUND', 'Progress statement not found', 404);
  }
  return row;
}

async function loadInvoiceRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  invoiceId: string,
): Promise<InvoiceRow> {
  const [row] = await tx
    .select()
    .from(invoices)
    .where(
      and(
        eq(invoices.tenantId, tenantId),
        eq(invoices.projectId, projectId),
        eq(invoices.id, invoiceId),
        isNull(invoices.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('INVOICE_NOT_FOUND', 'Invoice not found', 404);
  }
  return row;
}

export async function listQuantities(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: { page: number; pageSize: number; search?: string; lotId?: string },
): Promise<PageResult<QuantityRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(quantities.tenantId, tenantId),
      eq(quantities.projectId, projectId),
      isNull(quantities.deletedAt),
    ];
    if (options.lotId) {
      conditions.push(eq(quantities.lotId, options.lotId));
    }
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(ilike(quantities.code, pattern), ilike(quantities.description, pattern));
      if (search) {
        conditions.push(search);
      }
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(quantities)
        .where(where)
        .orderBy(quantities.sortOrder, quantities.code)
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(quantities)
        .where(where),
    ]);
    return {
      items: rows.map(mapQuantity),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function createQuantity(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateQuantityInput,
): Promise<QuantityRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      const quantityId = newId();
      await tx.insert(quantities).values({
        id: quantityId,
        tenantId,
        projectId,
        lotId: input.lotId ?? null,
        code: input.code,
        description: input.description,
        unit: input.unit,
        contractQuantity: input.contractQuantity,
        unitPrice: input.unitPrice,
        currency: input.currency,
        executedQuantity: input.executedQuantity ?? '0',
        sortOrder: input.sortOrder ?? 0,
        createdBy: userId,
        updatedBy: userId,
      });
      const row = await loadQuantityRow(tx, tenantId, projectId, quantityId);
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'quantity.created',
        resourceType: 'quantity',
        resourceId: quantityId,
        after: {
          code: input.code,
          contractQuantity: input.contractQuantity,
          unitPrice: input.unitPrice,
        },
      });
      return mapQuantity(row);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'quantities_tenant_project_code_uq')) {
      throw new DomainError('QUANTITY_CODE_TAKEN', 'Quantity code is already in use', 409);
    }
    throw error;
  }
}

export async function updateQuantity(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  quantityId: string,
  input: UpdateQuantityInput,
): Promise<QuantityRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const before = await loadQuantityRow(tx, tenantId, projectId, quantityId);
      const values: Partial<typeof quantities.$inferInsert> = { updatedBy: userId };
      if (input.lotId !== undefined) values.lotId = input.lotId;
      if (input.code !== undefined) values.code = input.code;
      if (input.description !== undefined) values.description = input.description;
      if (input.unit !== undefined) values.unit = input.unit;
      if (input.contractQuantity !== undefined) values.contractQuantity = input.contractQuantity;
      if (input.unitPrice !== undefined) values.unitPrice = input.unitPrice;
      if (input.currency !== undefined) values.currency = input.currency;
      if (input.executedQuantity !== undefined) values.executedQuantity = input.executedQuantity;
      if (input.sortOrder !== undefined) values.sortOrder = input.sortOrder;
      const [after] = await tx
        .update(quantities)
        .set(values)
        .where(and(eq(quantities.tenantId, tenantId), eq(quantities.id, quantityId)))
        .returning();
      if (!after) {
        throw new DomainError('QUANTITY_NOT_FOUND', 'Quantity line not found', 404);
      }
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'quantity.updated',
        resourceType: 'quantity',
        resourceId: quantityId,
        before: { contractQuantity: before.contractQuantity, unitPrice: before.unitPrice },
        after: { contractQuantity: after.contractQuantity, unitPrice: after.unitPrice },
      });
      return mapQuantity(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'quantities_tenant_project_code_uq')) {
      throw new DomainError('QUANTITY_CODE_TAKEN', 'Quantity code is already in use', 409);
    }
    throw error;
  }
}

export async function listCertifications(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: {
    page: number;
    pageSize: number;
    search?: string;
    status?: CertificationFilterStatus;
    lotId?: string;
  },
): Promise<PageResult<CertificationRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(workCertifications.tenantId, tenantId),
      eq(workCertifications.projectId, projectId),
      isNull(workCertifications.deletedAt),
    ];
    if (options.status === 'pending') {
      conditions.push(inArray(workCertifications.status, ['draft', 'submitted']));
    } else if (options.status) {
      conditions.push(eq(workCertifications.status, options.status));
    }
    if (options.lotId) {
      conditions.push(eq(workCertifications.lotId, options.lotId));
    }
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(
        ilike(workCertifications.reference, pattern),
        ilike(workCertifications.title, pattern),
      );
      if (search) {
        conditions.push(search);
      }
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(workCertifications)
        .where(where)
        .orderBy(desc(workCertifications.periodEnd), workCertifications.id)
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(workCertifications)
        .where(where),
    ]);
    const ids = rows.map((row) => row.id);
    const lineRows =
      ids.length === 0
        ? []
        : await tx
            .select()
            .from(workCertificationLines)
            .where(inArray(workCertificationLines.certificationId, ids));
    return {
      items: rows.map((row) =>
        mapCertification(
          row,
          lineRows.filter((line) => line.certificationId === row.id),
        ),
      ),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function getCertification(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  certificationId: string,
): Promise<CertificationRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const row = await loadCertificationRow(tx, tenantId, projectId, certificationId);
    const lines = await tx
      .select()
      .from(workCertificationLines)
      .where(eq(workCertificationLines.certificationId, certificationId));
    return mapCertification(row, lines);
  });
}

export async function createCertification(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateCertificationInput,
): Promise<CertificationRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      const quantityIds = input.lines.map((line) => line.quantityId);
      if (new Set(quantityIds).size !== quantityIds.length) {
        throw new DomainError('VALIDATION_FAILED', 'Duplicate quantity lines are not allowed', 400);
      }
      const quantityRows = await tx
        .select()
        .from(quantities)
        .where(
          and(
            eq(quantities.tenantId, tenantId),
            eq(quantities.projectId, projectId),
            inArray(quantities.id, quantityIds),
            isNull(quantities.deletedAt),
          ),
        );
      if (quantityRows.length !== quantityIds.length) {
        throw new DomainError(
          'QUANTITY_NOT_FOUND',
          'One or more quantity lines were not found',
          404,
        );
      }
      const byId = new Map(quantityRows.map((row) => [row.id, row]));
      let total = 0n;
      const lineValues = input.lines.map((line) => {
        const quantity = byId.get(line.quantityId);
        if (!quantity) {
          throw new DomainError('QUANTITY_NOT_FOUND', 'Quantity line not found', 404);
        }
        const amount = multiplyAmount(line.quantity, quantity.unitPrice);
        total += toUnits(amount);
        return {
          id: newId(),
          tenantId,
          projectId,
          certificationId: '',
          quantityId: line.quantityId,
          quantity: line.quantity,
          unitPrice: quantity.unitPrice,
          amount,
          createdBy: userId,
          updatedBy: userId,
        };
      });
      const certificationId = newId();
      const currency = quantityRows[0]?.currency ?? 'MAD';
      await tx.insert(workCertifications).values({
        id: certificationId,
        tenantId,
        projectId,
        lotId: input.lotId ?? null,
        reference: input.reference,
        title: input.title,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        status: 'draft',
        totalAmount: fromUnits(total),
        currency,
        submittedBy: userId,
        notes: input.notes ?? null,
        createdBy: userId,
        updatedBy: userId,
      });
      await tx
        .insert(workCertificationLines)
        .values(lineValues.map((line) => ({ ...line, certificationId })));
      const row = await loadCertificationRow(tx, tenantId, projectId, certificationId);
      const lines = await tx
        .select()
        .from(workCertificationLines)
        .where(eq(workCertificationLines.certificationId, certificationId));
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'certification.created',
        resourceType: 'certification',
        resourceId: certificationId,
        after: {
          reference: input.reference,
          totalAmount: row.totalAmount,
          lines: input.lines.length,
        },
      });
      return mapCertification(row, lines);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'work_certifications_tenant_project_reference_uq')) {
      throw new DomainError(
        'CERTIFICATION_REFERENCE_TAKEN',
        'Certification reference is already in use',
        409,
      );
    }
    throw error;
  }
}

export async function updateCertification(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  certificationId: string,
  input: UpdateCertificationInput,
): Promise<CertificationRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const before = await loadCertificationRow(tx, tenantId, projectId, certificationId);
      if (before.status !== 'draft' && before.status !== 'rejected') {
        throw new DomainError(
          'CERTIFICATION_NOT_VERIFIABLE',
          'Only draft or rejected certifications can be edited',
          409,
        );
      }
      const values: Partial<typeof workCertifications.$inferInsert> = { updatedBy: userId };
      if (input.reference !== undefined) values.reference = input.reference;
      if (input.title !== undefined) values.title = input.title;
      if (input.lotId !== undefined) values.lotId = input.lotId;
      if (input.periodStart !== undefined) values.periodStart = input.periodStart;
      if (input.periodEnd !== undefined) values.periodEnd = input.periodEnd;
      if (input.notes !== undefined) values.notes = input.notes;
      const [after] = await tx
        .update(workCertifications)
        .set(values)
        .where(
          and(
            eq(workCertifications.tenantId, tenantId),
            eq(workCertifications.id, certificationId),
          ),
        )
        .returning();
      if (!after) {
        throw new DomainError('CERTIFICATION_NOT_FOUND', 'Work certification not found', 404);
      }
      const lines = await tx
        .select()
        .from(workCertificationLines)
        .where(eq(workCertificationLines.certificationId, certificationId));
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'certification.updated',
        resourceType: 'certification',
        resourceId: certificationId,
        before: { reference: before.reference, status: before.status },
        after: { reference: after.reference, status: after.status },
      });
      return mapCertification(after, lines);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'work_certifications_tenant_project_reference_uq')) {
      throw new DomainError(
        'CERTIFICATION_REFERENCE_TAKEN',
        'Certification reference is already in use',
        409,
      );
    }
    throw error;
  }
}

const CERTIFICATION_TRANSITIONS: Readonly<Record<string, CertificationStatus[]>> = {
  draft: ['submitted'],
  submitted: ['verified', 'rejected'],
  verified: ['certified'],
  rejected: ['submitted'],
  certified: [],
};

export async function transitionCertification(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  certificationId: string,
  status: CertificationStatus,
  note?: string | null,
): Promise<CertificationRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadCertificationRow(tx, tenantId, projectId, certificationId);
    if (!CERTIFICATION_TRANSITIONS[before.status]?.includes(status)) {
      throw new DomainError(
        'CERTIFICATION_NOT_VERIFIABLE',
        `Cannot move a certification from ${before.status} to ${status}`,
        409,
      );
    }
    const values: Partial<typeof workCertifications.$inferInsert> = {
      status,
      updatedBy: userId,
    };
    if (status === 'verified') {
      values.verifiedBy = userId;
      values.verifiedAt = new Date();
    }
    if (note !== undefined) {
      values.notes = note;
    }
    const [after] = await tx
      .update(workCertifications)
      .set(values)
      .where(
        and(eq(workCertifications.tenantId, tenantId), eq(workCertifications.id, certificationId)),
      )
      .returning();
    if (!after) {
      throw new DomainError('CERTIFICATION_NOT_FOUND', 'Work certification not found', 404);
    }
    if (status === 'certified') {
      const lines = await tx
        .select()
        .from(workCertificationLines)
        .where(eq(workCertificationLines.certificationId, certificationId));
      for (const line of lines) {
        await tx
          .update(quantities)
          .set({
            executedQuantity: sql`${quantities.executedQuantity} + ${line.quantity}`,
            updatedBy: userId,
          })
          .where(and(eq(quantities.tenantId, tenantId), eq(quantities.id, line.quantityId)));
      }
    }
    const lines = await tx
      .select()
      .from(workCertificationLines)
      .where(eq(workCertificationLines.certificationId, certificationId));
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: `certification.${status}`,
      resourceType: 'certification',
      resourceId: certificationId,
      before: { status: before.status },
      after: { status },
    });
    return mapCertification(after, lines);
  });
}

export async function listStatements(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: { page: number; pageSize: number; search?: string; status?: StatementStatus },
): Promise<PageResult<StatementRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(progressStatements.tenantId, tenantId),
      eq(progressStatements.projectId, projectId),
      isNull(progressStatements.deletedAt),
    ];
    if (options.status) {
      conditions.push(eq(progressStatements.status, options.status));
    }
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = ilike(progressStatements.reference, pattern);
      conditions.push(search);
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(progressStatements)
        .where(where)
        .orderBy(desc(progressStatements.periodEnd), progressStatements.id)
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(progressStatements)
        .where(where),
    ]);
    return {
      items: rows.map(mapStatement),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function createStatement(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateStatementInput,
): Promise<StatementRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      const certificationIds = [...new Set(input.certificationIds)];
      const certificationRows = await tx
        .select()
        .from(workCertifications)
        .where(
          and(
            eq(workCertifications.tenantId, tenantId),
            eq(workCertifications.projectId, projectId),
            inArray(workCertifications.id, certificationIds),
            isNull(workCertifications.deletedAt),
          ),
        );
      if (certificationRows.length !== certificationIds.length) {
        throw new DomainError(
          'CERTIFICATION_NOT_FOUND',
          'One or more certifications were not found',
          404,
        );
      }
      for (const certification of certificationRows) {
        if (certification.status !== 'verified' && certification.status !== 'certified') {
          throw new DomainError(
            'STATEMENT_CERTIFICATION_NOT_ELIGIBLE',
            'Only verified or certified work certifications can be included in a statement',
            409,
          );
        }
      }
      const alreadyIncluded = await tx
        .select({ certificationId: progressStatementLines.certificationId })
        .from(progressStatementLines)
        .where(
          and(
            eq(progressStatementLines.tenantId, tenantId),
            eq(progressStatementLines.projectId, projectId),
            inArray(progressStatementLines.certificationId, certificationIds),
          ),
        );
      if (alreadyIncluded.length > 0) {
        throw new DomainError(
          'CERTIFICATION_ALREADY_IN_STATEMENT',
          'A certification is already included in another progress statement',
          409,
        );
      }
      let total = 0n;
      for (const certification of certificationRows) {
        total += toUnits(certification.totalAmount);
      }
      const totalWork = fromUnits(total);
      const retentionAmount = applyRate(totalWork, input.retentionRate);
      const netUnits = total - toUnits(retentionAmount) - toUnits(input.discountAmount);
      if (netUnits < 0n) {
        throw new DomainError('VALIDATION_FAILED', 'Net amount cannot be negative', 400);
      }
      const statementId = newId();
      const currency = certificationRows[0]?.currency ?? 'MAD';
      await tx.insert(progressStatements).values({
        id: statementId,
        tenantId,
        projectId,
        reference: input.reference,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        status: 'draft',
        totalWork,
        retentionRate: input.retentionRate,
        retentionAmount,
        discountAmount: input.discountAmount,
        netAmount: fromUnits(netUnits),
        currency,
        notes: input.notes ?? null,
        createdBy: userId,
        updatedBy: userId,
      });
      await tx.insert(progressStatementLines).values(
        certificationRows.map((certification) => ({
          id: newId(),
          tenantId,
          projectId,
          statementId,
          certificationId: certification.id,
          amount: certification.totalAmount,
          createdBy: userId,
          updatedBy: userId,
        })),
      );
      if (toUnits(retentionAmount) > 0n) {
        await tx.insert(retentions).values({
          id: newId(),
          tenantId,
          projectId,
          statementId,
          amount: retentionAmount,
          currency,
          status: 'held',
          notes: null,
          createdBy: userId,
          updatedBy: userId,
        });
      }
      const row = await loadStatementRow(tx, tenantId, projectId, statementId);
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'statement.created',
        resourceType: 'statement',
        resourceId: statementId,
        after: {
          reference: input.reference,
          totalWork,
          retentionAmount,
          netAmount: fromUnits(netUnits),
          certifications: certificationIds.length,
        },
      });
      return mapStatement(row);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'progress_statements_tenant_project_reference_uq')) {
      throw new DomainError(
        'STATEMENT_REFERENCE_TAKEN',
        'Statement reference is already in use',
        409,
      );
    }
    throw error;
  }
}

const STATEMENT_TRANSITIONS: Readonly<Record<string, StatementStatus[]>> = {
  draft: ['submitted', 'rejected'],
  submitted: ['approved', 'rejected'],
  approved: ['paid'],
  paid: [],
  rejected: ['submitted'],
};

export async function transitionStatement(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  statementId: string,
  status: StatementStatus,
): Promise<StatementRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadStatementRow(tx, tenantId, projectId, statementId);
    if (!STATEMENT_TRANSITIONS[before.status]?.includes(status)) {
      throw new DomainError(
        'STATEMENT_INVALID_STATUS',
        `Cannot move a statement from ${before.status} to ${status}`,
        409,
      );
    }
    const values: Partial<typeof progressStatements.$inferInsert> = { status, updatedBy: userId };
    if (status === 'approved') {
      values.approvedBy = userId;
      values.approvedAt = new Date();
    }
    const [after] = await tx
      .update(progressStatements)
      .set(values)
      .where(and(eq(progressStatements.tenantId, tenantId), eq(progressStatements.id, statementId)))
      .returning();
    if (!after) {
      throw new DomainError('STATEMENT_NOT_FOUND', 'Progress statement not found', 404);
    }
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: `statement.${status}`,
      resourceType: 'statement',
      resourceId: statementId,
      before: { status: before.status },
      after: { status },
    });
    return mapStatement(after);
  });
}

export async function listInvoices(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: {
    page: number;
    pageSize: number;
    search?: string;
    status?: InvoiceStatus;
    stakeholderId?: string;
  },
): Promise<PageResult<InvoiceRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(invoices.tenantId, tenantId),
      eq(invoices.projectId, projectId),
      isNull(invoices.deletedAt),
    ];
    if (options.status) {
      conditions.push(eq(invoices.status, options.status));
    }
    if (options.stakeholderId) {
      conditions.push(eq(invoices.stakeholderId, options.stakeholderId));
    }
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(ilike(invoices.reference, pattern), ilike(invoices.title, pattern));
      if (search) {
        conditions.push(search);
      }
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(invoices)
        .where(where)
        .orderBy(desc(invoices.invoiceDate), invoices.id)
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(invoices)
        .where(where),
    ]);
    return {
      items: rows.map(mapInvoice),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function createInvoice(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateInvoiceInput,
): Promise<InvoiceRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      await loadStakeholderRow(tx, tenantId, input.stakeholderId);
      if (input.statementId) {
        await loadStatementRow(tx, tenantId, projectId, input.statementId);
      }
      const invoiceId = newId();
      await tx.insert(invoices).values({
        id: invoiceId,
        tenantId,
        projectId,
        stakeholderId: input.stakeholderId,
        statementId: input.statementId ?? null,
        reference: input.reference,
        title: input.title,
        invoiceDate: input.invoiceDate,
        dueDate: input.dueDate ?? null,
        amount: input.amount,
        currency: input.currency,
        status: input.status ?? 'received',
        notes: input.notes ?? null,
        createdBy: userId,
        updatedBy: userId,
      });
      const row = await loadInvoiceRow(tx, tenantId, projectId, invoiceId);
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'invoice.created',
        resourceType: 'invoice',
        resourceId: invoiceId,
        after: {
          reference: input.reference,
          amount: input.amount,
          status: input.status ?? 'received',
        },
      });
      return mapInvoice(row);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'invoices_tenant_project_reference_uq')) {
      throw new DomainError('INVOICE_REFERENCE_TAKEN', 'Invoice reference is already in use', 409);
    }
    throw error;
  }
}

export async function updateInvoice(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  invoiceId: string,
  input: UpdateInvoiceInput,
): Promise<InvoiceRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const before = await loadInvoiceRow(tx, tenantId, projectId, invoiceId);
      if (input.stakeholderId) {
        await loadStakeholderRow(tx, tenantId, input.stakeholderId);
      }
      if (input.statementId) {
        await loadStatementRow(tx, tenantId, projectId, input.statementId);
      }
      const values: Partial<typeof invoices.$inferInsert> = { updatedBy: userId };
      if (input.stakeholderId !== undefined) values.stakeholderId = input.stakeholderId;
      if (input.statementId !== undefined) values.statementId = input.statementId;
      if (input.reference !== undefined) values.reference = input.reference;
      if (input.title !== undefined) values.title = input.title;
      if (input.invoiceDate !== undefined) values.invoiceDate = input.invoiceDate;
      if (input.dueDate !== undefined) values.dueDate = input.dueDate;
      if (input.amount !== undefined) values.amount = input.amount;
      if (input.currency !== undefined) values.currency = input.currency;
      if (input.status !== undefined) values.status = input.status;
      if (input.notes !== undefined) values.notes = input.notes;
      const [after] = await tx
        .update(invoices)
        .set(values)
        .where(and(eq(invoices.tenantId, tenantId), eq(invoices.id, invoiceId)))
        .returning();
      if (!after) {
        throw new DomainError('INVOICE_NOT_FOUND', 'Invoice not found', 404);
      }
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'invoice.updated',
        resourceType: 'invoice',
        resourceId: invoiceId,
        before: { amount: before.amount, status: before.status },
        after: { amount: after.amount, status: after.status },
      });
      return mapInvoice(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'invoices_tenant_project_reference_uq')) {
      throw new DomainError('INVOICE_REFERENCE_TAKEN', 'Invoice reference is already in use', 409);
    }
    throw error;
  }
}

export async function listPayments(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: {
    page: number;
    pageSize: number;
    search?: string;
    status?: PaymentStatus;
    invoiceId?: string;
  },
): Promise<PageResult<PaymentRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(payments.tenantId, tenantId),
      eq(payments.projectId, projectId),
      isNull(payments.deletedAt),
    ];
    if (options.status) {
      conditions.push(eq(payments.status, options.status));
    }
    if (options.invoiceId) {
      conditions.push(eq(payments.invoiceId, options.invoiceId));
    }
    if (options.search) {
      conditions.push(ilike(payments.reference, `%${options.search}%`));
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(payments)
        .where(where)
        .orderBy(desc(payments.paymentDate), payments.id)
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(payments)
        .where(where),
    ]);
    return {
      items: rows.map(mapPayment),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function createPayment(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreatePaymentInput,
): Promise<PaymentRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      const invoice = await loadInvoiceRow(tx, tenantId, projectId, input.invoiceId);
      const paidRows = await tx
        .select({ amount: payments.amount })
        .from(payments)
        .where(
          and(
            eq(payments.tenantId, tenantId),
            eq(payments.projectId, projectId),
            eq(payments.invoiceId, input.invoiceId),
            eq(payments.status, 'completed'),
            isNull(payments.deletedAt),
          ),
        );
      let paid = 0n;
      for (const row of paidRows) {
        paid += toUnits(row.amount);
      }
      const status = input.status ?? 'completed';
      if (status === 'completed' && paid + toUnits(input.amount) > toUnits(invoice.amount)) {
        throw new DomainError(
          'PAYMENT_EXCEEDS_INVOICE',
          'Completed payments cannot exceed the invoice amount',
          409,
        );
      }
      const paymentId = newId();
      await tx.insert(payments).values({
        id: paymentId,
        tenantId,
        projectId,
        invoiceId: input.invoiceId,
        reference: input.reference,
        paymentDate: input.paymentDate,
        amount: input.amount,
        currency: input.currency,
        method: input.method ?? 'bank_transfer',
        status,
        notes: input.notes ?? null,
        createdBy: userId,
        updatedBy: userId,
      });
      if (status === 'completed' && paid + toUnits(input.amount) === toUnits(invoice.amount)) {
        await tx
          .update(invoices)
          .set({ status: 'paid', updatedBy: userId })
          .where(and(eq(invoices.tenantId, tenantId), eq(invoices.id, input.invoiceId)));
      }
      const [row] = await tx.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
      if (!row) {
        throw new DomainError('PAYMENT_NOT_FOUND', 'Payment not found', 404);
      }
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'payment.created',
        resourceType: 'payment',
        resourceId: paymentId,
        after: {
          invoiceId: input.invoiceId,
          reference: input.reference,
          amount: input.amount,
          status,
        },
      });
      return mapPayment(row);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'payments_tenant_project_reference_uq')) {
      throw new DomainError('PAYMENT_REFERENCE_TAKEN', 'Payment reference is already in use', 409);
    }
    throw error;
  }
}

export async function listRetentions(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: { page: number; pageSize: number; status?: RetentionStatus },
): Promise<PageResult<RetentionRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(retentions.tenantId, tenantId),
      eq(retentions.projectId, projectId),
      isNull(retentions.deletedAt),
    ];
    if (options.status) {
      conditions.push(eq(retentions.status, options.status));
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(retentions)
        .where(where)
        .orderBy(desc(retentions.createdAt), retentions.id)
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(retentions)
        .where(where),
    ]);
    return {
      items: rows.map(mapRetention),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function releaseRetention(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  retentionId: string,
  note?: string | null,
): Promise<RetentionRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const [before] = await tx
      .select()
      .from(retentions)
      .where(
        and(
          eq(retentions.tenantId, tenantId),
          eq(retentions.projectId, projectId),
          eq(retentions.id, retentionId),
          isNull(retentions.deletedAt),
        ),
      )
      .limit(1);
    if (!before) {
      throw new DomainError('RETENTION_NOT_FOUND', 'Retention not found', 404);
    }
    if (before.status === 'released') {
      throw new DomainError('RETENTION_ALREADY_RELEASED', 'Retention is already released', 409);
    }
    const [after] = await tx
      .update(retentions)
      .set({
        status: 'released',
        releasedAt: new Date(),
        releasedBy: userId,
        notes: note ?? before.notes,
        updatedBy: userId,
      })
      .where(and(eq(retentions.tenantId, tenantId), eq(retentions.id, retentionId)))
      .returning();
    if (!after) {
      throw new DomainError('RETENTION_NOT_FOUND', 'Retention not found', 404);
    }
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'retention.released',
      resourceType: 'retention',
      resourceId: retentionId,
      before: { status: before.status },
      after: { status: 'released' },
    });
    return mapRetention(after);
  });
}

export async function listPenalties(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: {
    page: number;
    pageSize: number;
    search?: string;
    status?: PenaltyStatus;
    stakeholderId?: string;
  },
): Promise<PageResult<PenaltyRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(penalties.tenantId, tenantId),
      eq(penalties.projectId, projectId),
      isNull(penalties.deletedAt),
    ];
    if (options.status) {
      conditions.push(eq(penalties.status, options.status));
    }
    if (options.stakeholderId) {
      conditions.push(eq(penalties.stakeholderId, options.stakeholderId));
    }
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(ilike(penalties.reference, pattern), ilike(penalties.reason, pattern));
      if (search) {
        conditions.push(search);
      }
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(penalties)
        .where(where)
        .orderBy(desc(penalties.appliedDate), penalties.id)
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(penalties)
        .where(where),
    ]);
    return {
      items: rows.map(mapPenalty),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function createPenalty(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreatePenaltyInput,
): Promise<PenaltyRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      if (input.contractId) {
        await loadContractRow(tx, tenantId, projectId, input.contractId);
      }
      const penaltyId = newId();
      await tx.insert(penalties).values({
        id: penaltyId,
        tenantId,
        projectId,
        contractId: input.contractId ?? null,
        stakeholderId: input.stakeholderId,
        reference: input.reference,
        reason: input.reason,
        amount: input.amount,
        currency: input.currency,
        appliedDate: input.appliedDate,
        status: input.status ?? 'draft',
        notes: input.notes ?? null,
        createdBy: userId,
        updatedBy: userId,
      });
      const [row] = await tx.select().from(penalties).where(eq(penalties.id, penaltyId)).limit(1);
      if (!row) {
        throw new DomainError('PENALTY_NOT_FOUND', 'Penalty not found', 404);
      }
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'penalty.created',
        resourceType: 'penalty',
        resourceId: penaltyId,
        after: {
          reference: input.reference,
          amount: input.amount,
          status: input.status ?? 'draft',
        },
      });
      return mapPenalty(row);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'penalties_tenant_project_reference_uq')) {
      throw new DomainError('PENALTY_REFERENCE_TAKEN', 'Penalty reference is already in use', 409);
    }
    throw error;
  }
}

export async function updatePenalty(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  penaltyId: string,
  input: UpdatePenaltyInput,
): Promise<PenaltyRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const [before] = await tx
        .select()
        .from(penalties)
        .where(
          and(
            eq(penalties.tenantId, tenantId),
            eq(penalties.projectId, projectId),
            eq(penalties.id, penaltyId),
            isNull(penalties.deletedAt),
          ),
        )
        .limit(1);
      if (!before) {
        throw new DomainError('PENALTY_NOT_FOUND', 'Penalty not found', 404);
      }
      if (input.contractId) {
        await loadContractRow(tx, tenantId, projectId, input.contractId);
      }
      const values: Partial<typeof penalties.$inferInsert> = { updatedBy: userId };
      if (input.contractId !== undefined) values.contractId = input.contractId;
      if (input.stakeholderId !== undefined) values.stakeholderId = input.stakeholderId;
      if (input.reference !== undefined) values.reference = input.reference;
      if (input.reason !== undefined) values.reason = input.reason;
      if (input.amount !== undefined) values.amount = input.amount;
      if (input.currency !== undefined) values.currency = input.currency;
      if (input.appliedDate !== undefined) values.appliedDate = input.appliedDate;
      if (input.status !== undefined) values.status = input.status;
      if (input.notes !== undefined) values.notes = input.notes;
      const [after] = await tx
        .update(penalties)
        .set(values)
        .where(and(eq(penalties.tenantId, tenantId), eq(penalties.id, penaltyId)))
        .returning();
      if (!after) {
        throw new DomainError('PENALTY_NOT_FOUND', 'Penalty not found', 404);
      }
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'penalty.updated',
        resourceType: 'penalty',
        resourceId: penaltyId,
        before: { amount: before.amount, status: before.status },
        after: { amount: after.amount, status: after.status },
      });
      return mapPenalty(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'penalties_tenant_project_reference_uq')) {
      throw new DomainError('PENALTY_REFERENCE_TAKEN', 'Penalty reference is already in use', 409);
    }
    throw error;
  }
}

export async function listMaterialCatalog(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<readonly { id: string; code: string; name: string; unit: string }[]> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    return tx
      .select({
        id: materials.id,
        code: materials.code,
        name: materials.name,
        unit: materials.unit,
      })
      .from(materials)
      .where(
        and(
          eq(materials.tenantId, tenantId),
          eq(materials.projectId, projectId),
          isNull(materials.deletedAt),
        ),
      )
      .orderBy(materials.name);
  });
}
