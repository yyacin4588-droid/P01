import {
  DomainError,
  newId,
  type DailyReportStatus,
  type LabTestResult,
  type LabTestType,
  type ObservationSeverity,
  type ObservationStatus,
  type QualityCheckResult,
  type QualityCheckStatus,
  type SnagPriority,
  type SnagStatus,
  type VisitStatus,
} from '@p01/shared';
import { and, desc, eq, ilike, isNull, lt, or, sql } from 'drizzle-orm';
import type { AppTransaction, Database } from '../database';
import {
  buildings,
  dailyReports,
  floors,
  labTests,
  lots,
  observations,
  photos,
  qualityChecks,
  rooms,
  siteVisits,
  snags,
  zones,
} from '../schema';
import { appendAudit } from './audit';
import { loadDocumentRow, loadFileRow } from './documents';
import { createNotification } from './notifications';
import { isUniqueViolation, loadProjectRow } from './projects';
import type { PageResult } from './pagination';

export interface CreateSiteVisitInput {
  readonly reference: string;
  readonly title: string;
  readonly purpose?: string | null;
  readonly visitDate: Date;
  readonly weather?: string | null;
  readonly attendees?: readonly Record<string, unknown>[];
  readonly notes?: string | null;
  readonly status?: VisitStatus;
}

export interface UpdateSiteVisitInput {
  readonly reference?: string;
  readonly title?: string;
  readonly purpose?: string | null;
  readonly visitDate?: Date;
  readonly weather?: string | null;
  readonly attendees?: readonly Record<string, unknown>[];
  readonly notes?: string | null;
  readonly status?: VisitStatus;
  readonly reportDocumentId?: string | null;
}

export interface CreateDailyReportInput {
  readonly reportDate: string;
  readonly weather?: string | null;
  readonly temperatureCelsius?: number | null;
  readonly workforceCount?: number;
  readonly equipmentCount?: number;
  readonly worksExecuted?: string | null;
  readonly incidents?: string | null;
  readonly deliveries?: string | null;
  readonly notes?: string | null;
}

export interface UpdateDailyReportInput {
  readonly reportDate?: string;
  readonly weather?: string | null;
  readonly temperatureCelsius?: number | null;
  readonly workforceCount?: number;
  readonly equipmentCount?: number;
  readonly worksExecuted?: string | null;
  readonly incidents?: string | null;
  readonly deliveries?: string | null;
  readonly notes?: string | null;
  readonly status?: DailyReportStatus;
}

export interface CreateObservationInput {
  readonly reference: string;
  readonly title: string;
  readonly description?: string | null;
  readonly severity?: ObservationSeverity;
  readonly visitId?: string | null;
  readonly assignedTo?: string | null;
  readonly dueDate?: Date | null;
  readonly buildingId?: string | null;
  readonly floorId?: string | null;
  readonly zoneId?: string | null;
  readonly roomId?: string | null;
  readonly lotId?: string | null;
}

export interface UpdateObservationInput {
  readonly reference?: string;
  readonly title?: string;
  readonly description?: string | null;
  readonly severity?: ObservationSeverity;
  readonly status?: ObservationStatus;
  readonly visitId?: string | null;
  readonly assignedTo?: string | null;
  readonly dueDate?: Date | null;
  readonly buildingId?: string | null;
  readonly floorId?: string | null;
  readonly zoneId?: string | null;
  readonly roomId?: string | null;
  readonly lotId?: string | null;
}

export interface CreateSnagInput {
  readonly reference: string;
  readonly title: string;
  readonly description?: string | null;
  readonly priority?: SnagPriority;
  readonly observationId?: string | null;
  readonly assignedTo?: string | null;
  readonly stakeholderId?: string | null;
  readonly dueDate?: Date | null;
  readonly buildingId?: string | null;
  readonly floorId?: string | null;
  readonly zoneId?: string | null;
  readonly roomId?: string | null;
  readonly lotId?: string | null;
}

export interface UpdateSnagInput {
  readonly reference?: string;
  readonly title?: string;
  readonly description?: string | null;
  readonly priority?: SnagPriority;
  readonly observationId?: string | null;
  readonly assignedTo?: string | null;
  readonly stakeholderId?: string | null;
  readonly dueDate?: Date | null;
  readonly buildingId?: string | null;
  readonly floorId?: string | null;
  readonly zoneId?: string | null;
  readonly roomId?: string | null;
  readonly lotId?: string | null;
}

export interface CreateQualityCheckInput {
  readonly reference: string;
  readonly title: string;
  readonly checklist?: readonly Record<string, unknown>[];
  readonly result?: QualityCheckResult;
  readonly status?: QualityCheckStatus;
  readonly checkedAt?: Date | null;
  readonly inspectorId?: string | null;
  readonly notes?: string | null;
  readonly buildingId?: string | null;
  readonly floorId?: string | null;
  readonly zoneId?: string | null;
  readonly roomId?: string | null;
  readonly lotId?: string | null;
}

export interface UpdateQualityCheckInput {
  readonly reference?: string;
  readonly title?: string;
  readonly checklist?: readonly Record<string, unknown>[];
  readonly result?: QualityCheckResult;
  readonly status?: QualityCheckStatus;
  readonly checkedAt?: Date | null;
  readonly inspectorId?: string | null;
  readonly notes?: string | null;
  readonly buildingId?: string | null;
  readonly floorId?: string | null;
  readonly zoneId?: string | null;
  readonly roomId?: string | null;
  readonly lotId?: string | null;
}

export interface CreateLabTestInput {
  readonly reference: string;
  readonly title: string;
  readonly testType?: LabTestType;
  readonly sampleReference?: string | null;
  readonly sampledAt?: Date | null;
  readonly testedAt?: Date | null;
  readonly laboratoryId?: string | null;
  readonly result?: LabTestResult;
  readonly measurements?: readonly Record<string, unknown>[];
  readonly certificateDocumentId?: string | null;
  readonly notes?: string | null;
  readonly buildingId?: string | null;
  readonly floorId?: string | null;
  readonly zoneId?: string | null;
  readonly roomId?: string | null;
  readonly lotId?: string | null;
}

export interface UpdateLabTestInput {
  readonly reference?: string;
  readonly title?: string;
  readonly testType?: LabTestType;
  readonly sampleReference?: string | null;
  readonly sampledAt?: Date | null;
  readonly testedAt?: Date | null;
  readonly laboratoryId?: string | null;
  readonly result?: LabTestResult;
  readonly measurements?: readonly Record<string, unknown>[];
  readonly certificateDocumentId?: string | null;
  readonly notes?: string | null;
  readonly buildingId?: string | null;
  readonly floorId?: string | null;
  readonly zoneId?: string | null;
  readonly roomId?: string | null;
  readonly lotId?: string | null;
}

export interface CreatePhotoInput {
  readonly fileId: string;
  readonly visitId?: string | null;
  readonly observationId?: string | null;
  readonly snagId?: string | null;
  readonly qualityCheckId?: string | null;
  readonly role?: 'evidence' | 'proof';
  readonly caption?: string | null;
  readonly takenAt?: Date | null;
  readonly gpsLatitude?: string | null;
  readonly gpsLongitude?: string | null;
}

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
  readonly buildingId: string | null;
  readonly floorId: string | null;
  readonly zoneId: string | null;
  readonly roomId: string | null;
  readonly lotId: string | null;
  readonly assignedTo: string | null;
  readonly stakeholderId: string | null;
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

export interface ListSiteVisitsOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly status?: VisitStatus;
  readonly from?: Date;
  readonly to?: Date;
  readonly search?: string;
}

export interface ListDailyReportsOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly status?: DailyReportStatus;
  readonly from?: string;
  readonly to?: string;
  readonly search?: string;
}

