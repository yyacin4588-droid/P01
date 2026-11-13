import AsyncStorage from '@react-native-async-storage/async-storage';
import { newId, type SyncEntity } from '@p01/shared';
import * as SecureStore from 'expo-secure-store';
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';
import type { OfflineStore, OutboxFilter } from '@p01/offline';
import type {
  LocalRecord,
  OutboxOperation,
  SyncConflict,
} from '@p01/offline';

const DB_KEY_STORAGE = 'p01.mobile.db.key';

export type MediaKind = 'photo' | 'video';
export type MediaStatus = 'pending' | 'uploading' | 'scanning' | 'queued' | 'attached' | 'failed';

export interface MediaQueueItem {
  readonly id: string;
  readonly kind: MediaKind;
  readonly localUri: string;
  readonly contentType: string;
  readonly originalName: string;
  readonly sizeBytes: number;
  readonly caption: string | null;
  readonly role: 'evidence' | 'proof';
  readonly parentField: 'visitId' | 'observationId' | 'snagId' | 'qualityCheckId';
  readonly parentId: string;
  readonly gpsLatitude: string | null;
  readonly gpsLongitude: string | null;
  readonly takenAt: string | null;
  readonly status: MediaStatus;
  readonly attempts: number;
  readonly fileId: string | null;
  readonly recordId: string | null;
  readonly lastError: string | null;
  readonly createdAt: string;
}

export interface NewMediaInput {
  readonly kind: MediaKind;
  readonly localUri: string;
  readonly contentType: string;
  readonly originalName: string;
  readonly sizeBytes: number;
  readonly caption?: string | null;
  readonly role?: 'evidence' | 'proof';
  readonly parentField: 'visitId' | 'observationId' | 'snagId' | 'qualityCheckId';
  readonly parentId: string;
  readonly gpsLatitude?: string | null;
  readonly gpsLongitude?: string | null;
  readonly takenAt?: string | null;
}

export interface CachedFile {
  readonly fileId: string;
  readonly localUri: string;
  readonly name: string;
  readonly contentType: string;
  readonly downloadedAt: string;
}

interface RecordRow {
  entity: string;
  id: string;
  data: string;
  server_updated_at: string | null;
  local_updated_at: string;
  deleted_at: string | null;
  sync_state: string;
}

interface OutboxRow {
  client_operation_id: string;
  entity: string;
  action: string;
  entity_id: string;
  base_updated_at: string | null;
  client_updated_at: string;
  values_json: string;
  status: string;
  attempts: number;
  next_attempt_at: string | null;
  last_error: string | null;
  created_at: string;
}

interface ConflictRow {
  id: string;
  operation_id: string;
  entity: string;
  entity_id: string;
  field: string;
  client_value: string;
  server_value: string;
  resolved: string;
  detected_at: string;
}

interface MediaRow {
  id: string;
  kind: string;
  local_uri: string;
  content_type: string;
  original_name: string;
  size_bytes: number;
  caption: string | null;
  role: string;
  parent_field: string;
  parent_id: string;
  gps_latitude: string | null;
  gps_longitude: string | null;
  taken_at: string | null;
  status: string;
  attempts: number;
  file_id: string | null;
  record_id: string | null;
  last_error: string | null;
  created_at: string;
}

interface CachedFileRow {
  file_id: string;
  local_uri: string;
  name: string;
  content_type: string;
  downloaded_at: string;
}

let cachedDbKey: string | null = null;

