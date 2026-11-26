import type { PermissionKey } from './permissions';

/**
 * Entities that can be pulled into the offline mobile database. Read-only
 * reference entities are included so field teams can work without connectivity.
 */
export const SYNC_ENTITIES = [
  'site_visit',
  'observation',
  'snag',
  'quality_check',
  'daily_report',
  'photo',
  'video',
  'task',
  'building',
  'floor',
  'zone',
  'room',
  'lot',
  'document',
  'schedule_activity',
  'equipment',
  'library_resource',
  'meeting',
  'member',
] as const;

export type SyncEntity = (typeof SYNC_ENTITIES)[number];

/**
 * Entities the mobile client is allowed to create or update while offline.
 */
export const SYNC_PUSHABLE_ENTITIES = [
  'site_visit',
  'observation',
  'snag',
  'quality_check',
  'daily_report',
  'photo',
  'video',
  'task',
] as const;

export type SyncPushableEntity = (typeof SYNC_PUSHABLE_ENTITIES)[number];

export const SYNC_READ_PERMISSIONS: Readonly<Record<SyncEntity, PermissionKey>> = {
  site_visit: 'site_visit:read',
  observation: 'observation:read',
  snag: 'snag:read',
  quality_check: 'quality_check:read',
  daily_report: 'site_visit:read',
  photo: 'document:read',
  video: 'document:read',
  task: 'task:read',
  building: 'project:read',
  floor: 'project:read',
  zone: 'project:read',
  room: 'project:read',
  lot: 'project:read',
  document: 'document:read',
  schedule_activity: 'schedule:read',
  equipment: 'resource:read',
  library_resource: 'library:read',
  meeting: 'meeting:read',
  member: 'member:read',
};

export const SYNC_CREATE_PERMISSIONS: Readonly<Record<SyncPushableEntity, PermissionKey>> = {
  site_visit: 'site_visit:create',
  observation: 'observation:create',
  snag: 'snag:create',
  quality_check: 'quality_check:create',
  daily_report: 'site_visit:create',
  photo: 'photo:upload',
  video: 'photo:upload',
  task: 'task:manage',
};

export const SYNC_UPDATE_PERMISSIONS: Readonly<Record<SyncPushableEntity, PermissionKey>> = {
  site_visit: 'site_visit:update',
  observation: 'observation:update',
  snag: 'snag:update',
  quality_check: 'quality_check:update',
  daily_report: 'site_visit:update',
  photo: 'photo:upload',
  video: 'photo:upload',
  task: 'task:manage',
};

/**
 * Coarse endpoint gates. The sync service still checks the per-entity
 * permission before every read or write, so holding one of these keys only
 * unlocks the routes, never data outside the caller's scope.
 */
export const SYNC_PULL_PERMISSIONS: readonly PermissionKey[] = [
  ...new Set(Object.values(SYNC_READ_PERMISSIONS)),
];

export const SYNC_PUSH_PERMISSIONS: readonly PermissionKey[] = [
  ...new Set([
    ...Object.values(SYNC_CREATE_PERMISSIONS),
    ...Object.values(SYNC_UPDATE_PERMISSIONS),
  ]),
];

/**
 * Fields an offline client may change after creation. Identity, tenant,
 * project and file bindings stay server-controlled.
 */
export const SYNC_EDITABLE_FIELDS: Readonly<Record<SyncPushableEntity, readonly string[]>> = {
  site_visit: [
    'reference',
    'title',
    'purpose',
    'visitDate',
    'weather',
    'attendees',
    'notes',
    'status',
  ],
  observation: [
    'reference',
    'title',
    'description',
    'severity',
    'status',
    'visitId',
    'buildingId',
    'floorId',
    'zoneId',
    'roomId',
    'lotId',
    'assignedTo',
    'dueDate',
  ],
  snag: [
    'reference',
    'title',
    'description',
    'priority',
    'status',
    'observationId',
    'buildingId',
    'floorId',
    'zoneId',
    'roomId',
    'lotId',
    'assignedTo',
    'dueDate',
  ],
  quality_check: [
    'reference',
    'title',
    'checklist',
    'result',
    'status',
    'checkedAt',
    'inspectorId',
    'buildingId',
    'floorId',
    'zoneId',
    'roomId',
    'lotId',
    'notes',
  ],
  daily_report: [
    'reportDate',
    'weather',
    'temperatureCelsius',
    'workforceCount',
    'equipmentCount',
    'worksExecuted',
    'incidents',
    'deliveries',
    'notes',
    'status',
  ],
  photo: ['caption', 'role', 'takenAt', 'gpsLatitude', 'gpsLongitude'],
  video: ['caption', 'recordedAt', 'durationSeconds', 'gpsLatitude', 'gpsLongitude'],
  task: ['status'],
};

