export interface PermissionDefinition {
  readonly key: string;
  readonly domain: string;
  readonly description: string;
}

export const PERMISSIONS = [
  { key: 'tenant:read', domain: 'tenant', description: 'View tenant profile and settings' },
  { key: 'tenant:update', domain: 'tenant', description: 'Update tenant profile and settings' },
  { key: 'member:read', domain: 'member', description: 'View tenant members' },
  { key: 'member:invite', domain: 'member', description: 'Invite new tenant members' },
  { key: 'member:manage', domain: 'member', description: 'Update and remove tenant members' },
  { key: 'role:read', domain: 'role', description: 'View roles and their permissions' },
  { key: 'role:manage', domain: 'role', description: 'Create, update and delete roles' },
  { key: 'department:read', domain: 'department', description: 'View organisational departments' },
  {
    key: 'department:manage',
    domain: 'department',
    description: 'Update organisational departments',
  },
  { key: 'audit:read', domain: 'audit', description: 'Read the audit trail' },
  { key: 'project:read', domain: 'project', description: 'View projects' },
  { key: 'project:create', domain: 'project', description: 'Create projects' },
  { key: 'project:update', domain: 'project', description: 'Update projects' },
  { key: 'project:delete', domain: 'project', description: 'Archive or delete projects' },
  {
    key: 'project:read_all',
    domain: 'project',
    description: 'View every tenant project regardless of project membership',
  },
  {
    key: 'project:manage_members',
    domain: 'project',
    description: 'Assign tenant members to projects',
  },
  { key: 'document:read', domain: 'document', description: 'View documents and plans' },
  { key: 'document:upload', domain: 'document', description: 'Upload document versions' },
  { key: 'document:visa', domain: 'document', description: 'Approve or reject document versions' },
  { key: 'site_visit:read', domain: 'site_visit', description: 'View site visits' },
  { key: 'site_visit:create', domain: 'site_visit', description: 'Create site visits' },
  { key: 'site_visit:update', domain: 'site_visit', description: 'Update site visits' },
  { key: 'observation:read', domain: 'observation', description: 'View site observations' },
  { key: 'observation:create', domain: 'observation', description: 'Create site observations' },
  { key: 'observation:update', domain: 'observation', description: 'Update site observations' },
  { key: 'snag:read', domain: 'snag', description: 'View reserves and snags' },
  { key: 'snag:create', domain: 'snag', description: 'Create reserves and snags' },
  { key: 'snag:update', domain: 'snag', description: 'Update reserves and snags' },
  { key: 'snag:close', domain: 'snag', description: 'Verify and close reserves' },
  { key: 'photo:upload', domain: 'photo', description: 'Upload site photographs' },
  { key: 'quality_check:read', domain: 'quality_check', description: 'View quality checks' },
  { key: 'quality_check:create', domain: 'quality_check', description: 'Create quality checks' },
  { key: 'quality_check:update', domain: 'quality_check', description: 'Update quality checks' },
  { key: 'lab_test:read', domain: 'lab_test', description: 'View laboratory tests' },
  { key: 'lab_test:create', domain: 'lab_test', description: 'Record laboratory tests' },
  { key: 'meeting:read', domain: 'meeting', description: 'View meetings and minutes' },
  {
    key: 'meeting:manage',
    domain: 'meeting',
    description: 'Schedule meetings and publish minutes',
  },
  { key: 'task:read', domain: 'task', description: 'View tasks' },
  { key: 'task:manage', domain: 'task', description: 'Create and update tasks' },
  { key: 'schedule:read', domain: 'schedule', description: 'View the project schedule' },
  { key: 'schedule:manage', domain: 'schedule', description: 'Update the project schedule' },
  { key: 'quantity:read', domain: 'quantity', description: 'View bills of quantities' },
  { key: 'quantity:manage', domain: 'quantity', description: 'Update bills of quantities' },
  { key: 'finance:read', domain: 'finance', description: 'View financial data' },
  {
    key: 'finance:manage',
    domain: 'finance',
    description: 'Manage certifications, statements and payments',
  },
  { key: 'resource:read', domain: 'resource', description: 'View resources and stock' },
  { key: 'resource:manage', domain: 'resource', description: 'Manage resources and stock' },
  { key: 'bim:read', domain: 'bim', description: 'View BIM models' },
  { key: 'bim:manage', domain: 'bim', description: 'Import and manage BIM models' },
  { key: 'ai:use', domain: 'ai', description: 'Use the AI assistant' },
  { key: 'report:read', domain: 'report', description: 'View generated reports' },
  { key: 'report:generate', domain: 'report', description: 'Generate reports and minutes' },
  { key: 'reception:read', domain: 'reception', description: 'View acceptance processes' },
  { key: 'reception:manage', domain: 'reception', description: 'Manage acceptance and handover' },
  { key: 'maintenance:read', domain: 'maintenance', description: 'View maintenance operations' },
  {
    key: 'maintenance:manage',
    domain: 'maintenance',
    description: 'Manage maintenance operations',
  },
  { key: 'library:read', domain: 'library', description: 'View the technical library' },
  { key: 'library:manage', domain: 'library', description: 'Manage the technical library' },
  { key: 'admin:manage', domain: 'admin', description: 'Manage platform administration' },
] as const satisfies readonly PermissionDefinition[];

export type PermissionKey = (typeof PERMISSIONS)[number]['key'];

export const ALL_PERMISSION_KEYS: readonly PermissionKey[] = PERMISSIONS.map(
  (permission) => permission.key,
);
