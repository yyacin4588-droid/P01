import { createHash, randomBytes } from 'node:crypto';
import {
  DomainError,
  newId,
  type AcceptanceStatus,
  type AcceptanceType,
  type LibraryCategory,
  type LibraryStatus,
  type MaintenanceStatus,
  type MaintenanceType,
  type WarrantyStatus,
  type WarrantyType,
} from '@p01/shared';
import { and, desc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import type { AppTransaction, Database } from '../database';
import {
  acceptanceSnags,
  acceptances,
  apiKeys,
  buildings,
  documents,
  equipment,
  floors,
  libraryResources,
  lots,
  maintenanceInterventions,
  memberships,
  rooms,
  snags,
  stakeholders,
  warranties,
  zones,
} from '../schema';
import { appendAudit } from './audit';
import { loadDocumentRow, loadFileRow } from './documents';
import { isUniqueViolation, loadProjectRow } from './projects';
import type { PageResult } from './pagination';

export interface AcceptanceParticipantInput {
  readonly name: string;
  readonly organization?: string | null;
  readonly role?: string | null;
  readonly email?: string | null;
}

export interface CreateAcceptanceInput {
  readonly reference: string;
  readonly title: string;
  readonly type?: AcceptanceType;
  readonly status?: AcceptanceStatus;
  readonly buildingId?: string | null;
  readonly zoneId?: string | null;
  readonly lotId?: string | null;
  readonly plannedDate?: Date | null;
  readonly actualDate?: Date | null;
  readonly participants?: readonly AcceptanceParticipantInput[];
  readonly notes?: string | null;
  readonly protocolDocumentId?: string | null;
}

export interface UpdateAcceptanceInput {
  readonly reference?: string;
  readonly title?: string;
  readonly type?: AcceptanceType;
  readonly status?: AcceptanceStatus;
  readonly buildingId?: string | null;
  readonly zoneId?: string | null;
  readonly lotId?: string | null;
  readonly plannedDate?: Date | null;
  readonly actualDate?: Date | null;
  readonly participants?: readonly AcceptanceParticipantInput[];
  readonly notes?: string | null;
  readonly protocolDocumentId?: string | null;
}

export interface ListAcceptancesOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly search?: string;
  readonly status?: AcceptanceStatus;
  readonly type?: AcceptanceType;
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
  readonly participants: readonly AcceptanceParticipantInput[];
  readonly notes: string | null;
  readonly protocolDocumentId: string | null;
  readonly snagCount: number;
  readonly snags?: readonly AcceptanceSnagRecord[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateWarrantyInput {
  readonly reference: string;
  readonly title: string;
  readonly type?: WarrantyType;
  readonly status?: WarrantyStatus;
  readonly buildingId?: string | null;
  readonly lotId?: string | null;
  readonly equipmentId?: string | null;
  readonly stakeholderId?: string | null;
  readonly startDate: Date;
  readonly endDate: Date;
  readonly documentId?: string | null;
  readonly notes?: string | null;
}

export interface UpdateWarrantyInput {
  readonly reference?: string;
  readonly title?: string;
  readonly type?: WarrantyType;
  readonly status?: WarrantyStatus;
  readonly buildingId?: string | null;
  readonly lotId?: string | null;
  readonly equipmentId?: string | null;
  readonly stakeholderId?: string | null;
  readonly startDate?: Date;
  readonly endDate?: Date;
  readonly documentId?: string | null;
  readonly notes?: string | null;
}

export interface ListWarrantiesOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly search?: string;
  readonly status?: WarrantyStatus;
  readonly type?: WarrantyType;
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

export interface CreateMaintenanceInput {
  readonly reference: string;
  readonly title: string;
  readonly type?: MaintenanceType;
  readonly status?: MaintenanceStatus;
  readonly buildingId?: string | null;
  readonly lotId?: string | null;
  readonly equipmentId?: string | null;
  readonly scheduledDate?: Date | null;
  readonly completedDate?: Date | null;
  readonly technician?: string | null;
  readonly assignedTo?: string | null;
  readonly cost?: string;
  readonly currency?: string;
  readonly description?: string | null;
  readonly reportDocumentId?: string | null;
  readonly notes?: string | null;
}

export interface UpdateMaintenanceInput {
  readonly reference?: string;
  readonly title?: string;
  readonly type?: MaintenanceType;
  readonly status?: MaintenanceStatus;
  readonly buildingId?: string | null;
  readonly lotId?: string | null;
  readonly equipmentId?: string | null;
  readonly scheduledDate?: Date | null;
  readonly completedDate?: Date | null;
  readonly technician?: string | null;
  readonly assignedTo?: string | null;
  readonly cost?: string;
  readonly currency?: string;
  readonly description?: string | null;
  readonly reportDocumentId?: string | null;
  readonly notes?: string | null;
}

export interface ListMaintenanceOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly search?: string;
  readonly status?: MaintenanceStatus;
  readonly type?: MaintenanceType;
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

export interface CreateLibraryResourceInput {
  readonly title: string;
  readonly reference?: string | null;
  readonly category?: LibraryCategory;
  readonly status?: LibraryStatus;
  readonly issuer?: string | null;
  readonly version?: string | null;
  readonly language?: string;
  readonly tags?: readonly string[];
  readonly summary?: string | null;
  readonly fileId?: string | null;
  readonly externalUrl?: string | null;
  readonly publishedAt?: Date | null;
}

export interface UpdateLibraryResourceInput {
  readonly title?: string;
  readonly reference?: string | null;
  readonly category?: LibraryCategory;
  readonly status?: LibraryStatus;
  readonly issuer?: string | null;
  readonly version?: string | null;
  readonly language?: string;
  readonly tags?: readonly string[];
  readonly summary?: string | null;
  readonly fileId?: string | null;
  readonly externalUrl?: string | null;
  readonly publishedAt?: Date | null;
}

export interface ListLibraryResourcesOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly search?: string;
  readonly category?: LibraryCategory;
  readonly status?: LibraryStatus;
  readonly language?: string;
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

export interface CreateApiKeyInput {
  readonly name: string;
  readonly scopes?: readonly string[];
  readonly expiresAt?: Date | null;
}

export interface ListApiKeysOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly includeRevoked?: boolean;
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

export interface CreatedApiKey {
  readonly apiKey: ApiKeyRecord;
  readonly token: string;
}

export interface ApiKeyPrincipal {
  readonly apiKeyId: string;
  readonly tenantId: string;
  readonly userId: string;
  readonly scopes: readonly string[];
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

type AcceptanceRow = typeof acceptances.$inferSelect;
type WarrantyRow = typeof warranties.$inferSelect;
type MaintenanceRow = typeof maintenanceInterventions.$inferSelect;
type LibraryResourceRow = typeof libraryResources.$inferSelect;
type ApiKeyRow = typeof apiKeys.$inferSelect;

function iso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

function mapAcceptance(row: AcceptanceRow, snagCount = 0): AcceptanceRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    reference: row.reference,
    title: row.title,
    type: row.type,
    status: row.status,
    buildingId: row.buildingId,
    zoneId: row.zoneId,
    lotId: row.lotId,
    plannedDate: iso(row.plannedDate),
    actualDate: iso(row.actualDate),
    participants: row.participants as unknown as readonly AcceptanceParticipantInput[],
    notes: row.notes,
    protocolDocumentId: row.protocolDocumentId,
    snagCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapWarranty(row: WarrantyRow): WarrantyRecord {
  const daysRemaining = Math.ceil((row.endDate.getTime() - Date.now()) / 86_400_000);
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    reference: row.reference,
    title: row.title,
    type: row.type,
    status: row.status,
    buildingId: row.buildingId,
    lotId: row.lotId,
    equipmentId: row.equipmentId,
    stakeholderId: row.stakeholderId,
    startDate: row.startDate.toISOString(),
    endDate: row.endDate.toISOString(),
    daysRemaining,
    documentId: row.documentId,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapMaintenance(row: MaintenanceRow): MaintenanceRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    reference: row.reference,
    title: row.title,
    type: row.type,
    status: row.status,
    buildingId: row.buildingId,
    lotId: row.lotId,
    equipmentId: row.equipmentId,
    scheduledDate: iso(row.scheduledDate),
    completedDate: iso(row.completedDate),
    technician: row.technician,
    assignedTo: row.assignedTo,
    cost: row.cost,
    currency: row.currency,
    description: row.description,
    reportDocumentId: row.reportDocumentId,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapLibraryResource(row: LibraryResourceRow): LibraryResourceRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    title: row.title,
    reference: row.reference,
    category: row.category,
    status: row.status,
    issuer: row.issuer,
    version: row.version,
    language: row.language,
    tags: row.tags,
    summary: row.summary,
    fileId: row.fileId,
    externalUrl: row.externalUrl,
    publishedAt: iso(row.publishedAt),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapApiKey(row: ApiKeyRow): ApiKeyRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    name: row.name,
    prefix: row.prefix,
    scopes: row.scopes,
    lastUsedAt: iso(row.lastUsedAt),
    expiresAt: iso(row.expiresAt),
    revokedAt: iso(row.revokedAt),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function loadAcceptanceRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  acceptanceId: string,
): Promise<AcceptanceRow> {
  const [row] = await tx
    .select()
    .from(acceptances)
    .where(
      and(
        eq(acceptances.tenantId, tenantId),
        eq(acceptances.projectId, projectId),
        eq(acceptances.id, acceptanceId),
        isNull(acceptances.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('ACCEPTANCE_NOT_FOUND', 'Acceptance not found', 404);
  }
  return row;
}

async function loadWarrantyRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  warrantyId: string,
): Promise<WarrantyRow> {
  const [row] = await tx
    .select()
    .from(warranties)
    .where(
      and(
        eq(warranties.tenantId, tenantId),
        eq(warranties.projectId, projectId),
        eq(warranties.id, warrantyId),
        isNull(warranties.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('WARRANTY_NOT_FOUND', 'Warranty not found', 404);
  }
  return row;
}

async function loadMaintenanceRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  maintenanceId: string,
): Promise<MaintenanceRow> {
  const [row] = await tx
    .select()
    .from(maintenanceInterventions)
    .where(
      and(
        eq(maintenanceInterventions.tenantId, tenantId),
        eq(maintenanceInterventions.projectId, projectId),
        eq(maintenanceInterventions.id, maintenanceId),
        isNull(maintenanceInterventions.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('MAINTENANCE_NOT_FOUND', 'Maintenance intervention not found', 404);
  }
  return row;
}

async function loadLibraryResourceRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  resourceId: string,
): Promise<LibraryResourceRow> {
  const [row] = await tx
    .select()
    .from(libraryResources)
    .where(
      and(
        eq(libraryResources.tenantId, tenantId),
        eq(libraryResources.projectId, projectId),
        eq(libraryResources.id, resourceId),
        isNull(libraryResources.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('LIBRARY_RESOURCE_NOT_FOUND', 'Library resource not found', 404);
  }
  return row;
}

async function loadApiKeyRow(
  tx: AppTransaction,
  tenantId: string,
  apiKeyId: string,
): Promise<ApiKeyRow> {
  const [row] = await tx
    .select()
    .from(apiKeys)
    .where(
      and(
        eq(apiKeys.tenantId, tenantId),
        eq(apiKeys.id, apiKeyId),
        isNull(apiKeys.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('API_KEY_NOT_FOUND', 'API key not found', 404);
  }
  return row;
}

async function assertBuilding(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  buildingId: string,
): Promise<void> {
  const [row] = await tx
    .select({ id: buildings.id })
    .from(buildings)
    .where(
      and(
        eq(buildings.tenantId, tenantId),
        eq(buildings.projectId, projectId),
        eq(buildings.id, buildingId),
        isNull(buildings.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('BUILDING_NOT_FOUND', 'Building not found', 404);
  }
}

async function assertZone(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  zoneId: string,
): Promise<void> {
  const [row] = await tx
    .select({ id: zones.id })
    .from(zones)
    .where(
      and(
        eq(zones.tenantId, tenantId),
        eq(zones.projectId, projectId),
        eq(zones.id, zoneId),
        isNull(zones.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('ZONE_NOT_FOUND', 'Zone not found', 404);
  }
}

async function assertLot(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  lotId: string,
): Promise<void> {
  const [row] = await tx
    .select({ id: lots.id })
    .from(lots)
    .where(
      and(
        eq(lots.tenantId, tenantId),
        eq(lots.projectId, projectId),
        eq(lots.id, lotId),
        isNull(lots.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('LOT_NOT_FOUND', 'Lot not found', 404);
  }
}

async function assertEquipment(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  equipmentId: string,
): Promise<void> {
  const [row] = await tx
    .select({ id: equipment.id })
    .from(equipment)
    .where(
      and(
        eq(equipment.tenantId, tenantId),
        eq(equipment.projectId, projectId),
        eq(equipment.id, equipmentId),
        isNull(equipment.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('EQUIPMENT_NOT_FOUND', 'Equipment not found', 404);
  }
}

async function assertStakeholder(
  tx: AppTransaction,
  tenantId: string,
  stakeholderId: string,
): Promise<void> {
  const [row] = await tx
    .select({ id: stakeholders.id })
    .from(stakeholders)
    .where(
      and(
        eq(stakeholders.tenantId, tenantId),
        eq(stakeholders.id, stakeholderId),
        isNull(stakeholders.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('STAKEHOLDER_NOT_FOUND', 'Stakeholder not found', 404);
  }
}

async function assertActiveMember(
  tx: AppTransaction,
  tenantId: string,
  userId: string,
): Promise<void> {
  const [row] = await tx
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      and(
        eq(memberships.tenantId, tenantId),
        eq(memberships.userId, userId),
        eq(memberships.status, 'active'),
        isNull(memberships.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('MEMBERSHIP_NOT_FOUND', 'Member not found in this tenant', 404);
  }
}

async function loadSnagReference(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  snagId: string,
): Promise<{ id: string }> {
  const [row] = await tx
    .select({ id: snags.id })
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
  if (!row) {
    throw new DomainError('SNAG_NOT_FOUND', 'Snag not found', 404);
  }
  return row;
}

export async function createAcceptance(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateAcceptanceInput,
): Promise<AcceptanceRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      if (input.buildingId) await assertBuilding(tx, tenantId, projectId, input.buildingId);
      if (input.zoneId) await assertZone(tx, tenantId, projectId, input.zoneId);
      if (input.lotId) await assertLot(tx, tenantId, projectId, input.lotId);
      if (input.protocolDocumentId) {
        await loadDocumentRow(tx, tenantId, projectId, input.protocolDocumentId);
      }

      const acceptanceId = newId();
      const status = input.status ?? 'planned';
      const actualDate =
        input.actualDate ??
        (['passed', 'with_reservations', 'rejected'].includes(status) ? new Date() : null);
      await tx.insert(acceptances).values({
        id: acceptanceId,
        tenantId,
        projectId,
        reference: input.reference,
        title: input.title,
        type: input.type ?? 'provisional',
        status,
        buildingId: input.buildingId ?? null,
        zoneId: input.zoneId ?? null,
        lotId: input.lotId ?? null,
        plannedDate: input.plannedDate ?? null,
        actualDate,
        participants: (input.participants ?? []).map((participant) => ({ ...participant })),
        notes: input.notes ?? null,
        protocolDocumentId: input.protocolDocumentId ?? null,
        createdBy: userId,
        updatedBy: userId,
      });

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'acceptance.created',
        resourceType: 'acceptance',
        resourceId: acceptanceId,
        after: {
          reference: input.reference,
          title: input.title,
          type: input.type ?? 'provisional',
          status,
        },
      });

      const row = await loadAcceptanceRow(tx, tenantId, projectId, acceptanceId);
      return mapAcceptance(row);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'acceptances_tenant_project_reference_uq')) {
      throw new DomainError(
        'ACCEPTANCE_REFERENCE_TAKEN',
        'An acceptance with this reference already exists',
        409,
      );
    }
    throw error;
  }
}

export async function listAcceptances(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: ListAcceptancesOptions,
): Promise<PageResult<AcceptanceRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(acceptances.tenantId, tenantId),
      eq(acceptances.projectId, projectId),
      isNull(acceptances.deletedAt),
    ];
    if (options.status) {
      conditions.push(eq(acceptances.status, options.status));
    }
    if (options.type) {
      conditions.push(eq(acceptances.type, options.type));
    }
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(
        ilike(acceptances.reference, pattern),
        ilike(acceptances.title, pattern),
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
        .from(acceptances)
        .where(where)
        .orderBy(desc(acceptances.plannedDate), desc(acceptances.id))
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(acceptances)
        .where(where),
    ]);

    const ids = rows.map((row) => row.id);
    const counts =
      ids.length === 0
        ? []
        : await tx
            .select({
              acceptanceId: acceptanceSnags.acceptanceId,
              count: sql<number>`count(*)::int`,
            })
            .from(acceptanceSnags)
            .where(
              and(
                eq(acceptanceSnags.tenantId, tenantId),
                inArray(acceptanceSnags.acceptanceId, ids),
              ),
            )
            .groupBy(acceptanceSnags.acceptanceId);
    const countByAcceptance = new Map(counts.map((row) => [row.acceptanceId, row.count]));

    return {
      items: rows.map((row) => mapAcceptance(row, countByAcceptance.get(row.id) ?? 0)),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function getAcceptance(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  acceptanceId: string,
): Promise<AcceptanceRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const row = await loadAcceptanceRow(tx, tenantId, projectId, acceptanceId);
    const links = await tx
      .select({
        snagId: snags.id,
        reference: snags.reference,
        title: snags.title,
        status: snags.status,
        priority: snags.priority,
        dueDate: snags.dueDate,
      })
      .from(acceptanceSnags)
      .innerJoin(
        snags,
        and(
          eq(snags.tenantId, acceptanceSnags.tenantId),
          eq(snags.projectId, acceptanceSnags.projectId),
          eq(snags.id, acceptanceSnags.snagId),
        ),
      )
      .where(
        and(
          eq(acceptanceSnags.tenantId, tenantId),
          eq(acceptanceSnags.projectId, projectId),
          eq(acceptanceSnags.acceptanceId, acceptanceId),
        ),
      )
      .orderBy(desc(acceptanceSnags.createdAt));

    return {
      ...mapAcceptance(row, links.length),
      snags: links.map((link) => ({
        snagId: link.snagId,
        reference: link.reference,
        title: link.title,
        status: link.status,
        priority: link.priority,
        dueDate: iso(link.dueDate),
      })),
    };
  });
}

export async function updateAcceptance(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  acceptanceId: string,
  input: UpdateAcceptanceInput,
): Promise<AcceptanceRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const before = await loadAcceptanceRow(tx, tenantId, projectId, acceptanceId);
      if (input.buildingId) await assertBuilding(tx, tenantId, projectId, input.buildingId);
      if (input.zoneId) await assertZone(tx, tenantId, projectId, input.zoneId);
      if (input.lotId) await assertLot(tx, tenantId, projectId, input.lotId);
      if (input.protocolDocumentId) {
        await loadDocumentRow(tx, tenantId, projectId, input.protocolDocumentId);
      }

      const values: Partial<typeof acceptances.$inferInsert> = { updatedBy: userId };
      if (input.reference !== undefined) values.reference = input.reference;
      if (input.title !== undefined) values.title = input.title;
      if (input.type !== undefined) values.type = input.type;
      if (input.status !== undefined) values.status = input.status;
      if (input.buildingId !== undefined) values.buildingId = input.buildingId;
      if (input.zoneId !== undefined) values.zoneId = input.zoneId;
      if (input.lotId !== undefined) values.lotId = input.lotId;
      if (input.plannedDate !== undefined) values.plannedDate = input.plannedDate;
      if (input.actualDate !== undefined) values.actualDate = input.actualDate;
      if (input.participants !== undefined) {
        values.participants = input.participants.map((participant) => ({ ...participant }));
      }
      if (input.notes !== undefined) values.notes = input.notes;
      if (input.protocolDocumentId !== undefined) {
        values.protocolDocumentId = input.protocolDocumentId;
      }
      const finalStatus =
        input.status !== undefined &&
        ['passed', 'with_reservations', 'rejected'].includes(input.status);
      if (finalStatus && input.actualDate === undefined && !before.actualDate) {
        values.actualDate = new Date();
      }

      const [after] = await tx
        .update(acceptances)
        .set(values)
        .where(
          and(
            eq(acceptances.tenantId, tenantId),
            eq(acceptances.projectId, projectId),
            eq(acceptances.id, acceptanceId),
          ),
        )
        .returning();
      if (!after) {
        throw new DomainError('ACCEPTANCE_NOT_FOUND', 'Acceptance not found', 404);
      }

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'acceptance.updated',
        resourceType: 'acceptance',
        resourceId: acceptanceId,
        before: { status: before.status, title: before.title, reference: before.reference },
        after: { status: after.status, title: after.title, reference: after.reference },
      });

      return mapAcceptance(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'acceptances_tenant_project_reference_uq')) {
      throw new DomainError(
        'ACCEPTANCE_REFERENCE_TAKEN',
        'An acceptance with this reference already exists',
        409,
      );
    }
    throw error;
  }
}

export async function deleteAcceptance(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  acceptanceId: string,
): Promise<void> {
  await db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadAcceptanceRow(tx, tenantId, projectId, acceptanceId);
    await tx
      .update(acceptances)
      .set({ deletedAt: new Date(), updatedBy: userId })
      .where(
        and(
          eq(acceptances.tenantId, tenantId),
          eq(acceptances.projectId, projectId),
          eq(acceptances.id, acceptanceId),
        ),
      );
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'acceptance.deleted',
      resourceType: 'acceptance',
      resourceId: acceptanceId,
      before: { reference: before.reference, title: before.title, status: before.status },
    });
  });
}

export async function linkAcceptanceSnag(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  acceptanceId: string,
  snagId: string,
): Promise<AcceptanceRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadAcceptanceRow(tx, tenantId, projectId, acceptanceId);
      await loadSnagReference(tx, tenantId, projectId, snagId);
      const linkId = newId();
      await tx.insert(acceptanceSnags).values({
        id: linkId,
        tenantId,
        projectId,
        acceptanceId,
        snagId,
        createdBy: userId,
        updatedBy: userId,
      });
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'acceptance.snag_linked',
        resourceType: 'acceptance',
        resourceId: acceptanceId,
        after: { snagId },
      });
      const row = await loadAcceptanceRow(tx, tenantId, projectId, acceptanceId);
      const [count] = await tx
        .select({ value: sql<number>`count(*)::int` })
        .from(acceptanceSnags)
        .where(
          and(
            eq(acceptanceSnags.tenantId, tenantId),
            eq(acceptanceSnags.projectId, projectId),
            eq(acceptanceSnags.acceptanceId, acceptanceId),
          ),
        );
      return mapAcceptance(row, count?.value ?? 0);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'acceptance_snags_tenant_acceptance_snag_uq')) {
      throw new DomainError(
        'ACCEPTANCE_SNAG_EXISTS',
        'This snag is already linked to the acceptance',
        409,
      );
    }
    throw error;
  }
}

