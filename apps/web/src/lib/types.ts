import type {
  AcceptanceStatus,
  AcceptanceType,
  AiCitationSourceType,
  AiIngestionStatus,
  AiMessageRole,
  AiRecommendationSeverity,
  AiRecommendationStatus,
  AiRecommendationType,
  BimClashSeverity,
  BimClashStatus,
  BimDiscipline,
  BimModelStatus,
  CertificationStatus,
  ContractStatus,
  ContractType,
  CorrespondenceDirection,
  DailyReportStatus,
  DecisionStatus,
  DependencyType,
  DocumentConfidentiality,
  DocumentStatus,
  DocumentType,
  EquipmentOwnership,
  EquipmentStatus,
  FileScanStatus,
  InvoiceStatus,
  LabTestResult,
  LabTestType,
  LibraryCategory,
  LibraryStatus,
  MaintenanceStatus,
  MaintenanceType,
  MaterialUnit,
  MeetingStatus,
  MeetingType,
  NotificationSeverity,
  ObservationSeverity,
  ObservationStatus,
  PaymentMethod,
  PaymentStatus,
  PenaltyStatus,
  QualityCheckResult,
  QualityCheckStatus,
  RetentionStatus,
  ScheduleActivityStatus,
  SnagPriority,
  SnagStatus,
  StakeholderType,
  StatementStatus,
  StockMovementType,
  TaskPriority,
  TaskSource,
  TaskStatus,
  VisaDecision,
  VisitStatus,
  WarrantyStatus,
  WarrantyType,
  WhatsAppMessageStatus,
  WorkforceStatus,
} from '@p01/shared';

export interface Membership {
  readonly id: string;
  readonly tenantId: string;
  readonly tenantName: string;
  readonly tenantSlug: string;
  readonly status: string;
  readonly jobTitle: string | null;
  readonly roles: readonly string[];
  readonly permissions: readonly string[];
}

export interface CurrentUser {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly image: string | null;
  readonly locale: string | null;
  readonly emailVerified: boolean;
  readonly twoFactorEnabled: boolean;
}

export interface MeResponse {
  readonly user: CurrentUser;
  readonly memberships: readonly Membership[];
}