export interface ListObservationsOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly status?: ObservationStatus;
  readonly severity?: ObservationSeverity;
  readonly visitId?: string;
  readonly assignedTo?: string;
  readonly buildingId?: string;
  readonly floorId?: string;
  readonly zoneId?: string;
  readonly roomId?: string;
  readonly lotId?: string;
  readonly search?: string;
}

export interface ListSnagsOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly status?: SnagStatus;
  readonly priority?: SnagPriority;
  readonly assignedTo?: string;
  readonly stakeholderId?: string;
  readonly buildingId?: string;
  readonly lotId?: string;
  readonly overdue?: boolean;
  readonly search?: string;
}

export interface ListQualityChecksOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly status?: QualityCheckStatus;
  readonly result?: QualityCheckResult;
  readonly buildingId?: string;
  readonly lotId?: string;
  readonly search?: string;
}

export interface ListPhotosOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly visitId?: string;
  readonly observationId?: string;
  readonly snagId?: string;
  readonly qualityCheckId?: string;
}

export interface ListLabTestsOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly result?: LabTestResult;
  readonly testType?: LabTestType;
  readonly lotId?: string;
  readonly search?: string;
}

type SiteVisitRow = typeof siteVisits.$inferSelect;
type ObservationRow = typeof observations.$inferSelect;
type SnagRow = typeof snags.$inferSelect;
type QualityCheckRow = typeof qualityChecks.$inferSelect;
type LabTestRow = typeof labTests.$inferSelect;
type PhotoRow = typeof photos.$inferSelect;

function mapSiteVisit(row: SiteVisitRow): SiteVisitRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    reference: row.reference,
    title: row.title,
    purpose: row.purpose,
    visitDate: row.visitDate.toISOString(),
    weather: row.weather,
    attendees: row.attendees,
    notes: row.notes,
    status: row.status,
    reportDocumentId: row.reportDocumentId,
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

type DailyReportRow = typeof dailyReports.$inferSelect;

function mapDailyReport(row: DailyReportRow): DailyReportRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    reportDate: row.reportDate,
    weather: row.weather,
    temperatureCelsius: row.temperatureCelsius,
    workforceCount: row.workforceCount,
    equipmentCount: row.equipmentCount,
    worksExecuted: row.worksExecuted,
    incidents: row.incidents,
    deliveries: row.deliveries,
    notes: row.notes,
    status: row.status,
    preparedBy: row.preparedBy,
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapObservation(row: ObservationRow): ObservationRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    visitId: row.visitId,
    reference: row.reference,
    title: row.title,
    description: row.description,
    severity: row.severity,
    status: row.status,
    buildingId: row.buildingId,
    floorId: row.floorId,
    zoneId: row.zoneId,
    roomId: row.roomId,
    lotId: row.lotId,
    assignedTo: row.assignedTo,
    dueDate: row.dueDate?.toISOString() ?? null,
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapSnag(row: SnagRow): SnagRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    observationId: row.observationId,
    reference: row.reference,
    title: row.title,
    description: row.description,
    priority: row.priority,
    status: row.status,
    buildingId: row.buildingId,
    floorId: row.floorId,
    zoneId: row.zoneId,
    roomId: row.roomId,
    lotId: row.lotId,
    assignedTo: row.assignedTo,
    stakeholderId: row.stakeholderId,
    dueDate: row.dueDate?.toISOString() ?? null,
    raisedAt: row.raisedAt?.toISOString() ?? null,
    raisedBy: row.raisedBy,
    verifiedAt: row.verifiedAt?.toISOString() ?? null,
    verifiedBy: row.verifiedBy,
    closedAt: row.closedAt?.toISOString() ?? null,
    closedBy: row.closedBy,
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapQualityCheck(row: QualityCheckRow): QualityCheckRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    reference: row.reference,
    title: row.title,
    checklist: row.checklist,
    result: row.result,
    status: row.status,
    checkedAt: row.checkedAt?.toISOString() ?? null,
    inspectorId: row.inspectorId,
    closedAt: row.closedAt?.toISOString() ?? null,
    closedBy: row.closedBy,
    buildingId: row.buildingId,
    floorId: row.floorId,
    zoneId: row.zoneId,
    roomId: row.roomId,
    lotId: row.lotId,
    notes: row.notes,
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapLabTest(row: LabTestRow): LabTestRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    reference: row.reference,
    title: row.title,
    testType: row.testType,
    sampleReference: row.sampleReference,
    sampledAt: row.sampledAt?.toISOString() ?? null,
    testedAt: row.testedAt?.toISOString() ?? null,
    laboratoryId: row.laboratoryId,
    result: row.result,
    measurements: row.measurements,
    certificateDocumentId: row.certificateDocumentId,
    notes: row.notes,
    buildingId: row.buildingId,
    floorId: row.floorId,
    zoneId: row.zoneId,
    roomId: row.roomId,
    lotId: row.lotId,
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapPhoto(row: PhotoRow): PhotoRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    fileId: row.fileId,
    visitId: row.visitId,
    observationId: row.observationId,
    snagId: row.snagId,
    qualityCheckId: row.qualityCheckId,
    role: row.role,
    caption: row.caption,
    takenAt: row.takenAt?.toISOString() ?? null,
    gpsLatitude: row.gpsLatitude,
    gpsLongitude: row.gpsLongitude,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
  };
}

async function loadSiteVisitRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  visitId: string,
): Promise<SiteVisitRow> {
  const [visit] = await tx
    .select()
    .from(siteVisits)
    .where(
      and(
        eq(siteVisits.tenantId, tenantId),
        eq(siteVisits.projectId, projectId),
        eq(siteVisits.id, visitId),
        isNull(siteVisits.deletedAt),
      ),
    )
    .limit(1);
  if (!visit) {
    throw new DomainError('SITE_VISIT_NOT_FOUND', 'Site visit not found', 404);
  }
  return visit;
}

async function loadDailyReportRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  reportId: string,
): Promise<DailyReportRow> {
  const [report] = await tx
    .select()
    .from(dailyReports)
    .where(
      and(
        eq(dailyReports.tenantId, tenantId),
        eq(dailyReports.projectId, projectId),
        eq(dailyReports.id, reportId),
        isNull(dailyReports.deletedAt),
      ),
    )
    .limit(1);
  if (!report) {
    throw new DomainError('DAILY_REPORT_NOT_FOUND', 'Daily report not found', 404);
  }
  return report;
}

export async function loadObservationRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  observationId: string,
): Promise<ObservationRow> {
  const [observation] = await tx
    .select()
    .from(observations)
    .where(
      and(
        eq(observations.tenantId, tenantId),
        eq(observations.projectId, projectId),
        eq(observations.id, observationId),
        isNull(observations.deletedAt),
      ),
    )
    .limit(1);
  if (!observation) {
    throw new DomainError('OBSERVATION_NOT_FOUND', 'Observation not found', 404);
  }
  return observation;
}

async function loadSnagRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  snagId: string,
): Promise<SnagRow> {
  const [snag] = await tx
    .select()
    .from(snags)
    .where(
      and(
        eq(snags.tenantId, tenantId),
        eq(snags.projectId, projectId),
        eq(snags.id, snagId),
        isNull(snags.deletedAt),
      ),
    )
    .limit(1);
  if (!snag) {
    throw new DomainError('SNAG_NOT_FOUND', 'Snag not found', 404);
  }
  return snag;
}

