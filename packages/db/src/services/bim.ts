import { detectClashes, type BimBounds, type ClashElement, type PointCloudSummary } from '@p01/bim';
import {
  BIM_ELEMENT_STATUS_COLORS,
  DomainError,
  newId,
  type BimClashSeverity,
  type BimClashStatus,
  type BimDiscipline,
  type BimModelStatus,
  type ScheduleActivityStatus,
  type SnagPriority,
} from '@p01/shared';
import { and, asc, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { AppTransaction, Database } from '../database';
import {
  bimClashes,
  bimElementLinks,
  bimElements,
  bimModels,
  bimPointClouds,
  bimProgressRenders,
  buildings,
  files,
  scheduleActivities,
  type BimBoundsJson,
} from '../schema';
import { appendAudit } from './audit';
import { createSnagInTransaction } from './field';
import type { PageResult } from './pagination';
import { isUniqueViolation, loadProjectRow } from './projects';

const INSERT_CHUNK_SIZE = 500;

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
  readonly bounds: BimBoundsJson | null;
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
  readonly bounds: BimBoundsJson | null;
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
  readonly bounds: BimBoundsJson | null;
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

export interface CreateBimModelInput {
  readonly fileId: string;
  readonly name: string;
  readonly discipline?: BimDiscipline;
  readonly buildingId?: string | null;
}

export interface UpdateBimModelInput {
  readonly name?: string;
  readonly discipline?: BimDiscipline;
  readonly buildingId?: string | null;
}

export interface CreateBimPointCloudInput {
  readonly fileId: string;
  readonly name: string;
}

export interface ImportedBimElement {
  readonly expressId: number;
  readonly globalId: string | null;
  readonly ifcType: string;
  readonly name: string | null;
  readonly storeyExpressId: number | null;
  readonly storeyName: string | null;
  readonly buildingName: string | null;
  readonly quantities: Readonly<Record<string, number>>;
  readonly properties: Readonly<Record<string, string | number | boolean | null>>;
  readonly bounds: BimBounds | null;
}

export interface ImportBimModelPayload {
  readonly schema: string | null;
  readonly projectName: string | null;
  readonly storeyCount: number;
  readonly bounds: BimBounds | null;
  readonly elements: readonly ImportedBimElement[];
}

export interface ListBimModelsOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly search?: string;
  readonly status?: BimModelStatus;
  readonly discipline?: BimDiscipline;
  readonly buildingId?: string;
}

export interface ListBimElementsOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly modelId?: string;
  readonly buildingId?: string;
  readonly storeyExpressId?: number;
  readonly ifcType?: string;
  readonly search?: string;
  readonly linked?: boolean;
}

export interface ListBimClashesOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly status?: BimClashStatus;
  readonly severity?: BimClashSeverity;
  readonly modelId?: string;
}

