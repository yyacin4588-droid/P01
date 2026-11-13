import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import type { ApiClient } from '../api/client';
import type { CachedFile, SqliteOfflineStore } from '../db/sqlite-store';

const PLANS_DIRECTORY = `${FileSystem.documentDirectory ?? ''}plans/`;

export function sanitizeFileName(name: string): string {
  const cleaned = name
    .normalize('NFKD')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned.length > 0 ? cleaned.slice(0, 120) : 'plan';
}

export function planTargetUri(fileId: string, name: string): string {
  return `${PLANS_DIRECTORY}${fileId}-${sanitizeFileName(name)}`;
}

async function ensurePlansDirectory(): Promise<void> {
  if (!FileSystem.documentDirectory) {
    throw new Error('The device file system is not available');
  }
  const info = await FileSystem.getInfoAsync(PLANS_DIRECTORY);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(PLANS_DIRECTORY, { intermediates: true });
  }
}

/**
 * Downloads a plan to the encrypted application sandbox and records it in the
 * offline database. Re-downloading is skipped when the cached file still
 * exists.
 */
export async function cachePlanFile(
  store: SqliteOfflineStore,
  api: ApiClient,
  tenantId: string,
  projectId: string,
  fileId: string,
  name: string,
): Promise<CachedFile> {
  if (Platform.OS === 'web') {
    throw new Error('Plan caching is only available in the native application');
  }
  const cached = await store.getCachedFile(fileId);
  if (cached) {
    const info = await FileSystem.getInfoAsync(cached.localUri);
    if (info.exists) {
      return cached;
    }
    await store.removeCachedFile(fileId);
  }
  await ensurePlansDirectory();
  const fileRecord = await api.getFileRecord(tenantId, projectId, fileId);
  if (fileRecord.file.scanStatus !== 'clean') {
    throw new Error('The file is not ready for download');
  }
  const download = await api.getDownloadUrl(tenantId, projectId, fileId);
  const target = planTargetUri(fileId, name);
  const result = await FileSystem.downloadAsync(download.url, target);
  if (result.status < 200 || result.status >= 300) {
    await FileSystem.deleteAsync(target, { idempotent: true });
    throw new Error(`Download failed with HTTP ${result.status}`);
  }
  const record: CachedFile = {
    fileId,
    localUri: result.uri,
    name,
    contentType: fileRecord.file.contentType || 'application/octet-stream',
    downloadedAt: new Date().toISOString(),
  };
  await store.putCachedFile(record);
  return record;
}

/**
 * Deletes a cached plan from the device and forgets its offline entry.
 */
export async function removeCachedPlan(
  store: SqliteOfflineStore,
  fileId: string,
): Promise<void> {
  const record = await store.getCachedFile(fileId);
  if (record) {
    await FileSystem.deleteAsync(record.localUri, { idempotent: true });
  }
  await store.removeCachedFile(fileId);
}

function readBlobAsDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the image'));
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the image'));
      }
    };
    reader.readAsDataURL(blob);
  });
}

/**
 * Reads a local image as a data URI so it can be embedded in the generated PDF
 * report. Files above the limit are skipped to keep the PDF small.
 */
export async function readImageAsDataUri(
  uri: string,
  contentType: string,
  maxBytes = 3_000_000,
): Promise<string | null> {
  if (uri.startsWith('data:')) {
    return uri.length <= maxBytes * 2 ? uri : null;
  }
  if (Platform.OS === 'web') {
    if (!uri.startsWith('blob:')) {
      return null;
    }
    const response = await fetch(uri);
    const blob = await response.blob();
    if (blob.size > maxBytes) {
      return null;
    }
    return readBlobAsDataUri(blob);
  }
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists || (typeof info.size === 'number' && info.size > maxBytes)) {
    return null;
  }
  const base64 = await FileSystem.readAsStringAsync(uri, { encoding: 'base64' });
  return `data:${contentType};base64,${base64}`;
}

/**
 * Deletes uploaded photos and videos from the device after the server has
 * accepted them. The server copies and the offline metadata stay untouched.
 */
export async function purgeUploadedMedia(store: SqliteOfflineStore): Promise<number> {
  const items = await store.listMedia();
  let removed = 0;
  for (const item of items) {
    if (item.status !== 'attached') {
      continue;
    }
    try {
      await FileSystem.deleteAsync(item.localUri, { idempotent: true });
    } catch {
      // A missing file is already purged; the queue row is still removed.
    }
    await store.removeMedia(item.id);
    removed += 1;
  }
  return removed;
}