export async function unlinkAcceptanceSnag(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  acceptanceId: string,
  snagId: string,
): Promise<void> {
  await db.withTenant(tenantId, userId, async (tx) => {
    await loadAcceptanceRow(tx, tenantId, projectId, acceptanceId);
    const deleted = await tx
      .delete(acceptanceSnags)
      .where(
        and(
          eq(acceptanceSnags.tenantId, tenantId),
          eq(acceptanceSnags.projectId, projectId),
          eq(acceptanceSnags.acceptanceId, acceptanceId),
          eq(acceptanceSnags.snagId, snagId),
        ),
      )
      .returning({ id: acceptanceSnags.id });
    if (deleted.length === 0) {
      throw new DomainError('ACCEPTANCE_SNAG_NOT_FOUND', 'Snag link not found', 404);
    }
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'acceptance.snag_unlinked',
      resourceType: 'acceptance',
      resourceId: acceptanceId,
      before: { snagId },
    });
  });
}

export async function createWarranty(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateWarrantyInput,
): Promise<WarrantyRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      if (input.buildingId) await assertBuilding(tx, tenantId, projectId, input.buildingId);
      if (input.lotId) await assertLot(tx, tenantId, projectId, input.lotId);
      if (input.equipmentId) await assertEquipment(tx, tenantId, projectId, input.equipmentId);
      if (input.stakeholderId) await assertStakeholder(tx, tenantId, input.stakeholderId);
      if (input.documentId) await loadDocumentRow(tx, tenantId, projectId, input.documentId);

      const warrantyId = newId();
      await tx.insert(warranties).values({
        id: warrantyId,
        tenantId,
        projectId,
        reference: input.reference,
        title: input.title,
        type: input.type ?? 'perfect_completion',
        status: input.status ?? 'active',
        buildingId: input.buildingId ?? null,
        lotId: input.lotId ?? null,
        equipmentId: input.equipmentId ?? null,
        stakeholderId: input.stakeholderId ?? null,
        startDate: input.startDate,
        endDate: input.endDate,
        documentId: input.documentId ?? null,
        notes: input.notes ?? null,
        createdBy: userId,
        updatedBy: userId,
      });

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'warranty.created',
        resourceType: 'warranty',
        resourceId: warrantyId,
        after: {
          reference: input.reference,
          title: input.title,
          type: input.type ?? 'perfect_completion',
          startDate: input.startDate.toISOString(),
          endDate: input.endDate.toISOString(),
        },
      });

      const row = await loadWarrantyRow(tx, tenantId, projectId, warrantyId);
      return mapWarranty(row);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'warranties_tenant_project_reference_uq')) {
      throw new DomainError(
        'WARRANTY_REFERENCE_TAKEN',
        'A warranty with this reference already exists',
        409,
      );
    }
    throw error;
  }
}