export interface DetectClashesResult {
  readonly modelAId: string;
  readonly modelBId: string;
  readonly detected: number;
  readonly inserted: number;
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
  readonly bounds: BimBoundsJson | null;
  readonly activities: readonly FourDElementActivity[];
  readonly startDate: string | null;
  readonly endDate: string | null;
  readonly progress: number;
  readonly status: ScheduleActivityStatus | 'unlinked';
  readonly color: string;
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

type BimModelRow = typeof bimModels.$inferSelect;
type BimElementRow = typeof bimElements.$inferSelect;
type BimClashRow = typeof bimClashes.$inferSelect;
type BimPointCloudRow = typeof bimPointClouds.$inferSelect;
type BimProgressRenderRow = typeof bimProgressRenders.$inferSelect;

function mapModel(row: BimModelRow): BimModelRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    buildingId: row.buildingId,
    fileId: row.fileId,
    name: row.name,
    discipline: row.discipline,
    schema: row.schema,
    status: row.status,
    projectName: row.projectName,
    elementCount: row.elementCount,
    storeyCount: row.storeyCount,
    bounds: row.bounds ?? null,
    processingError: row.processingError,
    processedAt: row.processedAt?.toISOString() ?? null,
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapElement(row: BimElementRow): BimElementRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    modelId: row.modelId,
    buildingId: row.buildingId,
    expressId: row.expressId,
    globalId: row.globalId,
    ifcType: row.ifcType,
    name: row.name,
    storeyExpressId: row.storeyExpressId,
    storeyName: row.storeyName,
    quantities: row.quantities,
    properties: row.properties,
    bounds: row.bounds ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapClash(
  row: BimClashRow,
  elementA?: { ifcType: string; name: string | null } | null,
  elementB?: { ifcType: string; name: string | null } | null,
): BimClashRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    modelAId: row.modelAId,
    modelBId: row.modelBId,
    elementAId: row.elementAId,
    elementBId: row.elementBId,
    elementAType: elementA?.ifcType ?? null,
    elementAName: elementA?.name ?? null,
    elementBType: elementB?.ifcType ?? null,
    elementBName: elementB?.name ?? null,
    overlapVolume: row.overlapVolume,
    severity: row.severity,
    status: row.status,
    snagId: row.snagId,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapPointCloud(row: BimPointCloudRow): BimPointCloudRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    fileId: row.fileId,
    name: row.name,
    format: row.format,
    pointCount: row.pointCount,
    bounds: row.bounds ?? null,
    status: row.status,
    errorMessage: row.errorMessage,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapProgressRender(row: BimProgressRenderRow): BimProgressRenderRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    name: row.name,
    startDate: row.startDate.toISOString(),
    endDate: row.endDate.toISOString(),
    frameCount: row.frameCount,
    fileId: row.fileId,
    status: row.status,
    errorMessage: row.errorMessage,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function loadModelRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  modelId: string,
): Promise<BimModelRow> {
  const [row] = await tx
    .select()
    .from(bimModels)
    .where(
      and(
        eq(bimModels.tenantId, tenantId),
        eq(bimModels.projectId, projectId),
        eq(bimModels.id, modelId),
        isNull(bimModels.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('BIM_MODEL_NOT_FOUND', 'BIM model not found', 404, { modelId });
  }
  return row;
}

async function loadElementRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  elementId: string,
): Promise<BimElementRow> {
  const [row] = await tx
    .select()
    .from(bimElements)
    .where(
      and(
        eq(bimElements.tenantId, tenantId),
        eq(bimElements.projectId, projectId),
        eq(bimElements.id, elementId),
        isNull(bimElements.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('BIM_ELEMENT_NOT_FOUND', 'BIM element not found', 404, { elementId });
  }
  return row;
}

async function loadClashRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  clashId: string,
): Promise<BimClashRow> {
  const [row] = await tx
    .select()
    .from(bimClashes)
    .where(
      and(
        eq(bimClashes.tenantId, tenantId),
        eq(bimClashes.projectId, projectId),
        eq(bimClashes.id, clashId),
        isNull(bimClashes.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('BIM_CLASH_NOT_FOUND', 'BIM clash not found', 404, { clashId });
  }
  return row;
}

async function loadPointCloudRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  pointCloudId: string,
): Promise<BimPointCloudRow> {
  const [row] = await tx
    .select()
    .from(bimPointClouds)
    .where(
      and(
        eq(bimPointClouds.tenantId, tenantId),
        eq(bimPointClouds.projectId, projectId),
        eq(bimPointClouds.id, pointCloudId),
        isNull(bimPointClouds.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('BIM_POINT_CLOUD_NOT_FOUND', 'Point cloud not found', 404, {
      pointCloudId,
    });
  }
  return row;
}

async function loadProgressRenderRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  renderId: string,
): Promise<BimProgressRenderRow> {
  const [row] = await tx
    .select()
    .from(bimProgressRenders)
    .where(
      and(
        eq(bimProgressRenders.tenantId, tenantId),
        eq(bimProgressRenders.projectId, projectId),
        eq(bimProgressRenders.id, renderId),
        isNull(bimProgressRenders.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('BIM_PROGRESS_RENDER_NOT_FOUND', '4D render not found', 404, {
      renderId,
    });
  }
  return row;
}

async function loadCleanFile(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  fileId: string,
): Promise<{ id: string; originalName: string; contentType: string }> {
  const [file] = await tx
    .select({
      id: files.id,
      originalName: files.originalName,
      contentType: files.contentType,
      scanStatus: files.scanStatus,
    })
    .from(files)
    .where(
      and(
        eq(files.tenantId, tenantId),
        eq(files.projectId, projectId),
        eq(files.id, fileId),
        isNull(files.deletedAt),
      ),
    )
    .limit(1);
  if (!file) {
    throw new DomainError('FILE_NOT_FOUND', 'File not found', 404, { fileId });
  }
  if (file.scanStatus !== 'clean') {
    throw new DomainError(
      'BIM_MODEL_FILE_NOT_CLEAN',
      'The BIM file has not passed the antivirus scan',
      409,
      {
        fileId,
        scanStatus: file.scanStatus,
      },
    );
  }
  return { id: file.id, originalName: file.originalName, contentType: file.contentType };
}

async function assertBuilding(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  buildingId: string | null | undefined,
): Promise<void> {
  if (!buildingId) {
    return;
  }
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
    throw new DomainError('BUILDING_NOT_FOUND', 'Building not found', 404, { buildingId });
  }
}

export async function listBimModels(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: ListBimModelsOptions,
): Promise<PageResult<BimModelRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(bimModels.tenantId, tenantId),
      eq(bimModels.projectId, projectId),
      isNull(bimModels.deletedAt),
    ];
    if (options.status) {
      conditions.push(eq(bimModels.status, options.status));
    }
    if (options.discipline) {
      conditions.push(eq(bimModels.discipline, options.discipline));
    }
    if (options.buildingId) {
      conditions.push(eq(bimModels.buildingId, options.buildingId));
    }
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(ilike(bimModels.name, pattern), ilike(bimModels.projectName, pattern));
      if (search) {
        conditions.push(search);
      }
    }
    const where = and(...conditions);
    const [rows, totals] = await Promise.all([
      tx
        .select()
        .from(bimModels)
        .where(where)
        .orderBy(desc(bimModels.createdAt), bimModels.id)
        .limit(options.pageSize)
        .offset((options.page - 1) * options.pageSize),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(bimModels)
        .where(where),
    ]);
    return {
      items: rows.map(mapModel),
      page: options.page,
      pageSize: options.pageSize,
      total: totals[0]?.count ?? 0,
    };
  });
}

export async function getBimModel(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  modelId: string,
): Promise<BimModelRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const row = await loadModelRow(tx, tenantId, projectId, modelId);
    return mapModel(row);
  });
}

export async function createBimModel(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateBimModelInput,
): Promise<BimModelRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      await loadCleanFile(tx, tenantId, projectId, input.fileId);
      await assertBuilding(tx, tenantId, projectId, input.buildingId);

      const modelId = newId();
      await tx.insert(bimModels).values({
        id: modelId,
        tenantId,
        projectId,
        buildingId: input.buildingId ?? null,
        fileId: input.fileId,
        name: input.name,
        discipline: input.discipline ?? 'other',
        status: 'processing',
        createdBy: userId,
        updatedBy: userId,
      });
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'bim_model.created',
        resourceType: 'bim_model',
        resourceId: modelId,
        after: {
          name: input.name,
          discipline: input.discipline ?? 'other',
          fileId: input.fileId,
          status: 'processing',
        },
      });
      return mapModel(await loadModelRow(tx, tenantId, projectId, modelId));
    });
  } catch (error) {
    if (isUniqueViolation(error, 'bim_models_tenant_project_file_uq')) {
      throw new DomainError(
        'FILE_ALREADY_LINKED',
        'This file is already imported as a BIM model',
        409,
      );
    }
    throw error;
  }
}

