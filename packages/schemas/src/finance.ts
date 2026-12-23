import {
  CERTIFICATION_FILTER_STATUSES,
  CERTIFICATION_STATUSES,
  INVOICE_STATUSES,
  MATERIAL_UNITS,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  PENALTY_STATUSES,
  REFERENCE_MAX_LENGTH,
  REFERENCE_PATTERN,
  RETENTION_STATUSES,
  STATEMENT_STATUSES,
} from '@p01/shared';
import { z } from 'zod';
import { dateSchema, optionalDateSchema, paginationSchema, uuidSchema } from './common';
import { decimalAmountSchema, percentSchema } from './parties';

const referenceSchema = z
  .string()
  .trim()
  .min(1)
  .max(REFERENCE_MAX_LENGTH)
  .regex(REFERENCE_PATTERN, 'Invalid reference');

const titleSchema = z.string().trim().min(1).max(300);
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

const positiveDecimalSchema = decimalAmountSchema.refine(
  (value) => Number(value) > 0,
  'Quantity must be greater than zero',
);

export const createQuantitySchema = z
  .object({
    lotId: uuidSchema.nullable().optional(),
    code: referenceSchema,
    description: titleSchema,
    unit: z.enum(MATERIAL_UNITS),
    contractQuantity: positiveDecimalSchema,
    unitPrice: decimalAmountSchema,
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/)
      .default('MAD'),
    executedQuantity: decimalAmountSchema.default('0'),
    sortOrder: z.number().int().min(0).max(1_000_000).default(0),
  })
  .strict();

export type CreateQuantityInput = z.infer<typeof createQuantitySchema>;

export const updateQuantitySchema = z
  .object({
    lotId: uuidSchema.nullable().optional(),
    code: referenceSchema.optional(),
    description: titleSchema.optional(),
    unit: z.enum(MATERIAL_UNITS).optional(),
    contractQuantity: positiveDecimalSchema.optional(),
    unitPrice: decimalAmountSchema.optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/)
      .optional(),
    executedQuantity: decimalAmountSchema.optional(),
    sortOrder: z.number().int().min(0).max(1_000_000).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateQuantityInput = z.infer<typeof updateQuantitySchema>;

export const listQuantitiesQuerySchema = paginationSchema
  .extend({
    search: z.string().trim().min(1).max(120).optional(),
    lotId: uuidSchema.optional(),
  })
  .strict();

export type ListQuantitiesQuery = z.infer<typeof listQuantitiesQuerySchema>;

export const quantityIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  quantityId: uuidSchema,
});

export type QuantityIdParam = z.infer<typeof quantityIdParamSchema>;

export const certificationLineSchema = z
  .object({
    quantityId: uuidSchema,
    quantity: positiveDecimalSchema,
  })
  .strict();

export type CertificationLineInput = z.infer<typeof certificationLineSchema>;

export const createCertificationSchema = z
  .object({
    reference: referenceSchema,
    title: titleSchema,
    lotId: uuidSchema.nullable().optional(),
    periodStart: dateSchema,
    periodEnd: dateSchema,
    notes: optionalText(10_000),
    lines: z.array(certificationLineSchema).min(1).max(500),
  })
  .strict()
  .refine((value) => value.periodEnd >= value.periodStart, 'Period end must be after period start');

export type CreateCertificationInput = z.infer<typeof createCertificationSchema>;

export const updateCertificationSchema = z
  .object({
    reference: referenceSchema.optional(),
    title: titleSchema.optional(),
    lotId: uuidSchema.nullable().optional(),
    periodStart: dateSchema.optional(),
    periodEnd: dateSchema.optional(),
    notes: optionalText(10_000),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateCertificationInput = z.infer<typeof updateCertificationSchema>;

export const listCertificationsQuerySchema = paginationSchema
  .extend({
    search: z.string().trim().min(1).max(120).optional(),
    status: z.enum(CERTIFICATION_FILTER_STATUSES).optional(),
    lotId: uuidSchema.optional(),
  })
  .strict();

export type ListCertificationsQuery = z.infer<typeof listCertificationsQuerySchema>;

export const certificationIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  certificationId: uuidSchema,
});

export type CertificationIdParam = z.infer<typeof certificationIdParamSchema>;

export const transitionCertificationSchema = z
  .object({
    status: z.enum(CERTIFICATION_STATUSES),
    note: z.string().trim().max(2_000).nullable().optional(),
  })
  .strict();

export type TransitionCertificationInput = z.infer<typeof transitionCertificationSchema>;

export const createStatementSchema = z
  .object({
    reference: referenceSchema,
    periodStart: dateSchema,
    periodEnd: dateSchema,
    retentionRate: percentSchema.default('5'),
    discountAmount: decimalAmountSchema.default('0'),
    certificationIds: z.array(uuidSchema).min(1).max(200),
    notes: optionalText(10_000),
  })
  .strict()
  .refine((value) => value.periodEnd >= value.periodStart, 'Period end must be after period start');

export type CreateStatementInput = z.infer<typeof createStatementSchema>;