export type SyncAction = 'create' | 'update';

export interface SyncChange {
  readonly entity: SyncEntity;
  readonly id: string;
  readonly data: Readonly<Record<string, unknown>>;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
}

export interface SyncPullResponse {
  readonly changes: readonly SyncChange[];
  readonly serverTime: string;
  readonly hasMore: boolean;
}

export interface SyncPushOperation {
  readonly clientOperationId: string;
  readonly entity: SyncPushableEntity;
  readonly action: SyncAction;
  readonly entityId: string;
  readonly baseUpdatedAt: string | Date | null;
  readonly clientUpdatedAt: string | Date;
  readonly values: Readonly<Record<string, unknown>>;
}

export type SyncPushStatus = 'applied' | 'unchanged' | 'conflict' | 'rejected' | 'duplicate';

export interface SyncFieldConflict {
  readonly field: string;
  readonly clientValue: unknown;
  readonly serverValue: unknown;
  readonly resolved: 'server';
}

export interface SyncPushResult {
  readonly clientOperationId: string;
  readonly entity: SyncPushableEntity;
  readonly entityId: string;
  readonly status: SyncPushStatus;
  readonly record?: Readonly<Record<string, unknown>>;
  readonly conflicts?: readonly SyncFieldConflict[];
  readonly code?: string;
  readonly message?: string;
}

export interface SyncPushResponse {
  readonly results: readonly SyncPushResult[];
  readonly serverTime: string;
}

export interface MergeSyncValuesInput {
  readonly allowedFields: readonly string[];
  readonly base: Readonly<Record<string, unknown>> | null;
  readonly client: Readonly<Record<string, unknown>>;
  readonly server: Readonly<Record<string, unknown>>;
}

export interface MergeSyncValuesResult {
  readonly values: Readonly<Record<string, unknown>>;
  readonly appliedFields: readonly string[];
  readonly conflicts: readonly SyncFieldConflict[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Structural equality used by the sync merge. Dates compare by timestamp and
 * objects/arrays compare by content, so a JSON round-trip does not look like a
 * change to the merge algorithm.
 */
export function syncValuesEqual(left: unknown, right: unknown): boolean {
  if (left === right) {
    return true;
  }
  if (left instanceof Date || right instanceof Date) {
    return new Date(String(left)).getTime() === new Date(String(right)).getTime();
  }
  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length &&
      left.every((value, index) => syncValuesEqual(value, right[index]))
    );
  }
  if (isPlainObject(left) && isPlainObject(right)) {
    const leftKeys = Object.keys(left).sort();
    const rightKeys = Object.keys(right).sort();
    return (
      leftKeys.length === rightKeys.length &&
      leftKeys.every(
        (key, index) => key === rightKeys[index] && syncValuesEqual(left[key], right[key]),
      )
    );
  }
  return false;
}

/**
 * Three-way field merge used by the offline sync endpoint.
 *
 * The server copy is authoritative whenever it changed since the client's base
 * version. Fields the server did not touch accept the offline value, so two
 * inspectors editing different fields of the same record both keep their work.
 * Every discarded client value is returned as a conflict for the mobile history
 * panel and the audit trail.
 */
export function mergeSyncValues(input: MergeSyncValuesInput): MergeSyncValuesResult {
  const allowed = new Set(input.allowedFields);
  const values: Record<string, unknown> = { ...input.server };
  const appliedFields: string[] = [];
  const conflicts: SyncFieldConflict[] = [];

  for (const [field, clientValue] of Object.entries(input.client)) {
    if (!allowed.has(field)) {
      continue;
    }
    const serverValue = input.server[field];
    const baseValue = input.base ? input.base[field] : undefined;
    if (syncValuesEqual(serverValue, clientValue)) {
      continue;
    }
    if (input.base === null || syncValuesEqual(serverValue, baseValue)) {
      values[field] = clientValue;
      appliedFields.push(field);
      continue;
    }
    conflicts.push({
      field,
      clientValue,
      serverValue,
      resolved: 'server',
    });
  }

  return { values, appliedFields, conflicts };
}

/**
 * Builds a collision-resistant reference for records created offline. The
 * server rejects duplicates, and the client retries with the returned record.
 */
export function offlineReference(prefix: string, entityId: string, now = new Date()): string {
  const date = now.toISOString().slice(0, 10).replaceAll('-', '');
  const suffix = entityId.replaceAll('-', '').slice(-6).toUpperCase();
  return `${prefix}-${date}-${suffix}`;
}
