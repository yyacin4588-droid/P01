export const PROJECT_STATUSES = [
  'design',
  'execution',
  'suspended',
  'completed',
  'closed',
] as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_ROLES = ['manager', 'engineer', 'supervisor', 'viewer'] as const;

export type ProjectRole = (typeof PROJECT_ROLES)[number];

export const PROJECT_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;

export const PROJECT_CODE_MAX_LENGTH = 40;