async function databaseKey(): Promise<string> {
  if (cachedDbKey) {
    return cachedDbKey;
  }
  let key: string | null;
  if (Platform.OS === 'web') {
    key = await AsyncStorage.getItem(DB_KEY_STORAGE);
  } else {
    try {
      key = await SecureStore.getItemAsync(DB_KEY_STORAGE);
    } catch {
      key = null;
    }
  }
  if (!key) {
    key = `${newId().replaceAll('-', '')}${newId().replaceAll('-', '')}`;
    if (Platform.OS === 'web') {
      await AsyncStorage.setItem(DB_KEY_STORAGE, key);
    } else {
      await SecureStore.setItemAsync(DB_KEY_STORAGE, key, {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      });
    }
  }
  cachedDbKey = key;
  return key;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS records (
  entity TEXT NOT NULL,
  id TEXT NOT NULL,
  data TEXT NOT NULL,
  server_updated_at TEXT,
  local_updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_state TEXT NOT NULL,
  PRIMARY KEY (entity, id)
);
CREATE INDEX IF NOT EXISTS records_entity_updated_idx
  ON records(entity, local_updated_at DESC);
CREATE TABLE IF NOT EXISTS outbox (
  client_operation_id TEXT PRIMARY KEY,
  entity TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  base_updated_at TEXT,
  client_updated_at TEXT NOT NULL,
  values_json TEXT NOT NULL,
  status TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS outbox_status_due_idx
  ON outbox(status, next_attempt_at, created_at);
CREATE INDEX IF NOT EXISTS outbox_entity_idx ON outbox(entity, entity_id);
CREATE TABLE IF NOT EXISTS conflicts (
  id TEXT PRIMARY KEY,
  operation_id TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  field TEXT NOT NULL,
  client_value TEXT NOT NULL,
  server_value TEXT NOT NULL,
  resolved TEXT NOT NULL,
  detected_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sync_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS media_queue (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  local_uri TEXT NOT NULL,
  content_type TEXT NOT NULL,
  original_name TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  caption TEXT,
  role TEXT NOT NULL,
  parent_field TEXT NOT NULL,
  parent_id TEXT NOT NULL,
  gps_latitude TEXT,
  gps_longitude TEXT,
  taken_at TEXT,
  status TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  file_id TEXT,
  record_id TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS media_queue_status_idx ON media_queue(status, created_at);
CREATE TABLE IF NOT EXISTS cached_files (
  file_id TEXT PRIMARY KEY,
  local_uri TEXT NOT NULL,
  name TEXT NOT NULL,
  content_type TEXT NOT NULL,
  downloaded_at TEXT NOT NULL
);
`;

function parseJson(value: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(value);
  return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : {};
}

function mapRecord(row: RecordRow): LocalRecord {
  return {
    entity: row.entity as SyncEntity,
    id: row.id,
    data: parseJson(row.data),
    serverUpdatedAt: row.server_updated_at,
    localUpdatedAt: row.local_updated_at,
    deletedAt: row.deleted_at,
    syncState: row.sync_state as LocalRecord['syncState'],
  };
}

function mapOutbox(row: OutboxRow): OutboxOperation {
  return {
    clientOperationId: row.client_operation_id,
    entity: row.entity as OutboxOperation['entity'],
    action: row.action as OutboxOperation['action'],
    entityId: row.entity_id,
    baseUpdatedAt: row.base_updated_at,
    clientUpdatedAt: row.client_updated_at,
    values: parseJson(row.values_json),
    status: row.status as OutboxOperation['status'],
    attempts: row.attempts,
    nextAttemptAt: row.next_attempt_at,
    lastError: row.last_error,
    createdAt: row.created_at,
  };
}

function mapConflict(row: ConflictRow): SyncConflict {
  return {
    id: row.id,
    operationId: row.operation_id,
    entity: row.entity as SyncConflict['entity'],
    entityId: row.entity_id,
    field: row.field,
    clientValue: JSON.parse(row.client_value) as unknown,
    serverValue: JSON.parse(row.server_value) as unknown,
    resolved: 'server',
    detectedAt: row.detected_at,
  };
}

function mapMedia(row: MediaRow): MediaQueueItem {
  return {
    id: row.id,
    kind: row.kind as MediaKind,
    localUri: row.local_uri,
    contentType: row.content_type,
    originalName: row.original_name,
    sizeBytes: row.size_bytes,
    caption: row.caption,
    role: row.role as MediaQueueItem['role'],
    parentField: row.parent_field as MediaQueueItem['parentField'],
    parentId: row.parent_id,
    gpsLatitude: row.gps_latitude,
    gpsLongitude: row.gps_longitude,
    takenAt: row.taken_at,
    status: row.status as MediaStatus,
    attempts: row.attempts,
    fileId: row.file_id,
    recordId: row.record_id,
    lastError: row.last_error,
    createdAt: row.created_at,
  };
}

function mapCachedFile(row: CachedFileRow): CachedFile {
  return {
    fileId: row.file_id,
    localUri: row.local_uri,
    name: row.name,
    contentType: row.content_type,
    downloadedAt: row.downloaded_at,
  };
}

/**
 * SQLite implementation of the offline store. A separate database file is
 * opened per project so records, outbox entries and the pull cursor cannot mix
 * between projects. The database is encrypted with SQLCipher in native builds.
 */
export class SqliteOfflineStore implements OfflineStore {
  private constructor(
    private readonly db: SQLiteDatabase,
    readonly databaseName: string,
  ) {}

  static async open(projectId: string): Promise<SqliteOfflineStore> {
    const name = `p01-offline-${projectId.replace(/[^a-zA-Z0-9-]/g, '')}.db`;
    const db = await openDatabaseAsync(name);
    if (Platform.OS !== 'web') {
      const key = await databaseKey();
      await db.execAsync(`PRAGMA key = '${key.replaceAll("'", "''")}';`);
    }
    await db.execAsync('PRAGMA journal_mode = WAL;');
    await db.execAsync('PRAGMA foreign_keys = ON;');
    await db.execAsync(SCHEMA);
    return new SqliteOfflineStore(db, name);
  }

  async close(): Promise<void> {
    await this.db.closeAsync();
  }

  async getRecord(entity: SyncEntity, id: string): Promise<LocalRecord | null> {
    const row = await this.db.getFirstAsync<RecordRow>(
      'SELECT * FROM records WHERE entity = ? AND id = ?',
      [entity, id],
    );
    return row ? mapRecord(row) : null;
  }

  async putRecord(record: LocalRecord): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO records (entity, id, data, server_updated_at, local_updated_at, deleted_at, sync_state)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(entity, id) DO UPDATE SET
         data = excluded.data,
         server_updated_at = excluded.server_updated_at,
         local_updated_at = excluded.local_updated_at,
         deleted_at = excluded.deleted_at,
         sync_state = excluded.sync_state`,
      [
        record.entity,
        record.id,
        JSON.stringify(record.data),
        record.serverUpdatedAt,
        record.localUpdatedAt,
        record.deletedAt,
        record.syncState,
      ],
    );
  }

  async deleteRecord(entity: SyncEntity, id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM records WHERE entity = ? AND id = ?', [entity, id]);
  }

  async listRecords(entity: SyncEntity): Promise<readonly LocalRecord[]> {
    const rows = await this.db.getAllAsync<RecordRow>(
      'SELECT * FROM records WHERE entity = ? ORDER BY local_updated_at DESC',
      [entity],
    );
    return rows.map(mapRecord);
  }

  async getOutbox(clientOperationId: string): Promise<OutboxOperation | null> {
    const row = await this.db.getFirstAsync<OutboxRow>(
      'SELECT * FROM outbox WHERE client_operation_id = ?',
      [clientOperationId],
    );
    return row ? mapOutbox(row) : null;
  }

  async listOutbox(filter?: OutboxFilter): Promise<readonly OutboxOperation[]> {
    const conditions: string[] = [];
    const params: (string | number)[] = [];
    if (filter?.status) {
      conditions.push('status = ?');
      params.push(filter.status);
    }
    if (filter?.dueBefore) {
      conditions.push('(next_attempt_at IS NULL OR next_attempt_at <= ?)');
      params.push(filter.dueBefore);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const limit = filter?.limit !== undefined ? `LIMIT ${Math.max(0, Math.trunc(filter.limit))}` : '';
    const rows = await this.db.getAllAsync<OutboxRow>(
      `SELECT * FROM outbox ${where} ORDER BY created_at ASC ${limit}`,
      params,
    );
    return rows.map(mapOutbox);
  }

  async findOutboxForEntity(
    entity: SyncEntity,
    entityId: string,
  ): Promise<readonly OutboxOperation[]> {
    const rows = await this.db.getAllAsync<OutboxRow>(
      'SELECT * FROM outbox WHERE entity = ? AND entity_id = ? ORDER BY created_at ASC',
      [entity, entityId],
    );
    return rows.map(mapOutbox);
  }

  async putOutbox(operation: OutboxOperation): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO outbox (
         client_operation_id, entity, action, entity_id, base_updated_at,
         client_updated_at, values_json, status, attempts, next_attempt_at,
         last_error, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(client_operation_id) DO UPDATE SET
         values_json = excluded.values_json,
         status = excluded.status,
         attempts = excluded.attempts,
         next_attempt_at = excluded.next_attempt_at,
         last_error = excluded.last_error,
         client_updated_at = excluded.client_updated_at`,
      [
        operation.clientOperationId,
        operation.entity,
        operation.action,
        operation.entityId,
        operation.baseUpdatedAt,
        operation.clientUpdatedAt,
        JSON.stringify(operation.values),
        operation.status,
        operation.attempts,
        operation.nextAttemptAt,
        operation.lastError,
        operation.createdAt,
      ],
    );
  }

  async removeOutbox(clientOperationId: string): Promise<void> {
    await this.db.runAsync('DELETE FROM outbox WHERE client_operation_id = ?', [
      clientOperationId,
    ]);
  }

  async addConflict(conflict: SyncConflict): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO conflicts (
         id, operation_id, entity, entity_id, field, client_value,
         server_value, resolved, detected_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO NOTHING`,
      [
        conflict.id,
        conflict.operationId,
        conflict.entity,
        conflict.entityId,
        conflict.field,
        JSON.stringify(conflict.clientValue ?? null),
        JSON.stringify(conflict.serverValue ?? null),
        conflict.resolved,
        conflict.detectedAt,
      ],
    );
  }

  async listConflicts(): Promise<readonly SyncConflict[]> {
    const rows = await this.db.getAllAsync<ConflictRow>(
      'SELECT * FROM conflicts ORDER BY detected_at DESC',
    );
    return rows.map(mapConflict);
  }

  async clearConflicts(): Promise<void> {
    await this.db.runAsync('DELETE FROM conflicts');
  }

  async getCursor(): Promise<string | null> {
    const row = await this.db.getFirstAsync<{ value: string }>(
      "SELECT value FROM sync_meta WHERE key = 'cursor'",
    );
    return row?.value ?? null;
  }

  async setCursor(cursor: string): Promise<void> {
    await this.db.runAsync(
      "INSERT INTO sync_meta (key, value) VALUES ('cursor', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      [cursor],
    );
  }

  async enqueueMedia(input: NewMediaInput): Promise<MediaQueueItem> {
    const id = newId();
    const createdAt = new Date().toISOString();
    await this.db.runAsync(
      `INSERT INTO media_queue (
         id, kind, local_uri, content_type, original_name, size_bytes, caption,
         role, parent_field, parent_id, gps_latitude, gps_longitude, taken_at,
         status, attempts, file_id, record_id, last_error, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, NULL, NULL, NULL, ?)`,
      [
        id,
        input.kind,
        input.localUri,
        input.contentType,
        input.originalName,
        input.sizeBytes,
        input.caption ?? null,
        input.role ?? 'evidence',
        input.parentField,
        input.parentId,
        input.gpsLatitude ?? null,
        input.gpsLongitude ?? null,
        input.takenAt ?? null,
        createdAt,
      ],
    );
    const created = await this.getMedia(id);
    if (!created) {
      throw new Error('Failed to enqueue media');
    }
    return created;
  }

  async getMedia(id: string): Promise<MediaQueueItem | null> {
    const row = await this.db.getFirstAsync<MediaRow>(
      'SELECT * FROM media_queue WHERE id = ?',
      [id],
    );
    return row ? mapMedia(row) : null;
  }

  async listMedia(): Promise<readonly MediaQueueItem[]> {
    const rows = await this.db.getAllAsync<MediaRow>(
      'SELECT * FROM media_queue ORDER BY created_at DESC',
    );
    return rows.map(mapMedia);
  }

  async updateMedia(id: string, patch: Partial<MediaQueueItem>): Promise<MediaQueueItem> {
    const current = await this.getMedia(id);
    if (!current) {
      throw new Error(`Media queue item ${id} was not found`);
    }
    const next = { ...current, ...patch };
    await this.db.runAsync(
      `UPDATE media_queue SET
         status = ?, attempts = ?, file_id = ?, record_id = ?, last_error = ?
       WHERE id = ?`,
      [next.status, next.attempts, next.fileId, next.recordId, next.lastError, id],
    );
    return next;
  }

  async removeMedia(id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM media_queue WHERE id = ?', [id]);
  }

  async pendingMediaCount(): Promise<number> {
    const row = await this.db.getFirstAsync<{ count: number }>(
      "SELECT COUNT(*) AS count FROM media_queue WHERE status != 'attached'",
    );
    return row?.count ?? 0;
  }

  async getCachedFile(fileId: string): Promise<CachedFile | null> {
    const row = await this.db.getFirstAsync<CachedFileRow>(
      'SELECT * FROM cached_files WHERE file_id = ?',
      [fileId],
    );
    return row ? mapCachedFile(row) : null;
  }

  async putCachedFile(file: CachedFile): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO cached_files (file_id, local_uri, name, content_type, downloaded_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(file_id) DO UPDATE SET
         local_uri = excluded.local_uri,
         name = excluded.name,
         content_type = excluded.content_type,
         downloaded_at = excluded.downloaded_at`,
      [file.fileId, file.localUri, file.name, file.contentType, file.downloadedAt],
    );
  }

  async listCachedFiles(): Promise<readonly CachedFile[]> {
    const rows = await this.db.getAllAsync<CachedFileRow>(
      'SELECT * FROM cached_files ORDER BY downloaded_at DESC',
    );
    return rows.map(mapCachedFile);
  }

  async removeCachedFile(fileId: string): Promise<void> {
    await this.db.runAsync('DELETE FROM cached_files WHERE file_id = ?', [fileId]);
  }
}