async function loadQualityCheckRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  qualityCheckId: string,
): Promise<QualityCheckRow> {
  const [check] = await tx
    .select()
    .from(qualityChecks)
    .where(
      and(
        eq(qualityChecks.tenantId, tenantId),
        eq(qualityChecks.projectId, projectId),
        eq(qualityChecks.id, qualityCheckId),
        isNull(qualityChecks.deletedAt),
      ),
    )
    .limit(1);
  if (!check) {
    throw new DomainError('QUALITY_CHECK_NOT_FOUND', 'Quality check not found', 404);
  }
  return check;
}

interface HierarchyIds {
  readonly buildingId?: string | null;
  readonly floorId?: string | null;
  readonly zoneId?: string | null;
  readonly roomId?: string | null;
  readonly lotId?: string | null;
}

async function assertHierarchy(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  ids: HierarchyIds,
): Promise<void> {
  const [building, floor, zone, room, lot] = await Promise.all([
    ids.buildingId
      ? tx
          .select()
          .from(buildings)
          .where(
            and(
              eq(buildings.tenantId, tenantId),
              eq(buildings.projectId, projectId),
              eq(buildings.id, ids.buildingId),
              isNull(buildings.deletedAt),
            ),
          )
          .limit(1)
          .then((rows) => rows[0])
      : Promise.resolve(undefined),
    ids.floorId
      ? tx
          .select()
          .from(floors)
          .where(
            and(
              eq(floors.tenantId, tenantId),
              eq(floors.projectId, projectId),
              eq(floors.id, ids.floorId),
              isNull(floors.deletedAt),
            ),
          )
          .limit(1)
          .then((rows) => rows[0])
      : Promise.resolve(undefined),
    ids.zoneId
      ? tx
          .select()
          .from(zones)
          .where(
            and(
              eq(zones.tenantId, tenantId),
              eq(zones.projectId, projectId),
              eq(zones.id, ids.zoneId),
              isNull(zones.deletedAt),
            ),
          )
          .limit(1)
          .then((rows) => rows[0])
      : Promise.resolve(undefined),
    ids.roomId
      ? tx
          .select()
          .from(rooms)
          .where(
            and(
              eq(rooms.tenantId, tenantId),
              eq(rooms.projectId, projectId),
              eq(rooms.id, ids.roomId),
              isNull(rooms.deletedAt),
            ),
          )
          .limit(1)
          .then((rows) => rows[0])
      : Promise.resolve(undefined),
    ids.lotId
      ? tx
          .select()
          .from(lots)
          .where(
            and(
              eq(lots.tenantId, tenantId),
              eq(lots.projectId, projectId),
              eq(lots.id, ids.lotId),
              isNull(lots.deletedAt),
            ),
          )
          .limit(1)
          .then((rows) => rows[0])
      : Promise.resolve(undefined),
  ]);

  if (ids.buildingId && !building) {
    throw new DomainError('BUILDING_NOT_FOUND', 'Building not found', 404);
  }
  if (ids.floorId && !floor) {
    throw new DomainError('FLOOR_NOT_FOUND', 'Floor not found', 404);
  }
  if (ids.zoneId && !zone) {
    throw new DomainError('ZONE_NOT_FOUND', 'Zone not found', 404);
  }
  if (ids.roomId && !room) {
    throw new DomainError('ROOM_NOT_FOUND', 'Room not found', 404);
  }
  if (ids.lotId && !lot) {
    throw new DomainError('LOT_NOT_FOUND', 'Lot not found', 404);
  }

  if (building && floor && floor.buildingId !== building.id) {
    throw new DomainError('HIERARCHY_MISMATCH', 'The floor does not belong to the building', 400);
  }
  if (floor && zone && zone.floorId !== floor.id) {
    throw new DomainError('HIERARCHY_MISMATCH', 'The zone does not belong to the floor', 400);
  }
  if (floor && room && room.floorId !== floor.id) {
    throw new DomainError('HIERARCHY_MISMATCH', 'The room does not belong to the floor', 400);
  }
  if (zone && room && room.zoneId !== zone.id) {
    throw new DomainError('HIERARCHY_MISMATCH', 'The room does not belong to the zone', 400);
  }
}

export async function createSiteVisit(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateSiteVisitInput,
): Promise<SiteVisitRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      const visitId = newId();
      await tx.insert(siteVisits).values({
        id: visitId,
        tenantId,
        projectId,
        reference: input.reference,
        title: input.title,
        purpose: input.purpose ?? null,
        visitDate: input.visitDate,
        weather: input.weather ?? null,
        attendees: input.attendees ?? [],
        notes: input.notes ?? null,
        status: input.status ?? 'planned',
        createdBy: userId,
        updatedBy: userId,
      });

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'site_visit.created',
        resourceType: 'site_visit',
        resourceId: visitId,
        after: {
          reference: input.reference,
          title: input.title,
          visitDate: input.visitDate.toISOString(),
          status: input.status ?? 'planned',
        },
      });

      const visit = await loadSiteVisitRow(tx, tenantId, projectId, visitId);
      return mapSiteVisit(visit);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'site_visits_tenant_project_reference_uq')) {
      throw new DomainError('SITE_VISIT_REFERENCE_TAKEN', 'Visit reference is already in use', 409);
    }
    throw error;
  }
}

export async function listSiteVisits(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: ListSiteVisitsOptions,
): Promise<PageResult<SiteVisitRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(siteVisits.tenantId, tenantId),
      eq(siteVisits.projectId, projectId),
      isNull(siteVisits.deletedAt),
    ];
    if (options.status) {
      conditions.push(eq(siteVisits.status, options.status));
    }
    if (options.from) {
      conditions.push(sql`${siteVisits.visitDate} >= ${options.from}`);
    }
    if (options.to) {
      conditions.push(sql`${siteVisits.visitDate} <= ${options.to}`);
    }
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(ilike(siteVisits.reference, pattern), ilike(siteVisits.title, pattern));
      if (search) {
        conditions.push(search);
      }
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(siteVisits)
        .where(where)
        .orderBy(desc(siteVisits.visitDate), desc(siteVisits.id))
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(siteVisits)
        .where(where),
    ]);
    return {
      items: rows.map(mapSiteVisit),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function getSiteVisit(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  visitId: string,
): Promise<SiteVisitRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const visit = await loadSiteVisitRow(tx, tenantId, projectId, visitId);
    return mapSiteVisit(visit);
  });
}

export async function updateSiteVisit(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  visitId: string,
  input: UpdateSiteVisitInput,
): Promise<SiteVisitRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const before = await loadSiteVisitRow(tx, tenantId, projectId, visitId);
      if (input.reportDocumentId) {
        await loadDocumentRow(tx, tenantId, projectId, input.reportDocumentId);
      }

      const values: Partial<typeof siteVisits.$inferInsert> = { updatedBy: userId };
      if (input.reference !== undefined) values.reference = input.reference;
      if (input.title !== undefined) values.title = input.title;
      if (input.purpose !== undefined) values.purpose = input.purpose;
      if (input.visitDate !== undefined) values.visitDate = input.visitDate;
      if (input.weather !== undefined) values.weather = input.weather;
      if (input.attendees !== undefined) values.attendees = input.attendees;
      if (input.notes !== undefined) values.notes = input.notes;
      if (input.status !== undefined) values.status = input.status;
      if (input.reportDocumentId !== undefined) {
        values.reportDocumentId = input.reportDocumentId;
      }

      const [after] = await tx
        .update(siteVisits)
        .set(values)
        .where(
          and(
            eq(siteVisits.tenantId, tenantId),
            eq(siteVisits.projectId, projectId),
            eq(siteVisits.id, visitId),
          ),
        )
        .returning();
      if (!after) {
        throw new DomainError('SITE_VISIT_NOT_FOUND', 'Site visit not found', 404);
      }

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'site_visit.updated',
        resourceType: 'site_visit',
        resourceId: visitId,
        before: mapSiteVisit(before) as unknown as Record<string, unknown>,
        after: mapSiteVisit(after) as unknown as Record<string, unknown>,
      });

      return mapSiteVisit(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'site_visits_tenant_project_reference_uq')) {
      throw new DomainError('SITE_VISIT_REFERENCE_TAKEN', 'Visit reference is already in use', 409);
    }
    throw error;
  }
}

