import type {
  CorrespondenceDirection,
  DecisionStatus,
  DocumentConfidentiality,
  DocumentStatus,
  DocumentType,
  FileScanStatus,
  MeetingStatus,
  MeetingType,
  NotificationSeverity,
  ObservationSeverity,
  ObservationStatus,
  QualityCheckResult,
  QualityCheckStatus,
  SnagPriority,
  SnagStatus,
  TaskPriority,
  TaskSource,
  TaskStatus,
  VisaDecision,
  VisitStatus,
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
