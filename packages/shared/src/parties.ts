export const STAKEHOLDER_TYPES = [
  'client',
  'bet',
  'contractor',
  'subcontractor',
  'supplier',
  'laboratory',
  'control_body',
  'partner',
] as const;
export type StakeholderType = (typeof STAKEHOLDER_TYPES)[number];

export const CONTRACT_TYPES = ['works', 'services', 'supply', 'consultancy'] as const;
export type ContractType = (typeof CONTRACT_TYPES)[number];

export const CONTRACT_STATUSES = [
  'draft',
  'active',
  'suspended',
  'completed',
  'terminated',
] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];
