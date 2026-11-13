import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  OfflineSyncClient,
  SyncHttpError,
  type LocalRecord,
  type OutboxOperation,
  type SyncConflict,
  type SyncSummary,
} from '@p01/offline';
import type { SyncEntity, SyncPushableEntity } from '@p01/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import { ApiError } from '../api/http';
import { probeServer } from '../api/health';
import { useAuth } from '../auth/context';
import { SqliteOfflineStore, type MediaQueueItem } from '../db/sqlite-store';
import { purgeUploadedMedia } from '../files/cache';
import { processMediaQueue } from './media';
import { createSyncTransport } from './transport';

const LAST_SYNC_PREFIX = 'p01.mobile.lastSync.';

function lastSyncKey(projectId: string): string {
  return `${LAST_SYNC_PREFIX}${projectId}`;
}

export function syncErrorCode(error: unknown): string {
  if (error instanceof ApiError) {
    return error.code;
  }
  if (error instanceof SyncHttpError) {
    return error.code ?? `HTTP_${error.status}`;
  }
  if (error instanceof Error) {
    if (
      error.name === 'AbortError' ||
      error.message.includes('Network request failed') ||
      error.message.includes('Failed to fetch') ||
      error.message.includes('Cannot reach the server')
    ) {
      return 'NETWORK';
    }
  }
  return 'SYNC_FAILED';
}

export interface SyncContextValue {
  readonly ready: boolean;
  readonly store: SqliteOfflineStore | null;
  readonly syncing: boolean;
  readonly online: boolean;
  readonly revision: number;
  readonly lastSyncAt: string | null;
  readonly lastError: string | null;
  readonly summary: SyncSummary | null;
  readonly pendingCount: number;
  readonly rejectedCount: number;
  readonly conflicts: readonly SyncConflict[];
  readonly rejectedOperations: readonly OutboxOperation[];
  readonly pendingOperations: readonly OutboxOperation[];
  readonly mediaItems: readonly MediaQueueItem[];
  readonly syncNow: () => Promise<boolean>;
  readonly refresh: () => Promise<void>;
  readonly createRecord: (
    entity: SyncPushableEntity,
    values: Readonly<Record<string, unknown>>,
  ) => Promise<LocalRecord>;
  readonly updateRecord: (
    entity: SyncPushableEntity,
    id: string,
    values: Readonly<Record<string, unknown>>,
  ) => Promise<LocalRecord>;
  readonly retryOperation: (clientOperationId: string) => Promise<void>;
  readonly discardOperation: (clientOperationId: string) => Promise<void>;
  readonly clearConflicts: () => Promise<void>;
  readonly purgeMedia: () => Promise<number>;
}

const SyncContext = createContext<SyncContextValue | null>(null);

export interface SyncProviderProps {
  readonly tenantId: string;
  readonly projectId: string;
  readonly children: ReactNode;
}