const DAILY_REPORT_TRANSITIONS: Record<DailyReportStatus, readonly DailyReportStatus[]> = {
  draft: ['submitted'],
  submitted: ['draft', 'approved'],
  approved: [],
};

export function assertDailyReportTransition(from: DailyReportStatus, to: DailyReportStatus): void {
  if (from === to) {
    return;
  }
  if (!DAILY_REPORT_TRANSITIONS[from].includes(to)) {
    throw new DomainError(
      'DAILY_REPORT_STATUS_INVALID',
      `A daily report cannot move from ${from} to ${to}`,
      409,
      { from, to },
    );
  }
}

function temperatureValue(value: number | null | undefined): string | null {
  return value === undefined || value === null ? null : value.toFixed(2);
}

export async function createDailyReport(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateDailyReportInput,
): Promise<DailyReportRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      const reportId = newId();
      await tx.insert(dailyReports).values({
        id: reportId,
        tenantId,
        projectId,
        reportDate: input.reportDate,
        weather: input.weather ?? null,
        temperatureCelsius: temperatureValue(input.temperatureCelsius),
        workforceCount: input.workforceCount ?? 0,
        equipmentCount: input.equipmentCount ?? 0,
        worksExecuted: input.worksExecuted ?? null,
        incidents: input.incidents ?? null,
        deliveries: input.deliveries ?? null,
        notes: input.notes ?? null,
        status: 'draft',
        preparedBy: userId,
        createdBy: userId,
        updatedBy: userId,
      });

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'daily_report.created',
        resourceType: 'daily_report',
        resourceId: reportId,
        after: {
          reportDate: input.reportDate,
          workforceCount: input.workforceCount ?? 0,
          equipmentCount: input.equipmentCount ?? 0,
          status: 'draft',
        },
      });

      const report = await loadDailyReportRow(tx, tenantId, projectId, reportId);
      return mapDailyReport(report);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'daily_reports_tenant_project_date_uq')) {
      throw new DomainError(
        'DAILY_REPORT_DATE_TAKEN',
        'A daily report already exists for this date',
        409,
      );
    }
    throw error;
  }
}

export async function listDailyReports(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: ListDailyReportsOptions,
): Promise<PageResult<DailyReportRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(dailyReports.tenantId, tenantId),
      eq(dailyReports.projectId, projectId),
      isNull(dailyReports.deletedAt),
    ];
    if (options.status) {
      conditions.push(eq(dailyReports.status, options.status));
    }
    if (options.from) {
      conditions.push(sql`${dailyReports.reportDate} >= ${options.from}`);
    }
    if (options.to) {
      conditions.push(sql`${dailyReports.reportDate} <= ${options.to}`);
    }
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(
        ilike(dailyReports.weather, pattern),
        ilike(dailyReports.worksExecuted, pattern),
        ilike(dailyReports.incidents, pattern),
        ilike(dailyReports.deliveries, pattern),
        ilike(dailyReports.notes, pattern),
      );
      if (search) {
        conditions.push(search);
      }
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(dailyReports)
        .where(where)
        .orderBy(desc(dailyReports.reportDate), desc(dailyReports.id))
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(dailyReports)
        .where(where),
    ]);
    return {
      items: rows.map(mapDailyReport),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function getDailyReport(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  reportId: string,
): Promise<DailyReportRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const report = await loadDailyReportRow(tx, tenantId, projectId, reportId);
    return mapDailyReport(report);
  });
}

export async function updateDailyReport(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  reportId: string,
  input: UpdateDailyReportInput,
): Promise<DailyReportRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const before = await loadDailyReportRow(tx, tenantId, projectId, reportId);

      if (input.status !== undefined) {
        assertDailyReportTransition(before.status, input.status);
      }
      const contentChanged =
        input.reportDate !== undefined ||
        input.weather !== undefined ||
        input.temperatureCelsius !== undefined ||
        input.workforceCount !== undefined ||
        input.equipmentCount !== undefined ||
        input.worksExecuted !== undefined ||
        input.incidents !== undefined ||
        input.deliveries !== undefined ||
        input.notes !== undefined;
      if (before.status === 'approved' && contentChanged) {
        throw new DomainError(
          'DAILY_REPORT_LOCKED',
          'An approved daily report can no longer be edited',
          409,
        );
      }

      const values: Partial<typeof dailyReports.$inferInsert> = { updatedBy: userId };
      if (input.reportDate !== undefined) values.reportDate = input.reportDate;
      if (input.weather !== undefined) values.weather = input.weather;
      if (input.temperatureCelsius !== undefined) {
        values.temperatureCelsius = temperatureValue(input.temperatureCelsius);
      }
      if (input.workforceCount !== undefined) values.workforceCount = input.workforceCount;
      if (input.equipmentCount !== undefined) values.equipmentCount = input.equipmentCount;
      if (input.worksExecuted !== undefined) values.worksExecuted = input.worksExecuted;
      if (input.incidents !== undefined) values.incidents = input.incidents;
      if (input.deliveries !== undefined) values.deliveries = input.deliveries;
      if (input.notes !== undefined) values.notes = input.notes;
      if (input.status !== undefined) values.status = input.status;

      const [after] = await tx
        .update(dailyReports)
        .set(values)
        .where(
          and(
            eq(dailyReports.tenantId, tenantId),
            eq(dailyReports.projectId, projectId),
            eq(dailyReports.id, reportId),
          ),
        )
        .returning();
      if (!after) {
        throw new DomainError('DAILY_REPORT_NOT_FOUND', 'Daily report not found', 404);
      }

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'daily_report.updated',
        resourceType: 'daily_report',
        resourceId: reportId,
        before: mapDailyReport(before) as unknown as Record<string, unknown>,
        after: mapDailyReport(after) as unknown as Record<string, unknown>,
      });

      return mapDailyReport(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'daily_reports_tenant_project_date_uq')) {
      throw new DomainError(
        'DAILY_REPORT_DATE_TAKEN',
        'A daily report already exists for this date',
        409,
      );
    }
    throw error;
  }
}

export async function deleteDailyReport(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  reportId: string,
): Promise<void> {
  await db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadDailyReportRow(tx, tenantId, projectId, reportId);
    if (before.status !== 'draft') {
      throw new DomainError('DAILY_REPORT_LOCKED', 'Only draft daily reports can be deleted', 409);
    }

    await tx
      .update(dailyReports)
      .set({ deletedAt: new Date(), updatedBy: userId })
      .where(
        and(
          eq(dailyReports.tenantId, tenantId),
          eq(dailyReports.projectId, projectId),
          eq(dailyReports.id, reportId),
        ),
      );

    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'daily_report.deleted',
      resourceType: 'daily_report',
      resourceId: reportId,
      before: mapDailyReport(before) as unknown as Record<string, unknown>,
    });
  });
}