export const listStatementsQuerySchema = paginationSchema
  .extend({
    search: z.string().trim().min(1).max(120).optional(),
    status: z.enum(STATEMENT_STATUSES).optional(),
  })
  .strict();

export type ListStatementsQuery = z.infer<typeof listStatementsQuerySchema>;

export const statementIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  statementId: uuidSchema,
});

export type StatementIdParam = z.infer<typeof statementIdParamSchema>;

export const transitionStatementSchema = z
  .object({
    status: z.enum(STATEMENT_STATUSES),
  })
  .strict();

export type TransitionStatementInput = z.infer<typeof transitionStatementSchema>;

export const createInvoiceSchema = z
  .object({
    stakeholderId: uuidSchema,
    statementId: uuidSchema.nullable().optional(),
    reference: referenceSchema,
    title: titleSchema,
    invoiceDate: dateSchema,
    dueDate: optionalDateSchema,
    amount: positiveDecimalSchema,
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/)
      .default('MAD'),
    status: z.enum(INVOICE_STATUSES).default('received'),
    notes: optionalText(10_000),
  })
  .strict();

export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;

export const updateInvoiceSchema = z
  .object({
    stakeholderId: uuidSchema.optional(),
    statementId: uuidSchema.nullable().optional(),
    reference: referenceSchema.optional(),
    title: titleSchema.optional(),
    invoiceDate: dateSchema.optional(),
    dueDate: optionalDateSchema,
    amount: positiveDecimalSchema.optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/)
      .optional(),
    status: z.enum(INVOICE_STATUSES).optional(),
    notes: optionalText(10_000),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateInvoiceInput = z.infer<typeof updateInvoiceSchema>;

export const listInvoicesQuerySchema = paginationSchema
  .extend({
    search: z.string().trim().min(1).max(120).optional(),
    status: z.enum(INVOICE_STATUSES).optional(),
    stakeholderId: uuidSchema.optional(),
  })
  .strict();

export type ListInvoicesQuery = z.infer<typeof listInvoicesQuerySchema>;

export const invoiceIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  invoiceId: uuidSchema,
});

export type InvoiceIdParam = z.infer<typeof invoiceIdParamSchema>;

export const createPaymentSchema = z
  .object({
    invoiceId: uuidSchema,
    reference: referenceSchema,
    paymentDate: dateSchema,
    amount: positiveDecimalSchema,
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/)
      .default('MAD'),
    method: z.enum(PAYMENT_METHODS).default('bank_transfer'),
    status: z.enum(PAYMENT_STATUSES).default('completed'),
    notes: optionalText(10_000),
  })
  .strict();

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;

export const listPaymentsQuerySchema = paginationSchema
  .extend({
    search: z.string().trim().min(1).max(120).optional(),
    status: z.enum(PAYMENT_STATUSES).optional(),
    invoiceId: uuidSchema.optional(),
  })
  .strict();

export type ListPaymentsQuery = z.infer<typeof listPaymentsQuerySchema>;

export const paymentIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  paymentId: uuidSchema,
});

export type PaymentIdParam = z.infer<typeof paymentIdParamSchema>;

export const listRetentionsQuerySchema = paginationSchema
  .extend({
    status: z.enum(RETENTION_STATUSES).optional(),
  })
  .strict();

export type ListRetentionsQuery = z.infer<typeof listRetentionsQuerySchema>;

export const retentionIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  retentionId: uuidSchema,
});

export type RetentionIdParam = z.infer<typeof retentionIdParamSchema>;

export const releaseRetentionSchema = z
  .object({
    note: optionalText(2_000),
  })
  .strict();

export type ReleaseRetentionInput = z.infer<typeof releaseRetentionSchema>;

export const createPenaltySchema = z
  .object({
    contractId: uuidSchema.nullable().optional(),
    stakeholderId: uuidSchema,
    reference: referenceSchema,
    reason: titleSchema,
    amount: positiveDecimalSchema,
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/)
      .default('MAD'),
    appliedDate: dateSchema,
    status: z.enum(PENALTY_STATUSES).default('draft'),
    notes: optionalText(10_000),
  })
  .strict();

export type CreatePenaltyInput = z.infer<typeof createPenaltySchema>;

export const updatePenaltySchema = z
  .object({
    contractId: uuidSchema.nullable().optional(),
    stakeholderId: uuidSchema.optional(),
    reference: referenceSchema.optional(),
    reason: titleSchema.optional(),
    amount: positiveDecimalSchema.optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/)
      .optional(),
    appliedDate: dateSchema.optional(),
    status: z.enum(PENALTY_STATUSES).optional(),
    notes: optionalText(10_000),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdatePenaltyInput = z.infer<typeof updatePenaltySchema>;

export const listPenaltiesQuerySchema = paginationSchema
  .extend({
    search: z.string().trim().min(1).max(120).optional(),
    status: z.enum(PENALTY_STATUSES).optional(),
    stakeholderId: uuidSchema.optional(),
  })
  .strict();

export type ListPenaltiesQuery = z.infer<typeof listPenaltiesQuerySchema>;

export const penaltyIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  penaltyId: uuidSchema,
});

export type PenaltyIdParam = z.infer<typeof penaltyIdParamSchema>;