export async function completeBimModelImport(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  modelId: string,
  payload: ImportBimModelPayload,
): Promise<BimModelRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const model = await loadModelRow(tx, tenantId, projectId, modelId);
    if (model.status === 'ready') {
      throw new DomainError('CONFLICT', 'The BIM model has already been imported', 409, {
        modelId,
      });
    }
    if (model.status === 'failed') {
      await tx
        .delete(bimElements)
        .where(
          and(
            eq(bimElements.tenantId, tenantId),
            eq(bimElements.projectId, projectId),
            eq(bimElements.modelId, modelId),
          ),
        );
    }

    const buildingRows = await tx
      .select({ id: buildings.id, name: buildings.name })
      .from(buildings)
      .where(
        and(
          eq(buildings.tenantId, tenantId),
          eq(buildings.projectId, projectId),
          isNull(buildings.deletedAt),
        ),
      );
    const buildingsByName = new Map(
      buildingRows.map((row) => [row.name.trim().toLowerCase(), row.id] as const),
    );

    const rows = payload.elements.map((element) => {
      const matched = element.buildingName
        ? buildingsByName.get(element.buildingName.trim().toLowerCase())
        : undefined;
      return {
        id: newId(),
        tenantId,
        projectId,
        modelId,
        buildingId: matched ?? model.buildingId ?? null,
        expressId: element.expressId,
        globalId: element.globalId,
        ifcType: element.ifcType,
        name: element.name,
        storeyExpressId: element.storeyExpressId,
        storeyName: element.storeyName,
        quantities: element.quantities as Record<string, number>,
        properties: element.properties as Record<string, string | number | boolean | null>,
        bounds: element.bounds,
        createdBy: userId,
        updatedBy: userId,
      };
    });

    for (let offset = 0; offset < rows.length; offset += INSERT_CHUNK_SIZE) {
      await tx.insert(bimElements).values(rows.slice(offset, offset + INSERT_CHUNK_SIZE));
    }

    await tx
      .update(bimModels)
      .set({
        schema: payload.schema,
        projectName: payload.projectName,
        elementCount: rows.length,
        storeyCount: payload.storeyCount,
        bounds: payload.bounds,
        status: 'ready',
        processingError: null,
        processedAt: new Date(),
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(bimModels.tenantId, tenantId),
          eq(bimModels.projectId, projectId),
          eq(bimModels.id, modelId),
        ),
      );

    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'bim_model.imported',
      resourceType: 'bim_model',
      resourceId: modelId,
      after: {
        elementCount: rows.length,
        storeyCount: payload.storeyCount,
        schema: payload.schema,
        projectName: payload.projectName,
      },
    });

    return mapModel(await loadModelRow(tx, tenantId, projectId, modelId));
  });
}

export async function failBimModelImport(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  modelId: string,
  message: string,
): Promise<BimModelRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadModelRow(tx, tenantId, projectId, modelId);
    const errorMessage = message.slice(0, 2_000);
    await tx
      .update(bimModels)
      .set({
        status: 'failed',
        processingError: errorMessage,
        processedAt: new Date(),
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(bimModels.tenantId, tenantId),
          eq(bimModels.projectId, projectId),
          eq(bimModels.id, modelId),
        ),
      );
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'bim_model.import_failed',
      resourceType: 'bim_model',
      resourceId: modelId,
      after: { status: 'failed', error: errorMessage },
    });
    return mapModel(await loadModelRow(tx, tenantId, projectId, modelId));
  });
}

export async function updateBimModel(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  modelId: string,
  input: UpdateBimModelInput,
): Promise<BimModelRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadModelRow(tx, tenantId, projectId, modelId);
    await assertBuilding(tx, tenantId, projectId, input.buildingId);
    await tx
      .update(bimModels)
      .set({
        name: input.name ?? before.name,
        discipline: input.discipline ?? before.discipline,
        buildingId: input.buildingId === undefined ? before.buildingId : input.buildingId,
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(bimModels.tenantId, tenantId),
          eq(bimModels.projectId, projectId),
          eq(bimModels.id, modelId),
        ),
      );
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'bim_model.updated',
      resourceType: 'bim_model',
      resourceId: modelId,
      before: { name: before.name, discipline: before.discipline, buildingId: before.buildingId },
      after: {
        name: input.name ?? before.name,
        discipline: input.discipline ?? before.discipline,
        buildingId: input.buildingId === undefined ? before.buildingId : input.buildingId,
      },
    });
    return mapModel(await loadModelRow(tx, tenantId, projectId, modelId));
  });
}

export async function deleteBimModel(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  modelId: string,
): Promise<void> {
  await db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadModelRow(tx, tenantId, projectId, modelId);
    await tx
      .update(bimModels)
      .set({ deletedAt: new Date(), updatedBy: userId, updatedAt: new Date() })
      .where(
        and(
          eq(bimModels.tenantId, tenantId),
          eq(bimModels.projectId, projectId),
          eq(bimModels.id, modelId),
        ),
      );
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'bim_model.deleted',
      resourceType: 'bim_model',
      resourceId: modelId,
      before: { name: before.name, status: before.status },
    });
  });
}

export async function listBimElements(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: ListBimElementsOptions,
): Promise<PageResult<BimElementRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(bimElements.tenantId, tenantId),
      eq(bimElements.projectId, projectId),
      isNull(bimElements.deletedAt),
    ];
    if (options.modelId) {
      conditions.push(eq(bimElements.modelId, options.modelId));
    }
    if (options.buildingId) {
      conditions.push(eq(bimElements.buildingId, options.buildingId));
    }
    if (options.storeyExpressId !== undefined) {
      conditions.push(eq(bimElements.storeyExpressId, options.storeyExpressId));
    }
    if (options.ifcType) {
      conditions.push(eq(bimElements.ifcType, options.ifcType));
    }
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(
        ilike(bimElements.name, pattern),
        ilike(bimElements.ifcType, pattern),
        ilike(bimElements.globalId, pattern),
      );
      if (search) {
        conditions.push(search);
      }
    }
    if (options.linked !== undefined) {
      const exists = sql`exists (select 1 from ${bimElementLinks} where ${bimElementLinks.tenantId} = ${tenantId} and ${bimElementLinks.projectId} = ${projectId} and ${bimElementLinks.elementId} = ${bimElements.id} and ${bimElementLinks.deletedAt} is null)`;
      conditions.push(options.linked ? exists : sql`not (${exists})`);
    }
    const where = and(...conditions);
    const [rows, totals] = await Promise.all([
      tx
        .select()
        .from(bimElements)
        .where(where)
        .orderBy(
          sql`${bimElements.storeyName} asc nulls last`,
          asc(bimElements.ifcType),
          asc(bimElements.expressId),
        )
        .limit(options.pageSize)
        .offset((options.page - 1) * options.pageSize),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(bimElements)
        .where(where),
    ]);
    return {
      items: rows.map(mapElement),
      page: options.page,
      pageSize: options.pageSize,
      total: totals[0]?.count ?? 0,
    };
  });
}

export async function getBimElement(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  elementId: string,
): Promise<BimElementRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    return mapElement(await loadElementRow(tx, tenantId, projectId, elementId));
  });
}