export async function createObservation(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateObservationInput,
): Promise<ObservationRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      if (input.visitId) {
        await loadSiteVisitRow(tx, tenantId, projectId, input.visitId);
      }
      await assertHierarchy(tx, tenantId, projectId, input);

      const observationId = newId();
      await tx.insert(observations).values({
        id: observationId,
        tenantId,
        projectId,
        visitId: input.visitId ?? null,
        reference: input.reference,
        title: input.title,
        description: input.description ?? null,
        severity: input.severity ?? 'medium',
        status: 'open',
        buildingId: input.buildingId ?? null,
        floorId: input.floorId ?? null,
        zoneId: input.zoneId ?? null,
        roomId: input.roomId ?? null,
        lotId: input.lotId ?? null,
        assignedTo: input.assignedTo ?? null,
        dueDate: input.dueDate ?? null,
        createdBy: userId,
        updatedBy: userId,
      });

      if (input.assignedTo && input.assignedTo !== userId) {
        await createNotification(tx, {
          tenantId,
          userId: input.assignedTo,
          projectId,
          type: 'observation.assigned',
          data: { observationId, reference: input.reference, title: input.title },
          severity: 'info',
          actorUserId: userId,
        });
      }

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'observation.created',
        resourceType: 'observation',
        resourceId: observationId,
        after: {
          reference: input.reference,
          title: input.title,
          severity: input.severity ?? 'medium',
          status: 'open',
        },
      });

      const observation = await loadObservationRow(tx, tenantId, projectId, observationId);
      return mapObservation(observation);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'observations_tenant_project_reference_uq')) {
      throw new DomainError(
        'OBSERVATION_REFERENCE_TAKEN',
        'Observation reference is already in use',
        409,
      );
    }
    throw error;
  }
}

export async function listObservations(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: ListObservationsOptions,
): Promise<PageResult<ObservationRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(observations.tenantId, tenantId),
      eq(observations.projectId, projectId),
      isNull(observations.deletedAt),
    ];
    if (options.status) conditions.push(eq(observations.status, options.status));
    if (options.severity) conditions.push(eq(observations.severity, options.severity));
    if (options.visitId) conditions.push(eq(observations.visitId, options.visitId));
    if (options.assignedTo) conditions.push(eq(observations.assignedTo, options.assignedTo));
    if (options.buildingId) conditions.push(eq(observations.buildingId, options.buildingId));
    if (options.floorId) conditions.push(eq(observations.floorId, options.floorId));
    if (options.zoneId) conditions.push(eq(observations.zoneId, options.zoneId));
    if (options.roomId) conditions.push(eq(observations.roomId, options.roomId));
    if (options.lotId) conditions.push(eq(observations.lotId, options.lotId));
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(ilike(observations.reference, pattern), ilike(observations.title, pattern));
      if (search) conditions.push(search);
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(observations)
        .where(where)
        .orderBy(desc(observations.createdAt), desc(observations.id))
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(observations)
        .where(where),
    ]);
    return {
      items: rows.map(mapObservation),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function getObservation(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  observationId: string,
): Promise<ObservationRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const observation = await loadObservationRow(tx, tenantId, projectId, observationId);
    return mapObservation(observation);
  });
}

export async function updateObservation(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  observationId: string,
  input: UpdateObservationInput,
): Promise<ObservationRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const before = await loadObservationRow(tx, tenantId, projectId, observationId);
      if (input.visitId) {
        await loadSiteVisitRow(tx, tenantId, projectId, input.visitId);
      }
      await assertHierarchy(tx, tenantId, projectId, input);

      const values: Partial<typeof observations.$inferInsert> = { updatedBy: userId };
      if (input.reference !== undefined) values.reference = input.reference;
      if (input.title !== undefined) values.title = input.title;
      if (input.description !== undefined) values.description = input.description;
      if (input.severity !== undefined) values.severity = input.severity;
      if (input.status !== undefined) {
        values.status = input.status;
        if (input.status === 'resolved' || input.status === 'closed') {
          values.resolvedAt = before.resolvedAt ?? new Date();
        } else {
          values.resolvedAt = null;
        }
      }
      if (input.visitId !== undefined) values.visitId = input.visitId;
      if (input.assignedTo !== undefined) values.assignedTo = input.assignedTo;
      if (input.dueDate !== undefined) values.dueDate = input.dueDate;
      if (input.buildingId !== undefined) values.buildingId = input.buildingId;
      if (input.floorId !== undefined) values.floorId = input.floorId;
      if (input.zoneId !== undefined) values.zoneId = input.zoneId;
      if (input.roomId !== undefined) values.roomId = input.roomId;
      if (input.lotId !== undefined) values.lotId = input.lotId;

      const [after] = await tx
        .update(observations)
        .set(values)
        .where(
          and(
            eq(observations.tenantId, tenantId),
            eq(observations.projectId, projectId),
            eq(observations.id, observationId),
          ),
        )
        .returning();
      if (!after) {
        throw new DomainError('OBSERVATION_NOT_FOUND', 'Observation not found', 404);
      }

      if (
        input.assignedTo &&
        input.assignedTo !== before.assignedTo &&
        input.assignedTo !== userId
      ) {
        await createNotification(tx, {
          tenantId,
          userId: input.assignedTo,
          projectId,
          type: 'observation.assigned',
          data: { observationId, reference: after.reference, title: after.title },
          severity: 'info',
          actorUserId: userId,
        });
      }

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'observation.updated',
        resourceType: 'observation',
        resourceId: observationId,
        before: mapObservation(before) as unknown as Record<string, unknown>,
        after: mapObservation(after) as unknown as Record<string, unknown>,
      });

      return mapObservation(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'observations_tenant_project_reference_uq')) {
      throw new DomainError(
        'OBSERVATION_REFERENCE_TAKEN',
        'Observation reference is already in use',
        409,
      );
    }
    throw error;
  }
}

export async function createSnagInTransaction(
  tx: AppTransaction,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateSnagInput,
  snagId: string = newId(),
): Promise<string> {
  await loadProjectRow(tx, tenantId, projectId);

  let source = input;
  if (input.observationId) {
    const observation = await loadObservationRow(tx, tenantId, projectId, input.observationId);
    source = {
      ...input,
      buildingId: input.buildingId ?? observation.buildingId,
      floorId: input.floorId ?? observation.floorId,
      zoneId: input.zoneId ?? observation.zoneId,
      roomId: input.roomId ?? observation.roomId,
      lotId: input.lotId ?? observation.lotId,
    };
  }
  await assertHierarchy(tx, tenantId, projectId, source);

  await tx.insert(snags).values({
    id: snagId,
    tenantId,
    projectId,
    observationId: input.observationId ?? null,
    reference: input.reference,
    title: input.title,
    description: input.description ?? null,
    priority: input.priority ?? 'medium',
    status: 'open',
    buildingId: source.buildingId ?? null,
    floorId: source.floorId ?? null,
    zoneId: source.zoneId ?? null,
    roomId: source.roomId ?? null,
    lotId: source.lotId ?? null,
    assignedTo: input.assignedTo ?? null,
    stakeholderId: input.stakeholderId ?? null,
    dueDate: input.dueDate ?? null,
    createdBy: userId,
    updatedBy: userId,
  });

  if (input.assignedTo && input.assignedTo !== userId) {
    await createNotification(tx, {
      tenantId,
      userId: input.assignedTo,
      projectId,
      type: 'snag.assigned',
      data: { snagId, reference: input.reference, title: input.title },
      severity: 'warning',
      actorUserId: userId,
    });
  }

  await appendAudit(tx, {
    tenantId,
    projectId,
    actorUserId: userId,
    action: 'snag.created',
    resourceType: 'snag',
    resourceId: snagId,
    after: {
      reference: input.reference,
      title: input.title,
      priority: input.priority ?? 'medium',
      status: 'open',
    },
  });

  return snagId;
}