export async function listWarranties(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: ListWarrantiesOptions,
): Promise<PageResult<WarrantyRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(warranties.tenantId, tenantId),
      eq(warranties.projectId, projectId),
      isNull(warranties.deletedAt),
    ];
    if (options.status) conditions.push(eq(warranties.status, options.status));
    if (options.type) conditions.push(eq(warranties.type, options.type));
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(ilike(warranties.reference, pattern), ilike(warranties.title, pattern));
      if (search) conditions.push(search);
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(warranties)
        .where(where)
        .orderBy(warranties.endDate, warranties.id)
        .limit(options.pageSize)
        .offset(offset),
      tx.select({ count: sql<number>`count(*)::int` }).from(warranties).where(where),
    ]);
    return {
      items: rows.map(mapWarranty),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function getWarranty(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  warrantyId: string,
): Promise<WarrantyRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const row = await loadWarrantyRow(tx, tenantId, projectId, warrantyId);
    return mapWarranty(row);
  });
}

export async function updateWarranty(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  warrantyId: string,
  input: UpdateWarrantyInput,
): Promise<WarrantyRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const before = await loadWarrantyRow(tx, tenantId, projectId, warrantyId);
      if (input.buildingId) await assertBuilding(tx, tenantId, projectId, input.buildingId);
      if (input.lotId) await assertLot(tx, tenantId, projectId, input.lotId);
      if (input.equipmentId) await assertEquipment(tx, tenantId, projectId, input.equipmentId);
      if (input.stakeholderId) await assertStakeholder(tx, tenantId, input.stakeholderId);
      if (input.documentId) await loadDocumentRow(tx, tenantId, projectId, input.documentId);

      const startDate = input.startDate ?? before.startDate;
      const endDate = input.endDate ?? before.endDate;
      if (endDate < startDate) {
        throw new DomainError(
          'VALIDATION_FAILED',
          'End date must be on or after the start date',
          400,
        );
      }

      const values: Partial<typeof warranties.$inferInsert> = { updatedBy: userId };
      if (input.reference !== undefined) values.reference = input.reference;
      if (input.title !== undefined) values.title = input.title;
      if (input.type !== undefined) values.type = input.type;
      if (input.status !== undefined) values.status = input.status;
      if (input.buildingId !== undefined) values.buildingId = input.buildingId;
      if (input.lotId !== undefined) values.lotId = input.lotId;
      if (input.equipmentId !== undefined) values.equipmentId = input.equipmentId;
      if (input.stakeholderId !== undefined) values.stakeholderId = input.stakeholderId;
      if (input.startDate !== undefined) values.startDate = input.startDate;
      if (input.endDate !== undefined) values.endDate = input.endDate;
      if (input.documentId !== undefined) values.documentId = input.documentId;
      if (input.notes !== undefined) values.notes = input.notes;

      const [after] = await tx
        .update(warranties)
        .set(values)
        .where(
          and(
            eq(warranties.tenantId, tenantId),
            eq(warranties.projectId, projectId),
            eq(warranties.id, warrantyId),
          ),
        )
        .returning();
      if (!after) {
        throw new DomainError('WARRANTY_NOT_FOUND', 'Warranty not found', 404);
      }
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'warranty.updated',
        resourceType: 'warranty',
        resourceId: warrantyId,
        before: { reference: before.reference, status: before.status },
        after: { reference: after.reference, status: after.status },
      });
      return mapWarranty(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'warranties_tenant_project_reference_uq')) {
      throw new DomainError(
        'WARRANTY_REFERENCE_TAKEN',
        'A warranty with this reference already exists',
        409,
      );
    }
    throw error;
  }
}