export async function linkBimElementToActivity(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  elementId: string,
  activityId: string,
): Promise<BimElementLinkRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadElementRow(tx, tenantId, projectId, elementId);
      const [activity] = await tx
        .select({ id: scheduleActivities.id })
        .from(scheduleActivities)
        .where(
          and(
            eq(scheduleActivities.tenantId, tenantId),
            eq(scheduleActivities.projectId, projectId),
            eq(scheduleActivities.id, activityId),
            isNull(scheduleActivities.deletedAt),
          ),
        )
        .limit(1);
      if (!activity) {
        throw new DomainError('ACTIVITY_NOT_FOUND', 'Schedule activity not found', 404, {
          activityId,
        });
      }
      const linkId = newId();
      await tx.insert(bimElementLinks).values({
        id: linkId,
        tenantId,
        projectId,
        elementId,
        activityId,
        createdBy: userId,
        updatedBy: userId,
      });
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'bim_element.linked',
        resourceType: 'bim_element',
        resourceId: elementId,
        after: { activityId },
      });
      const [row] = await tx
        .select({
          id: bimElementLinks.id,
          elementId: bimElementLinks.elementId,
          activityId: bimElementLinks.activityId,
          activityCode: scheduleActivities.code,
          activityName: scheduleActivities.name,
          startDate: scheduleActivities.startDate,
          endDate: scheduleActivities.endDate,
          progress: scheduleActivities.progress,
          status: scheduleActivities.status,
          createdAt: bimElementLinks.createdAt,
        })
        .from(bimElementLinks)
        .innerJoin(
          scheduleActivities,
          and(
            eq(scheduleActivities.tenantId, bimElementLinks.tenantId),
            eq(scheduleActivities.projectId, bimElementLinks.projectId),
            eq(scheduleActivities.id, bimElementLinks.activityId),
          ),
        )
        .where(
          and(
            eq(bimElementLinks.tenantId, tenantId),
            eq(bimElementLinks.projectId, projectId),
            eq(bimElementLinks.id, linkId),
          ),
        )
        .limit(1);
      if (!row) {
        throw new DomainError('INTERNAL_ERROR', 'Failed to load the created BIM link', 500);
      }
      return {
        ...row,
        startDate: row.startDate.toISOString(),
        endDate: row.endDate.toISOString(),
        createdAt: row.createdAt.toISOString(),
      };
    });
  } catch (error) {
    if (isUniqueViolation(error, 'bim_element_links_tenant_project_pair_uq')) {
      throw new DomainError(
        'BIM_ELEMENT_LINK_EXISTS',
        'This element is already linked to the activity',
        409,
      );
    }
    throw error;
  }
}

export async function unlinkBimElementLink(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  linkId: string,
): Promise<void> {
  await db.withTenant(tenantId, userId, async (tx) => {
    const [row] = await tx
      .select()
      .from(bimElementLinks)
      .where(
        and(
          eq(bimElementLinks.tenantId, tenantId),
          eq(bimElementLinks.projectId, projectId),
          eq(bimElementLinks.id, linkId),
          isNull(bimElementLinks.deletedAt),
        ),
      )
      .limit(1);
    if (!row) {
      throw new DomainError('BIM_ELEMENT_LINK_NOT_FOUND', 'BIM element link not found', 404, {
        linkId,
      });
    }
    await tx
      .update(bimElementLinks)
      .set({ deletedAt: new Date(), updatedBy: userId, updatedAt: new Date() })
      .where(
        and(
          eq(bimElementLinks.tenantId, tenantId),
          eq(bimElementLinks.projectId, projectId),
          eq(bimElementLinks.id, linkId),
        ),
      );
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'bim_element.unlinked',
      resourceType: 'bim_element',
      resourceId: row.elementId,
      before: { activityId: row.activityId },
    });
  });
}

export async function listBimElementLinks(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  elementId?: string,
): Promise<readonly BimElementLinkRecord[]> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const conditions = [
      eq(bimElementLinks.tenantId, tenantId),
      eq(bimElementLinks.projectId, projectId),
      isNull(bimElementLinks.deletedAt),
    ];
    if (elementId) {
      conditions.push(eq(bimElementLinks.elementId, elementId));
    }
    const rows = await tx
      .select({
        id: bimElementLinks.id,
        elementId: bimElementLinks.elementId,
        activityId: bimElementLinks.activityId,
        activityCode: scheduleActivities.code,
        activityName: scheduleActivities.name,
        startDate: scheduleActivities.startDate,
        endDate: scheduleActivities.endDate,
        progress: scheduleActivities.progress,
        status: scheduleActivities.status,
        createdAt: bimElementLinks.createdAt,
      })
      .from(bimElementLinks)
      .innerJoin(
        scheduleActivities,
        and(
          eq(scheduleActivities.tenantId, bimElementLinks.tenantId),
          eq(scheduleActivities.projectId, bimElementLinks.projectId),
          eq(scheduleActivities.id, bimElementLinks.activityId),
        ),
      )
      .where(and(...conditions))
      .orderBy(asc(scheduleActivities.startDate), asc(scheduleActivities.code));
    return rows.map((row) => ({
      ...row,
      startDate: row.startDate.toISOString(),
      endDate: row.endDate.toISOString(),
      createdAt: row.createdAt.toISOString(),
    }));
  });
}

