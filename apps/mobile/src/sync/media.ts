import type { OfflineSyncClient } from '@p01/offline';
import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import type { ApiClient } from '../api/client';
import type { FileRecord } from '../api/types';
import type { MediaQueueItem, SqliteOfflineStore } from '../db/sqlite-store';

export interface MediaUploadDeps {
  readonly api: ApiClient;
  readonly store: SqliteOfflineStore;
  readonly syncClient: OfflineSyncClient;
  readonly tenantId: string;
  readonly projectId: string;
  readonly onItemChange?: (item: MediaQueueItem) => void;
}

export interface MediaUploadSummary {
  readonly attached: number;
  readonly failed: number;
  readonly scanning: number;
}

function messageOf(error: unknown): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return String(error);
}

async function uploadBytes(
  item: MediaQueueItem,
  url: string,
  headers: Readonly<Record<string, string>>,
): Promise<void> {
  if (Platform.OS === 'web') {
    const source = await fetch(item.localUri);
    const blob = await source.blob();
    const response = await fetch(url, { method: 'PUT', headers, body: blob });
    if (!response.ok) {
      throw new Error(`Upload failed with HTTP ${response.status}`);
    }
    return;
  }
  const result = await FileSystem.uploadAsync(url, item.localUri, {
    httpMethod: 'PUT',
    headers: { ...headers },
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
  });
  if (result.status < 200 || result.status >= 300) {
    throw new Error(`Upload failed with HTTP ${result.status}`);
  }
}

async function ensureCleanFile(
  deps: MediaUploadDeps,
  item: MediaQueueItem,
): Promise<FileRecord | null> {
  if (item.fileId) {
    const existing = await deps.api.getFileRecord(deps.tenantId, deps.projectId, item.fileId);
    if (existing.file.scanStatus === 'clean') {
      return existing.file;
    }
    if (existing.file.scanStatus === 'scanning' || existing.file.scanStatus === 'pending_upload') {
      return null;
    }
    if (existing.file.scanStatus === 'infected' || existing.file.scanStatus === 'failed') {
      throw new Error(existing.file.scanMessage ?? 'The file was rejected by the antivirus scan');
    }
  }

  const initialized = await deps.api.initializeFileUpload(deps.tenantId, deps.projectId, {
    originalName: item.originalName,
    contentType: item.contentType,
    sizeBytes: item.sizeBytes,
  });
  await uploadBytes(item, initialized.upload.url, initialized.upload.headers);
  const completed = await deps.api.completeFileUpload(
    deps.tenantId,
    deps.projectId,
    initialized.file.id,
  );
  await deps.store.updateMedia(item.id, { fileId: completed.file.id });
  if (completed.file.scanStatus !== 'clean') {
    return null;
  }
  return completed.file;
}

function recordValues(item: MediaQueueItem, fileId: string): Record<string, unknown> {
  const values: Record<string, unknown> = {
    fileId,
    [item.parentField]: item.parentId,
  };
  if (item.caption) {
    values.caption = item.caption;
  }
  if (item.gpsLatitude) {
    values.gpsLatitude = item.gpsLatitude;
  }
  if (item.gpsLongitude) {
    values.gpsLongitude = item.gpsLongitude;
  }
  if (item.kind === 'photo') {
    values.role = item.role;
    if (item.takenAt) {
      values.takenAt = item.takenAt;
    }
  } else if (item.takenAt) {
    values.recordedAt = item.takenAt;
  }
  return values;
}

/**
 * Uploads queued photos and videos: presigned upload, antivirus scan, then a
 * sync create operation that attaches the clean file to its field record. Each
 * step updates the local queue so a failure never loses the captured file.
 */
export async function processMediaQueue(deps: MediaUploadDeps): Promise<MediaUploadSummary> {
  const items = await deps.store.listMedia();
  let attached = 0;
  let failed = 0;
  let scanning = 0;

  for (const item of items) {
    if (item.status === 'attached') {
      continue;
    }
    const current = await deps.store.updateMedia(item.id, {
      status: 'uploading',
      attempts: item.attempts + 1,
      lastError: null,
    });
    deps.onItemChange?.(current);
    try {
      const file = await ensureCleanFile(deps, current);
      if (!file) {
        const next = await deps.store.updateMedia(item.id, {
          status: 'scanning',
          lastError: null,
        });
        deps.onItemChange?.(next);
        scanning += 1;
        continue;
      }
      const queued = await deps.store.updateMedia(item.id, {
        status: 'queued',
        fileId: file.id,
        lastError: null,
      });
      deps.onItemChange?.(queued);
      if (!queued.recordId) {
        const record = await deps.syncClient.create(
          queued.kind === 'photo' ? 'photo' : 'video',
          recordValues(queued, file.id),
        );
        const done = await deps.store.updateMedia(item.id, {
          status: 'attached',
          recordId: record.id,
          lastError: null,
        });
        deps.onItemChange?.(done);
      } else {
        const done = await deps.store.updateMedia(item.id, {
          status: 'attached',
          lastError: null,
        });
        deps.onItemChange?.(done);
      }
      attached += 1;
    } catch (error) {
      const next = await deps.store.updateMedia(item.id, {
        status: 'failed',
        lastError: messageOf(error),
      });
      deps.onItemChange?.(next);
      failed += 1;
    }
  }

  return { attached, failed, scanning };
}