export async function deleteWarranty(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  warrantyId: string,
): Promise<void> {
  await db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadWarrantyRow(tx, tenantId, projectId, warrantyId);
    await tx
      .update(warranties)
      .set({ deletedAt: new Date(), updatedBy: userId })
      .where(
        and(
          eq(warranties.tenantId, tenantId),
          eq(warranties.projectId, projectId),
          eq(warranties.id, warrantyId),
        ),
      );
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'warranty.deleted',
      resourceType: 'warranty',
      resourceId: warrantyId,
      before: { reference: before.reference, title: before.title },
    });
  });
}

export async function createMaintenance(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateMaintenanceInput,
): Promise<MaintenanceRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const project = await loadProjectRow(tx, tenantId, projectId);
      if (input.buildingId) await assertBuilding(tx, tenantId, projectId, input.buildingId);
      if (input.lotId) await assertLot(tx, tenantId, projectId, input.lotId);
      if (input.equipmentId) await assertEquipment(tx, tenantId, projectId, input.equipmentId);
      if (input.assignedTo) await assertActiveMember(tx, tenantId, input.assignedTo);
      if (input.reportDocumentId) {
        await loadDocumentRow(tx, tenantId, projectId, input.reportDocumentId);
      }

      const maintenanceId = newId();
      await tx.insert(maintenanceInterventions).values({
        id: maintenanceId,
        tenantId,
        projectId,
        reference: input.reference,
        title: input.title,
        type: input.type ?? 'corrective',
        status: input.status ?? 'planned',
        buildingId: input.buildingId ?? null,
        lotId: input.lotId ?? null,
        equipmentId: input.equipmentId ?? null,
        scheduledDate: input.scheduledDate ?? null,
        completedDate: input.completedDate ?? null,
        technician: input.technician ?? null,
        assignedTo: input.assignedTo ?? null,
        cost: input.cost ?? '0',
        currency: input.currency ?? project.currency,
        description: input.description ?? null,
        reportDocumentId: input.reportDocumentId ?? null,
        notes: input.notes ?? null,
        createdBy: userId,
        updatedBy: userId,
      });

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'maintenance.created',
        resourceType: 'maintenance_intervention',
        resourceId: maintenanceId,
        after: {
          reference: input.reference,
          title: input.title,
          type: input.type ?? 'corrective',
          status: input.status ?? 'planned',
        },
      });

      const row = await loadMaintenanceRow(tx, tenantId, projectId, maintenanceId);
      return mapMaintenance(row);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'maintenance_interventions_tenant_project_reference_uq')) {
      throw new DomainError(
        'MAINTENANCE_REFERENCE_TAKEN',
        'A maintenance intervention with this reference already exists',
        409,
      );
    }
    throw error;
  }
}