export async function detectAndStoreClashes(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  modelAId: string,
  modelBId: string,
  options: { tolerance?: number; maxClashes?: number } = {},
): Promise<DetectClashesResult> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const modelA = await loadModelRow(tx, tenantId, projectId, modelAId);
    const modelB = await loadModelRow(tx, tenantId, projectId, modelBId);
    if (modelA.status !== 'ready' || modelB.status !== 'ready') {
      throw new DomainError(
        'BIM_MODEL_NOT_READY',
        'Both models must be ready for clash detection',
        409,
        {
          modelAStatus: modelA.status,
          modelBStatus: modelB.status,
        },
      );
    }

    const [elementsA, elementsB] = await Promise.all([
      tx
        .select({
          id: bimElements.id,
          expressId: bimElements.expressId,
          ifcType: bimElements.ifcType,
          name: bimElements.name,
          bounds: bimElements.bounds,
        })
        .from(bimElements)
        .where(
          and(
            eq(bimElements.tenantId, tenantId),
            eq(bimElements.projectId, projectId),
            eq(bimElements.modelId, modelAId),
            isNull(bimElements.deletedAt),
            sql`${bimElements.bounds} is not null`,
          ),
        ),
      tx
        .select({
          id: bimElements.id,
          expressId: bimElements.expressId,
          ifcType: bimElements.ifcType,
          name: bimElements.name,
          bounds: bimElements.bounds,
        })
        .from(bimElements)
        .where(
          and(
            eq(bimElements.tenantId, tenantId),
            eq(bimElements.projectId, projectId),
            eq(bimElements.modelId, modelBId),
            isNull(bimElements.deletedAt),
            sql`${bimElements.bounds} is not null`,
          ),
        ),
    ]);

    const byExpressA = new Map(elementsA.map((element) => [element.expressId, element] as const));
    const byExpressB = new Map(elementsB.map((element) => [element.expressId, element] as const));
    const toClashElement = (element: (typeof elementsA)[number]): ClashElement => ({
      expressId: element.expressId,
      ifcType: element.ifcType,
      name: element.name,
      bounds: element.bounds ?? null,
    });

    const detected = detectClashes(elementsA.map(toClashElement), elementsB.map(toClashElement), {
      tolerance: options.tolerance,
      maxClashes: options.maxClashes,
    });

    const rows = detected
      .map((clash) => {
        const elementA = byExpressA.get(clash.elementAExpressId);
        const elementB = byExpressB.get(clash.elementBExpressId);
        if (!elementA || !elementB) {
          return null;
        }
        return {
          id: newId(),
          tenantId,
          projectId,
          modelAId,
          modelBId,
          elementAId: elementA.id,
          elementBId: elementB.id,
          overlapVolume: clash.overlapVolume.toFixed(6),
          severity: clash.severity,
          status: 'open' as const,
          createdBy: userId,
          updatedBy: userId,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);

    let inserted = 0;
    for (let offset = 0; offset < rows.length; offset += INSERT_CHUNK_SIZE) {
      const created = await tx
        .insert(bimClashes)
        .values(rows.slice(offset, offset + INSERT_CHUNK_SIZE))
        .onConflictDoNothing()
        .returning({ id: bimClashes.id });
      inserted += created.length;
    }

    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'bim_clashes.detected',
      resourceType: 'bim_model',
      resourceId: modelAId,
      after: {
        modelAId,
        modelBId,
        detected: detected.length,
        inserted,
        tolerance: options.tolerance ?? 0.01,
      },
    });

    return { modelAId, modelBId, detected: detected.length, inserted };
  });
}

export async function listBimClashes(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: ListBimClashesOptions,
): Promise<PageResult<BimClashRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const elementA = alias(bimElements, 'clash_element_a');
    const elementB = alias(bimElements, 'clash_element_b');
    const conditions = [
      eq(bimClashes.tenantId, tenantId),
      eq(bimClashes.projectId, projectId),
      isNull(bimClashes.deletedAt),
    ];
    if (options.status) {
      conditions.push(eq(bimClashes.status, options.status));
    }
    if (options.severity) {
      conditions.push(eq(bimClashes.severity, options.severity));
    }
    if (options.modelId) {
      const modelFilter = or(
        eq(bimClashes.modelAId, options.modelId),
        eq(bimClashes.modelBId, options.modelId),
      );
      if (modelFilter) {
        conditions.push(modelFilter);
      }
    }
    const where = and(...conditions);
    const [rows, totals] = await Promise.all([
      tx
        .select({
          clash: bimClashes,
          elementAType: elementA.ifcType,
          elementAName: elementA.name,
          elementBType: elementB.ifcType,
          elementBName: elementB.name,
        })
        .from(bimClashes)
        .leftJoin(
          elementA,
          and(
            eq(elementA.tenantId, bimClashes.tenantId),
            eq(elementA.projectId, bimClashes.projectId),
            eq(elementA.id, bimClashes.elementAId),
          ),
        )
        .leftJoin(
          elementB,
          and(
            eq(elementB.tenantId, bimClashes.tenantId),
            eq(elementB.projectId, bimClashes.projectId),
            eq(elementB.id, bimClashes.elementBId),
          ),
        )
        .where(where)
        .orderBy(desc(bimClashes.createdAt), bimClashes.id)
        .limit(options.pageSize)
        .offset((options.page - 1) * options.pageSize),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(bimClashes)
        .where(where),
    ]);
    return {
      items: rows.map((row) =>
        mapClash(
          row.clash,
          row.elementAType ? { ifcType: row.elementAType, name: row.elementAName } : null,
          row.elementBType ? { ifcType: row.elementBType, name: row.elementBName } : null,
        ),
      ),
      page: options.page,
      pageSize: options.pageSize,
      total: totals[0]?.count ?? 0,
    };
  });
}

export async function getBimClash(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  clashId: string,
): Promise<BimClashRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const clash = await loadClashRow(tx, tenantId, projectId, clashId);
    const [elementA] = await tx
      .select({ ifcType: bimElements.ifcType, name: bimElements.name })
      .from(bimElements)
      .where(
        and(
          eq(bimElements.tenantId, tenantId),
          eq(bimElements.projectId, projectId),
          eq(bimElements.id, clash.elementAId),
        ),
      )
      .limit(1);
    const [elementB] = await tx
      .select({ ifcType: bimElements.ifcType, name: bimElements.name })
      .from(bimElements)
      .where(
        and(
          eq(bimElements.tenantId, tenantId),
          eq(bimElements.projectId, projectId),
          eq(bimElements.id, clash.elementBId),
        ),
      )
      .limit(1);
    return mapClash(clash, elementA ?? null, elementB ?? null);
  });
}

export async function updateBimClash(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  clashId: string,
  input: { status?: BimClashStatus; severity?: BimClashSeverity; notes?: string | null },
): Promise<BimClashRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadClashRow(tx, tenantId, projectId, clashId);
    await tx
      .update(bimClashes)
      .set({
        status: input.status ?? before.status,
        severity: input.severity ?? before.severity,
        notes: input.notes === undefined ? before.notes : input.notes,
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(bimClashes.tenantId, tenantId),
          eq(bimClashes.projectId, projectId),
          eq(bimClashes.id, clashId),
        ),
      );
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'bim_clash.updated',
      resourceType: 'bim_clash',
      resourceId: clashId,
      before: { status: before.status, severity: before.severity, notes: before.notes },
      after: {
        status: input.status ?? before.status,
        severity: input.severity ?? before.severity,
        notes: input.notes === undefined ? before.notes : input.notes,
      },
    });
    const [elementA] = await tx
      .select({ ifcType: bimElements.ifcType, name: bimElements.name })
      .from(bimElements)
      .where(
        and(
          eq(bimElements.tenantId, tenantId),
          eq(bimElements.projectId, projectId),
          eq(bimElements.id, before.elementAId),
        ),
      )
      .limit(1);
    const [elementB] = await tx
      .select({ ifcType: bimElements.ifcType, name: bimElements.name })
      .from(bimElements)
      .where(
        and(
          eq(bimElements.tenantId, tenantId),
          eq(bimElements.projectId, projectId),
          eq(bimElements.id, before.elementBId),
        ),
      )
      .limit(1);
    return mapClash(
      {
        ...before,
        status: input.status ?? before.status,
        severity: input.severity ?? before.severity,
        notes: input.notes === undefined ? before.notes : input.notes,
        updatedBy: userId,
        updatedAt: new Date(),
      },
      elementA ?? null,
      elementB ?? null,
    );
  });
}