export async function createSnag(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateSnagInput,
): Promise<SnagRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const snagId = await createSnagInTransaction(tx, tenantId, userId, projectId, input);
      const snag = await loadSnagRow(tx, tenantId, projectId, snagId);
      return mapSnag(snag);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'snags_tenant_project_reference_uq')) {
      throw new DomainError('SNAG_REFERENCE_TAKEN', 'Snag reference is already in use', 409);
    }
    throw error;
  }
}

export async function listSnags(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: ListSnagsOptions,
): Promise<PageResult<SnagRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(snags.tenantId, tenantId),
      eq(snags.projectId, projectId),
      isNull(snags.deletedAt),
    ];
    if (options.status) conditions.push(eq(snags.status, options.status));
    if (options.priority) conditions.push(eq(snags.priority, options.priority));
    if (options.assignedTo) conditions.push(eq(snags.assignedTo, options.assignedTo));
    if (options.stakeholderId) conditions.push(eq(snags.stakeholderId, options.stakeholderId));
    if (options.buildingId) conditions.push(eq(snags.buildingId, options.buildingId));
    if (options.lotId) conditions.push(eq(snags.lotId, options.lotId));
    if (options.overdue) {
      conditions.push(lt(snags.dueDate, new Date()));
      conditions.push(sql`${snags.status} not in ('closed', 'verified')`);
    }
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(ilike(snags.reference, pattern), ilike(snags.title, pattern));
      if (search) conditions.push(search);
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(snags)
        .where(where)
        .orderBy(desc(snags.createdAt), desc(snags.id))
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(snags)
        .where(where),
    ]);
    return {
      items: rows.map(mapSnag),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function getSnag(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  snagId: string,
): Promise<SnagRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const snag = await loadSnagRow(tx, tenantId, projectId, snagId);
    return mapSnag(snag);
  });
}

export async function updateSnag(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  snagId: string,
  input: UpdateSnagInput,
): Promise<SnagRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const before = await loadSnagRow(tx, tenantId, projectId, snagId);
      if (input.observationId) {
        await loadObservationRow(tx, tenantId, projectId, input.observationId);
      }
      await assertHierarchy(tx, tenantId, projectId, input);

      const values: Partial<typeof snags.$inferInsert> = { updatedBy: userId };
      if (input.reference !== undefined) values.reference = input.reference;
      if (input.title !== undefined) values.title = input.title;
      if (input.description !== undefined) values.description = input.description;
      if (input.priority !== undefined) values.priority = input.priority;
      if (input.observationId !== undefined) values.observationId = input.observationId;
      if (input.assignedTo !== undefined) values.assignedTo = input.assignedTo;
      if (input.stakeholderId !== undefined) values.stakeholderId = input.stakeholderId;
      if (input.dueDate !== undefined) values.dueDate = input.dueDate;
      if (input.buildingId !== undefined) values.buildingId = input.buildingId;
      if (input.floorId !== undefined) values.floorId = input.floorId;
      if (input.zoneId !== undefined) values.zoneId = input.zoneId;
      if (input.roomId !== undefined) values.roomId = input.roomId;
      if (input.lotId !== undefined) values.lotId = input.lotId;

      const [after] = await tx
        .update(snags)
        .set(values)
        .where(
          and(eq(snags.tenantId, tenantId), eq(snags.projectId, projectId), eq(snags.id, snagId)),
        )
        .returning();
      if (!after) {
        throw new DomainError('SNAG_NOT_FOUND', 'Snag not found', 404);
      }

      if (
        input.assignedTo &&
        input.assignedTo !== before.assignedTo &&
        input.assignedTo !== userId
      ) {
        await createNotification(tx, {
          tenantId,
          userId: input.assignedTo,
          projectId,
          type: 'snag.assigned',
          data: { snagId, reference: after.reference, title: after.title },
          severity: 'warning',
          actorUserId: userId,
        });
      }

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'snag.updated',
        resourceType: 'snag',
        resourceId: snagId,
        before: mapSnag(before) as unknown as Record<string, unknown>,
        after: mapSnag(after) as unknown as Record<string, unknown>,
      });

      return mapSnag(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'snags_tenant_project_reference_uq')) {
      throw new DomainError('SNAG_REFERENCE_TAKEN', 'Snag reference is already in use', 409);
    }
    throw error;
  }
}

export async function transitionSnag(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  snagId: string,
  nextStatus: SnagStatus,
  note?: string | null,
): Promise<SnagRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadSnagRow(tx, tenantId, projectId, snagId);
    if (before.status === nextStatus) {
      return mapSnag(before);
    }

    const allowed =
      (before.status === 'open' && (nextStatus === 'raised' || nextStatus === 'closed')) ||
      (before.status === 'raised' && (nextStatus === 'verified' || nextStatus === 'closed')) ||
      (before.status === 'verified' && nextStatus === 'closed') ||
      (before.status === 'closed' && nextStatus === 'open');

    if (!allowed) {
      throw new DomainError(
        'INVALID_SNAG_TRANSITION',
        `Cannot move a snag from ${before.status} to ${nextStatus}`,
        409,
      );
    }

    if (nextStatus === 'closed') {
      const [proof] = await tx
        .select({ id: photos.id })
        .from(photos)
        .where(
          and(
            eq(photos.tenantId, tenantId),
            eq(photos.projectId, projectId),
            eq(photos.snagId, snagId),
            eq(photos.role, 'proof'),
            isNull(photos.deletedAt),
          ),
        )
        .limit(1);
      if (!proof) {
        throw new DomainError(
          'SNAG_PROOF_REQUIRED',
          'A proof photo is required before closing a snag',
          409,
        );
      }
    }

    const now = new Date();
    const values: Partial<typeof snags.$inferInsert> = {
      status: nextStatus,
      updatedBy: userId,
    };
    if (nextStatus === 'raised') {
      values.raisedAt = now;
      values.raisedBy = userId;
    } else if (nextStatus === 'verified') {
      values.verifiedAt = now;
      values.verifiedBy = userId;
    } else if (nextStatus === 'closed') {
      values.closedAt = now;
      values.closedBy = userId;
    } else if (nextStatus === 'open') {
      values.raisedAt = null;
      values.raisedBy = null;
      values.verifiedAt = null;
      values.verifiedBy = null;
      values.closedAt = null;
      values.closedBy = null;
    }

    const [after] = await tx
      .update(snags)
      .set(values)
      .where(
        and(eq(snags.tenantId, tenantId), eq(snags.projectId, projectId), eq(snags.id, snagId)),
      )
      .returning();
    if (!after) {
      throw new DomainError('SNAG_NOT_FOUND', 'Snag not found', 404);
    }

    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'snag.status_changed',
      resourceType: 'snag',
      resourceId: snagId,
      before: { status: before.status },
      after: { status: nextStatus, note: note ?? null },
    });

    if (after.assignedTo && after.assignedTo !== userId && nextStatus === 'closed') {
      await createNotification(tx, {
        tenantId,
        userId: after.assignedTo,
        projectId,
        type: 'snag.closed',
        data: { snagId, reference: after.reference, title: after.title },
        severity: 'info',
        actorUserId: userId,
      });
    }

    return mapSnag(after);
  });
}

