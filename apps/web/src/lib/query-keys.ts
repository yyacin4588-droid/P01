export interface ProjectFilters {
  readonly search?: string;
  readonly status?: string;
  readonly page?: number;
}

export interface DocumentFilters {
  readonly search?: string;
  readonly type?: string;
  readonly status?: string;
  readonly missingVersion?: boolean;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface VisitFilters {
  readonly search?: string;
  readonly status?: string;
  readonly page?: number;
}

export interface DailyReportFilters {
  readonly search?: string;
  readonly status?: string;
  readonly from?: string;
  readonly to?: string;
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

export interface LabTestFilters {
  readonly search?: string;
  readonly testType?: string;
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

export interface StakeholderFilters {
  readonly search?: string;
  readonly type?: string;
  readonly active?: boolean;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface ContractFilters {
  readonly search?: string;
  readonly status?: string;
  readonly type?: string;
  readonly stakeholderId?: string;
  readonly page?: number;
}

export interface ScheduleActivityFilters {
  readonly search?: string;
  readonly status?: string;
  readonly lotId?: string;
  readonly buildingId?: string;
  readonly page?: number;
}

export interface QuantityFilters {
  readonly search?: string;
  readonly lotId?: string;
  readonly page?: number;
}

export interface CertificationFilters {
  readonly search?: string;
  readonly status?: string;
  readonly lotId?: string;
  readonly page?: number;
}

export interface StatementFilters {
  readonly search?: string;
  readonly status?: string;
  readonly page?: number;
}

export interface InvoiceFilters {
  readonly search?: string;
  readonly status?: string;
  readonly stakeholderId?: string;
  readonly page?: number;
}

export interface PaymentFilters {
  readonly search?: string;
  readonly status?: string;
  readonly invoiceId?: string;
  readonly page?: number;
}

export interface RetentionFilters {
  readonly status?: string;
  readonly page?: number;
}

export interface PenaltyFilters {
  readonly search?: string;
  readonly status?: string;
  readonly stakeholderId?: string;
  readonly page?: number;
}

export interface MaterialFilters {
  readonly search?: string;
  readonly page?: number;
}

export interface StockItemFilters {
  readonly search?: string;
  readonly belowMinimum?: boolean;
  readonly page?: number;
}

export interface EquipmentFilters {
  readonly search?: string;
  readonly status?: string;
  readonly page?: number;
}

export interface WorkforceFilters {
  readonly search?: string;
  readonly status?: string;
  readonly page?: number;
}

export interface BimModelFilters {
  readonly search?: string;
  readonly status?: string;
  readonly discipline?: string;
  readonly buildingId?: string;
  readonly page?: number;
}

export interface BimElementFilters {
  readonly modelId?: string;
  readonly buildingId?: string;
  readonly storeyExpressId?: number;
  readonly ifcType?: string;
  readonly search?: string;
  readonly linked?: 'true' | 'false';
  readonly page?: number;
}

export interface BimClashFilters {
  readonly status?: string;
  readonly severity?: string;
  readonly modelId?: string;
  readonly page?: number;
}

export interface BimComparisonFilters {
  readonly date?: string;
  readonly tolerance?: number;
  readonly modelId?: string;
}

export interface AcceptanceFilters {
  readonly search?: string;
  readonly status?: string;
  readonly type?: string;
  readonly page?: number;
}

export interface WarrantyFilters {
  readonly search?: string;
  readonly status?: string;
  readonly type?: string;
  readonly page?: number;
}

export interface MaintenanceFilters {
  readonly search?: string;
  readonly status?: string;
  readonly type?: string;
  readonly page?: number;
}

export interface LibraryResourceFilters {
  readonly search?: string;
  readonly category?: string;
  readonly status?: string;
  readonly language?: string;
  readonly page?: number;
}

export interface ApiKeyFilters {
  readonly includeRevoked?: boolean;
  readonly page?: number;
}

export const queryKeys = {
  me: ['me'] as const,
  tenant: (tenantId: string) => ['tenant', tenantId] as const,
  projects: (tenantId: string, filters: ProjectFilters = {}) =>
    ['projects', tenantId, filters.search ?? '', filters.status ?? '', filters.page ?? 1] as const,
  projectDirectory: (tenantId: string) => ['projects', tenantId, 'directory'] as const,
  globalSearch: (tenantId: string, projectId: string, query: string) =>
    ['global-search', tenantId, projectId, query] as const,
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
      filters.missingVersion ? 'missing' : '',
      filters.page ?? 1,
      filters.pageSize ?? 20,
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
  dailyReports: (tenantId: string, projectId: string, filters: DailyReportFilters = {}) =>
    [
      'daily-reports',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.status ?? '',
      filters.from ?? '',
      filters.to ?? '',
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
  snagsDirectory: (tenantId: string, projectId: string) =>
    ['snags', tenantId, projectId, 'directory'] as const,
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
  labTests: (tenantId: string, projectId: string, filters: LabTestFilters = {}) =>
    [
      'lab-tests',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.testType ?? '',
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
  architectureDashboard: (tenantId: string, projectId: string) =>
    ['dashboard', tenantId, projectId, 'architecture'] as const,
  generalDashboard: (tenantId: string) => ['dashboard', tenantId, 'general'] as const,
  fieldDashboard: (tenantId: string, projectId: string) =>
    ['dashboard', tenantId, projectId, 'field'] as const,
  financeDashboard: (tenantId: string, projectId: string) =>
    ['dashboard', tenantId, projectId, 'finance'] as const,
  resourcesDashboard: (tenantId: string, projectId: string) =>
    ['dashboard', tenantId, projectId, 'resources'] as const,
  stakeholders: (tenantId: string, filters: StakeholderFilters = {}) =>
    [
      'stakeholders',
      tenantId,
      filters.search ?? '',
      filters.type ?? '',
      filters.active ?? false,
      filters.page ?? 1,
      filters.pageSize ?? 20,
    ] as const,
  stakeholderDirectory: (tenantId: string) => ['stakeholders', tenantId, 'directory'] as const,
  contracts: (tenantId: string, projectId: string, filters: ContractFilters = {}) =>
    [
      'contracts',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.status ?? '',
      filters.type ?? '',
      filters.stakeholderId ?? '',
      filters.page ?? 1,
    ] as const,
  contractDirectory: (tenantId: string, projectId: string) =>
    ['contracts', tenantId, projectId, 'directory'] as const,
  scheduleActivities: (
    tenantId: string,
    projectId: string,
    filters: ScheduleActivityFilters = {},
  ) =>
    [
      'schedule-activities',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.status ?? '',
      filters.lotId ?? '',
      filters.buildingId ?? '',
      filters.page ?? 1,
    ] as const,
  scheduleActivityDirectory: (tenantId: string, projectId: string) =>
    ['schedule-activities', tenantId, projectId, 'directory'] as const,
  scheduleDependencies: (tenantId: string, projectId: string) =>
    ['schedule-dependencies', tenantId, projectId] as const,
  criticalPath: (tenantId: string, projectId: string) =>
    ['critical-path', tenantId, projectId] as const,
  quantities: (tenantId: string, projectId: string, filters: QuantityFilters = {}) =>
    [
      'quantities',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.lotId ?? '',
      filters.page ?? 1,
    ] as const,
  quantityDirectory: (tenantId: string, projectId: string) =>
    ['quantities', tenantId, projectId, 'directory'] as const,
  certifications: (tenantId: string, projectId: string, filters: CertificationFilters = {}) =>
    [
      'certifications',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.status ?? '',
      filters.lotId ?? '',
      filters.page ?? 1,
    ] as const,
  certificationDirectory: (tenantId: string, projectId: string) =>
    ['certifications', tenantId, projectId, 'directory'] as const,
  statements: (tenantId: string, projectId: string, filters: StatementFilters = {}) =>
    [
      'statements',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.status ?? '',
      filters.page ?? 1,
    ] as const,
  statementDirectory: (tenantId: string, projectId: string) =>
    ['statements', tenantId, projectId, 'directory'] as const,
  invoices: (tenantId: string, projectId: string, filters: InvoiceFilters = {}) =>
    [
      'invoices',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.status ?? '',
      filters.stakeholderId ?? '',
      filters.page ?? 1,
    ] as const,
  invoiceDirectory: (tenantId: string, projectId: string) =>
    ['invoices', tenantId, projectId, 'directory'] as const,
  payments: (tenantId: string, projectId: string, filters: PaymentFilters = {}) =>
    [
      'payments',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.status ?? '',
      filters.invoiceId ?? '',
      filters.page ?? 1,
    ] as const,
  retentions: (tenantId: string, projectId: string, filters: RetentionFilters = {}) =>
    ['retentions', tenantId, projectId, filters.status ?? '', filters.page ?? 1] as const,
  penalties: (tenantId: string, projectId: string, filters: PenaltyFilters = {}) =>
    [
      'penalties',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.status ?? '',
      filters.stakeholderId ?? '',
      filters.page ?? 1,
    ] as const,
  materials: (tenantId: string, projectId: string, filters: MaterialFilters = {}) =>
    ['materials', tenantId, projectId, filters.search ?? '', filters.page ?? 1] as const,
  materialDirectory: (tenantId: string, projectId: string) =>
    ['materials', tenantId, projectId, 'directory'] as const,
  stockItems: (tenantId: string, projectId: string, filters: StockItemFilters = {}) =>
    [
      'stock-items',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.belowMinimum ?? false,
      filters.page ?? 1,
    ] as const,
  equipment: (tenantId: string, projectId: string, filters: EquipmentFilters = {}) =>
    [
      'equipment',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.status ?? '',
      filters.page ?? 1,
    ] as const,
  equipmentDirectory: (tenantId: string, projectId: string) =>
    ['equipment', tenantId, projectId, 'directory'] as const,
  workforce: (tenantId: string, projectId: string, filters: WorkforceFilters = {}) =>
    [
      'workforce',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.status ?? '',
      filters.page ?? 1,
    ] as const,
  bimModels: (tenantId: string, projectId: string, filters: BimModelFilters = {}) =>
    [
      'bim-models',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.status ?? '',
      filters.discipline ?? '',
      filters.buildingId ?? '',
      filters.page ?? 1,
    ] as const,
  bimModelDirectory: (tenantId: string, projectId: string) =>
    ['bim-models', tenantId, projectId, 'directory'] as const,
  bimElements: (tenantId: string, projectId: string, filters: BimElementFilters = {}) =>
    [
      'bim-elements',
      tenantId,
      projectId,
      filters.modelId ?? '',
      filters.buildingId ?? '',
      filters.storeyExpressId ?? '',
      filters.ifcType ?? '',
      filters.search ?? '',
      filters.linked ?? '',
      filters.page ?? 1,
    ] as const,
  bimElementLinks: (tenantId: string, projectId: string, elementId?: string) =>
    ['bim-element-links', tenantId, projectId, elementId ?? ''] as const,
  bimTimeline: (tenantId: string, projectId: string) =>
    ['bim-timeline', tenantId, projectId] as const,
  bimComparison: (tenantId: string, projectId: string, filters: BimComparisonFilters = {}) =>
    [
      'bim-comparison',
      tenantId,
      projectId,
      filters.date ?? '',
      filters.tolerance ?? 5,
      filters.modelId ?? '',
    ] as const,
  bimClashes: (tenantId: string, projectId: string, filters: BimClashFilters = {}) =>
    [
      'bim-clashes',
      tenantId,
      projectId,
      filters.status ?? '',
      filters.severity ?? '',
      filters.modelId ?? '',
      filters.page ?? 1,
    ] as const,
  bimClashDirectory: (tenantId: string, projectId: string) =>
    ['bim-clashes', tenantId, projectId, 'directory'] as const,
  bimPointClouds: (tenantId: string, projectId: string) =>
    ['bim-point-clouds', tenantId, projectId] as const,
  bimProgressRenders: (tenantId: string, projectId: string) =>
    ['bim-progress-renders', tenantId, projectId] as const,
  bimQuantities: (tenantId: string, projectId: string, modelId?: string) =>
    ['bim-quantities', tenantId, projectId, modelId ?? ''] as const,
  bimDashboard: (tenantId: string, projectId: string) =>
    ['bim-dashboard', tenantId, projectId] as const,
  technicalDashboard: (tenantId: string, projectId: string) =>
    ['technical-dashboard', tenantId, projectId] as const,
  aiDashboard: (tenantId: string, projectId: string) =>
    ['ai-dashboard', tenantId, projectId] as const,
  aiConversations: (tenantId: string, projectId: string) =>
    ['ai-conversations', tenantId, projectId] as const,
  aiConversation: (tenantId: string, projectId: string, conversationId: string) =>
    ['ai-conversation', tenantId, projectId, conversationId] as const,
  aiRecommendations: (
    tenantId: string,
    projectId: string,
    filters: { readonly status?: string; readonly type?: string } = {},
  ) =>
    ['ai-recommendations', tenantId, projectId, filters.status ?? '', filters.type ?? ''] as const,
  aiIngestionJobs: (tenantId: string, projectId: string) =>
    ['ai-ingestion-jobs', tenantId, projectId] as const,
  aiMcpTools: (tenantId: string, projectId: string) =>
    ['ai-mcp-tools', tenantId, projectId] as const,
  whatsappConfig: (tenantId: string) => ['whatsapp-config', tenantId] as const,
  whatsappMessages: (tenantId: string, direction?: string) =>
    ['whatsapp-messages', tenantId, direction ?? 'all'] as const,
  acceptances: (tenantId: string, projectId: string, filters: AcceptanceFilters = {}) =>
    [
      'acceptances',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.status ?? '',
      filters.type ?? '',
      filters.page ?? 1,
    ] as const,
  acceptancesDirectory: (tenantId: string, projectId: string) =>
    ['acceptances', tenantId, projectId, 'directory'] as const,
  warranties: (tenantId: string, projectId: string, filters: WarrantyFilters = {}) =>
    [
      'warranties',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.status ?? '',
      filters.type ?? '',
      filters.page ?? 1,
    ] as const,
  maintenance: (tenantId: string, projectId: string, filters: MaintenanceFilters = {}) =>
    [
      'maintenance',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.status ?? '',
      filters.type ?? '',
      filters.page ?? 1,
    ] as const,
  maintenanceDirectory: (tenantId: string, projectId: string) =>
    ['maintenance', tenantId, projectId, 'directory'] as const,
  libraryResources: (tenantId: string, projectId: string, filters: LibraryResourceFilters = {}) =>
    [
      'library-resources',
      tenantId,
      projectId,
      filters.search ?? '',
      filters.category ?? '',
      filters.status ?? '',
      filters.language ?? '',
      filters.page ?? 1,
    ] as const,
  buildingPassport: (tenantId: string, projectId: string) =>
    ['building-passport', tenantId, projectId] as const,
  apiKeys: (tenantId: string, filters: ApiKeyFilters = {}) =>
    ['api-keys', tenantId, filters.includeRevoked ?? false, filters.page ?? 1] as const,
  adminSystem: (tenantId: string) => ['admin-system', tenantId] as const,
  auditEntries: (tenantId: string, page: number) => ['audit-entries', tenantId, page] as const,
};
