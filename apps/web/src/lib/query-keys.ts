export interface ProjectFilters {
  readonly search?: string;
  readonly status?: string;
  readonly page?: number;
}

export const queryKeys = {
  me: ['me'] as const,
  tenant: (tenantId: string) => ['tenant', tenantId] as const,
  projects: (tenantId: string, filters: ProjectFilters = {}) =>
    ['projects', tenantId, filters.search ?? '', filters.status ?? '', filters.page ?? 1] as const,
  projectDirectory: (tenantId: string) => ['projects', tenantId, 'directory'] as const,
  project: (tenantId: string, projectId: string) => ['project', tenantId, projectId] as const,
  structure: (tenantId: string, projectId: string) => ['structure', tenantId, projectId] as const,
  projectMembers: (tenantId: string, projectId: string) =>
    ['project-members', tenantId, projectId] as const,
  tenantMembers: (tenantId: string) => ['tenant-members', tenantId] as const,
  notifications: (tenantId: string) => ['notifications', tenantId] as const,
  sessions: ['sessions'] as const,
};
