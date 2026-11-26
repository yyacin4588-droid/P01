import { and, eq, isNull, sql } from 'drizzle-orm';
import {
  DAILY_REPORT_STATUSES,
  DomainError,
  offlineReference,
  SYNC_CREATE_PERMISSIONS,
  SYNC_EDITABLE_FIELDS,
  SYNC_PUSHABLE_ENTITIES,
  SYNC_READ_PERMISSIONS,
  SYNC_UPDATE_PERMISSIONS,
  syncValuesEqual,
  type SyncChange,
  type SyncEntity,
  type SyncFieldConflict,
  type SyncPullResponse,
  type SyncPushOperation,
  type SyncPushResponse,
  type SyncPushResult,
} from '@p01/shared';
import type { AppTransaction, Database } from '../database';
import {
  dailyReports,
  files,
  observations,
  photos,
  qualityChecks,
  siteVisits,
  snags,
  syncOperations,
  tasks,
  videos,
} from '../schema';
import { appendAudit } from './audit';
import { assertDailyReportTransition } from './field';
import { createNotification } from './notifications';
import { isUniqueViolation } from './projects';

const PULL_LIMIT = 5_000;

const VISIT_STATUS_VALUES = ['planned', 'completed', 'cancelled'] as const;
const OBSERVATION_SEVERITY_VALUES = ['low', 'medium', 'high', 'critical'] as const;
const OBSERVATION_STATUS_VALUES = ['open', 'in_progress', 'resolved', 'closed'] as const;
const SNAG_PRIORITY_VALUES = ['low', 'medium', 'high', 'critical'] as const;
const SNAG_STATUS_VALUES = ['open', 'raised', 'verified', 'closed'] as const;
const QUALITY_RESULT_VALUES = ['pending', 'pass', 'fail', 'partial'] as const;
const QUALITY_STATUS_VALUES = ['planned', 'completed', 'cancelled'] as const;
const PHOTO_ROLE_VALUES = ['evidence', 'proof'] as const;
const TASK_STATUS_VALUES = ['todo', 'in_progress', 'blocked', 'done', 'cancelled'] as const;

/**
 * Tables pulled into the mobile SQLite database. `documents` and `members` are
 * assembled separately because they need joins or current-version enrichment.
 */
const PULL_TABLES: Partial<Record<SyncEntity, string>> = {
  site_visit: 'site_visits',
  observation: 'observations',
  snag: 'snags',
  quality_check: 'quality_checks',
  daily_report: 'daily_reports',
  photo: 'photos',
  video: 'videos',
  task: 'tasks',
  building: 'buildings',
  floor: 'floors',
  zone: 'zones',
  room: 'rooms',
  lot: 'lots',
  schedule_activity: 'schedule_activities',
  equipment: 'equipment',
  library_resource: 'library_resources',
  meeting: 'meetings',
};

const OMITTED_KEYS = new Set([
  'id',
  'tenantId',
  'projectId',
  'tenant_id',
  'project_id',
  'createdAt',
  'updatedAt',
  'deletedAt',
  'created_at',
  'updated_at',
  'deleted_at',
]);

function camelize(value: string): string {
  return value.replace(/_([a-z0-9])/g, (_match, letter: string) => letter.toUpperCase());
}

function toIso(value: unknown): string | null {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return new Date(value).toISOString();
  }
  return null;
}

function serializeRow(
  row: Record<string, unknown>,
  snakeCaseKeys: boolean,
): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (OMITTED_KEYS.has(key)) {
      continue;
    }
    const outputKey = snakeCaseKeys ? camelize(key) : key;
    data[outputKey] = value instanceof Date ? value.toISOString() : value;
  }
  return data;
}

function clientRecord(row: Record<string, unknown>): Record<string, unknown> {
  return { ...serializeRow(row, false), updatedAt: toIso(row.updatedAt) };
}

function mapChange(entity: SyncEntity, row: Record<string, unknown>): SyncChange {
  return {
    entity,
    id: String(row.id),
    data: serializeRow(row, true),
    updatedAt: toIso(row.updated_at) ?? new Date(0).toISOString(),
    deletedAt: toIso(row.deleted_at),
  };
}

async function pullTable(
  tx: AppTransaction,
  table: string,
  tenantId: string,
  projectId: string,
  since: Date,
): Promise<{ rows: Record<string, unknown>[]; truncated: boolean }> {
  const result = await tx.execute(sql`
    select * from ${sql.identifier(table)}
    where tenant_id = ${tenantId}::uuid
      and project_id = ${projectId}::uuid
      and updated_at > ${since}
    order by updated_at asc, id asc
    limit ${PULL_LIMIT + 1}
  `);
  const rows = result.rows as Record<string, unknown>[];
  return { rows: rows.slice(0, PULL_LIMIT), truncated: rows.length > PULL_LIMIT };
}

async function pullDocuments(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  since: Date,
): Promise<{ changes: SyncChange[]; truncated: boolean }> {
  const result = await tx.execute(sql`
    select * from documents
    where tenant_id = ${tenantId}::uuid
      and project_id = ${projectId}::uuid
      and updated_at > ${since}
    order by updated_at asc, id asc
    limit ${PULL_LIMIT + 1}
  `);
  const rows = (result.rows as Record<string, unknown>[]).slice(0, PULL_LIMIT);
  const versionIds = rows
    .map((row) => row.current_version_id)
    .filter((value): value is string => typeof value === 'string');
  const versions = new Map<string, Record<string, unknown>>();
  if (versionIds.length > 0) {
    const versionRows = await tx.execute(sql`
      select * from document_versions
      where tenant_id = ${tenantId}::uuid
        and project_id = ${projectId}::uuid
        and id in (${sql.join(
          versionIds.map((id) => sql`${id}::uuid`),
          sql`, `,
        )})
    `);
    for (const row of versionRows.rows as Record<string, unknown>[]) {
      versions.set(String(row.id), row);
    }
  }
  return {
    changes: rows.map((row) => {
      const version = row.current_version_id
        ? versions.get(String(row.current_version_id))
        : undefined;
      return {
        entity: 'document' as const,
        id: String(row.id),
        data: {
          ...serializeRow(row, true),
          fileId: version?.file_id ?? null,
          revision: version?.revision ?? null,
          versionNotes: version?.notes ?? null,
        },
        updatedAt: toIso(row.updated_at) ?? new Date(0).toISOString(),
        deletedAt: toIso(row.deleted_at),
      };
    }),
    truncated: (result.rows as unknown[]).length > PULL_LIMIT,
  };
}

async function pullMembers(
  tx: AppTransaction,
  tenantId: string,
  since: Date,
): Promise<{ changes: SyncChange[]; truncated: boolean }> {
  const result = await tx.execute(sql`
    select m.user_id, m.status, m.updated_at, u.name, u.email, u.locale
    from memberships m
    join users u on u.id = m.user_id
    where m.tenant_id = ${tenantId}::uuid
      and m.updated_at > ${since}
    order by m.updated_at asc, m.user_id asc
    limit ${PULL_LIMIT + 1}
  `);
  const rows = (result.rows as Record<string, unknown>[]).slice(0, PULL_LIMIT);
  return {
    changes: rows.map((row) => ({
      entity: 'member' as const,
      id: String(row.user_id),
      data: {
        userId: row.user_id,
        name: row.name,
        email: row.email,
        locale: row.locale,
        status: row.status,
      },
      updatedAt: toIso(row.updated_at) ?? new Date(0).toISOString(),
      deletedAt: null,
    })),
    truncated: (result.rows as unknown[]).length > PULL_LIMIT,
  };
}

/**
 * Returns every project record that changed since the client cursor, filtered
 * by the caller's permissions. RLS still applies to every query.
 */
