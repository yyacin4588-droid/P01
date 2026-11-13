export const ACCEPTANCE_TYPES = ['partial', 'provisional', 'final'] as const;
export type AcceptanceType = (typeof ACCEPTANCE_TYPES)[number];

export const ACCEPTANCE_STATUSES = [
  'planned',
  'in_progress',
  'passed',
  'with_reservations',
  'rejected',
] as const;
export type AcceptanceStatus = (typeof ACCEPTANCE_STATUSES)[number];

export const WARRANTY_TYPES = [
  'perfect_completion',
  'good_operation',
  'decennial',
  'maintenance',
] as const;
export type WarrantyType = (typeof WARRANTY_TYPES)[number];

export const WARRANTY_STATUSES = ['active', 'expired', 'claimed'] as const;
export type WarrantyStatus = (typeof WARRANTY_STATUSES)[number];

export const MAINTENANCE_TYPES = ['preventive', 'corrective'] as const;
export type MaintenanceType = (typeof MAINTENANCE_TYPES)[number];

export const MAINTENANCE_STATUSES = ['planned', 'in_progress', 'completed', 'cancelled'] as const;
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];

export const LIBRARY_CATEGORIES = [
  'standard',
  'dtr',
  'regulation',
  'guide',
  'material',
  'detail',
  'control_sheet',
  'pv_template',
  'report_template',
  'technical_solution',
  'feedback',
] as const;
export type LibraryCategory = (typeof LIBRARY_CATEGORIES)[number];

export const LIBRARY_STATUSES = ['draft', 'published', 'archived'] as const;
export type LibraryStatus = (typeof LIBRARY_STATUSES)[number];
