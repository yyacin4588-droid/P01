import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  os: 'android' as string,
  docDir: 'file:///docs/' as string | null,
  dirExists: true,
  cachedExists: true,
  fileExists: true,
  fileSize: 10 as number | undefined,
  downloadStatus: 200,
  deleteThrows: false,
  madeDirs: [] as string[],
  deleted: [] as string[],
  readerMode: 'ok' as 'ok' | 'error' | 'nonstring',
}));

vi.mock('expo-file-system/legacy', () => ({
  get documentDirectory() {
    return h.docDir;
  },
  getInfoAsync: async (uri: string) => {
    if (uri.includes('/plans/file-')) {
      return { exists: h.cachedExists, size: h.fileSize, uri };
    }
    if (uri.includes('/plans/')) {
      return { exists: h.dirExists, size: 0, uri };
    }
    return { exists: h.fileExists, size: h.fileSize, uri };
  },
  makeDirectoryAsync: async (uri: string) => {
    h.madeDirs.push(uri);
  },
  downloadAsync: async (_url: string, target: string) => ({
    status: h.downloadStatus,
    uri: target,
  }),
  deleteAsync: async (uri: string) => {
    h.deleted.push(uri);
    if (h.deleteThrows) {
      throw new Error('delete failed');
    }
  },
  readAsStringAsync: async () => 'QUJD',
}));

vi.mock('react-native', () => ({
  Platform: {
    get OS() {
      return h.os;
    },
  },
}));

import type { ApiClient } from '../src/api/client';
import type { CachedFile, MediaQueueItem, SqliteOfflineStore } from '../src/db/sqlite-store';
import {
  cachePlanFile,
  planTargetUri,
  purgeUploadedMedia,
  readImageAsDataUri,
  removeCachedPlan,
  sanitizeFileName,
} from '../src/files/cache';

class FakeStore {
  readonly cached = new Map<string, CachedFile>();
  readonly removedCached: string[] = [];
  media: MediaQueueItem[] = [];
  readonly removedMedia: string[] = [];

  async getCachedFile(fileId: string): Promise<CachedFile | null> {
    return this.cached.get(fileId) ?? null;
  }

  async removeCachedFile(fileId: string): Promise<void> {
    this.removedCached.push(fileId);
    this.cached.delete(fileId);
  }

  async putCachedFile(file: CachedFile): Promise<void> {
    this.cached.set(file.fileId, file);
  }

  async listMedia(): Promise<readonly MediaQueueItem[]> {
    return this.media;
  }

  async removeMedia(id: string): Promise<void> {
    this.removedMedia.push(id);
  }
}

function fakeApi(scanStatus = 'clean', contentType = 'application/pdf'): ApiClient {
  return {
    getFileRecord: async () => ({ file: { scanStatus, contentType } }),
    getDownloadUrl: async () => ({ url: 'https://cdn.example/plan.pdf' }),
  } as unknown as ApiClient;
}

function asStore(store: FakeStore): SqliteOfflineStore {
  return store as unknown as SqliteOfflineStore;
}

