export const CERTIFICATION_STATUSES = [
  'draft',
  'submitted',
  'verified',
  'rejected',
  'certified',
] as const;
export type CertificationStatus = (typeof CERTIFICATION_STATUSES)[number];
export const CERTIFICATION_FILTER_STATUSES = [...CERTIFICATION_STATUSES, 'pending'] as const;
export type CertificationFilterStatus = (typeof CERTIFICATION_FILTER_STATUSES)[number];

export const STATEMENT_STATUSES = ['draft', 'submitted', 'approved', 'paid', 'rejected'] as const;
export type StatementStatus = (typeof STATEMENT_STATUSES)[number];

export const INVOICE_STATUSES = [
  'draft',
  'received',
  'approved',
  'paid',
  'disputed',
  'cancelled',
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const PAYMENT_METHODS = ['bank_transfer', 'cheque', 'cash', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = ['pending', 'completed', 'failed'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const RETENTION_STATUSES = ['held', 'released'] as const;
export type RetentionStatus = (typeof RETENTION_STATUSES)[number];

export const PENALTY_STATUSES = ['draft', 'applied', 'waived'] as const;
export type PenaltyStatus = (typeof PENALTY_STATUSES)[number];