export async function pullProjectChanges(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  since: Date,
  permissions: readonly string[],
): Promise<SyncPullResponse> {
  const serverTime = new Date();
  return db.withTenant(tenantId, userId, async (tx) => {
    const changes: SyncChange[] = [];
    let hasMore = false;

    for (const [entity, table] of Object.entries(PULL_TABLES) as [SyncEntity, string][]) {
      const permission = SYNC_READ_PERMISSIONS[entity];
      if (!permissions.includes(permission)) {
        continue;
      }
      const result = await pullTable(tx, table, tenantId, projectId, since);
      hasMore ||= result.truncated;
      changes.push(...result.rows.map((row) => mapChange(entity, row)));
    }

    if (permissions.includes(SYNC_READ_PERMISSIONS.document)) {
      const result = await pullDocuments(tx, tenantId, projectId, since);
      hasMore ||= result.truncated;
      changes.push(...result.changes);
    }

    if (permissions.includes(SYNC_READ_PERMISSIONS.member)) {
      const result = await pullMembers(tx, tenantId, since);
      hasMore ||= result.truncated;
      changes.push(...result.changes);
    }

    changes.sort((left, right) => left.updatedAt.localeCompare(right.updatedAt));
    return { changes, serverTime: serverTime.toISOString(), hasMore };
  });
}

interface PushContext {
  readonly tenantId: string;
  readonly userId: string;
  readonly projectId: string;
  readonly permissions: readonly string[];
}

function assertPushPermission(
  context: PushContext,
  entity: SyncPushOperation['entity'],
  action: SyncPushOperation['action'],
): void {
  const required =
    action === 'create' ? SYNC_CREATE_PERMISSIONS[entity] : SYNC_UPDATE_PERMISSIONS[entity];
  if (!context.permissions.includes(required)) {
    throw new DomainError('FORBIDDEN', `The API key or user lacks ${required}`, 403);
  }
}

/**
 * Applies an offline batch. Each operation is idempotent through
 * `sync_operations`, and a failure on one record does not discard the rest.
 */
export async function pushProjectChanges(
  db: Database,
  context: PushContext,
  operations: readonly SyncPushOperation[],
): Promise<SyncPushResponse> {
  const results: SyncPushResult[] = [];
  for (const operation of operations) {
    try {
      assertPushPermission(context, operation.entity, operation.action);
      results.push(await applyOperation(db, context, operation));
    } catch (error) {
      if (error instanceof DomainError) {
        results.push({
          clientOperationId: operation.clientOperationId,
          entity: operation.entity,
          entityId: operation.entityId,
          status: 'rejected',
          code: error.code,
          message: error.message,
        });
        continue;
      }
      throw error;
    }
  }
  return { results, serverTime: new Date().toISOString() };
}

async function applyOperation(
  db: Database,
  context: PushContext,
  operation: SyncPushOperation,
): Promise<SyncPushResult> {
  return db.withTenant(context.tenantId, context.userId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(syncOperations)
      .where(
        and(
          eq(syncOperations.tenantId, context.tenantId),
          eq(syncOperations.projectId, context.projectId),
          eq(syncOperations.clientOperationId, operation.clientOperationId),
        ),
      )
      .limit(1);
    if (existing) {
      return { ...(existing.result as unknown as SyncPushResult), status: 'duplicate' };
    }

    const result =
      operation.action === 'create'
        ? await createEntity(tx, context, operation)
        : await updateEntity(tx, context, operation);

    await tx.insert(syncOperations).values({
      tenantId: context.tenantId,
      projectId: context.projectId,
      clientOperationId: operation.clientOperationId,
      entity: operation.entity,
      entityId: operation.entityId,
      action: operation.action,
      result: result as unknown as Record<string, unknown>,
    });
    return result;
  });
}

function resultFor(
  operation: SyncPushOperation,
  status: SyncPushResult['status'],
  record: Record<string, unknown>,
  conflicts: readonly SyncFieldConflict[] = [],
): SyncPushResult {
  return {
    clientOperationId: operation.clientOperationId,
    entity: operation.entity,
    entityId: operation.entityId,
    status,
    record,
    ...(conflicts.length > 0 ? { conflicts } : {}),
  };
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new DomainError('SYNC_INVALID_VALUE', `${field} is required`, 422);
  }
  return value;
}

function optionalString(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new DomainError('SYNC_INVALID_VALUE', 'Expected a string', 422);
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function requireDate(value: unknown, field: string): Date {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value;
  }
  if (typeof value === 'string') {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return date;
    }
  }
  throw new DomainError('SYNC_INVALID_VALUE', `${field} is not a valid date`, 422);
}

function optionalDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  return requireDate(value, 'date');
}

/** Daily reports use a calendar date column, not a timestamp. */
function requireDateOnly(value: unknown, field: string): string {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(new Date(`${value}T00:00:00.000Z`).getTime())
  ) {
    throw new DomainError('SYNC_INVALID_VALUE', `${field} must use YYYY-MM-DD`, 422);
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (parsed.toISOString().slice(0, 10) !== value) {
    throw new DomainError('SYNC_INVALID_VALUE', `${field} is not a valid calendar date`, 422);
  }
  return value;
}

/** NUMERIC columns arrive as strings; normalise before conflict detection. */
function numericValue(value: unknown, field: string): string | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number) || number < -80 || number > 80) {
    throw new DomainError('SYNC_INVALID_VALUE', `${field} is out of range`, 422);
  }
  return number.toFixed(2);
}

function countValue(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 100_000) {
    throw new DomainError('SYNC_INVALID_VALUE', `${field} is invalid`, 422);
  }
  return value;
}

function requireEnum<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) {
    return value as T;
  }
  throw new DomainError('SYNC_INVALID_VALUE', `${field} is invalid`, 422);
}

function optionalCoordinate(value: unknown): string | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value.toString();
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim();
  }
  throw new DomainError('SYNC_INVALID_VALUE', 'Invalid coordinate', 422);
}

function recordArray(value: unknown): readonly Record<string, unknown>[] {
  if (!Array.isArray(value)) {
    throw new DomainError('SYNC_INVALID_VALUE', 'Expected an array', 422);
  }
  return value.map((item) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      throw new DomainError('SYNC_INVALID_VALUE', 'Expected an object in the array', 422);
    }
    return item as Record<string, unknown>;
  });
}

async function assertCleanFile(
  tx: AppTransaction,
  context: PushContext,
  fileId: string,
): Promise<void> {
  const [file] = await tx
    .select({ id: files.id, scanStatus: files.scanStatus })
    .from(files)
    .where(
      and(
        eq(files.tenantId, context.tenantId),
        eq(files.projectId, context.projectId),
        eq(files.id, fileId),
      ),
    )
    .limit(1);
  if (!file) {
    throw new DomainError('FILE_NOT_FOUND', 'File not found', 404);
  }
  if (file.scanStatus !== 'clean') {
    throw new DomainError(
      'FILE_NOT_CLEAN',
      'The file must pass the antivirus scan before it can be attached',
      409,
    );
  }
}

const MEDIA_PARENT_FIELDS = ['visitId', 'observationId', 'snagId', 'qualityCheckId'] as const;

/**
 * Offline photos and videos must be attached to at least one existing record of
 * the same tenant and project. The database foreign keys enforce the same rule,
 * but an explicit check returns a precise sync rejection instead of a generic
 * constraint failure.
 */
async function assertMediaParent(
  tx: AppTransaction,
  context: PushContext,
  values: Readonly<Record<string, unknown>>,
): Promise<void> {
  const provided = MEDIA_PARENT_FIELDS.filter((field) => {
    const value = values[field];
    return typeof value === 'string' && value.length > 0;
  });
  if (provided.length === 0) {
    throw new DomainError(
      'SYNC_INVALID_VALUE',
      'Media must be attached to a visit, observation, snag or quality check',
      422,
    );
  }
  const tables = {
    visitId: siteVisits,
    observationId: observations,
    snagId: snags,
    qualityCheckId: qualityChecks,
  } as const;
  for (const field of provided) {
    const table = tables[field];
    const id = values[field] as string;
    const [row] = await tx
      .select({ id: table.id })
      .from(table)
      .where(
        and(
          eq(table.tenantId, context.tenantId),
          eq(table.projectId, context.projectId),
          eq(table.id, id),
          isNull(table.deletedAt),
        ),
      )
      .limit(1);
    if (!row) {
      throw new DomainError(
        'SYNC_NOT_FOUND',
        `The parent record for ${field} does not exist in this project`,
        404,
      );
    }
  }
}