export async function createQualityCheck(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateQualityCheckInput,
): Promise<QualityCheckRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      await assertHierarchy(tx, tenantId, projectId, input);

      const status = input.status ?? 'planned';
      const checkedAt = input.checkedAt ?? (status === 'completed' ? new Date() : null);
      const checkId = newId();
      await tx.insert(qualityChecks).values({
        id: checkId,
        tenantId,
        projectId,
        reference: input.reference,
        title: input.title,
        checklist: input.checklist ?? [],
        result: input.result ?? 'pending',
        status,
        checkedAt,
        inspectorId: input.inspectorId ?? null,
        buildingId: input.buildingId ?? null,
        floorId: input.floorId ?? null,
        zoneId: input.zoneId ?? null,
        roomId: input.roomId ?? null,
        lotId: input.lotId ?? null,
        notes: input.notes ?? null,
        createdBy: userId,
        updatedBy: userId,
      });

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'quality_check.created',
        resourceType: 'quality_check',
        resourceId: checkId,
        after: {
          reference: input.reference,
          title: input.title,
          status,
          result: input.result ?? 'pending',
        },
      });

      const check = await loadQualityCheckRow(tx, tenantId, projectId, checkId);
      return mapQualityCheck(check);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'quality_checks_tenant_project_reference_uq')) {
      throw new DomainError(
        'QUALITY_CHECK_REFERENCE_TAKEN',
        'Quality check reference is already in use',
        409,
      );
    }
    throw error;
  }
}

export async function listQualityChecks(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: ListQualityChecksOptions,
): Promise<PageResult<QualityCheckRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(qualityChecks.tenantId, tenantId),
      eq(qualityChecks.projectId, projectId),
      isNull(qualityChecks.deletedAt),
    ];
    if (options.status) conditions.push(eq(qualityChecks.status, options.status));
    if (options.result) conditions.push(eq(qualityChecks.result, options.result));
    if (options.buildingId) conditions.push(eq(qualityChecks.buildingId, options.buildingId));
    if (options.lotId) conditions.push(eq(qualityChecks.lotId, options.lotId));
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(
        ilike(qualityChecks.reference, pattern),
        ilike(qualityChecks.title, pattern),
      );
      if (search) conditions.push(search);
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(qualityChecks)
        .where(where)
        .orderBy(desc(qualityChecks.createdAt), desc(qualityChecks.id))
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(qualityChecks)
        .where(where),
    ]);
    return {
      items: rows.map(mapQualityCheck),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function getQualityCheck(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  qualityCheckId: string,
): Promise<QualityCheckRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const check = await loadQualityCheckRow(tx, tenantId, projectId, qualityCheckId);
    return mapQualityCheck(check);
  });
}

export async function updateQualityCheck(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  qualityCheckId: string,
  input: UpdateQualityCheckInput,
): Promise<QualityCheckRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const before = await loadQualityCheckRow(tx, tenantId, projectId, qualityCheckId);
      await assertHierarchy(tx, tenantId, projectId, input);

      const values: Partial<typeof qualityChecks.$inferInsert> = { updatedBy: userId };
      if (input.reference !== undefined) values.reference = input.reference;
      if (input.title !== undefined) values.title = input.title;
      if (input.checklist !== undefined) values.checklist = input.checklist;
      if (input.result !== undefined) values.result = input.result;
      if (input.status !== undefined) {
        values.status = input.status;
        if (input.status === 'completed' && !before.checkedAt) {
          values.checkedAt = new Date();
        }
      }
      if (input.checkedAt !== undefined) values.checkedAt = input.checkedAt;
      if (input.inspectorId !== undefined) values.inspectorId = input.inspectorId;
      if (input.notes !== undefined) values.notes = input.notes;
      if (input.buildingId !== undefined) values.buildingId = input.buildingId;
      if (input.floorId !== undefined) values.floorId = input.floorId;
      if (input.zoneId !== undefined) values.zoneId = input.zoneId;
      if (input.roomId !== undefined) values.roomId = input.roomId;
      if (input.lotId !== undefined) values.lotId = input.lotId;

      const [after] = await tx
        .update(qualityChecks)
        .set(values)
        .where(
          and(
            eq(qualityChecks.tenantId, tenantId),
            eq(qualityChecks.projectId, projectId),
            eq(qualityChecks.id, qualityCheckId),
          ),
        )
        .returning();
      if (!after) {
        throw new DomainError('QUALITY_CHECK_NOT_FOUND', 'Quality check not found', 404);
      }

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'quality_check.updated',
        resourceType: 'quality_check',
        resourceId: qualityCheckId,
        before: mapQualityCheck(before) as unknown as Record<string, unknown>,
        after: mapQualityCheck(after) as unknown as Record<string, unknown>,
      });

      return mapQualityCheck(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'quality_checks_tenant_project_reference_uq')) {
      throw new DomainError(
        'QUALITY_CHECK_REFERENCE_TAKEN',
        'Quality check reference is already in use',
        409,
      );
    }
    throw error;
  }
}

export async function closeQualityCheck(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  qualityCheckId: string,
  note?: string | null,
): Promise<QualityCheckRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadQualityCheckRow(tx, tenantId, projectId, qualityCheckId);
    if (before.result !== 'fail') {
      throw new DomainError(
        'QUALITY_CHECK_NOT_NON_CONFORMITY',
        'Only failed quality checks can be closed as non-conformities',
        409,
      );
    }
    if (before.closedAt) {
      return mapQualityCheck(before);
    }

    const [after] = await tx
      .update(qualityChecks)
      .set({
        closedAt: new Date(),
        closedBy: userId,
        status: 'completed',
        updatedBy: userId,
      })
      .where(
        and(
          eq(qualityChecks.tenantId, tenantId),
          eq(qualityChecks.projectId, projectId),
          eq(qualityChecks.id, qualityCheckId),
        ),
      )
      .returning();
    if (!after) {
      throw new DomainError('QUALITY_CHECK_NOT_FOUND', 'Quality check not found', 404);
    }

    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'quality_check.non_conformity_closed',
      resourceType: 'quality_check',
      resourceId: qualityCheckId,
      before: { closedAt: null },
      after: { closedAt: after.closedAt?.toISOString() ?? null, note: note ?? null },
    });

    return mapQualityCheck(after);
  });
}

async function loadLabTestRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  labTestId: string,
): Promise<LabTestRow> {
  const [row] = await tx
    .select()
    .from(labTests)
    .where(
      and(
        eq(labTests.tenantId, tenantId),
        eq(labTests.projectId, projectId),
        eq(labTests.id, labTestId),
        isNull(labTests.deletedAt),
      ),
    );
  if (!row) {
    throw new DomainError('LAB_TEST_NOT_FOUND', 'Laboratory test not found', 404);
  }
  return row;
}

export async function createLabTest(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateLabTestInput,
): Promise<LabTestRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      await assertHierarchy(tx, tenantId, projectId, input);

      const labTestId = newId();
      await tx.insert(labTests).values({
        id: labTestId,
        tenantId,
        projectId,
        reference: input.reference,
        title: input.title,
        testType: input.testType ?? 'concrete',
        sampleReference: input.sampleReference ?? null,
        sampledAt: input.sampledAt ?? null,
        testedAt: input.testedAt ?? null,
        laboratoryId: input.laboratoryId ?? null,
        result: input.result ?? 'pending',
        measurements: input.measurements ?? [],
        certificateDocumentId: input.certificateDocumentId ?? null,
        notes: input.notes ?? null,
        buildingId: input.buildingId ?? null,
        floorId: input.floorId ?? null,
        zoneId: input.zoneId ?? null,
        roomId: input.roomId ?? null,
        lotId: input.lotId ?? null,
        createdBy: userId,
        updatedBy: userId,
      });

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'lab_test.created',
        resourceType: 'lab_test',
        resourceId: labTestId,
        after: {
          reference: input.reference,
          title: input.title,
          testType: input.testType ?? 'concrete',
          result: input.result ?? 'pending',
        },
      });

      const row = await loadLabTestRow(tx, tenantId, projectId, labTestId);
      return mapLabTest(row);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'lab_tests_tenant_project_reference_uq')) {
      throw new DomainError(
        'LAB_TEST_REFERENCE_TAKEN',
        'Laboratory test reference is already in use',
        409,
      );
    }
    throw error;
  }
}