export async function listMaintenance(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: ListMaintenanceOptions,
): Promise<PageResult<MaintenanceRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(maintenanceInterventions.tenantId, tenantId),
      eq(maintenanceInterventions.projectId, projectId),
      isNull(maintenanceInterventions.deletedAt),
    ];
    if (options.status) {
      conditions.push(eq(maintenanceInterventions.status, options.status));
    }
    if (options.type) {
      conditions.push(eq(maintenanceInterventions.type, options.type));
    }
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(
        ilike(maintenanceInterventions.reference, pattern),
        ilike(maintenanceInterventions.title, pattern),
      );
      if (search) conditions.push(search);
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(maintenanceInterventions)
        .where(where)
        .orderBy(desc(maintenanceInterventions.scheduledDate), desc(maintenanceInterventions.id))
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(maintenanceInterventions)
        .where(where),
    ]);
    return {
      items: rows.map(mapMaintenance),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function getMaintenance(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  maintenanceId: string,
): Promise<MaintenanceRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const row = await loadMaintenanceRow(tx, tenantId, projectId, maintenanceId);
    return mapMaintenance(row);
  });
}

export async function updateMaintenance(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  maintenanceId: string,
  input: UpdateMaintenanceInput,
): Promise<MaintenanceRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const before = await loadMaintenanceRow(tx, tenantId, projectId, maintenanceId);
      if (input.buildingId) await assertBuilding(tx, tenantId, projectId, input.buildingId);
      if (input.lotId) await assertLot(tx, tenantId, projectId, input.lotId);
      if (input.equipmentId) await assertEquipment(tx, tenantId, projectId, input.equipmentId);
      if (input.assignedTo) await assertActiveMember(tx, tenantId, input.assignedTo);
      if (input.reportDocumentId) {
        await loadDocumentRow(tx, tenantId, projectId, input.reportDocumentId);
      }

      const values: Partial<typeof maintenanceInterventions.$inferInsert> = {
        updatedBy: userId,
      };
      if (input.reference !== undefined) values.reference = input.reference;
      if (input.title !== undefined) values.title = input.title;
      if (input.type !== undefined) values.type = input.type;
      if (input.status !== undefined) values.status = input.status;
      if (input.buildingId !== undefined) values.buildingId = input.buildingId;
      if (input.lotId !== undefined) values.lotId = input.lotId;
      if (input.equipmentId !== undefined) values.equipmentId = input.equipmentId;
      if (input.scheduledDate !== undefined) values.scheduledDate = input.scheduledDate;
      if (input.completedDate !== undefined) values.completedDate = input.completedDate;
      if (input.technician !== undefined) values.technician = input.technician;
      if (input.assignedTo !== undefined) values.assignedTo = input.assignedTo;
      if (input.cost !== undefined) values.cost = input.cost;
      if (input.currency !== undefined) values.currency = input.currency;
      if (input.description !== undefined) values.description = input.description;
      if (input.reportDocumentId !== undefined) {
        values.reportDocumentId = input.reportDocumentId;
      }
      if (input.notes !== undefined) values.notes = input.notes;
      if (input.status === 'completed' && input.completedDate === undefined && !before.completedDate) {
        values.completedDate = new Date();
      }

      const [after] = await tx
        .update(maintenanceInterventions)
        .set(values)
        .where(
          and(
            eq(maintenanceInterventions.tenantId, tenantId),
            eq(maintenanceInterventions.projectId, projectId),
            eq(maintenanceInterventions.id, maintenanceId),
          ),
        )
        .returning();
      if (!after) {
        throw new DomainError('MAINTENANCE_NOT_FOUND', 'Maintenance intervention not found', 404);
      }
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'maintenance.updated',
        resourceType: 'maintenance_intervention',
        resourceId: maintenanceId,
        before: { reference: before.reference, status: before.status },
        after: { reference: after.reference, status: after.status },
      });
      return mapMaintenance(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'maintenance_interventions_tenant_project_reference_uq')) {
      throw new DomainError(
        'MAINTENANCE_REFERENCE_TAKEN',
        'A maintenance intervention with this reference already exists',
        409,
      );
    }
    throw error;
  }
}