async function createEntity(
  tx: AppTransaction,
  context: PushContext,
  operation: SyncPushOperation,
): Promise<SyncPushResult> {
  switch (operation.entity) {
    case 'site_visit':
      return createSiteVisit(tx, context, operation);
    case 'observation':
      return createObservation(tx, context, operation);
    case 'snag':
      return createSnag(tx, context, operation);
    case 'quality_check':
      return createQualityCheck(tx, context, operation);
    case 'daily_report':
      return createDailyReport(tx, context, operation);
    case 'photo':
      return createPhoto(tx, context, operation);
    case 'video':
      return createVideo(tx, context, operation);
    case 'task':
      throw new DomainError('SYNC_UNSUPPORTED', 'Tasks cannot be created offline', 422);
    default: {
      const exhaustive: never = operation.entity;
      throw new DomainError('SYNC_UNSUPPORTED', `Unsupported entity ${String(exhaustive)}`, 422);
    }
  }
}

async function createSiteVisit(
  tx: AppTransaction,
  context: PushContext,
  operation: SyncPushOperation,
): Promise<SyncPushResult> {
  const reference =
    typeof operation.values.reference === 'string' && operation.values.reference.length > 0
      ? operation.values.reference
      : offlineReference('VIS', operation.entityId);
  try {
    const [row] = await tx
      .insert(siteVisits)
      .values({
        id: operation.entityId,
        tenantId: context.tenantId,
        projectId: context.projectId,
        reference,
        title: requireString(operation.values.title, 'title'),
        purpose: optionalString(operation.values.purpose),
        visitDate: requireDate(operation.values.visitDate, 'visitDate'),
        weather: optionalString(operation.values.weather),
        attendees:
          operation.values.attendees === undefined ? [] : recordArray(operation.values.attendees),
        notes: optionalString(operation.values.notes),
        status:
          operation.values.status === undefined
            ? 'planned'
            : requireEnum(operation.values.status, VISIT_STATUS_VALUES, 'status'),
        createdBy: context.userId,
        updatedBy: context.userId,
      })
      .returning();
    if (!row) {
      throw new DomainError('SITE_VISIT_NOT_FOUND', 'Site visit was not created', 500);
    }
    await appendAudit(tx, {
      tenantId: context.tenantId,
      projectId: context.projectId,
      actorUserId: context.userId,
      action: 'site_visit.created',
      resourceType: 'site_visit',
      resourceId: row.id,
      after: { reference: row.reference, title: row.title, source: 'offline_sync' },
    });
    return resultFor(operation, 'applied', clientRecord(row as unknown as Record<string, unknown>));
  } catch (error) {
    if (isUniqueViolation(error, 'site_visits_tenant_project_reference_uq')) {
      throw new DomainError('SITE_VISIT_REFERENCE_TAKEN', 'Visit reference is already in use', 409);
    }
    throw error;
  }
}