export function SyncProvider({ tenantId, projectId, children }: SyncProviderProps) {
  const { client: api } = useAuth();
  const [store, setStore] = useState<SqliteOfflineStore | null>(null);
  const [client, setClient] = useState<OfflineSyncClient | null>(null);
  const [ready, setReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [online, setOnline] = useState(true);
  const [revision, setRevision] = useState(0);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [summary, setSummary] = useState<SyncSummary | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [rejectedCount, setRejectedCount] = useState(0);
  const [conflicts, setConflicts] = useState<readonly SyncConflict[]>([]);
  const [rejectedOperations, setRejectedOperations] = useState<readonly OutboxOperation[]>([]);
  const [pendingOperations, setPendingOperations] = useState<readonly OutboxOperation[]>([]);
  const [mediaItems, setMediaItems] = useState<readonly MediaQueueItem[]>([]);

  const storeRef = useRef<SqliteOfflineStore | null>(null);
  const clientRef = useRef<OfflineSyncClient | null>(null);
  const syncingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setReady(false);
    setStore(null);
    setClient(null);
    storeRef.current = null;
    clientRef.current = null;
    void (async () => {
      const opened = await SqliteOfflineStore.open(projectId);
      if (!active) {
        await opened.close();
        return;
      }
      const syncClient = new OfflineSyncClient({
        store: opened,
        transport: createSyncTransport(api.origin, () => api.getToken()),
        tenantId,
        projectId,
      });
      storeRef.current = opened;
      clientRef.current = syncClient;
      setStore(opened);
      setClient(syncClient);
      const storedLastSync = await AsyncStorage.getItem(lastSyncKey(projectId));
      if (active) {
        setLastSyncAt(storedLastSync);
        setReady(true);
      }
    })();
    return () => {
      active = false;
      const opened = storeRef.current;
      storeRef.current = null;
      clientRef.current = null;
      if (opened) {
        void opened.close();
      }
    };
  }, [api, projectId, tenantId]);

  const refresh = useCallback(async () => {
    const activeStore = storeRef.current;
    const activeClient = clientRef.current;
    if (!activeStore || !activeClient) {
      return;
    }
    const [pending, rejected, conflictRows, rejectedRows, pendingRows, media] = await Promise.all([
      activeClient.pendingCount(),
      activeClient.rejectedCount(),
      activeClient.listConflicts(),
      activeStore.listOutbox({ status: 'rejected', limit: 200 }),
      activeStore.listOutbox({ status: 'pending', limit: 200 }),
      activeStore.listMedia(),
    ]);
    if (!mountedRef.current) {
      return;
    }
    setPendingCount(pending);
    setRejectedCount(rejected);
    setConflicts(conflictRows);
    setRejectedOperations(rejectedRows);
    setPendingOperations(pendingRows);
    setMediaItems(media);
    setRevision((value) => value + 1);
  }, []);

  const syncNow = useCallback(async (): Promise<boolean> => {
    const activeStore = storeRef.current;
    const activeClient = clientRef.current;
    if (!activeStore || !activeClient || syncingRef.current) {
      return false;
    }
    syncingRef.current = true;
    setSyncing(true);
    setLastError(null);
    try {
      const reachable = await probeServer(api.origin);
      if (mountedRef.current) {
        setOnline(reachable);
      }
      if (!reachable) {
        setLastError('NETWORK');
        await refresh();
        return false;
      }
      await processMediaQueue({
        api,
        store: activeStore,
        syncClient: activeClient,
        tenantId,
        projectId,
        onItemChange: () => {
          if (mountedRef.current) {
            setMediaItems((items) => [...items]);
          }
        },
      });
      const result = await activeClient.sync();
      const now = new Date().toISOString();
      await AsyncStorage.setItem(lastSyncKey(projectId), now);
      if (mountedRef.current) {
        setSummary(result);
        setLastSyncAt(now);
        setLastError(null);
        setOnline(true);
      }
      await refresh();
      return true;
    } catch (error) {
      const code = syncErrorCode(error);
      if (mountedRef.current) {
        setLastError(code);
        if (code === 'NETWORK') {
          setOnline(false);
        }
      }
      await refresh();
      return false;
    } finally {
      syncingRef.current = false;
      if (mountedRef.current) {
        setSyncing(false);
      }
    }
  }, [api, projectId, refresh, tenantId]);

  useEffect(() => {
    if (!ready) {
      return;
    }
    void refresh();
    void syncNow();
  }, [ready, refresh, syncNow]);

  useEffect(() => {
    if (!ready) {
      return;
    }
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void syncNow();
      }
    });
    return () => subscription.remove();
  }, [ready, syncNow]);

  const createRecord = useCallback(
    async (
      entity: SyncPushableEntity,
      values: Readonly<Record<string, unknown>>,
    ): Promise<LocalRecord> => {
      const activeClient = clientRef.current;
      if (!activeClient) {
        throw new Error('The offline database is not ready');
      }
      const record = await activeClient.create(entity, values);
      await refresh();
      return record;
    },
    [refresh],
  );

  const updateRecord = useCallback(
    async (
      entity: SyncPushableEntity,
      id: string,
      values: Readonly<Record<string, unknown>>,
    ): Promise<LocalRecord> => {
      const activeClient = clientRef.current;
      if (!activeClient) {
        throw new Error('The offline database is not ready');
      }
      const record = await activeClient.update(entity, id, values);
      await refresh();
      return record;
    },
    [refresh],
  );

  const retryOperation = useCallback(
    async (clientOperationId: string): Promise<void> => {
      const activeClient = clientRef.current;
      if (!activeClient) {
        return;
      }
      await activeClient.retryRejected(clientOperationId);
      await refresh();
    },
    [refresh],
  );

  const discardOperation = useCallback(
    async (clientOperationId: string): Promise<void> => {
      const activeClient = clientRef.current;
      if (!activeClient) {
        return;
      }
      await activeClient.discardOperation(clientOperationId);
      await refresh();
    },
    [refresh],
  );

  const clearConflicts = useCallback(async (): Promise<void> => {
    const activeClient = clientRef.current;
    if (!activeClient) {
      return;
    }
    await activeClient.clearConflicts();
    await refresh();
  }, [refresh]);

  const purgeMedia = useCallback(async (): Promise<number> => {
    const activeStore = storeRef.current;
    if (!activeStore) {
      return 0;
    }
    const removed = await purgeUploadedMedia(activeStore);
    await refresh();
    return removed;
  }, [refresh]);

  const value = useMemo<SyncContextValue>(
    () => ({
      ready: ready && store !== null && client !== null,
      store,
      syncing,
      online,
      revision,
      lastSyncAt,
      lastError,
      summary,
      pendingCount,
      rejectedCount,
      conflicts,
      rejectedOperations,
      pendingOperations,
      mediaItems,
      syncNow,
      refresh,
      createRecord,
      updateRecord,
      retryOperation,
      discardOperation,
      clearConflicts,
      purgeMedia,
    }),
    [
      ready,
      store,
      client,
      syncing,
      online,
      revision,
      lastSyncAt,
      lastError,
      summary,
      pendingCount,
      rejectedCount,
      conflicts,
      rejectedOperations,
      pendingOperations,
      mediaItems,
      syncNow,
      refresh,
      createRecord,
      updateRecord,
      retryOperation,
      discardOperation,
      clearConflicts,
      purgeMedia,
    ],
  );

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export function useSync(): SyncContextValue {
  const context = useContext(SyncContext);
  if (!context) {
    throw new Error('useSync must be used inside SyncProvider');
  }
  return context;
}

export interface EntityRecordsResult {
  readonly records: readonly LocalRecord[];
  readonly loading: boolean;
}

export function useEntityRecords(entity: SyncEntity): EntityRecordsResult {
  const { ready, revision, store } = useSync();
  const [records, setRecords] = useState<readonly LocalRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!store || !ready) {
      setLoading(true);
      return;
    }
    let active = true;
    setLoading(true);
    void store
      .listRecords(entity)
      .then((rows) => {
        if (active) {
          setRecords(rows);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [store, ready, entity, revision]);

  return { records, loading };
}

export function useLocalRecord(
  entity: SyncEntity,
  id: string | null,
): { readonly record: LocalRecord | null; readonly loading: boolean } {
  const { ready, revision, store } = useSync();
  const [record, setRecord] = useState<LocalRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!store || !ready || !id) {
      setLoading(true);
      return;
    }
    let active = true;
    setLoading(true);
    void store
      .getRecord(entity, id)
      .then((row) => {
        if (active) {
          setRecord(row);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [store, ready, entity, id, revision]);

  return { record, loading };
}