export interface Tenant {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly legalName: string | null;
  readonly registrationNumber: string | null;
  readonly taxId: string | null;
  readonly currency: string;
  readonly defaultLocale: string;
  readonly timezone: string;
  readonly status: string;
  readonly settings: Record<string, unknown>;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface TenantResponse {
  readonly tenant: Tenant;
}

export interface Project {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly description: string | null;
  readonly clientName: string | null;
  readonly clientContact: string | null;
  readonly status: string;
  readonly plannedStartDate: string | null;
  readonly plannedEndDate: string | null;
  readonly budget: string | null;
  readonly currency: string;
  readonly siteAddress: string | null;
  readonly siteLatitude: string | null;
  readonly siteLongitude: string | null;
  readonly siteBoundary: Record<string, unknown> | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ProjectResponse {
  readonly project: Project;
}

export interface ProjectPage {
  readonly items: readonly Project[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
}

export interface Building {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly description: string | null;
  readonly floorCount: number;
  readonly sortOrder: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Floor {
  readonly id: string;
  readonly buildingId: string;
  readonly code: string;
  readonly name: string;
  readonly level: number;
  readonly elevation: string | null;
  readonly area: string | null;
  readonly sortOrder: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Zone {
  readonly id: string;
  readonly floorId: string;
  readonly code: string;
  readonly name: string;
  readonly usage: string | null;
  readonly area: string | null;
  readonly sortOrder: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Room {
  readonly id: string;
  readonly floorId: string;
  readonly zoneId: string | null;
  readonly code: string;
  readonly name: string;
  readonly usage: string | null;
  readonly area: string | null;
  readonly sortOrder: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Lot {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly category: string | null;
  readonly description: string | null;
  readonly budget: string | null;
  readonly currency: string | null;
  readonly sortOrder: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface FloorWithStructure extends Floor {
  readonly zones: readonly Zone[];
  readonly rooms: readonly Room[];
}

export interface BuildingWithStructure extends Building {
  readonly floors: readonly FloorWithStructure[];
}

export interface ProjectStructure {
  readonly project: Project;
  readonly buildings: readonly BuildingWithStructure[];
  readonly lots: readonly Lot[];
}

export interface ProjectStructureResponse {
  readonly structure: ProjectStructure;
}

export interface ProjectMember {
  readonly id: string;
  readonly membershipId: string;
  readonly userId: string;
  readonly name: string;
  readonly email: string;
  readonly projectRole: string;
  readonly createdAt: string;
}

export interface ProjectMembersResponse {
  readonly items: readonly ProjectMember[];
}

export interface TenantMember {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly email: string;
  readonly image: string | null;
  readonly status: string;
  readonly jobTitle: string | null;
  readonly department: { id: string; code: string; name: string } | null;
  readonly roles: readonly string[];
  readonly joinedAt: string | null;
  readonly createdAt: string;
}

export interface TenantMembersResponse {
  readonly items: readonly TenantMember[];
}

export interface NotificationRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string | null;
  readonly type: string;
  readonly title: string | null;
  readonly body: string | null;
  readonly data: Record<string, unknown>;
  readonly severity: NotificationSeverity;
  readonly readAt: string | null;
  readonly createdAt: string;
}

export interface NotificationPage {
  readonly items: readonly NotificationRecord[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly unreadCount: number;
}

export interface TenantCreateResponse {
  readonly tenant: Tenant;
}

export interface ArchivedResponse {
  readonly archived: true;
}

export interface RemovedResponse {
  readonly removed: true;
}

export interface PagedResponse<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
}

export interface FileRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly storageKey: string;
  readonly originalName: string;
  readonly contentType: string;
  readonly sizeBytes: number;
  readonly checksumSha256: string | null;
  readonly scanStatus: FileScanStatus;
  readonly scanMessage: string | null;
  readonly scannedAt: string | null;
  readonly uploadedBy: string | null;
  readonly createdAt: string;
}

export interface InitializedUpload {
  readonly file: FileRecord;
  readonly upload: {
    readonly url: string;
    readonly method: 'PUT';
    readonly headers: Record<string, string>;
    readonly expiresAt: string;
  };
}

export interface DownloadUrl {
  readonly url: string;
  readonly method: 'GET';
  readonly expiresAt: string;
}

export interface DocumentRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly code: string;
  readonly title: string;
  readonly description: string | null;
  readonly type: DocumentType;
  readonly status: DocumentStatus;
  readonly confidentiality: DocumentConfidentiality;
  readonly discipline: string | null;
  readonly category: string | null;
  readonly planType: string | null;
  readonly direction: CorrespondenceDirection | null;
  readonly counterparty: string | null;
  readonly reference: string | null;
  readonly correspondenceDate: string | null;
  readonly buildingId: string | null;
  readonly lotId: string | null;
  readonly issuedAt: string | null;
  readonly currentVersionId: string | null;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface DocumentVersionRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly documentId: string;
  readonly fileId: string;
  readonly revision: string;
  readonly notes: string | null;
  readonly isCurrent: boolean;
  readonly createdBy: string | null;
  readonly createdAt: string;
}

export interface DocumentVisaRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly documentId: string;
  readonly documentVersionId: string;
  readonly decision: VisaDecision;
  readonly comment: string | null;
  readonly fileChecksumSha256: string | null;
  readonly decidedBy: string | null;
  readonly decidedAt: string;
  readonly createdAt: string;
}

export interface DocumentDetail extends DocumentRecord {
  readonly versions: readonly DocumentVersionRecord[];
  readonly visas: readonly DocumentVisaRecord[];
}

export type DocumentPage = PagedResponse<DocumentRecord>;

export interface SiteVisitRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly reference: string;
  readonly title: string;
  readonly purpose: string | null;
  readonly visitDate: string;
  readonly weather: string | null;
  readonly attendees: readonly Record<string, unknown>[];
  readonly notes: string | null;
  readonly status: VisitStatus;
  readonly reportDocumentId: string | null;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface DailyReportRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly reportDate: string;
  readonly weather: string | null;
  readonly temperatureCelsius: string | null;
  readonly workforceCount: number;
  readonly equipmentCount: number;
  readonly worksExecuted: string | null;
  readonly incidents: string | null;
  readonly deliveries: string | null;
  readonly notes: string | null;
  readonly status: DailyReportStatus;
  readonly preparedBy: string | null;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ObservationRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly visitId: string | null;
  readonly reference: string;
  readonly title: string;
  readonly description: string | null;
  readonly severity: ObservationSeverity;
  readonly status: ObservationStatus;
  readonly buildingId: string | null;
  readonly floorId: string | null;
  readonly zoneId: string | null;
  readonly roomId: string | null;
  readonly lotId: string | null;
  readonly assignedTo: string | null;
  readonly dueDate: string | null;
  readonly resolvedAt: string | null;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface SnagRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly observationId: string | null;
  readonly reference: string;
  readonly title: string;
  readonly description: string | null;
  readonly priority: SnagPriority;
  readonly status: SnagStatus;
  readonly stakeholderId: string | null;
  readonly buildingId: string | null;
  readonly floorId: string | null;
  readonly zoneId: string | null;
  readonly roomId: string | null;
  readonly lotId: string | null;
  readonly assignedTo: string | null;
  readonly dueDate: string | null;
  readonly raisedAt: string | null;
  readonly raisedBy: string | null;
  readonly verifiedAt: string | null;
  readonly verifiedBy: string | null;
  readonly closedAt: string | null;
  readonly closedBy: string | null;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface QualityCheckRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly reference: string;
  readonly title: string;
  readonly checklist: readonly Record<string, unknown>[];
  readonly result: QualityCheckResult;
  readonly status: QualityCheckStatus;
  readonly checkedAt: string | null;
  readonly inspectorId: string | null;
  readonly closedAt: string | null;
  readonly closedBy: string | null;
  readonly buildingId: string | null;
  readonly floorId: string | null;
  readonly zoneId: string | null;
  readonly roomId: string | null;
  readonly lotId: string | null;
  readonly notes: string | null;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface LabTestRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly reference: string;
  readonly title: string;
  readonly testType: LabTestType;
  readonly sampleReference: string | null;
  readonly sampledAt: string | null;
  readonly testedAt: string | null;
  readonly laboratoryId: string | null;
  readonly result: LabTestResult;
  readonly measurements: readonly Record<string, unknown>[];
  readonly certificateDocumentId: string | null;
  readonly notes: string | null;
  readonly buildingId: string | null;
  readonly floorId: string | null;
  readonly zoneId: string | null;
  readonly roomId: string | null;
  readonly lotId: string | null;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface PhotoRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly fileId: string;
  readonly visitId: string | null;
  readonly observationId: string | null;
  readonly snagId: string | null;
  readonly qualityCheckId: string | null;
  readonly role: 'evidence' | 'proof';
  readonly caption: string | null;
  readonly takenAt: string | null;
  readonly gpsLatitude: string | null;
  readonly gpsLongitude: string | null;
  readonly createdBy: string | null;
  readonly createdAt: string;
}

export interface MeetingRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly reference: string;
  readonly title: string;
  readonly type: MeetingType;
  readonly status: MeetingStatus;
  readonly scheduledAt: string;
  readonly location: string | null;
  readonly agenda: string | null;
  readonly attendees: readonly Record<string, unknown>[];
  readonly notes: string | null;
  readonly minutesDocumentId: string | null;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface DecisionRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly meetingId: string | null;
  readonly reference: string;
  readonly title: string;
  readonly description: string | null;
  readonly status: DecisionStatus;
  readonly ownerId: string | null;
  readonly dueDate: string | null;
  readonly decidedAt: string;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface TaskRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly reference: string;
  readonly title: string;
  readonly description: string | null;
  readonly status: TaskStatus;
  readonly priority: TaskPriority;
  readonly assigneeId: string | null;
  readonly dueDate: string | null;
  readonly completedAt: string | null;
  readonly source: TaskSource;
  readonly sourceId: string | null;
  readonly meetingId: string | null;
  readonly decisionId: string | null;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface DecisionDetail extends DecisionRecord {
  readonly tasks: readonly TaskRecord[];
}

export interface GroupCount {
  readonly id: string;
  readonly name: string;
  readonly count: number;
}

export interface QualityDashboard {
  readonly checksTotal: number;
  readonly checksCompleted: number;
  readonly checksPending: number;
  readonly checksFailed: number;
  readonly checksPassed: number;
  readonly nonConformitiesOpen: number;
  readonly nonConformitiesClosed: number;
  readonly snagsTotal: number;
  readonly snagsOpen: number;
  readonly snagsRaised: number;
  readonly snagsVerified: number;
  readonly snagsClosed: number;
  readonly snagsOverdue: number;
  readonly snagClosureRate: number;
  readonly snagsByLot: readonly GroupCount[];
  readonly snagsByBuilding: readonly GroupCount[];
  readonly snagsByCompany: readonly GroupCount[];
  readonly qualityIndex: number;
  readonly generatedAt: string;
}

export interface DocumentDashboard {
  readonly documentsTotal: number;
  readonly plansTotal: number;
  readonly plansApproved: number;
  readonly plansObsolete: number;
  readonly documentsInReview: number;
  readonly documentsMissingVersion: number;
  readonly reportsProduced: number;
  readonly minutesRecorded: number;
  readonly correspondenceIncoming: number;
  readonly correspondenceOutgoing: number;
  readonly byType: readonly GroupCount[];
  readonly byStatus: readonly GroupCount[];
  readonly generatedAt: string;
}

export interface ArchitectureDashboard {
  readonly projectsInDesign: number;
  readonly plansTotal: number;
  readonly plansInProduction: number;
  readonly plansSubmittedForReview: number;
  readonly plansApproved: number;
  readonly plansRejected: number;
  readonly plansAwaitingRevision: number;
  readonly revisionsCount: number;
  readonly designedArea: number;
  readonly designProgress: number;
  readonly coordinationAlerts: number;
  readonly generatedAt: string;
}

export interface StakeholderRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly code: string;
  readonly name: string;
  readonly type: StakeholderType;
  readonly legalId: string | null;
  readonly contactName: string | null;
  readonly email: string | null;
  readonly phone: string | null;
  readonly address: string | null;
  readonly notes: string | null;
  readonly isActive: boolean;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ContractRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly stakeholderId: string;
  readonly reference: string;
  readonly title: string;
  readonly type: ContractType;
  readonly amount: string;
  readonly currency: string;
  readonly startDate: string;
  readonly endDate: string | null;
  readonly signedAt: string | null;
  readonly status: ContractStatus;
  readonly notes: string | null;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ScheduleActivityRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly parentId: string | null;
  readonly lotId: string | null;
  readonly buildingId: string | null;
  readonly floorId: string | null;
  readonly roomId: string | null;
  readonly code: string;
  readonly name: string;
  readonly description: string | null;
  readonly startDate: string;
  readonly endDate: string;
  readonly progress: string;
  readonly status: ScheduleActivityStatus;
  readonly isMilestone: boolean;
  readonly sortOrder: number;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ScheduleDependencyRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly predecessorId: string;
  readonly successorId: string;
  readonly type: DependencyType;
  readonly lagDays: number;
  readonly createdAt: string;
}

export interface CriticalPathActivity extends ScheduleActivityRecord {
  readonly durationDays: number;
  readonly earlyStart: number;
  readonly earlyFinish: number;
  readonly lateStart: number;
  readonly lateFinish: number;
  readonly totalFloat: number;
  readonly isCritical: boolean;
}

export interface CriticalPathResult {
  readonly activities: readonly CriticalPathActivity[];
  readonly dependencies: readonly ScheduleDependencyRecord[];
  readonly projectDurationDays: number;
  readonly criticalPath: readonly string[];
  readonly generatedAt: string;
}

export interface QuantityRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly lotId: string | null;
  readonly code: string;
  readonly description: string;
  readonly unit: MaterialUnit;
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

export interface MaterialRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly code: string;
  readonly name: string;
  readonly unit: MaterialUnit;
  readonly specification: string | null;
  readonly unitCost: string;
  readonly currency: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface StockItemRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly materialId: string;
  readonly materialCode: string;
  readonly materialName: string;
  readonly materialUnit: MaterialUnit;
  readonly location: string | null;
  readonly quantity: string;
  readonly minQuantity: string;
  readonly belowMinimum: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface StockMovementRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly stockItemId: string;
  readonly type: StockMovementType;
  readonly quantity: string;
  readonly reference: string | null;
  readonly occurredAt: string;
  readonly notes: string | null;
  readonly createdAt: string;
}

export interface EquipmentRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly code: string;
  readonly name: string;
  readonly category: string | null;
  readonly status: EquipmentStatus;
  readonly ownership: EquipmentOwnership;
  readonly location: string | null;
  readonly dailyCost: string;
  readonly currency: string;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface WorkforceRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly stakeholderId: string | null;
  readonly name: string;
  readonly role: string | null;
  readonly headcount: number;
  readonly startDate: string;
  readonly endDate: string | null;
  readonly status: WorkforceStatus;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ProgressGroupCount {
  readonly id: string;
  readonly name: string;
  readonly progress: number;
  readonly activities: number;
}

export interface FieldDashboard {
  readonly physicalProgress: number;
  readonly activitiesTotal: number;
  readonly activitiesInProgress: number;
  readonly activitiesStopped: number;
  readonly activitiesNotStarted: number;
  readonly activitiesCompleted: number;
  readonly progressByBuilding: readonly ProgressGroupCount[];
  readonly progressByFloor: readonly ProgressGroupCount[];
  readonly progressByRoom: readonly ProgressGroupCount[];
  readonly progressByLot: readonly ProgressGroupCount[];
  readonly zonesRequiringInspection: number;
  readonly generatedAt: string;
}

export interface FinanceDashboard {
  readonly budget: string;
  readonly committedAmount: string;
  readonly executedAmount: string;
  readonly paidAmount: string;
  readonly variance: string;
  readonly forecastExpenses: string;
  readonly financialPosition: string;
  readonly statementsSubmitted: number;
  readonly certificationsVerified: number;
  readonly certificationsPending: number;
  readonly certificationsRejected: number;
  readonly currency: string;
  readonly generatedAt: string;
}

export interface ResourcesDashboard {
  readonly workforcePresent: number;
  readonly workforceExpected: number;
  readonly companiesMobilized: number;
  readonly equipmentTotal: number;
  readonly equipmentAvailable: number;
  readonly equipmentReadiness: number;
  readonly deliveriesIncoming: number;
  readonly deliveriesExpected: number;
  readonly materialsMissing: number;
  readonly teamProductivity: number;
  readonly futureResourceNeeds: number;
  readonly generatedAt: string;
}

export interface CurrencyFinancialPosition {
  readonly currency: string;
  readonly budget: string;
  readonly executed: string;
  readonly position: string;
}

export interface GeneralDashboard {
  readonly projectsTotal: number;
  readonly activeProjects: number;
  readonly suspendedProjects: number;
  readonly completedProjects: number;
  readonly averageProgress: number;
  readonly lateProjects: number;
  readonly stakeholdersCount: number;
  readonly openSnags: number;
  readonly snagClosureRate: number;
  readonly financialByCurrency: readonly CurrencyFinancialPosition[];
  readonly performanceIndex: number;
  readonly generatedAt: string;
}

export interface BimBounds {
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
}

export interface BimModelRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly buildingId: string | null;
  readonly fileId: string;
  readonly name: string;
  readonly discipline: BimDiscipline;
  readonly schema: string | null;
  readonly status: BimModelStatus;
  readonly projectName: string | null;
  readonly elementCount: number;
  readonly storeyCount: number;
  readonly bounds: BimBounds | null;
  readonly processingError: string | null;
  readonly processedAt: string | null;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface BimElementRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly modelId: string;
  readonly buildingId: string | null;
  readonly expressId: number;
  readonly globalId: string | null;
  readonly ifcType: string;
  readonly name: string | null;
  readonly storeyExpressId: number | null;
  readonly storeyName: string | null;
  readonly quantities: Record<string, number>;
  readonly properties: Record<string, string | number | boolean | null>;
  readonly bounds: BimBounds | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface BimElementLinkRecord {
  readonly id: string;
  readonly elementId: string;
  readonly activityId: string;
  readonly activityCode: string;
  readonly activityName: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly progress: string;
  readonly status: ScheduleActivityStatus;
  readonly createdAt: string;
}

export interface BimClashRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly modelAId: string;
  readonly modelBId: string;
  readonly elementAId: string;
  readonly elementBId: string;
  readonly elementAType: string | null;
  readonly elementAName: string | null;
  readonly elementBType: string | null;
  readonly elementBName: string | null;
  readonly overlapVolume: string;
  readonly severity: BimClashSeverity;
  readonly status: BimClashStatus;
  readonly snagId: string | null;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface BimPointCloudRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly fileId: string;
  readonly name: string;
  readonly format: string;
  readonly pointCount: number;
  readonly bounds: BimBounds | null;
  readonly status: 'uploaded' | 'ready' | 'failed';
  readonly errorMessage: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface BimProgressRenderRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly name: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly frameCount: number;
  readonly fileId: string | null;
  readonly status: 'processing' | 'ready' | 'failed';
  readonly errorMessage: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface FourDElementActivity {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly progress: string;
  readonly status: ScheduleActivityStatus;
}

export interface FourDElement {
  readonly id: string;
  readonly modelId: string;
  readonly expressId: number;
  readonly globalId: string | null;
  readonly ifcType: string;
  readonly name: string | null;
  readonly storeyName: string | null;
  readonly buildingId: string | null;
  readonly bounds: BimBounds | null;
  readonly activities: readonly FourDElementActivity[];
  readonly startDate: string | null;
  readonly endDate: string | null;
  readonly progress: number;
  readonly status: ScheduleActivityStatus | 'unlinked';
  readonly color: string;
}

export interface FourDTimeline {
  readonly generatedAt: string;
  readonly elements: readonly FourDElement[];
}

export type PlannedActualVerdict = 'ahead' | 'on_track' | 'behind' | 'unlinked';
export type PlannedActualStatus =
  'not_started' | 'in_progress' | 'completed' | 'delayed' | 'cancelled' | 'unlinked';
export type BimComparisonMode = 'planned' | 'actual' | 'variance';

export interface PlannedActualActivityResult {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly progress: number;
  readonly status: ScheduleActivityStatus;
  readonly plannedProgress: number;
  readonly actualProgress: number;
  readonly variance: number;
  readonly verdict: Exclude<PlannedActualVerdict, 'unlinked'>;
  readonly late: boolean;
}

export interface PlannedActualElementResult {
  readonly id: string;
  readonly modelId: string;
  readonly expressId: number;
  readonly globalId: string | null;
  readonly ifcType: string;
  readonly name: string | null;
  readonly storeyName: string | null;
  readonly buildingId: string | null;
  readonly activities: readonly PlannedActualActivityResult[];
  readonly plannedStartDate: string | null;
  readonly plannedEndDate: string | null;
  readonly durationDays: number;
  readonly plannedProgress: number;
  readonly actualProgress: number;
  readonly variance: number;
  readonly verdict: PlannedActualVerdict;
  readonly late: boolean;
  readonly status: PlannedActualStatus;
}

export interface PlannedActualSummary {
  readonly total: number;
  readonly linked: number;
  readonly unlinked: number;
  readonly ahead: number;
  readonly onTrack: number;
  readonly behind: number;
  readonly late: number;
  readonly plannedProgress: number;
  readonly actualProgress: number;
  readonly variance: number;
}

export interface PlannedActualComparison {
  readonly generatedAt: string;
  readonly date: string;
  readonly tolerance: number;
  readonly modelId: string | null;
  readonly summary: PlannedActualSummary;
  readonly elements: readonly PlannedActualElementResult[];
}

export interface BimQuantitiesSummary {
  readonly modelCount: number;
  readonly elementCount: number;
  readonly linkedElementCount: number;
  readonly byType: readonly {
    readonly ifcType: string;
    readonly elementCount: number;
    readonly quantities: Readonly<Record<string, number>>;
  }[];
  readonly byStorey: readonly {
    readonly storeyName: string;
    readonly elementCount: number;
  }[];
  readonly totals: Readonly<Record<string, number>>;
}

export interface TechnicalProgressBucket {
  readonly key: 'civil' | 'electrical' | 'hvac' | 'plumbing' | 'vrd' | 'equipment' | 'other';
  readonly label: string;
  readonly progress: number;
  readonly activities: number;
  readonly lots: number;
}

export interface TechnicalDashboard {
  readonly civilProgress: number;
  readonly electricalProgress: number;
  readonly hvacProgress: number;
  readonly plumbingProgress: number;
  readonly vrdProgress: number;
  readonly equipmentProgress: number;
  readonly technicalClashes: number;
  readonly criticalClashes: number;
  readonly missingTechnicalDocuments: number;
  readonly visasPending: number;
  readonly coordinationAlerts: number;
  readonly delayedTechnicalActivities: number;
  readonly progressByBucket: readonly TechnicalProgressBucket[];
  readonly progressByLot: readonly ProgressGroupCount[];
  readonly generatedAt: string;
}

export interface BimDashboard {
  readonly modelsTotal: number;
  readonly modelsReady: number;
  readonly modelsProcessing: number;
  readonly modelsFailed: number;
  readonly elementsTotal: number;
  readonly elementsLinked: number;
  readonly linkRate: number;
  readonly fourDProgress: number;
  readonly elementsNotExecuted: number;
  readonly upcomingElements: number;
  readonly pointCloudsTotal: number;
  readonly pointCloudsReady: number;
  readonly progressRendersReady: number;
  readonly progressRendersProcessing: number;
  readonly progressRendersFailed: number;
  readonly clashesTotal: number;
  readonly clashesOpen: number;
  readonly clashesWithSnags: number;
  readonly clashResolutionRate: number;
  readonly digitalTwinIndex: number;
  readonly generatedAt: string;
}

export interface BimClashDetectionResult {
  readonly modelAId: string;
  readonly modelBId: string;
  readonly detected: number;
  readonly inserted: number;
}

export interface AiCitationRecord {
  readonly id: string;
  readonly sourceType: AiCitationSourceType;
  readonly sourceId: string | null;
  readonly label: string;
  readonly snippet: string;
  readonly page: number | null;
  readonly score: number | null;
  readonly metadata: Record<string, unknown>;
}

export interface AiToolCallRecord {
  readonly id: string;
  readonly toolName: string;
  readonly arguments: Record<string, unknown>;
  readonly resultSummary: Record<string, unknown> | null;
  readonly status: 'success' | 'error';
  readonly durationMs: number;
  readonly errorMessage: string | null;
  readonly createdAt: string;
}

export interface AiMessageRecord {
  readonly id: string;
  readonly conversationId: string;
  readonly role: AiMessageRole;
  readonly content: string;
  readonly language: string | null;
  readonly provider: string | null;
  readonly model: string | null;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly latencyMs: number;
  readonly createdAt: string;
  readonly citations: readonly AiCitationRecord[];
}

export interface AiConversationRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string | null;
  readonly userId: string;
  readonly assistantKey: string;
  readonly title: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface AiConversationDetail extends AiConversationRecord {
  readonly messages: readonly AiMessageRecord[];
  readonly toolCalls: readonly AiToolCallRecord[];
}

export interface AiConversationsResponse {
  readonly conversations: readonly AiConversationRecord[];
}

export interface AiConversationResponse {
  readonly conversation: AiConversationDetail;
}

export interface AiAskResponse {
  readonly conversationId: string;
  readonly userMessage: AiMessageRecord;
  readonly assistantMessage: AiMessageRecord;
  readonly citations: readonly AiCitationRecord[];
  readonly provider: string;
  readonly model: string;
  readonly fallbackUsed: boolean;
  readonly toolCalls: readonly {
    readonly name: string;
    readonly status: 'success' | 'error';
    readonly durationMs: number;
  }[];
}

export interface AiRecommendationRecord {
  readonly id: string;
  readonly type: AiRecommendationType;
  readonly severity: AiRecommendationSeverity;
  readonly status: AiRecommendationStatus;
  readonly title: string;
  readonly body: string;
  readonly source: string;
  readonly evidence: Record<string, unknown>;
  readonly confidence: number | null;
  readonly dueDate: string | null;
  readonly assignedTo: string | null;
  readonly actionUrl: string | null;
  readonly fingerprint: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface AiRecommendationsResponse {
  readonly recommendations: readonly AiRecommendationRecord[];
}

export interface AiRecommendationResponse {
  readonly recommendation: AiRecommendationRecord;
}

export interface AiGenerateRecommendationsResponse {
  readonly generated: number;
  readonly totalOpen: number;
  readonly items: readonly AiRecommendationRecord[];
}

export interface AiDashboard {
  readonly automatedAlerts: number;
  readonly predictedDelays: number;
  readonly photoAnomalies: number;
  readonly documentaryConflicts: number;
  readonly technicalRisks: number;
  readonly financialRisks: number;
  readonly planningRisks: number;
  readonly recommendationsOpen: number;
  readonly priorityActions: number;
  readonly projectHealthIndex: number;
  readonly bySeverity: readonly {
    readonly severity: AiRecommendationSeverity;
    readonly count: number;
  }[];
  readonly byType: readonly { readonly type: AiRecommendationType; readonly count: number }[];
  readonly generatedAt: string;
}

export interface AiDashboardResponse {
  readonly dashboard: AiDashboard;
}

export interface AiIngestionJobRecord {
  readonly id: string;
  readonly documentId: string;
  readonly versionId: string;
  readonly documentTitle: string | null;
  readonly revision: string | null;
  readonly status: AiIngestionStatus;
  readonly chunkCount: number;
  readonly characterCount: number;
  readonly errorMessage: string | null;
  readonly startedAt: string | null;
  readonly completedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface AiIngestionJobsResponse {
  readonly jobs: readonly AiIngestionJobRecord[];
}

export interface AiIngestionResponse {
  readonly job: AiIngestionJobRecord;
}

export interface McpToolDescriptor {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
  readonly readOnly: boolean;
}

export interface McpToolsResponse {
  readonly jsonrpc: '2.0';
  readonly id: string | number | null;
  readonly result: {
    readonly tools: readonly McpToolDescriptor[];
  };
}

export interface WhatsAppConfigRecord {
  readonly id: string;
  readonly phoneNumberId: string;
  readonly businessAccountId: string;
  readonly displayPhone: string;
  readonly templateNamespace: string | null;
  readonly isActive: boolean;
  readonly hasAccessToken: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface WhatsAppConfigResponse {
  readonly config: WhatsAppConfigRecord | null;
}

export interface WhatsAppMessageRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string | null;
  readonly userId: string | null;
  readonly direction: 'inbound' | 'outbound';
  readonly status: WhatsAppMessageStatus;
  readonly waMessageId: string | null;
  readonly fromPhone: string;
  readonly toPhone: string;
  readonly messageType: string;
  readonly templateName: string | null;
  readonly body: string | null;
  readonly payload: Record<string, unknown>;
  readonly errorMessage: string | null;
  readonly sentAt: string | null;
  readonly receivedAt: string | null;
  readonly createdAt: string;
}

export interface WhatsAppMessagesResponse {
  readonly messages: readonly WhatsAppMessageRecord[];
}

export interface WhatsAppSendResponse {
  readonly message: WhatsAppMessageRecord;
}

/* ------------------------------------------------------------------ */
/* P6 - reception, operations, technical library and API keys          */
/* ------------------------------------------------------------------ */

export interface AcceptanceParticipant {
  readonly name: string;
  readonly organization?: string | null;
  readonly role?: string | null;
  readonly email?: string | null;
}

export interface AcceptanceSnagRecord {
  readonly snagId: string;
  readonly reference: string;
  readonly title: string;
  readonly status: string;
  readonly priority: string;
  readonly dueDate: string | null;
}

export interface AcceptanceRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly reference: string;
  readonly title: string;
  readonly type: AcceptanceType;
  readonly status: AcceptanceStatus;
  readonly buildingId: string | null;
  readonly zoneId: string | null;
  readonly lotId: string | null;
  readonly plannedDate: string | null;
  readonly actualDate: string | null;
  readonly participants: readonly AcceptanceParticipant[];
  readonly notes: string | null;
  readonly protocolDocumentId: string | null;
  readonly snagCount: number;
  readonly snags?: readonly AcceptanceSnagRecord[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface AcceptanceResponse {
  readonly acceptance: AcceptanceRecord;
}

export interface WarrantyRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly reference: string;
  readonly title: string;
  readonly type: WarrantyType;
  readonly status: WarrantyStatus;
  readonly buildingId: string | null;
  readonly lotId: string | null;
  readonly equipmentId: string | null;
  readonly stakeholderId: string | null;
  readonly startDate: string;
  readonly endDate: string;
  readonly daysRemaining: number;
  readonly documentId: string | null;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface WarrantyResponse {
  readonly warranty: WarrantyRecord;
}

export interface MaintenanceRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly reference: string;
  readonly title: string;
  readonly type: MaintenanceType;
  readonly status: MaintenanceStatus;
  readonly buildingId: string | null;
  readonly lotId: string | null;
  readonly equipmentId: string | null;
  readonly scheduledDate: string | null;
  readonly completedDate: string | null;
  readonly technician: string | null;
  readonly assignedTo: string | null;
  readonly cost: string;
  readonly currency: string;
  readonly description: string | null;
  readonly reportDocumentId: string | null;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface MaintenanceResponse {
  readonly maintenance: MaintenanceRecord;
}

export interface LibraryResourceRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly title: string;
  readonly reference: string | null;
  readonly category: LibraryCategory;
  readonly status: LibraryStatus;
  readonly issuer: string | null;
  readonly version: string | null;
  readonly language: string;
  readonly tags: readonly string[];
  readonly summary: string | null;
  readonly fileId: string | null;
  readonly externalUrl: string | null;
  readonly publishedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface LibraryResourceResponse {
  readonly resource: LibraryResourceRecord;
}

export interface ApiKeyRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly name: string;
  readonly prefix: string;
  readonly scopes: readonly string[];
  readonly lastUsedAt: string | null;
  readonly expiresAt: string | null;
  readonly revokedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ApiKeyResponse {
  readonly apiKey: ApiKeyRecord;
}

export interface CreatedApiKeyResponse {
  readonly apiKey: ApiKeyRecord;
  readonly token: string;
}

export interface PassportEquipmentItem {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly category: string | null;
  readonly status: string;
  readonly location: string | null;
}

export interface BuildingPassportRecord {
  readonly project: {
    readonly id: string;
    readonly code: string;
    readonly name: string;
    readonly status: string;
    readonly currency: string;
    readonly siteAddress: string | null;
    readonly plannedStartDate: string | null;
    readonly plannedEndDate: string | null;
  };
  readonly structure: {
    readonly buildings: number;
    readonly floors: number;
    readonly zones: number;
    readonly rooms: number;
    readonly lots: number;
  };
  readonly documents: {
    readonly total: number;
    readonly plans: number;
    readonly reports: number;
    readonly certificates: number;
  };
  readonly quality: {
    readonly openSnags: number;
  };
  readonly equipment: readonly PassportEquipmentItem[];
  readonly warranties: readonly WarrantyRecord[];
  readonly maintenance: readonly MaintenanceRecord[];
  readonly acceptances: readonly AcceptanceRecord[];
  readonly generatedAt: string;
}

export interface BuildingPassportResponse {
  readonly passport: BuildingPassportRecord;
}

export interface AuditEntryRecord {
  readonly id: string;
  readonly tenantId: string | null;
  readonly projectId: string | null;
  readonly actorUserId: string | null;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string;
  readonly before: Record<string, unknown> | null;
  readonly after: Record<string, unknown> | null;
  readonly ip: string | null;
  readonly userAgent: string | null;
  readonly prevHash: string;
  readonly hash: string;
  readonly createdAt: string;
}

export interface AdminSystemStatus {
  readonly generatedAt: string;
  readonly app: {
    readonly name: string;
    readonly version: string;
    readonly environment: string;
    readonly nodeVersion: string;
    readonly uptimeSeconds: number;
  };
  readonly database: {
    readonly status: 'up' | 'down';
    readonly latencyMs: number;
  };
  readonly storage: {
    readonly driver: string;
  };
  readonly scan: {
    readonly mode: string;
  };
  readonly ai: {
    readonly provider: string;
    readonly embeddingProvider: string;
    readonly embeddingDimensions: number;
  };
  readonly whatsapp: {
    readonly configured: boolean;
    readonly displayPhone: string | null;
    readonly phoneNumberId: string | null;
  };
  readonly backup: {
    readonly provider: string;
    readonly pointInTimeRecovery: boolean;
    readonly rpoMinutes: number;
    readonly rtoHours: number;
    readonly retentionYears: number;
    readonly auditObjectLock: boolean;
    readonly encryptedRepository: boolean;
  };
  readonly counts: {
    readonly members: number;
    readonly activeMembers: number;
    readonly projects: number;
    readonly documents: number;
    readonly files: number;
    readonly storageBytes: number;
    readonly auditEntries: number;
    readonly apiKeys: number;
    readonly activeApiKeys: number;
  };
}

export interface AdminSystemResponse {
  readonly system: AdminSystemStatus;
}

export type GlobalSearchGroupKey =
  'projects' | 'documents' | 'plans' | 'snags' | 'tasks' | 'meetings' | 'members';

export interface GlobalSearchItem {
  readonly id: string;
  readonly title: string;
  readonly reference: string;
  readonly excerpt: string | null;
  readonly status: string | null;
  readonly type: string | null;
  readonly projectId: string | null;
  readonly projectName: string | null;
  readonly projectCode: string | null;
}

export interface GlobalSearchGroup {
  readonly items: readonly GlobalSearchItem[];
  readonly total: number;
}

export interface GlobalSearchResponse {
  readonly query: string;
  readonly projectId: string | null;
  readonly groups: Partial<Record<GlobalSearchGroupKey, GlobalSearchGroup>>;
}