async function createObservation(
  tx: AppTransaction,
  context: PushContext,
  operation: SyncPushOperation,
): Promise<SyncPushResult> {
  const reference =
    typeof operation.values.reference === 'string' && operation.values.reference.length > 0
      ? operation.values.reference
      : offlineReference('OBS', operation.entityId);
  try {
    const [row] = await tx
      .insert(observations)
      .values({
        id: operation.entityId,
        tenantId: context.tenantId,
        projectId: context.projectId,
        visitId: (operation.values.visitId as string | null | undefined) ?? null,
        reference,
        title: requireString(operation.values.title, 'title'),
        description: optionalString(operation.values.description),
        severity:
          operation.values.severity === undefined
            ? 'medium'
            : requireEnum(operation.values.severity, OBSERVATION_SEVERITY_VALUES, 'severity'),
        status: 'open',
        buildingId: (operation.values.buildingId as string | null | undefined) ?? null,
        floorId: (operation.values.floorId as string | null | undefined) ?? null,
        zoneId: (operation.values.zoneId as string | null | undefined) ?? null,
        roomId: (operation.values.roomId as string | null | undefined) ?? null,
        lotId: (operation.values.lotId as string | null | undefined) ?? null,
        assignedTo: (operation.values.assignedTo as string | null | undefined) ?? null,
        dueDate: optionalDate(operation.values.dueDate),
        createdBy: context.userId,
        updatedBy: context.userId,
      })
      .returning();
    if (!row) {
      throw new DomainError('OBSERVATION_NOT_FOUND', 'Observation was not created', 500);
    }
    if (row.assignedTo && row.assignedTo !== context.userId) {
      await createNotification(tx, {
        tenantId: context.tenantId,
        userId: row.assignedTo,
        projectId: context.projectId,
        type: 'observation.assigned',
        data: { observationId: row.id, reference: row.reference, title: row.title },
        severity: 'info',
        actorUserId: context.userId,
      });
    }
    await appendAudit(tx, {
      tenantId: context.tenantId,
      projectId: context.projectId,
      actorUserId: context.userId,
      action: 'observation.created',
      resourceType: 'observation',
      resourceId: row.id,
      after: { reference: row.reference, title: row.title, source: 'offline_sync' },
    });
    return resultFor(operation, 'applied', clientRecord(row as unknown as Record<string, unknown>));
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

async function createSnag(
  tx: AppTransaction,
  context: PushContext,
  operation: SyncPushOperation,
): Promise<SyncPushResult> {
  const reference =
    typeof operation.values.reference === 'string' && operation.values.reference.length > 0
      ? operation.values.reference
      : offlineReference('SNAG', operation.entityId);
  try {
    const [row] = await tx
      .insert(snags)
      .values({
        id: operation.entityId,
        tenantId: context.tenantId,
        projectId: context.projectId,
        observationId: (operation.values.observationId as string | null | undefined) ?? null,
        reference,
        title: requireString(operation.values.title, 'title'),
        description: optionalString(operation.values.description),
        priority:
          operation.values.priority === undefined
            ? 'medium'
            : requireEnum(operation.values.priority, SNAG_PRIORITY_VALUES, 'priority'),
        status: 'open',
        buildingId: (operation.values.buildingId as string | null | undefined) ?? null,
        floorId: (operation.values.floorId as string | null | undefined) ?? null,
        zoneId: (operation.values.zoneId as string | null | undefined) ?? null,
        roomId: (operation.values.roomId as string | null | undefined) ?? null,
        lotId: (operation.values.lotId as string | null | undefined) ?? null,
        assignedTo: (operation.values.assignedTo as string | null | undefined) ?? null,
        dueDate: optionalDate(operation.values.dueDate),
        createdBy: context.userId,
        updatedBy: context.userId,
      })
      .returning();
    if (!row) {
      throw new DomainError('SNAG_NOT_FOUND', 'Snag was not created', 500);
    }
    if (row.assignedTo && row.assignedTo !== context.userId) {
      await createNotification(tx, {
        tenantId: context.tenantId,
        userId: row.assignedTo,
        projectId: context.projectId,
        type: 'snag.assigned',
        data: { snagId: row.id, reference: row.reference, title: row.title },
        severity: 'warning',
        actorUserId: context.userId,
      });
    }
    await appendAudit(tx, {
      tenantId: context.tenantId,
      projectId: context.projectId,
      actorUserId: context.userId,
      action: 'snag.created',
      resourceType: 'snag',
      resourceId: row.id,
      after: { reference: row.reference, title: row.title, source: 'offline_sync' },
    });
    return resultFor(operation, 'applied', clientRecord(row as unknown as Record<string, unknown>));
  } catch (error) {
    if (isUniqueViolation(error, 'snags_tenant_project_reference_uq')) {
      throw new DomainError('SNAG_REFERENCE_TAKEN', 'Snag reference is already in use', 409);
    }
    throw error;
  }
}

async function createQualityCheck(
  tx: AppTransaction,
  context: PushContext,
  operation: SyncPushOperation,
): Promise<SyncPushResult> {
  const reference =
    typeof operation.values.reference === 'string' && operation.values.reference.length > 0
      ? operation.values.reference
      : offlineReference('QC', operation.entityId);
  try {
    const [row] = await tx
      .insert(qualityChecks)
      .values({
        id: operation.entityId,
        tenantId: context.tenantId,
        projectId: context.projectId,
        reference,
        title: requireString(operation.values.title, 'title'),
        checklist:
          operation.values.checklist === undefined ? [] : recordArray(operation.values.checklist),
        result:
          operation.values.result === undefined
            ? 'pending'
            : requireEnum(operation.values.result, QUALITY_RESULT_VALUES, 'result'),
        status:
          operation.values.status === undefined
            ? 'planned'
            : requireEnum(operation.values.status, QUALITY_STATUS_VALUES, 'status'),
        checkedAt:
          operation.values.checkedAt === undefined || operation.values.checkedAt === null
            ? null
            : requireDate(operation.values.checkedAt, 'checkedAt'),
        inspectorId: (operation.values.inspectorId as string | null | undefined) ?? null,
        buildingId: (operation.values.buildingId as string | null | undefined) ?? null,
        floorId: (operation.values.floorId as string | null | undefined) ?? null,
        zoneId: (operation.values.zoneId as string | null | undefined) ?? null,
        roomId: (operation.values.roomId as string | null | undefined) ?? null,
        lotId: (operation.values.lotId as string | null | undefined) ?? null,
        notes: optionalString(operation.values.notes),
        createdBy: context.userId,
        updatedBy: context.userId,
      })
      .returning();
    if (!row) {
      throw new DomainError('QUALITY_CHECK_NOT_FOUND', 'Quality check was not created', 500);
    }
    await appendAudit(tx, {
      tenantId: context.tenantId,
      projectId: context.projectId,
      actorUserId: context.userId,
      action: 'quality_check.created',
      resourceType: 'quality_check',
      resourceId: row.id,
      after: { reference: row.reference, title: row.title, source: 'offline_sync' },
    });
    return resultFor(operation, 'applied', clientRecord(row as unknown as Record<string, unknown>));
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

async function createDailyReport(
  tx: AppTransaction,
  context: PushContext,
  operation: SyncPushOperation,
): Promise<SyncPushResult> {
  try {
    const [row] = await tx
      .insert(dailyReports)
      .values({
        id: operation.entityId,
        tenantId: context.tenantId,
        projectId: context.projectId,
        reportDate: requireDateOnly(operation.values.reportDate, 'reportDate'),
        weather: optionalString(operation.values.weather),
        temperatureCelsius: numericValue(operation.values.temperatureCelsius, 'temperatureCelsius'),
        workforceCount:
          operation.values.workforceCount === undefined
            ? 0
            : countValue(operation.values.workforceCount, 'workforceCount'),
        equipmentCount:
          operation.values.equipmentCount === undefined
            ? 0
            : countValue(operation.values.equipmentCount, 'equipmentCount'),
        worksExecuted: optionalString(operation.values.worksExecuted),
        incidents: optionalString(operation.values.incidents),
        deliveries: optionalString(operation.values.deliveries),
        notes: optionalString(operation.values.notes),
        status: 'draft',
        preparedBy: context.userId,
        createdBy: context.userId,
        updatedBy: context.userId,
      })
      .returning();
    if (!row) {
      throw new DomainError('DAILY_REPORT_NOT_FOUND', 'Daily report was not created', 500);
    }
    await appendAudit(tx, {
      tenantId: context.tenantId,
      projectId: context.projectId,
      actorUserId: context.userId,
      action: 'daily_report.created',
      resourceType: 'daily_report',
      resourceId: row.id,
      after: { reportDate: row.reportDate, status: row.status, source: 'offline_sync' },
    });
    return resultFor(operation, 'applied', clientRecord(row as unknown as Record<string, unknown>));
  } catch (error) {
    if (isUniqueViolation(error, 'daily_reports_tenant_project_date_uq')) {
      throw new DomainError(
        'DAILY_REPORT_DATE_TAKEN',
        'A daily report already exists for this date',
        409,
      );
    }
    if (isUniqueViolation(error, 'daily_reports_tenant_project_id_uq')) {
      throw new DomainError('DAILY_REPORT_EXISTS', 'Daily report already exists', 409);
    }
    throw error;
  }
}

async function createPhoto(
  tx: AppTransaction,
  context: PushContext,
  operation: SyncPushOperation,
): Promise<SyncPushResult> {
  const fileId = requireString(operation.values.fileId, 'fileId');
  await assertCleanFile(tx, context, fileId);
  await assertMediaParent(tx, context, operation.values);
  const [row] = await tx
    .insert(photos)
    .values({
      id: operation.entityId,
      tenantId: context.tenantId,
      projectId: context.projectId,
      fileId,
      visitId: (operation.values.visitId as string | null | undefined) ?? null,
      observationId: (operation.values.observationId as string | null | undefined) ?? null,
      snagId: (operation.values.snagId as string | null | undefined) ?? null,
      qualityCheckId: (operation.values.qualityCheckId as string | null | undefined) ?? null,
      role:
        operation.values.role === undefined
          ? 'evidence'
          : requireEnum(operation.values.role, PHOTO_ROLE_VALUES, 'role'),
      caption: optionalString(operation.values.caption),
      takenAt: optionalDate(operation.values.takenAt),
      gpsLatitude: optionalCoordinate(operation.values.gpsLatitude),
      gpsLongitude: optionalCoordinate(operation.values.gpsLongitude),
      createdBy: context.userId,
      updatedBy: context.userId,
    })
    .returning();
  if (!row) {
    throw new DomainError('PHOTO_NOT_FOUND', 'Photo was not created', 500);
  }
  await appendAudit(tx, {
    tenantId: context.tenantId,
    projectId: context.projectId,
    actorUserId: context.userId,
    action: 'photo.created',
    resourceType: 'photo',
    resourceId: row.id,
    after: { fileId, role: row.role, source: 'offline_sync' },
  });
  return resultFor(operation, 'applied', clientRecord(row as unknown as Record<string, unknown>));
}

async function createVideo(
  tx: AppTransaction,
  context: PushContext,
  operation: SyncPushOperation,
): Promise<SyncPushResult> {
  const fileId = requireString(operation.values.fileId, 'fileId');
  await assertCleanFile(tx, context, fileId);
  await assertMediaParent(tx, context, operation.values);
  const [row] = await tx
    .insert(videos)
    .values({
      id: operation.entityId,
      tenantId: context.tenantId,
      projectId: context.projectId,
      fileId,
      visitId: (operation.values.visitId as string | null | undefined) ?? null,
      observationId: (operation.values.observationId as string | null | undefined) ?? null,
      snagId: (operation.values.snagId as string | null | undefined) ?? null,
      qualityCheckId: (operation.values.qualityCheckId as string | null | undefined) ?? null,
      caption: optionalString(operation.values.caption),
      recordedAt: optionalDate(operation.values.recordedAt),
      durationSeconds:
        typeof operation.values.durationSeconds === 'number'
          ? operation.values.durationSeconds
          : null,
      gpsLatitude: optionalCoordinate(operation.values.gpsLatitude),
      gpsLongitude: optionalCoordinate(operation.values.gpsLongitude),
      createdBy: context.userId,
      updatedBy: context.userId,
    })
    .returning();
  if (!row) {
    throw new DomainError('VIDEO_NOT_FOUND', 'Video was not created', 500);
  }
  await appendAudit(tx, {
    tenantId: context.tenantId,
    projectId: context.projectId,
    actorUserId: context.userId,
    action: 'video.created',
    resourceType: 'video',
    resourceId: row.id,
    after: { fileId, source: 'offline_sync' },
  });
  return resultFor(operation, 'applied', clientRecord(row as unknown as Record<string, unknown>));
}

interface MergeOutcome {
  readonly values: Record<string, unknown>;
  readonly conflicts: SyncFieldConflict[];
  readonly applied: boolean;
}

/**
 * Server-authoritative field merge. When the client base version still matches
 * the current row, all submitted fields win. When the row changed in the
 * meantime, submitted fields that differ are reported as conflicts and the
 * server value is kept. Fields the client did not submit are never touched.
 */
function mergeOperation(
  entity: SyncPushOperation['entity'],
  current: Record<string, unknown>,
  operation: SyncPushOperation,
): MergeOutcome {
  const editable = new Set(SYNC_EDITABLE_FIELDS[entity]);
  const baseUpdatedAt = operation.baseUpdatedAt === null ? null : new Date(operation.baseUpdatedAt);
  const baseMatches =
    baseUpdatedAt !== null &&
    !Number.isNaN(baseUpdatedAt.getTime()) &&
    typeof current.updatedAt === 'string' &&
    new Date(current.updatedAt).getTime() === baseUpdatedAt.getTime();
  const values: Record<string, unknown> = { ...current };
  const conflicts: SyncFieldConflict[] = [];
  let applied = false;

  for (const [field, clientValue] of Object.entries(operation.values)) {
    if (!editable.has(field)) {
      continue;
    }
    const serverValue = current[field];
    if (syncValuesEqual(serverValue, clientValue)) {
      continue;
    }
    if (baseMatches) {
      values[field] = clientValue;
      applied = true;
    } else {
      conflicts.push({ field, clientValue, serverValue, resolved: 'server' });
    }
  }

  return { values, conflicts, applied };
}

function changed(
  current: Record<string, unknown>,
  merged: Record<string, unknown>,
  field: string,
): boolean {
  return !syncValuesEqual(current[field], merged[field]);
}

async function updateEntity(
  tx: AppTransaction,
  context: PushContext,
  operation: SyncPushOperation,
): Promise<SyncPushResult> {
  switch (operation.entity) {
    case 'site_visit':
      return updateSiteVisit(tx, context, operation);
    case 'observation':
      return updateObservation(tx, context, operation);
    case 'snag':
      return updateSnag(tx, context, operation);
    case 'quality_check':
      return updateQualityCheck(tx, context, operation);
    case 'daily_report':
      return updateDailyReport(tx, context, operation);
    case 'photo':
      return updatePhoto(tx, context, operation);
    case 'video':
      return updateVideo(tx, context, operation);
    case 'task':
      return updateTask(tx, context, operation);
    default: {
      const exhaustive: never = operation.entity;
      throw new DomainError('SYNC_UNSUPPORTED', `Unsupported entity ${String(exhaustive)}`, 422);
    }
  }
}

async function updateSiteVisit(
  tx: AppTransaction,
  context: PushContext,
  operation: SyncPushOperation,
): Promise<SyncPushResult> {
  const [currentRow] = await tx
    .select()
    .from(siteVisits)
    .where(
      and(
        eq(siteVisits.tenantId, context.tenantId),
        eq(siteVisits.projectId, context.projectId),
        eq(siteVisits.id, operation.entityId),
      ),
    )
    .limit(1);
  if (!currentRow) {
    throw new DomainError('SYNC_NOT_FOUND', 'The record no longer exists', 404);
  }
  const current = clientRecord(currentRow as unknown as Record<string, unknown>);
  const merged = mergeOperation('site_visit', current, operation);
  if (!merged.applied) {
    return resultFor(
      operation,
      merged.conflicts.length > 0 ? 'conflict' : 'unchanged',
      current,
      merged.conflicts,
    );
  }

  const update: Partial<typeof siteVisits.$inferInsert> = { updatedBy: context.userId };
  if (changed(current, merged.values, 'reference')) {
    update.reference = requireString(merged.values.reference, 'reference');
  }
  if (changed(current, merged.values, 'title')) {
    update.title = requireString(merged.values.title, 'title');
  }
  if (changed(current, merged.values, 'purpose')) {
    update.purpose = optionalString(merged.values.purpose);
  }
  if (changed(current, merged.values, 'visitDate')) {
    update.visitDate = requireDate(merged.values.visitDate, 'visitDate');
  }
  if (changed(current, merged.values, 'weather')) {
    update.weather = optionalString(merged.values.weather);
  }
  if (changed(current, merged.values, 'attendees')) {
    update.attendees = recordArray(merged.values.attendees);
  }
  if (changed(current, merged.values, 'notes')) {
    update.notes = optionalString(merged.values.notes);
  }
  if (changed(current, merged.values, 'status')) {
    update.status = requireEnum(merged.values.status, VISIT_STATUS_VALUES, 'status');
  }

  try {
    const [row] = await tx
      .update(siteVisits)
      .set(update)
      .where(
        and(
          eq(siteVisits.tenantId, context.tenantId),
          eq(siteVisits.projectId, context.projectId),
          eq(siteVisits.id, operation.entityId),
        ),
      )
      .returning();
    if (!row) {
      throw new DomainError('SYNC_NOT_FOUND', 'The record no longer exists', 404);
    }
    await appendAudit(tx, {
      tenantId: context.tenantId,
      projectId: context.projectId,
      actorUserId: context.userId,
      action: 'site_visit.updated',
      resourceType: 'site_visit',
      resourceId: row.id,
      before: current,
      after: { ...clientRecord(row as unknown as Record<string, unknown>), source: 'offline_sync' },
    });
    return resultFor(
      operation,
      merged.conflicts.length > 0 ? 'conflict' : 'applied',
      clientRecord(row as unknown as Record<string, unknown>),
      merged.conflicts,
    );
  } catch (error) {
    if (isUniqueViolation(error, 'site_visits_tenant_project_reference_uq')) {
      throw new DomainError('SITE_VISIT_REFERENCE_TAKEN', 'Visit reference is already in use', 409);
    }
    throw error;
  }
}

async function updateObservation(
  tx: AppTransaction,
  context: PushContext,
  operation: SyncPushOperation,
): Promise<SyncPushResult> {
  const [currentRow] = await tx
    .select()
    .from(observations)
    .where(
      and(
        eq(observations.tenantId, context.tenantId),
        eq(observations.projectId, context.projectId),
        eq(observations.id, operation.entityId),
      ),
    )
    .limit(1);
  if (!currentRow) {
    throw new DomainError('SYNC_NOT_FOUND', 'The record no longer exists', 404);
  }
  const current = clientRecord(currentRow as unknown as Record<string, unknown>);
  const merged = mergeOperation('observation', current, operation);
  if (!merged.applied) {
    return resultFor(
      operation,
      merged.conflicts.length > 0 ? 'conflict' : 'unchanged',
      current,
      merged.conflicts,
    );
  }

  const update: Partial<typeof observations.$inferInsert> = { updatedBy: context.userId };
  if (changed(current, merged.values, 'reference')) {
    update.reference = requireString(merged.values.reference, 'reference');
  }
  if (changed(current, merged.values, 'title')) {
    update.title = requireString(merged.values.title, 'title');
  }
  if (changed(current, merged.values, 'description')) {
    update.description = optionalString(merged.values.description);
  }
  if (changed(current, merged.values, 'severity')) {
    update.severity = requireEnum(merged.values.severity, OBSERVATION_SEVERITY_VALUES, 'severity');
  }
  if (changed(current, merged.values, 'status')) {
    const status = requireEnum(merged.values.status, OBSERVATION_STATUS_VALUES, 'status');
    update.status = status;
    update.resolvedAt =
      status === 'resolved' || status === 'closed'
        ? ((currentRow.resolvedAt as Date | null) ?? new Date())
        : null;
  }
  if (changed(current, merged.values, 'visitId')) {
    update.visitId = (merged.values.visitId as string | null | undefined) ?? null;
  }
  if (changed(current, merged.values, 'assignedTo')) {
    update.assignedTo = (merged.values.assignedTo as string | null | undefined) ?? null;
  }
  if (changed(current, merged.values, 'dueDate')) {
    update.dueDate = optionalDate(merged.values.dueDate);
  }
  if (changed(current, merged.values, 'buildingId')) {
    update.buildingId = (merged.values.buildingId as string | null | undefined) ?? null;
  }
  if (changed(current, merged.values, 'floorId')) {
    update.floorId = (merged.values.floorId as string | null | undefined) ?? null;
  }
  if (changed(current, merged.values, 'zoneId')) {
    update.zoneId = (merged.values.zoneId as string | null | undefined) ?? null;
  }
  if (changed(current, merged.values, 'roomId')) {
    update.roomId = (merged.values.roomId as string | null | undefined) ?? null;
  }
  if (changed(current, merged.values, 'lotId')) {
    update.lotId = (merged.values.lotId as string | null | undefined) ?? null;
  }

  try {
    const [row] = await tx
      .update(observations)
      .set(update)
      .where(
        and(
          eq(observations.tenantId, context.tenantId),
          eq(observations.projectId, context.projectId),
          eq(observations.id, operation.entityId),
        ),
      )
      .returning();
    if (!row) {
      throw new DomainError('SYNC_NOT_FOUND', 'The record no longer exists', 404);
    }
    if (
      row.assignedTo &&
      row.assignedTo !== context.userId &&
      row.assignedTo !== currentRow.assignedTo
    ) {
      await createNotification(tx, {
        tenantId: context.tenantId,
        userId: row.assignedTo,
        projectId: context.projectId,
        type: 'observation.assigned',
        data: { observationId: row.id, reference: row.reference, title: row.title },
        severity: 'info',
        actorUserId: context.userId,
      });
    }
    await appendAudit(tx, {
      tenantId: context.tenantId,
      projectId: context.projectId,
      actorUserId: context.userId,
      action: 'observation.updated',
      resourceType: 'observation',
      resourceId: row.id,
      before: current,
      after: { ...clientRecord(row as unknown as Record<string, unknown>), source: 'offline_sync' },
    });
    return resultFor(
      operation,
      merged.conflicts.length > 0 ? 'conflict' : 'applied',
      clientRecord(row as unknown as Record<string, unknown>),
      merged.conflicts,
    );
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

async function updateSnag(
  tx: AppTransaction,
  context: PushContext,
  operation: SyncPushOperation,
): Promise<SyncPushResult> {
  const [currentRow] = await tx
    .select()
    .from(snags)
    .where(
      and(
        eq(snags.tenantId, context.tenantId),
        eq(snags.projectId, context.projectId),
        eq(snags.id, operation.entityId),
      ),
    )
    .limit(1);
  if (!currentRow) {
    throw new DomainError('SYNC_NOT_FOUND', 'The record no longer exists', 404);
  }
  const current = clientRecord(currentRow as unknown as Record<string, unknown>);
  const merged = mergeOperation('snag', current, operation);
  if (!merged.applied) {
    return resultFor(
      operation,
      merged.conflicts.length > 0 ? 'conflict' : 'unchanged',
      current,
      merged.conflicts,
    );
  }

  const update: Partial<typeof snags.$inferInsert> = { updatedBy: context.userId };
  if (changed(current, merged.values, 'reference')) {
    update.reference = requireString(merged.values.reference, 'reference');
  }
  if (changed(current, merged.values, 'title')) {
    update.title = requireString(merged.values.title, 'title');
  }
  if (changed(current, merged.values, 'description')) {
    update.description = optionalString(merged.values.description);
  }
  if (changed(current, merged.values, 'priority')) {
    update.priority = requireEnum(merged.values.priority, SNAG_PRIORITY_VALUES, 'priority');
  }
  if (changed(current, merged.values, 'observationId')) {
    update.observationId = (merged.values.observationId as string | null | undefined) ?? null;
  }
  if (changed(current, merged.values, 'assignedTo')) {
    update.assignedTo = (merged.values.assignedTo as string | null | undefined) ?? null;
  }
  if (changed(current, merged.values, 'dueDate')) {
    update.dueDate = optionalDate(merged.values.dueDate);
  }
  if (changed(current, merged.values, 'buildingId')) {
    update.buildingId = (merged.values.buildingId as string | null | undefined) ?? null;
  }
  if (changed(current, merged.values, 'floorId')) {
    update.floorId = (merged.values.floorId as string | null | undefined) ?? null;
  }
  if (changed(current, merged.values, 'zoneId')) {
    update.zoneId = (merged.values.zoneId as string | null | undefined) ?? null;
  }
  if (changed(current, merged.values, 'roomId')) {
    update.roomId = (merged.values.roomId as string | null | undefined) ?? null;
  }
  if (changed(current, merged.values, 'lotId')) {
    update.lotId = (merged.values.lotId as string | null | undefined) ?? null;
  }
  if (changed(current, merged.values, 'status')) {
    const nextStatus = requireEnum(merged.values.status, SNAG_STATUS_VALUES, 'status');
    await assertSnagTransition(tx, context, currentRow, nextStatus);
    update.status = nextStatus;
    const now = new Date();
    if (nextStatus === 'raised') {
      update.raisedAt = now;
      update.raisedBy = context.userId;
    } else if (nextStatus === 'verified') {
      update.verifiedAt = now;
      update.verifiedBy = context.userId;
    } else if (nextStatus === 'closed') {
      update.closedAt = now;
      update.closedBy = context.userId;
    } else if (nextStatus === 'open') {
      update.raisedAt = null;
      update.raisedBy = null;
      update.verifiedAt = null;
      update.verifiedBy = null;
      update.closedAt = null;
      update.closedBy = null;
    }
  }

  try {
    const [row] = await tx
      .update(snags)
      .set(update)
      .where(
        and(
          eq(snags.tenantId, context.tenantId),
          eq(snags.projectId, context.projectId),
          eq(snags.id, operation.entityId),
        ),
      )
      .returning();
    if (!row) {
      throw new DomainError('SYNC_NOT_FOUND', 'The record no longer exists', 404);
    }
    if (
      row.assignedTo &&
      row.assignedTo !== context.userId &&
      row.assignedTo !== currentRow.assignedTo
    ) {
      await createNotification(tx, {
        tenantId: context.tenantId,
        userId: row.assignedTo,
        projectId: context.projectId,
        type: 'snag.assigned',
        data: { snagId: row.id, reference: row.reference, title: row.title },
        severity: 'warning',
        actorUserId: context.userId,
      });
    }
    await appendAudit(tx, {
      tenantId: context.tenantId,
      projectId: context.projectId,
      actorUserId: context.userId,
      action: 'snag.updated',
      resourceType: 'snag',
      resourceId: row.id,
      before: current,
      after: { ...clientRecord(row as unknown as Record<string, unknown>), source: 'offline_sync' },
    });
    return resultFor(
      operation,
      merged.conflicts.length > 0 ? 'conflict' : 'applied',
      clientRecord(row as unknown as Record<string, unknown>),
      merged.conflicts,
    );
  } catch (error) {
    if (isUniqueViolation(error, 'snags_tenant_project_reference_uq')) {
      throw new DomainError('SNAG_REFERENCE_TAKEN', 'Snag reference is already in use', 409);
    }
    throw error;
  }
}

async function assertSnagTransition(
  tx: AppTransaction,
  context: PushContext,
  current: { readonly status: string; readonly id: string },
  nextStatus: string,
): Promise<void> {
  if (current.status === nextStatus) {
    return;
  }
  const allowed =
    (current.status === 'open' && (nextStatus === 'raised' || nextStatus === 'closed')) ||
    (current.status === 'raised' && (nextStatus === 'verified' || nextStatus === 'closed')) ||
    (current.status === 'verified' && nextStatus === 'closed') ||
    (current.status === 'closed' && nextStatus === 'open');
  if (!allowed) {
    throw new DomainError(
      'INVALID_SNAG_TRANSITION',
      `Cannot move a snag from ${current.status} to ${nextStatus}`,
      409,
    );
  }
  if (nextStatus === 'closed') {
    const proof = await tx.execute(sql`
      select 1
      from photos p
      join files f on f.tenant_id = p.tenant_id and f.project_id = p.project_id and f.id = p.file_id
      where p.tenant_id = ${context.tenantId}::uuid
        and p.project_id = ${context.projectId}::uuid
        and p.snag_id = ${current.id}::uuid
        and p.role = 'proof'
        and f.scan_status = 'clean'
        and p.deleted_at is null
      limit 1
    `);
    if (proof.rows.length === 0) {
      throw new DomainError(
        'SNAG_PROOF_REQUIRED',
        'A clean proof photograph is required before closing a snag',
        409,
      );
    }
  }
}

async function updateQualityCheck(
  tx: AppTransaction,
  context: PushContext,
  operation: SyncPushOperation,
): Promise<SyncPushResult> {
  const [currentRow] = await tx
    .select()
    .from(qualityChecks)
    .where(
      and(
        eq(qualityChecks.tenantId, context.tenantId),
        eq(qualityChecks.projectId, context.projectId),
        eq(qualityChecks.id, operation.entityId),
      ),
    )
    .limit(1);
  if (!currentRow) {
    throw new DomainError('SYNC_NOT_FOUND', 'The record no longer exists', 404);
  }
  const current = clientRecord(currentRow as unknown as Record<string, unknown>);
  const merged = mergeOperation('quality_check', current, operation);
  if (!merged.applied) {
    return resultFor(
      operation,
      merged.conflicts.length > 0 ? 'conflict' : 'unchanged',
      current,
      merged.conflicts,
    );
  }

  const update: Partial<typeof qualityChecks.$inferInsert> = { updatedBy: context.userId };
  if (changed(current, merged.values, 'reference')) {
    update.reference = requireString(merged.values.reference, 'reference');
  }
  if (changed(current, merged.values, 'title')) {
    update.title = requireString(merged.values.title, 'title');
  }
  if (changed(current, merged.values, 'checklist')) {
    update.checklist = recordArray(merged.values.checklist);
  }
  if (changed(current, merged.values, 'result')) {
    update.result = requireEnum(merged.values.result, QUALITY_RESULT_VALUES, 'result');
  }
  if (changed(current, merged.values, 'status')) {
    const status = requireEnum(merged.values.status, QUALITY_STATUS_VALUES, 'status');
    update.status = status;
    if (status === 'completed' && !currentRow.checkedAt) {
      update.checkedAt = new Date();
    }
  }
  if (changed(current, merged.values, 'checkedAt')) {
    update.checkedAt = optionalDate(merged.values.checkedAt);
  }
  if (changed(current, merged.values, 'inspectorId')) {
    update.inspectorId = (merged.values.inspectorId as string | null | undefined) ?? null;
  }
  if (changed(current, merged.values, 'notes')) {
    update.notes = optionalString(merged.values.notes);
  }
  if (changed(current, merged.values, 'buildingId')) {
    update.buildingId = (merged.values.buildingId as string | null | undefined) ?? null;
  }
  if (changed(current, merged.values, 'floorId')) {
    update.floorId = (merged.values.floorId as string | null | undefined) ?? null;
  }
  if (changed(current, merged.values, 'zoneId')) {
    update.zoneId = (merged.values.zoneId as string | null | undefined) ?? null;
  }
  if (changed(current, merged.values, 'roomId')) {
    update.roomId = (merged.values.roomId as string | null | undefined) ?? null;
  }
  if (changed(current, merged.values, 'lotId')) {
    update.lotId = (merged.values.lotId as string | null | undefined) ?? null;
  }

  try {
    const [row] = await tx
      .update(qualityChecks)
      .set(update)
      .where(
        and(
          eq(qualityChecks.tenantId, context.tenantId),
          eq(qualityChecks.projectId, context.projectId),
          eq(qualityChecks.id, operation.entityId),
        ),
      )
      .returning();
    if (!row) {
      throw new DomainError('SYNC_NOT_FOUND', 'The record no longer exists', 404);
    }
    await appendAudit(tx, {
      tenantId: context.tenantId,
      projectId: context.projectId,
      actorUserId: context.userId,
      action: 'quality_check.updated',
      resourceType: 'quality_check',
      resourceId: row.id,
      before: current,
      after: { ...clientRecord(row as unknown as Record<string, unknown>), source: 'offline_sync' },
    });
    return resultFor(
      operation,
      merged.conflicts.length > 0 ? 'conflict' : 'applied',
      clientRecord(row as unknown as Record<string, unknown>),
      merged.conflicts,
    );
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

async function updateDailyReport(
  tx: AppTransaction,
  context: PushContext,
  operation: SyncPushOperation,
): Promise<SyncPushResult> {
  const [currentRow] = await tx
    .select()
    .from(dailyReports)
    .where(
      and(
        eq(dailyReports.tenantId, context.tenantId),
        eq(dailyReports.projectId, context.projectId),
        eq(dailyReports.id, operation.entityId),
      ),
    )
    .limit(1);
  if (!currentRow) {
    throw new DomainError('SYNC_NOT_FOUND', 'The record no longer exists', 404);
  }
  const current = clientRecord(currentRow as unknown as Record<string, unknown>);
  const values: Record<string, unknown> = { ...operation.values };
  if ('temperatureCelsius' in values) {
    values.temperatureCelsius = numericValue(values.temperatureCelsius, 'temperatureCelsius');
  }
  const merged = mergeOperation('daily_report', current, { ...operation, values });
  if (!merged.applied) {
    return resultFor(
      operation,
      merged.conflicts.length > 0 ? 'conflict' : 'unchanged',
      current,
      merged.conflicts,
    );
  }

  const update: Partial<typeof dailyReports.$inferInsert> = { updatedBy: context.userId };
  if (changed(current, merged.values, 'reportDate')) {
    update.reportDate = requireDateOnly(merged.values.reportDate, 'reportDate');
  }
  if (changed(current, merged.values, 'weather')) {
    update.weather = optionalString(merged.values.weather);
  }
  if (changed(current, merged.values, 'temperatureCelsius')) {
    update.temperatureCelsius = numericValue(
      merged.values.temperatureCelsius,
      'temperatureCelsius',
    );
  }
  if (changed(current, merged.values, 'workforceCount')) {
    update.workforceCount = countValue(merged.values.workforceCount, 'workforceCount');
  }
  if (changed(current, merged.values, 'equipmentCount')) {
    update.equipmentCount = countValue(merged.values.equipmentCount, 'equipmentCount');
  }
  for (const field of ['worksExecuted', 'incidents', 'deliveries', 'notes'] as const) {
    if (changed(current, merged.values, field)) {
      update[field] = optionalString(merged.values[field]);
    }
  }
  if (changed(current, merged.values, 'status')) {
    const nextStatus = requireEnum(merged.values.status, DAILY_REPORT_STATUSES, 'status');
    assertDailyReportTransition(currentRow.status, nextStatus);
    update.status = nextStatus;
  }

  try {
    const [row] = await tx
      .update(dailyReports)
      .set(update)
      .where(
        and(
          eq(dailyReports.tenantId, context.tenantId),
          eq(dailyReports.projectId, context.projectId),
          eq(dailyReports.id, operation.entityId),
        ),
      )
      .returning();
    if (!row) {
      throw new DomainError('SYNC_NOT_FOUND', 'The record no longer exists', 404);
    }
    await appendAudit(tx, {
      tenantId: context.tenantId,
      projectId: context.projectId,
      actorUserId: context.userId,
      action: 'daily_report.updated',
      resourceType: 'daily_report',
      resourceId: row.id,
      before: current,
      after: { ...clientRecord(row as unknown as Record<string, unknown>), source: 'offline_sync' },
    });
    return resultFor(
      operation,
      merged.conflicts.length > 0 ? 'conflict' : 'applied',
      clientRecord(row as unknown as Record<string, unknown>),
      merged.conflicts,
    );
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

async function updatePhoto(
  tx: AppTransaction,
  context: PushContext,
  operation: SyncPushOperation,
): Promise<SyncPushResult> {
  const [currentRow] = await tx
    .select()
    .from(photos)
    .where(
      and(
        eq(photos.tenantId, context.tenantId),
        eq(photos.projectId, context.projectId),
        eq(photos.id, operation.entityId),
      ),
    )
    .limit(1);
  if (!currentRow) {
    throw new DomainError('SYNC_NOT_FOUND', 'The record no longer exists', 404);
  }
  const current = clientRecord(currentRow as unknown as Record<string, unknown>);
  const merged = mergeOperation('photo', current, operation);
  if (!merged.applied) {
    return resultFor(
      operation,
      merged.conflicts.length > 0 ? 'conflict' : 'unchanged',
      current,
      merged.conflicts,
    );
  }

  const update: Partial<typeof photos.$inferInsert> = { updatedBy: context.userId };
  if (changed(current, merged.values, 'caption')) {
    update.caption = optionalString(merged.values.caption);
  }
  if (changed(current, merged.values, 'role')) {
    update.role = requireEnum(merged.values.role, PHOTO_ROLE_VALUES, 'role');
  }
  if (changed(current, merged.values, 'takenAt')) {
    update.takenAt = optionalDate(merged.values.takenAt);
  }
  if (changed(current, merged.values, 'gpsLatitude')) {
    update.gpsLatitude = optionalCoordinate(merged.values.gpsLatitude);
  }
  if (changed(current, merged.values, 'gpsLongitude')) {
    update.gpsLongitude = optionalCoordinate(merged.values.gpsLongitude);
  }

  const [row] = await tx
    .update(photos)
    .set(update)
    .where(
      and(
        eq(photos.tenantId, context.tenantId),
        eq(photos.projectId, context.projectId),
        eq(photos.id, operation.entityId),
      ),
    )
    .returning();
  if (!row) {
    throw new DomainError('SYNC_NOT_FOUND', 'The record no longer exists', 404);
  }
  await appendAudit(tx, {
    tenantId: context.tenantId,
    projectId: context.projectId,
    actorUserId: context.userId,
    action: 'photo.updated',
    resourceType: 'photo',
    resourceId: row.id,
    before: current,
    after: { ...clientRecord(row as unknown as Record<string, unknown>), source: 'offline_sync' },
  });
  return resultFor(
    operation,
    merged.conflicts.length > 0 ? 'conflict' : 'applied',
    clientRecord(row as unknown as Record<string, unknown>),
    merged.conflicts,
  );
}

async function updateVideo(
  tx: AppTransaction,
  context: PushContext,
  operation: SyncPushOperation,
): Promise<SyncPushResult> {
  const [currentRow] = await tx
    .select()
    .from(videos)
    .where(
      and(
        eq(videos.tenantId, context.tenantId),
        eq(videos.projectId, context.projectId),
        eq(videos.id, operation.entityId),
      ),
    )
    .limit(1);
  if (!currentRow) {
    throw new DomainError('SYNC_NOT_FOUND', 'The record no longer exists', 404);
  }
  const current = clientRecord(currentRow as unknown as Record<string, unknown>);
  const merged = mergeOperation('video', current, operation);
  if (!merged.applied) {
    return resultFor(
      operation,
      merged.conflicts.length > 0 ? 'conflict' : 'unchanged',
      current,
      merged.conflicts,
    );
  }

  const update: Partial<typeof videos.$inferInsert> = { updatedBy: context.userId };
  if (changed(current, merged.values, 'caption')) {
    update.caption = optionalString(merged.values.caption);
  }
  if (changed(current, merged.values, 'recordedAt')) {
    update.recordedAt = optionalDate(merged.values.recordedAt);
  }
  if (changed(current, merged.values, 'durationSeconds')) {
    update.durationSeconds =
      typeof merged.values.durationSeconds === 'number' ? merged.values.durationSeconds : null;
  }
  if (changed(current, merged.values, 'gpsLatitude')) {
    update.gpsLatitude = optionalCoordinate(merged.values.gpsLatitude);
  }
  if (changed(current, merged.values, 'gpsLongitude')) {
    update.gpsLongitude = optionalCoordinate(merged.values.gpsLongitude);
  }

  const [row] = await tx
    .update(videos)
    .set(update)
    .where(
      and(
        eq(videos.tenantId, context.tenantId),
        eq(videos.projectId, context.projectId),
        eq(videos.id, operation.entityId),
      ),
    )
    .returning();
  if (!row) {
    throw new DomainError('SYNC_NOT_FOUND', 'The record no longer exists', 404);
  }
  await appendAudit(tx, {
    tenantId: context.tenantId,
    projectId: context.projectId,
    actorUserId: context.userId,
    action: 'video.updated',
    resourceType: 'video',
    resourceId: row.id,
    before: current,
    after: { ...clientRecord(row as unknown as Record<string, unknown>), source: 'offline_sync' },
  });
  return resultFor(
    operation,
    merged.conflicts.length > 0 ? 'conflict' : 'applied',
    clientRecord(row as unknown as Record<string, unknown>),
    merged.conflicts,
  );
}

async function updateTask(
  tx: AppTransaction,
  context: PushContext,
  operation: SyncPushOperation,
): Promise<SyncPushResult> {
  const [currentRow] = await tx
    .select()
    .from(tasks)
    .where(
      and(
        eq(tasks.tenantId, context.tenantId),
        eq(tasks.projectId, context.projectId),
        eq(tasks.id, operation.entityId),
      ),
    )
    .limit(1);
  if (!currentRow) {
    throw new DomainError('SYNC_NOT_FOUND', 'The record no longer exists', 404);
  }
  const current = clientRecord(currentRow as unknown as Record<string, unknown>);
  const merged = mergeOperation('task', current, operation);
  if (!merged.applied) {
    return resultFor(
      operation,
      merged.conflicts.length > 0 ? 'conflict' : 'unchanged',
      current,
      merged.conflicts,
    );
  }

  const nextStatus = requireEnum(merged.values.status, TASK_STATUS_VALUES, 'status');
  const [row] = await tx
    .update(tasks)
    .set({
      status: nextStatus,
      completedAt: nextStatus === 'done' ? (currentRow.completedAt ?? new Date()) : null,
      updatedBy: context.userId,
    })
    .where(
      and(
        eq(tasks.tenantId, context.tenantId),
        eq(tasks.projectId, context.projectId),
        eq(tasks.id, operation.entityId),
      ),
    )
    .returning();
  if (!row) {
    throw new DomainError('SYNC_NOT_FOUND', 'The record no longer exists', 404);
  }
  await appendAudit(tx, {
    tenantId: context.tenantId,
    projectId: context.projectId,
    actorUserId: context.userId,
    action: 'task.updated',
    resourceType: 'task',
    resourceId: row.id,
    before: current,
    after: { ...clientRecord(row as unknown as Record<string, unknown>), source: 'offline_sync' },
  });
  return resultFor(
    operation,
    merged.conflicts.length > 0 ? 'conflict' : 'applied',
    clientRecord(row as unknown as Record<string, unknown>),
    merged.conflicts,
  );
}

export function isSyncPushableEntity(value: string): boolean {
  return (SYNC_PUSHABLE_ENTITIES as readonly string[]).includes(value);
}