beforeEach(() => {
  h.os = 'android';
  h.docDir = 'file:///docs/';
  h.dirExists = true;
  h.cachedExists = true;
  h.fileExists = true;
  h.fileSize = 10;
  h.downloadStatus = 200;
  h.deleteThrows = false;
  h.madeDirs.length = 0;
  h.deleted.length = 0;
  h.readerMode = 'ok';
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('plan file naming', () => {
  it('sanitises names, falls back for junk and truncates long names', () => {
    expect(sanitizeFileName('Plan RDC (final).pdf')).toBe('Plan-RDC-final-.pdf');
    expect(sanitizeFileName('///')).toBe('plan');
    expect(sanitizeFileName('')).toBe('plan');
    expect(sanitizeFileName('a'.repeat(200)).length).toBe(120);
    expect(planTargetUri('file-1', 'Mon Plan.pdf')).toBe('file:///docs/plans/file-1-Mon-Plan.pdf');
  });
});

describe('cachePlanFile branches', () => {
  it('downloads, records and returns a clean file', async () => {
    const store = new FakeStore();
    const record = await cachePlanFile(asStore(store), fakeApi(), 't1', 'p1', 'file-1', 'Plan.pdf');
    expect(record.localUri).toBe('file:///docs/plans/file-1-Plan.pdf');
    expect(record.contentType).toBe('application/pdf');
    expect(store.cached.get('file-1')).toEqual(record);
  });

  it('creates the plans directory when missing and defaults the content type', async () => {
    h.dirExists = false;
    const store = new FakeStore();
    const record = await cachePlanFile(
      asStore(store),
      fakeApi('clean', ''),
      't1',
      'p1',
      'file-2',
      'Plan.pdf',
    );
    expect(h.madeDirs).toEqual(['file:///docs/plans/']);
    expect(record.contentType).toBe('application/octet-stream');
  });

  it('returns a still-present cached file without calling the API', async () => {
    const store = new FakeStore();
    const existing: CachedFile = {
      fileId: 'file-1',
      localUri: 'file:///docs/plans/file-1-Plan.pdf',
      name: 'Plan.pdf',
      contentType: 'application/pdf',
      downloadedAt: '2026-01-01T00:00:00.000Z',
    };
    store.cached.set('file-1', existing);
    const boobyApi = {
      getFileRecord: async () => {
        throw new Error('must not be called');
      },
    } as unknown as ApiClient;
    await expect(
      cachePlanFile(asStore(store), boobyApi, 't1', 'p1', 'file-1', 'Plan.pdf'),
    ).resolves.toEqual(existing);
  });

  it('re-downloads when the cached file vanished from disk', async () => {
    h.cachedExists = false;
    const store = new FakeStore();
    store.cached.set('file-1', {
      fileId: 'file-1',
      localUri: 'file:///docs/plans/file-1-Plan.pdf',
      name: 'Plan.pdf',
      contentType: 'application/pdf',
      downloadedAt: '2026-01-01T00:00:00.000Z',
    });
    const record = await cachePlanFile(asStore(store), fakeApi(), 't1', 'p1', 'file-1', 'Plan.pdf');
    expect(store.removedCached).toEqual(['file-1']);
    expect(record.fileId).toBe('file-1');
  });

  it('rejects unscanned files and failed downloads (cleaning up the partial file)', async () => {
    const store = new FakeStore();
    await expect(
      cachePlanFile(asStore(store), fakeApi('pending'), 't1', 'p1', 'file-9', 'P.pdf'),
    ).rejects.toThrow('The file is not ready for download');

    h.downloadStatus = 404;
    await expect(
      cachePlanFile(asStore(store), fakeApi(), 't1', 'p1', 'file-9', 'P.pdf'),
    ).rejects.toThrow('Download failed with HTTP 404');
    expect(h.deleted).toContain('file:///docs/plans/file-9-P.pdf');
  });

  it('is unavailable on web and when the document directory is missing', async () => {
    h.os = 'web';
    const store = new FakeStore();
    await expect(
      cachePlanFile(asStore(store), fakeApi(), 't1', 'p1', 'file-1', 'P.pdf'),
    ).rejects.toThrow('only available in the native application');

    h.os = 'android';
    h.docDir = null;
    vi.resetModules();
    const fresh = await import('../src/files/cache');
    await expect(
      fresh.cachePlanFile(asStore(store), fakeApi(), 't1', 'p1', 'file-1', 'P.pdf'),
    ).rejects.toThrow('The device file system is not available');
  });
});

describe('removeCachedPlan and purgeUploadedMedia', () => {
  it('deletes the local file and forgets the entry; tolerates absent records', async () => {
    const store = new FakeStore();
    store.cached.set('file-1', {
      fileId: 'file-1',
      localUri: 'file:///docs/plans/file-1-{Plan.pdf}',
      name: 'Plan.pdf',
      contentType: 'application/pdf',
      downloadedAt: '2026-01-01T00:00:00.000Z',
    });
    await removeCachedPlan(asStore(store), 'file-1');
    expect(h.deleted).toHaveLength(1);
    expect(store.removedCached).toEqual(['file-1']);

    await removeCachedPlan(asStore(store), 'absent');
    expect(store.removedCached).toEqual(['file-1', 'absent']);
    expect(h.deleted).toHaveLength(1);
  });

  it('purges only attached media and still drops the row when deletion fails', async () => {
    const store = new FakeStore();
    store.media = [
      { id: 'm-1', status: 'attached', localUri: 'file:///m1.jpg' },
      { id: 'm-2', status: 'pending', localUri: 'file:///m2.jpg' },
    ] as MediaQueueItem[];
    h.deleteThrows = true;
    const removed = await purgeUploadedMedia(asStore(store));
    expect(removed).toBe(1);
    expect(store.removedMedia).toEqual(['m-1']);
  });
});

describe('readImageAsDataUri branches', () => {
  it('passes through short data URIs and rejects oversized ones', async () => {
    expect(await readImageAsDataUri('data:image/png;base64,QUJD', 'image/png')).toBe(
      'data:image/png;base64,QUJD',
    );
    expect(await readImageAsDataUri(`data:${'a'.repeat(20)}`, 'image/png', 3)).toBeNull();
  });

  it('reads native files and rejects missing or oversized ones', async () => {
    expect(await readImageAsDataUri('file:///photo.jpg', 'image/jpeg')).toBe(
      'data:image/jpeg;base64,QUJD',
    );
    h.fileExists = false;
    expect(await readImageAsDataUri('file:///photo.jpg', 'image/jpeg')).toBeNull();
    h.fileExists = true;
    h.fileSize = 5_000_000;
    expect(await readImageAsDataUri('file:///photo.jpg', 'image/jpeg')).toBeNull();
    h.fileSize = undefined;
    expect(await readImageAsDataUri('file:///photo.jpg', 'image/jpeg')).toBe(
      'data:image/jpeg;base64,QUJD',
    );
  });

  it('handles the web blob path including oversized and unreadable blobs', async () => {
    h.os = 'web';
    vi.stubGlobal('fetch', async () => ({ blob: async () => new Blob(['abcd']) }));
    vi.stubGlobal(
      'FileReader',
      class {
        result: unknown = null;
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        readAsDataURL(): void {
          if (h.readerMode === 'error') {
            this.onerror?.();
            return;
          }
          this.result = h.readerMode === 'nonstring' ? 42 : 'data:image/png;base64,QUJD';
          this.onload?.();
        }
      },
    );

    expect(await readImageAsDataUri('file:///local.jpg', 'image/jpeg')).toBeNull();
    expect(await readImageAsDataUri('blob:https://app/1', 'image/png')).toBe(
      'data:image/png;base64,QUJD',
    );
    expect(await readImageAsDataUri('blob:https://app/1', 'image/png', 2)).toBeNull();

    h.readerMode = 'error';
    await expect(readImageAsDataUri('blob:https://app/1', 'image/png')).rejects.toThrow(
      'Could not read the image',
    );
    h.readerMode = 'nonstring';
    await expect(readImageAsDataUri('blob:https://app/1', 'image/png')).rejects.toThrow(
      'Could not read the image',
    );
  });
});