export async function listLabTests(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: ListLabTestsOptions,
): Promise<PageResult<LabTestRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(labTests.tenantId, tenantId),
      eq(labTests.projectId, projectId),
      isNull(labTests.deletedAt),
    ];
    if (options.result) conditions.push(eq(labTests.result, options.result));
    if (options.testType) conditions.push(eq(labTests.testType, options.testType));
    if (options.lotId) conditions.push(eq(labTests.lotId, options.lotId));
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(
        ilike(labTests.reference, pattern),
        ilike(labTests.title, pattern),
        ilike(labTests.sampleReference, pattern),
      );
      if (search) conditions.push(search);
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(labTests)
        .where(where)
        .orderBy(desc(labTests.createdAt), desc(labTests.id))
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(labTests)
        .where(where),
    ]);
    return {
      items: rows.map(mapLabTest),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function getLabTest(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  labTestId: string,
): Promise<LabTestRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const row = await loadLabTestRow(tx, tenantId, projectId, labTestId);
    return mapLabTest(row);
  });
}

export async function updateLabTest(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  labTestId: string,
  input: UpdateLabTestInput,
): Promise<LabTestRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const before = await loadLabTestRow(tx, tenantId, projectId, labTestId);
      await assertHierarchy(tx, tenantId, projectId, input);

      const values: Partial<typeof labTests.$inferInsert> = { updatedBy: userId };
      if (input.reference !== undefined) values.reference = input.reference;
      if (input.title !== undefined) values.title = input.title;
      if (input.testType !== undefined) values.testType = input.testType;
      if (input.sampleReference !== undefined) values.sampleReference = input.sampleReference;
      if (input.sampledAt !== undefined) values.sampledAt = input.sampledAt;
      if (input.testedAt !== undefined) values.testedAt = input.testedAt;
      if (input.laboratoryId !== undefined) values.laboratoryId = input.laboratoryId;
      if (input.result !== undefined) values.result = input.result;
      if (input.measurements !== undefined) values.measurements = input.measurements;
      if (input.certificateDocumentId !== undefined) {
        values.certificateDocumentId = input.certificateDocumentId;
      }
      if (input.notes !== undefined) values.notes = input.notes;
      if (input.buildingId !== undefined) values.buildingId = input.buildingId;
      if (input.floorId !== undefined) values.floorId = input.floorId;
      if (input.zoneId !== undefined) values.zoneId = input.zoneId;
      if (input.roomId !== undefined) values.roomId = input.roomId;
      if (input.lotId !== undefined) values.lotId = input.lotId;

      const [after] = await tx
        .update(labTests)
        .set(values)
        .where(
          and(
            eq(labTests.tenantId, tenantId),
            eq(labTests.projectId, projectId),
            eq(labTests.id, labTestId),
          ),
        )
        .returning();
      if (!after) {
        throw new DomainError('LAB_TEST_NOT_FOUND', 'Laboratory test not found', 404);
      }

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'lab_test.updated',
        resourceType: 'lab_test',
        resourceId: labTestId,
        before: mapLabTest(before) as unknown as Record<string, unknown>,
        after: mapLabTest(after) as unknown as Record<string, unknown>,
      });

      return mapLabTest(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'lab_tests_tenant_project_reference_uq')) {
      throw new DomainError(
        'LAB_TEST_REFERENCE_TAKEN',
        'Laboratory test reference is already in use',
        409,
      );
    }
    throw error;
  }
}

export async function deleteLabTest(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  labTestId: string,
): Promise<void> {
  await db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadLabTestRow(tx, tenantId, projectId, labTestId);
    if (before.result !== 'pending') {
      throw new DomainError(
        'LAB_TEST_LOCKED',
        'Only laboratory tests without a result can be deleted',
        409,
      );
    }
    await tx
      .update(labTests)
      .set({ deletedAt: new Date(), updatedBy: userId })
      .where(
        and(
          eq(labTests.tenantId, tenantId),
          eq(labTests.projectId, projectId),
          eq(labTests.id, labTestId),
        ),
      );
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'lab_test.deleted',
      resourceType: 'lab_test',
      resourceId: labTestId,
      before: mapLabTest(before) as unknown as Record<string, unknown>,
    });
  });
}

export async function createPhoto(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreatePhotoInput,
): Promise<PhotoRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      const file = await loadFileRow(tx, tenantId, projectId, input.fileId);
      if (file.scanStatus !== 'clean') {
        throw new DomainError(
          'FILE_NOT_CLEAN',
          'The file must pass the antivirus scan before it can be attached',
          409,
        );
      }

      if (input.visitId) {
        await loadSiteVisitRow(tx, tenantId, projectId, input.visitId);
      }
      if (input.observationId) {
        await loadObservationRow(tx, tenantId, projectId, input.observationId);
      }
      if (input.snagId) {
        await loadSnagRow(tx, tenantId, projectId, input.snagId);
      }
      if (input.qualityCheckId) {
        await loadQualityCheckRow(tx, tenantId, projectId, input.qualityCheckId);
      }

      const photoId = newId();
      await tx.insert(photos).values({
        id: photoId,
        tenantId,
        projectId,
        fileId: input.fileId,
        visitId: input.visitId ?? null,
        observationId: input.observationId ?? null,
        snagId: input.snagId ?? null,
        qualityCheckId: input.qualityCheckId ?? null,
        role: input.role ?? 'evidence',
        caption: input.caption ?? null,
        takenAt: input.takenAt ?? null,
        gpsLatitude: input.gpsLatitude ?? null,
        gpsLongitude: input.gpsLongitude ?? null,
        createdBy: userId,
        updatedBy: userId,
      });

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'photo.created',
        resourceType: 'photo',
        resourceId: photoId,
        after: {
          fileId: input.fileId,
          role: input.role ?? 'evidence',
          visitId: input.visitId ?? null,
          observationId: input.observationId ?? null,
          snagId: input.snagId ?? null,
          qualityCheckId: input.qualityCheckId ?? null,
        },
      });

      const [photo] = await tx.select().from(photos).where(eq(photos.id, photoId)).limit(1);
      if (!photo) {
        throw new DomainError('PHOTO_NOT_FOUND', 'Photo not found', 404);
      }
      return mapPhoto(photo);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'photos_tenant_file_uq')) {
      throw new DomainError(
        'FILE_ALREADY_ATTACHED',
        'This file is already attached as a photo',
        409,
      );
    }
    throw error;
  }
}

export async function listPhotos(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: ListPhotosOptions,
): Promise<PageResult<PhotoRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(photos.tenantId, tenantId),
      eq(photos.projectId, projectId),
      isNull(photos.deletedAt),
    ];
    if (options.visitId) conditions.push(eq(photos.visitId, options.visitId));
    if (options.observationId) conditions.push(eq(photos.observationId, options.observationId));
    if (options.snagId) conditions.push(eq(photos.snagId, options.snagId));
    if (options.qualityCheckId) {
      conditions.push(eq(photos.qualityCheckId, options.qualityCheckId));
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(photos)
        .where(where)
        .orderBy(desc(photos.createdAt), desc(photos.id))
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(photos)
        .where(where),
    ]);
    return {
      items: rows.map(mapPhoto),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function getPhoto(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  photoId: string,
): Promise<PhotoRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const [photo] = await tx
      .select()
      .from(photos)
      .where(
        and(
          eq(photos.tenantId, tenantId),
          eq(photos.projectId, projectId),
          eq(photos.id, photoId),
          isNull(photos.deletedAt),
        ),
      )
      .limit(1);
    if (!photo) {
      throw new DomainError('PHOTO_NOT_FOUND', 'Photo not found', 404);
    }
    return mapPhoto(photo);
  });
}