export async function deleteMaintenance(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  maintenanceId: string,
): Promise<void> {
  await db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadMaintenanceRow(tx, tenantId, projectId, maintenanceId);
    await tx
      .update(maintenanceInterventions)
      .set({ deletedAt: new Date(), updatedBy: userId })
      .where(
        and(
          eq(maintenanceInterventions.tenantId, tenantId),
          eq(maintenanceInterventions.projectId, projectId),
          eq(maintenanceInterventions.id, maintenanceId),
        ),
      );
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'maintenance.deleted',
      resourceType: 'maintenance_intervention',
      resourceId: maintenanceId,
      before: { reference: before.reference, title: before.title },
    });
  });
}

export async function createLibraryResource(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateLibraryResourceInput,
): Promise<LibraryResourceRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    if (input.fileId) await loadFileRow(tx, tenantId, projectId, input.fileId);

    const resourceId = newId();
    await tx.insert(libraryResources).values({
      id: resourceId,
      tenantId,
      projectId,
      title: input.title,
      reference: input.reference ?? null,
      category: input.category ?? 'guide',
      status: input.status ?? 'published',
      issuer: input.issuer ?? null,
      version: input.version ?? null,
      language: input.language ?? 'fr',
      tags: [...(input.tags ?? [])],
      summary: input.summary ?? null,
      fileId: input.fileId ?? null,
      externalUrl: input.externalUrl ?? null,
      publishedAt: input.publishedAt ?? null,
      createdBy: userId,
      updatedBy: userId,
    });

    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'library_resource.created',
      resourceType: 'library_resource',
      resourceId,
      after: {
        title: input.title,
        category: input.category ?? 'guide',
        status: input.status ?? 'published',
      },
    });

    const row = await loadLibraryResourceRow(tx, tenantId, projectId, resourceId);
    return mapLibraryResource(row);
  });
}