export async function createSnagFromClash(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  clashId: string,
  input: {
    reference?: string;
    title?: string;
    description?: string | null;
    priority: SnagPriority;
    assignedTo?: string | null;
    dueDate?: Date | null;
  },
): Promise<{ clashId: string; snagId: string }> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const clash = await loadClashRow(tx, tenantId, projectId, clashId);
      if (clash.snagId) {
        throw new DomainError('BIM_CLASH_ALREADY_LINKED', 'This clash already has a snag', 409, {
          clashId,
          snagId: clash.snagId,
        });
      }
      const [elementA] = await tx
        .select({
          ifcType: bimElements.ifcType,
          name: bimElements.name,
          buildingId: bimElements.buildingId,
        })
        .from(bimElements)
        .where(
          and(
            eq(bimElements.tenantId, tenantId),
            eq(bimElements.projectId, projectId),
            eq(bimElements.id, clash.elementAId),
          ),
        )
        .limit(1);
      const [elementB] = await tx
        .select({
          ifcType: bimElements.ifcType,
          name: bimElements.name,
          buildingId: bimElements.buildingId,
        })
        .from(bimElements)
        .where(
          and(
            eq(bimElements.tenantId, tenantId),
            eq(bimElements.projectId, projectId),
            eq(bimElements.id, clash.elementBId),
          ),
        )
        .limit(1);

      const reference =
        input.reference ?? `BIM-${clash.id.replace(/-/g, '').slice(0, 10).toUpperCase()}`;
      const title =
        input.title ??
        `Clash ${elementA?.ifcType ?? 'element'} / ${elementB?.ifcType ?? 'element'}`;
      const description =
        input.description ??
        [
          `BIM clash ${clash.id}`,
          `Element A: ${elementA?.ifcType ?? 'unknown'} ${elementA?.name ?? ''}`.trim(),
          `Element B: ${elementB?.ifcType ?? 'unknown'} ${elementB?.name ?? ''}`.trim(),
          `Overlap volume: ${clash.overlapVolume} m3`,
          `Severity: ${clash.severity}`,
        ].join('\n');

      const snagId = await createSnagInTransaction(tx, tenantId, userId, projectId, {
        reference,
        title,
        description,
        priority: input.priority,
        assignedTo: input.assignedTo ?? null,
        dueDate: input.dueDate ?? null,
        buildingId: elementA?.buildingId ?? elementB?.buildingId ?? null,
      });

      await tx
        .update(bimClashes)
        .set({ snagId, status: 'reviewed', updatedBy: userId, updatedAt: new Date() })
        .where(
          and(
            eq(bimClashes.tenantId, tenantId),
            eq(bimClashes.projectId, projectId),
            eq(bimClashes.id, clashId),
          ),
        );
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'bim_clash.snag_created',
        resourceType: 'bim_clash',
        resourceId: clashId,
        after: { snagId, reference, title },
      });
      return { clashId, snagId };
    });
  } catch (error) {
    if (isUniqueViolation(error, 'snags_tenant_project_reference_uq')) {
      throw new DomainError('SNAG_REFERENCE_TAKEN', 'Snag reference is already in use', 409);
    }
    throw error;
  }
}

export async function createBimPointCloud(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateBimPointCloudInput,
): Promise<BimPointCloudRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      const file = await loadCleanFile(tx, tenantId, projectId, input.fileId);
      const pointCloudId = newId();
      await tx.insert(bimPointClouds).values({
        id: pointCloudId,
        tenantId,
        projectId,
        fileId: input.fileId,
        name: input.name,
        format: file.originalName.toLowerCase().endsWith('.pts') ? 'pts' : 'xyz',
        status: 'uploaded',
        createdBy: userId,
        updatedBy: userId,
      });
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'bim_point_cloud.created',
        resourceType: 'bim_point_cloud',
        resourceId: pointCloudId,
        after: { name: input.name, fileId: input.fileId },
      });
      return mapPointCloud(await loadPointCloudRow(tx, tenantId, projectId, pointCloudId));
    });
  } catch (error) {
    if (isUniqueViolation(error, 'bim_point_clouds_tenant_project_file_uq')) {
      throw new DomainError(
        'FILE_ALREADY_LINKED',
        'This file is already imported as a point cloud',
        409,
      );
    }
    throw error;
  }
}

export async function getBimPointCloud(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  pointCloudId: string,
): Promise<BimPointCloudRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    return mapPointCloud(await loadPointCloudRow(tx, tenantId, projectId, pointCloudId));
  });
}

export async function completeBimPointCloud(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  pointCloudId: string,
  summary: PointCloudSummary,
): Promise<BimPointCloudRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadPointCloudRow(tx, tenantId, projectId, pointCloudId);
    await tx
      .update(bimPointClouds)
      .set({
        format: summary.format,
        pointCount: summary.pointCount,
        bounds: summary.bounds,
        status: 'ready',
        errorMessage: null,
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(bimPointClouds.tenantId, tenantId),
          eq(bimPointClouds.projectId, projectId),
          eq(bimPointClouds.id, pointCloudId),
        ),
      );
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'bim_point_cloud.imported',
      resourceType: 'bim_point_cloud',
      resourceId: pointCloudId,
      after: {
        format: summary.format,
        pointCount: summary.pointCount,
        truncated: summary.truncated,
      },
    });
    return mapPointCloud(await loadPointCloudRow(tx, tenantId, projectId, pointCloudId));
  });
}

export async function failBimPointCloud(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  pointCloudId: string,
  message: string,
): Promise<BimPointCloudRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadPointCloudRow(tx, tenantId, projectId, pointCloudId);
    const errorMessage = message.slice(0, 2_000);
    await tx
      .update(bimPointClouds)
      .set({
        status: 'failed',
        errorMessage,
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(bimPointClouds.tenantId, tenantId),
          eq(bimPointClouds.projectId, projectId),
          eq(bimPointClouds.id, pointCloudId),
        ),
      );
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'bim_point_cloud.import_failed',
      resourceType: 'bim_point_cloud',
      resourceId: pointCloudId,
      after: { status: 'failed', error: errorMessage },
    });
    return mapPointCloud(await loadPointCloudRow(tx, tenantId, projectId, pointCloudId));
  });
}

