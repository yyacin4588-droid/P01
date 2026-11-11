export interface ProjectFilters {
  readonly search?: string;
  readonly status?: string;
  readonly page?: number;
}

export interface DocumentFilters {
  readonly search?: string;
  readonly type?: string;
  readonly status?: string;
  readonly page?: number;
}

export interface VisitFilters {
  readonly search?: string;
  readonly status?: string;
  readonly page?: number;
}

export interface ObservationFilters {
  readonly search?: string;
  readonly status?: string;
  readonly severity?: string;
  readonly visitId?: string;
  readonly page?: number;
}

export interface SnagFilters {
  readonly search?: string;
  readonly status?: string;
  readonly priority?: string;
  readonly overdue?: boolean;
  readonly page?: number;
}

export interface QualityCheckFilters {
  readonly search?: string;
  readonly status?: string;
  readonly result?: string;
  readonly page?: number;
}

export interface MeetingFilters {
  readonly search?: string;
  readonly status?: string;
  readonly type?: string;
  readonly page?: number;
}

export interface DecisionFilters {
  readonly search?: string;
  readonly status?: string;
  readonly meetingId?: string;
  readonly page?: number;
}

export interface TaskFilters {
  readonly search?: string;
  readonly status?: string;
  readonly priority?: string;
  readonly overdue?: boolean;
  readonly decisionId?: string;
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
  documents: (tenantId: string, projectId: string, filters: DocumentFilters = {}) =>
    [
      'documents',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.type ?? '',
      filters.status ?? '',
      filters.page ?? 1,
    ] as const,
  document: (tenantId: string, projectId: string, documentId: string) =>
    ['document', tenantId, projectId, documentId] as const,
  visits: (tenantId: string, projectId: string, filters: VisitFilters = {}) =>
    [
      'visits',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.status ?? '',
      filters.page ?? 1,
    ] as const,
  observations: (tenantId: string, projectId: string, filters: ObservationFilters = {}) =>
    [
      'observations',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.status ?? '',
      filters.severity ?? '',
      filters.visitId ?? '',
      filters.page ?? 1,
    ] as const,
  snags: (tenantId: string, projectId: string, filters: SnagFilters = {}) =>
    [
      'snags',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.status ?? '',
      filters.priority ?? '',
      filters.overdue ?? false,
      filters.page ?? 1,
    ] as const,
  qualityChecks: (tenantId: string, projectId: string, filters: QualityCheckFilters = {}) =>
    [
      'quality-checks',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.status ?? '',
      filters.result ?? '',
      filters.page ?? 1,
    ] as const,
  meetings: (tenantId: string, projectId: string, filters: MeetingFilters = {}) =>
    [
      'meetings',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.status ?? '',
      filters.type ?? '',
      filters.page ?? 1,
    ] as const,
  decisions: (tenantId: string, projectId: string, filters: DecisionFilters = {}) =>
    [
      'decisions',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.status ?? '',
      filters.meetingId ?? '',
      filters.page ?? 1,
    ] as const,
  tasks: (tenantId: string, projectId: string, filters: TaskFilters = {}) =>
    [
      'tasks',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.status ?? '',
      filters.priority ?? '',
      filters.overdue ?? false,
      filters.decisionId ?? '',
      filters.page ?? 1,
    ] as const,
  photos: (tenantId: string, projectId: string, snagId: string) =>
    ['photos', tenantId, projectId, 'snag', snagId] as const,
  qualityDashboard: (tenantId: string, projectId: string) =>
    ['dashboard', tenantId, projectId, 'quality'] as const,
  documentDashboard: (tenantId: string, projectId: string) =>
    ['dashboard', tenantId, projectId, 'documents'] as const,
};