export async function listLibraryResources(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: ListLibraryResourcesOptions,
): Promise<PageResult<LibraryResourceRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(libraryResources.tenantId, tenantId),
      eq(libraryResources.projectId, projectId),
      isNull(libraryResources.deletedAt),
    ];
    if (options.category) conditions.push(eq(libraryResources.category, options.category));
    if (options.status) conditions.push(eq(libraryResources.status, options.status));
    if (options.language) conditions.push(eq(libraryResources.language, options.language));
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(
        ilike(libraryResources.title, pattern),
        ilike(libraryResources.reference, pattern),
        ilike(libraryResources.issuer, pattern),
      );
      if (search) conditions.push(search);
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(libraryResources)
        .where(where)
        .orderBy(libraryResources.title, libraryResources.id)
        .limit(options.pageSize)
        .offset(offset),
      tx.select({ count: sql<number>`count(*)::int` }).from(libraryResources).where(where),
    ]);
    return {
      items: rows.map(mapLibraryResource),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function getLibraryResource(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  resourceId: string,
): Promise<LibraryResourceRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const row = await loadLibraryResourceRow(tx, tenantId, projectId, resourceId);
    return mapLibraryResource(row);
  });
}

export async function updateLibraryResource(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  resourceId: string,
  input: UpdateLibraryResourceInput,
): Promise<LibraryResourceRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadLibraryResourceRow(tx, tenantId, projectId, resourceId);
    if (input.fileId) await loadFileRow(tx, tenantId, projectId, input.fileId);

    const values: Partial<typeof libraryResources.$inferInsert> = { updatedBy: userId };
    if (input.title !== undefined) values.title = input.title;
    if (input.reference !== undefined) values.reference = input.reference;
    if (input.category !== undefined) values.category = input.category;
    if (input.status !== undefined) values.status = input.status;
    if (input.issuer !== undefined) values.issuer = input.issuer;
    if (input.version !== undefined) values.version = input.version;
    if (input.language !== undefined) values.language = input.language;
    if (input.tags !== undefined) values.tags = [...input.tags];
    if (input.summary !== undefined) values.summary = input.summary;
    if (input.fileId !== undefined) values.fileId = input.fileId;
    if (input.externalUrl !== undefined) values.externalUrl = input.externalUrl;
    if (input.publishedAt !== undefined) values.publishedAt = input.publishedAt;

    const [after] = await tx
      .update(libraryResources)
      .set(values)
      .where(
        and(
          eq(libraryResources.tenantId, tenantId),
          eq(libraryResources.projectId, projectId),
          eq(libraryResources.id, resourceId),
        ),
      )
      .returning();
    if (!after) {
      throw new DomainError('LIBRARY_RESOURCE_NOT_FOUND', 'Library resource not found', 404);
    }
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'library_resource.updated',
      resourceType: 'library_resource',
      resourceId,
      before: { title: before.title, category: before.category, status: before.status },
      after: { title: after.title, category: after.category, status: after.status },
    });
    return mapLibraryResource(after);
  });
}

export async function deleteLibraryResource(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  resourceId: string,
): Promise<void> {
  await db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadLibraryResourceRow(tx, tenantId, projectId, resourceId);
    await tx
      .update(libraryResources)
      .set({ deletedAt: new Date(), updatedBy: userId })
      .where(
        and(
          eq(libraryResources.tenantId, tenantId),
          eq(libraryResources.projectId, projectId),
          eq(libraryResources.id, resourceId),
        ),
      );
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'library_resource.deleted',
      resourceType: 'library_resource',
      resourceId,
      before: { title: before.title, category: before.category },
    });
  });
}

export async function createApiKey(
  db: Database,
  tenantId: string,
  userId: string,
  input: CreateApiKeyInput,
): Promise<CreatedApiKey> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const apiKeyId = newId();
      const prefix = `p01_${randomBytes(6).toString('hex')}`;
      const token = `${prefix}_${randomBytes(24).toString('base64url')}`;
      const keyHash = createHash('sha256').update(token).digest('hex');

      await tx.insert(apiKeys).values({
        id: apiKeyId,
        tenantId,
        name: input.name,
        prefix,
        keyHash,
        scopes: [...(input.scopes ?? [])],
        expiresAt: input.expiresAt ?? null,
        createdBy: userId,
        updatedBy: userId,
      });

      await appendAudit(tx, {
        tenantId,
        actorUserId: userId,
        action: 'api_key.created',
        resourceType: 'api_key',
        resourceId: apiKeyId,
        after: { name: input.name, prefix, scopes: [...(input.scopes ?? [])] },
      });

      const row = await loadApiKeyRow(tx, tenantId, apiKeyId);
      return { apiKey: mapApiKey(row), token };
    });
  } catch (error) {
    if (isUniqueViolation(error, 'api_keys_prefix_uq')) {
      throw new DomainError('CONFLICT', 'Could not allocate a unique API key prefix', 409);
    }
    throw error;
  }
}

export async function listApiKeys(
  db: Database,
  tenantId: string,
  userId: string,
  options: ListApiKeysOptions,
): Promise<PageResult<ApiKeyRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const conditions = [eq(apiKeys.tenantId, tenantId), isNull(apiKeys.deletedAt)];
    if (!options.includeRevoked) {
      conditions.push(isNull(apiKeys.revokedAt));
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(apiKeys)
        .where(where)
        .orderBy(desc(apiKeys.createdAt), desc(apiKeys.id))
        .limit(options.pageSize)
        .offset(offset),
      tx.select({ count: sql<number>`count(*)::int` }).from(apiKeys).where(where),
    ]);
    return {
      items: rows.map(mapApiKey),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function revokeApiKey(
  db: Database,
  tenantId: string,
  userId: string,
  apiKeyId: string,
): Promise<ApiKeyRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadApiKeyRow(tx, tenantId, apiKeyId);
    if (before.revokedAt) {
      throw new DomainError('API_KEY_REVOKED', 'API key is already revoked', 409);
    }
    const [after] = await tx
      .update(apiKeys)
      .set({ revokedAt: new Date(), updatedBy: userId })
      .where(and(eq(apiKeys.tenantId, tenantId), eq(apiKeys.id, apiKeyId)))
      .returning();
    if (!after) {
      throw new DomainError('API_KEY_NOT_FOUND', 'API key not found', 404);
    }
    await appendAudit(tx, {
      tenantId,
      actorUserId: userId,
      action: 'api_key.revoked',
      resourceType: 'api_key',
      resourceId: apiKeyId,
      before: { name: before.name, prefix: before.prefix },
      after: { revokedAt: after.revokedAt?.toISOString() ?? null },
    });
    return mapApiKey(after);
  });
}