export async function listBimPointClouds(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<readonly BimPointCloudRecord[]> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const rows = await tx
      .select()
      .from(bimPointClouds)
      .where(
        and(
          eq(bimPointClouds.tenantId, tenantId),
          eq(bimPointClouds.projectId, projectId),
          isNull(bimPointClouds.deletedAt),
        ),
      )
      .orderBy(desc(bimPointClouds.createdAt));
    return rows.map(mapPointCloud);
  });
}

export async function deleteBimPointCloud(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  pointCloudId: string,
): Promise<void> {
  await db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadPointCloudRow(tx, tenantId, projectId, pointCloudId);
    await tx
      .update(bimPointClouds)
      .set({ deletedAt: new Date(), updatedBy: userId, updatedAt: new Date() })
      .where(
        and(
          eq(bimPointClouds.tenantId, tenantId),
          eq(bimPointClouds.projectId, projectId),
          eq(bimPointClouds.id, pointCloudId),
        ),
      );
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'bim_point_cloud.deleted',
      resourceType: 'bim_point_cloud',
      resourceId: pointCloudId,
      before: { name: before.name },
    });
  });
}

export async function getFourDTimeline(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<{ generatedAt: string; elements: readonly FourDElement[] }> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const rows = await tx
      .select({
        elementId: bimElements.id,
        modelId: bimElements.modelId,
        expressId: bimElements.expressId,
        globalId: bimElements.globalId,
        ifcType: bimElements.ifcType,
        name: bimElements.name,
        storeyName: bimElements.storeyName,
        buildingId: bimElements.buildingId,
        bounds: bimElements.bounds,
        activityId: scheduleActivities.id,
        activityCode: scheduleActivities.code,
        activityName: scheduleActivities.name,
        startDate: scheduleActivities.startDate,
        endDate: scheduleActivities.endDate,
        progress: scheduleActivities.progress,
        status: scheduleActivities.status,
      })
      .from(bimElements)
      .leftJoin(
        bimElementLinks,
        and(
          eq(bimElementLinks.tenantId, bimElements.tenantId),
          eq(bimElementLinks.projectId, bimElements.projectId),
          eq(bimElementLinks.elementId, bimElements.id),
          isNull(bimElementLinks.deletedAt),
        ),
      )
      .leftJoin(
        scheduleActivities,
        and(
          eq(scheduleActivities.tenantId, bimElementLinks.tenantId),
          eq(scheduleActivities.projectId, bimElementLinks.projectId),
          eq(scheduleActivities.id, bimElementLinks.activityId),
          isNull(scheduleActivities.deletedAt),
        ),
      )
      .where(
        and(
          eq(bimElements.tenantId, tenantId),
          eq(bimElements.projectId, projectId),
          isNull(bimElements.deletedAt),
        ),
      )
      .orderBy(
        sql`${bimElements.storeyName} asc nulls last`,
        asc(bimElements.ifcType),
        asc(bimElements.expressId),
      );

    const grouped = new Map<
      string,
      {
        base: Omit<
          FourDElement,
          'activities' | 'startDate' | 'endDate' | 'progress' | 'status' | 'color'
        >;
        activities: FourDElementActivity[];
      }
    >();
    for (const row of rows) {
      const current = grouped.get(row.elementId) ?? {
        base: {
          id: row.elementId,
          modelId: row.modelId,
          expressId: row.expressId,
          globalId: row.globalId,
          ifcType: row.ifcType,
          name: row.name,
          storeyName: row.storeyName,
          buildingId: row.buildingId,
          bounds: row.bounds ?? null,
        },
        activities: [],
      };
      if (row.activityId && row.activityCode && row.startDate && row.endDate && row.progress) {
        current.activities.push({
          id: row.activityId,
          code: row.activityCode,
          name: row.activityName ?? row.activityCode,
          startDate: row.startDate.toISOString(),
          endDate: row.endDate.toISOString(),
          progress: row.progress,
          status: row.status ?? 'not_started',
        });
      }
      grouped.set(row.elementId, current);
    }

    const elements: FourDElement[] = [];
    for (const { base, activities } of grouped.values()) {
      if (activities.length === 0) {
        elements.push({
          ...base,
          activities: [],
          startDate: null,
          endDate: null,
          progress: 0,
          status: 'unlinked',
          color: '#d1d5db',
        });
        continue;
      }
      const starts = activities.map((activity) => Date.parse(activity.startDate));
      const ends = activities.map((activity) => Date.parse(activity.endDate));
      const startDate = new Date(Math.min(...starts)).toISOString();
      const endDate = new Date(Math.max(...ends)).toISOString();
      let weighted = 0;
      let totalDays = 0;
      for (const activity of activities) {
        const days = Math.max(
          1,
          Math.round((Date.parse(activity.endDate) - Date.parse(activity.startDate)) / 86_400_000) +
            1,
        );
        weighted += Number(activity.progress) * days;
        totalDays += days;
      }
      const progress = totalDays > 0 ? Math.round((weighted / totalDays) * 100) / 100 : 0;
      const status = activities.some((activity) => activity.status === 'delayed')
        ? 'delayed'
        : activities.some((activity) => activity.status === 'in_progress')
          ? 'in_progress'
          : activities.every((activity) => activity.status === 'completed')
            ? 'completed'
            : activities.every((activity) => activity.status === 'not_started')
              ? 'not_started'
              : 'in_progress';
      elements.push({
        ...base,
        activities,
        startDate,
        endDate,
        progress,
        status,
        color: BIM_ELEMENT_STATUS_COLORS[status],
      });
    }

    return { generatedAt: new Date().toISOString(), elements };
  });
}

export async function getBimQuantitiesSummary(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  modelId?: string,
): Promise<BimQuantitiesSummary> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(bimElements.tenantId, tenantId),
      eq(bimElements.projectId, projectId),
      isNull(bimElements.deletedAt),
    ];
    if (modelId) {
      conditions.push(eq(bimElements.modelId, modelId));
    }
    const rows = await tx
      .select({
        id: bimElements.id,
        modelId: bimElements.modelId,
        ifcType: bimElements.ifcType,
        storeyName: bimElements.storeyName,
        quantities: bimElements.quantities,
      })
      .from(bimElements)
      .where(and(...conditions));

    const linkedIds = await tx
      .selectDistinct({ elementId: bimElementLinks.elementId })
      .from(bimElementLinks)
      .where(
        and(
          eq(bimElementLinks.tenantId, tenantId),
          eq(bimElementLinks.projectId, projectId),
          isNull(bimElementLinks.deletedAt),
        ),
      );
    const linkedSet = new Set(linkedIds.map((row) => row.elementId));

    const byType = new Map<string, { elementCount: number; quantities: Record<string, number> }>();
    const byStorey = new Map<string, number>();
    const totals: Record<string, number> = {};

    for (const row of rows) {
      const typeEntry = byType.get(row.ifcType) ?? { elementCount: 0, quantities: {} };
      typeEntry.elementCount += 1;
      for (const [key, value] of Object.entries(row.quantities)) {
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          continue;
        }
        typeEntry.quantities[key] = (typeEntry.quantities[key] ?? 0) + value;
        totals[key] = (totals[key] ?? 0) + value;
      }
      byType.set(row.ifcType, typeEntry);
      const storey = row.storeyName ?? 'Unassigned';
      byStorey.set(storey, (byStorey.get(storey) ?? 0) + 1);
    }

    return {
      modelCount: new Set(rows.map((row) => row.modelId)).size,
      elementCount: rows.length,
      linkedElementCount: rows.filter((row) => linkedSet.has(row.id)).length,
      byType: [...byType.entries()]
        .map(([ifcType, entry]) => ({
          ifcType,
          elementCount: entry.elementCount,
          quantities: entry.quantities,
        }))
        .sort((left, right) => right.elementCount - left.elementCount),
      byStorey: [...byStorey.entries()]
        .map(([storeyName, elementCount]) => ({ storeyName, elementCount }))
        .sort((left, right) => left.storeyName.localeCompare(right.storeyName)),
      totals,
    };
  });
}

export async function createBimProgressRender(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: { name: string; startDate: Date; endDate: Date; frameCount: number },
): Promise<BimProgressRenderRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const renderId = newId();
    await tx.insert(bimProgressRenders).values({
      id: renderId,
      tenantId,
      projectId,
      name: input.name,
      startDate: input.startDate,
      endDate: input.endDate,
      frameCount: input.frameCount,
      status: 'processing',
      createdBy: userId,
      updatedBy: userId,
    });
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'bim_progress_render.created',
      resourceType: 'bim_progress_render',
      resourceId: renderId,
      after: {
        name: input.name,
        startDate: input.startDate.toISOString(),
        endDate: input.endDate.toISOString(),
        frameCount: input.frameCount,
      },
    });
    return mapProgressRender(await loadProgressRenderRow(tx, tenantId, projectId, renderId));
  });
}

export async function completeBimProgressRender(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  renderId: string,
  fileId: string,
): Promise<BimProgressRenderRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProgressRenderRow(tx, tenantId, projectId, renderId);
    await tx
      .update(bimProgressRenders)
      .set({
        fileId,
        status: 'ready',
        errorMessage: null,
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(bimProgressRenders.tenantId, tenantId),
          eq(bimProgressRenders.projectId, projectId),
          eq(bimProgressRenders.id, renderId),
        ),
      );
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'bim_progress_render.completed',
      resourceType: 'bim_progress_render',
      resourceId: renderId,
      after: { fileId },
    });
    return mapProgressRender(await loadProgressRenderRow(tx, tenantId, projectId, renderId));
  });
}

export async function failBimProgressRender(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  renderId: string,
  message: string,
): Promise<BimProgressRenderRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProgressRenderRow(tx, tenantId, projectId, renderId);
    await tx
      .update(bimProgressRenders)
      .set({
        status: 'failed',
        errorMessage: message.slice(0, 2_000),
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(bimProgressRenders.tenantId, tenantId),
          eq(bimProgressRenders.projectId, projectId),
          eq(bimProgressRenders.id, renderId),
        ),
      );
    return mapProgressRender(await loadProgressRenderRow(tx, tenantId, projectId, renderId));
  });
}

export async function listBimProgressRenders(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<readonly BimProgressRenderRecord[]> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const rows = await tx
      .select()
      .from(bimProgressRenders)
      .where(
        and(
          eq(bimProgressRenders.tenantId, tenantId),
          eq(bimProgressRenders.projectId, projectId),
          isNull(bimProgressRenders.deletedAt),
        ),
      )
      .orderBy(desc(bimProgressRenders.createdAt));
    return rows.map(mapProgressRender);
  });
}

export async function getBimProgressRender(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  renderId: string,
): Promise<BimProgressRenderRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    return mapProgressRender(await loadProgressRenderRow(tx, tenantId, projectId, renderId));
  });
}

export async function getBimModelFileId(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  modelId: string,
): Promise<{ fileId: string; storageKey: string; originalName: string; sizeBytes: number }> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const model = await loadModelRow(tx, tenantId, projectId, modelId);
    const [file] = await tx
      .select({
        storageKey: files.storageKey,
        originalName: files.originalName,
        sizeBytes: files.sizeBytes,
      })
      .from(files)
      .where(
        and(
          eq(files.tenantId, tenantId),
          eq(files.projectId, projectId),
          eq(files.id, model.fileId),
        ),
      )
      .limit(1);
    if (!file) {
      throw new DomainError('FILE_NOT_FOUND', 'BIM model file not found', 404, {
        fileId: model.fileId,
      });
    }
    return { fileId: model.fileId, ...file };
  });
}

export async function getBimPointCloudFileId(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  pointCloudId: string,
): Promise<{ fileId: string; storageKey: string; originalName: string; sizeBytes: number }> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const pointCloud = await loadPointCloudRow(tx, tenantId, projectId, pointCloudId);
    const [file] = await tx
      .select({
        storageKey: files.storageKey,
        originalName: files.originalName,
        sizeBytes: files.sizeBytes,
      })
      .from(files)
      .where(
        and(
          eq(files.tenantId, tenantId),
          eq(files.projectId, projectId),
          eq(files.id, pointCloud.fileId),
        ),
      )
      .limit(1);
    if (!file) {
      throw new DomainError('FILE_NOT_FOUND', 'Point cloud file not found', 404, {
        fileId: pointCloud.fileId,
      });
    }
    return { fileId: pointCloud.fileId, ...file };
  });
}