/**
 * Resolves an API key token to its tenant, actor and scopes. The lookup runs
 * through a SECURITY DEFINER function because the caller has no tenant context
 * yet, and the token hash is the only selector.
 */
export async function authenticateApiKey(
  db: Database,
  token: string,
): Promise<ApiKeyPrincipal | null> {
  const keyHash = createHash('sha256').update(token).digest('hex');
  const result = await db.app.execute(sql`
    select api_key_id, tenant_id, created_by, scopes, expires_at, revoked_at
    from app.resolve_api_key(${keyHash})
  `);
  const row = result.rows[0] as
    | {
        api_key_id: string;
        tenant_id: string;
        created_by: string | null;
        scopes: unknown;
        expires_at: Date | string | null;
        revoked_at: Date | string | null;
      }
    | undefined;
  if (!row || !row.created_by || row.revoked_at) {
    return null;
  }
  if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) {
    return null;
  }
  const scopes = Array.isArray(row.scopes)
    ? row.scopes.filter((scope): scope is string => typeof scope === 'string')
    : [];
  await db.app.execute(sql`select app.touch_api_key(${row.api_key_id}::uuid)`);
  return {
    apiKeyId: row.api_key_id,
    tenantId: row.tenant_id,
    userId: row.created_by,
    scopes,
  };
}

export async function getBuildingPassport(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<BuildingPassportRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const project = await loadProjectRow(tx, tenantId, projectId);

    const [buildingCount, floorCount, zoneCount, roomCount, lotCount] = await Promise.all([
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(buildings)
        .where(
          and(
            eq(buildings.tenantId, tenantId),
            eq(buildings.projectId, projectId),
            isNull(buildings.deletedAt),
          ),
        ),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(floors)
        .innerJoin(
          buildings,
          and(eq(buildings.tenantId, floors.tenantId), eq(buildings.id, floors.buildingId)),
        )
        .where(
          and(
            eq(buildings.tenantId, tenantId),
            eq(buildings.projectId, projectId),
            isNull(floors.deletedAt),
            isNull(buildings.deletedAt),
          ),
        ),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(zones)
        .where(
          and(
            eq(zones.tenantId, tenantId),
            eq(zones.projectId, projectId),
            isNull(zones.deletedAt),
          ),
        ),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(rooms)
        .where(
          and(
            eq(rooms.tenantId, tenantId),
            eq(rooms.projectId, projectId),
            isNull(rooms.deletedAt),
          ),
        ),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(lots)
        .where(
          and(
            eq(lots.tenantId, tenantId),
            eq(lots.projectId, projectId),
            isNull(lots.deletedAt),
          ),
        ),
    ]);

    const [documentCounts] = await tx
      .select({
        total: sql<number>`count(*)::int`,
        plans: sql<number>`(count(*) filter (where ${documents.type} = 'plan'))::int`,
        reports: sql<number>`(count(*) filter (where ${documents.type} = 'report'))::int`,
        certificates: sql<number>`(count(*) filter (where ${documents.type} = 'certificate'))::int`,
      })
      .from(documents)
      .where(
        and(
          eq(documents.tenantId, tenantId),
          eq(documents.projectId, projectId),
          isNull(documents.deletedAt),
        ),
      );

    const [snagCounts] = await tx
      .select({
        open: sql<number>`(count(*) filter (where ${snags.status} in ('open', 'raised')))::int`,
      })
      .from(snags)
      .where(
        and(
          eq(snags.tenantId, tenantId),
          eq(snags.projectId, projectId),
          isNull(snags.deletedAt),
        ),
      );

    const [equipmentRows, warrantyRows, maintenanceRows, acceptanceRows] = await Promise.all([
      tx
        .select({
          id: equipment.id,
          code: equipment.code,
          name: equipment.name,
          category: equipment.category,
          status: equipment.status,
          location: equipment.location,
        })
        .from(equipment)
        .where(
          and(
            eq(equipment.tenantId, tenantId),
            eq(equipment.projectId, projectId),
            isNull(equipment.deletedAt),
          ),
        )
        .orderBy(equipment.name, equipment.id)
        .limit(100),
      tx
        .select()
        .from(warranties)
        .where(
          and(
            eq(warranties.tenantId, tenantId),
            eq(warranties.projectId, projectId),
            eq(warranties.status, 'active'),
            isNull(warranties.deletedAt),
          ),
        )
        .orderBy(warranties.endDate, warranties.id)
        .limit(20),
      tx
        .select()
        .from(maintenanceInterventions)
        .where(
          and(
            eq(maintenanceInterventions.tenantId, tenantId),
            eq(maintenanceInterventions.projectId, projectId),
            inArray(maintenanceInterventions.status, ['planned', 'in_progress']),
            isNull(maintenanceInterventions.deletedAt),
          ),
        )
        .orderBy(maintenanceInterventions.scheduledDate, maintenanceInterventions.id)
        .limit(20),
      tx
        .select()
        .from(acceptances)
        .where(
          and(
            eq(acceptances.tenantId, tenantId),
            eq(acceptances.projectId, projectId),
            isNull(acceptances.deletedAt),
          ),
        )
        .orderBy(desc(acceptances.plannedDate), desc(acceptances.id))
        .limit(20),
    ]);

    return {
      project: {
        id: project.id,
        code: project.code,
        name: project.name,
        status: project.status,
        currency: project.currency,
        siteAddress: project.siteAddress,
        plannedStartDate: iso(project.plannedStartDate),
        plannedEndDate: iso(project.plannedEndDate),
      },
      structure: {
        buildings: buildingCount[0]?.count ?? 0,
        floors: floorCount[0]?.count ?? 0,
        zones: zoneCount[0]?.count ?? 0,
        rooms: roomCount[0]?.count ?? 0,
        lots: lotCount[0]?.count ?? 0,
      },
      documents: {
        total: documentCounts?.total ?? 0,
        plans: documentCounts?.plans ?? 0,
        reports: documentCounts?.reports ?? 0,
        certificates: documentCounts?.certificates ?? 0,
      },
      quality: { openSnags: snagCounts?.open ?? 0 },
      equipment: equipmentRows.map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        category: row.category,
        status: row.status,
        location: row.location,
      })),
      warranties: warrantyRows.map(mapWarranty),
      maintenance: maintenanceRows.map(mapMaintenance),
      acceptances: acceptanceRows.map((row) => mapAcceptance(row)),
      generatedAt: new Date().toISOString(),
    };
  });
}
