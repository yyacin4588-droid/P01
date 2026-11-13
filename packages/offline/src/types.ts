import type { OfflineStore } from './store';
import type {
  SyncAction,
  SyncChange,
  SyncEntity,
  SyncPushableEntity,
  SyncPushOperation,
  SyncPushResult,
} from '@p01/shared';

/**
 * Client-side view of a record. `serverUpdatedAt` is the version the server
 * last confirmed and is sent back as `baseUpdatedAt` for optimistic locking.
 * `localUpdatedAt` includes offline edits and drives the UI ordering.
 */
export interface LocalRecord {
  readonly entity: SyncEntity;
  readonly id: string;
  readonly data: Record<string, unknown>;
  readonly serverUpdatedAt: string | null;
  readonly localUpdatedAt: string;
  readonly deletedAt: string | null;
  readonly syncState: 'synced' | 'pending' | 'rejected';
}

export interface OutboxOperation {
  readonly clientOperationId: string;
  readonly entity: SyncPushableEntity;
  readonly action: SyncAction;
  readonly entityId: string;
  readonly baseUpdatedAt: string | null;
  readonly clientUpdatedAt: string;
  readonly values: Record<string, unknown>;
  readonly status: 'pending' | 'rejected';
  readonly attempts: number;
  readonly nextAttemptAt: string | null;
  readonly lastError: string | null;
  readonly createdAt: string;
}

export interface SyncConflict {
  readonly id: string;
  readonly operationId: string;
  readonly entity: SyncPushableEntity;
  readonly entityId: string;
  readonly field: string;
  readonly clientValue: unknown;
  readonly serverValue: unknown;
  readonly resolved: 'server';
  readonly detectedAt: string;
}

export interface PullResult {
  readonly changes: readonly SyncChange[];
  readonly serverTime: string;
  readonly hasMore: boolean;
}

export interface PushInput {
  readonly tenantId: string;
  readonly projectId: string;
  readonly operations: readonly SyncPushOperation[];
}

export interface PushResult {
  readonly results: readonly SyncPushResult[];
  readonly serverTime: string;
}

export interface PullInput {
  readonly tenantId: string;
  readonly projectId: string;
  readonly since: string | null;
}

export interface SyncTransport {
  pull(input: PullInput): Promise<PullResult>;
  push(input: PushInput): Promise<PushResult>;
}

export interface PushSummary {
  readonly sent: number;
  readonly applied: number;
  readonly unchanged: number;
  readonly duplicates: number;
  readonly conflicts: number;
  readonly rejected: number;
}

export interface PullSummary {
  readonly received: number;
  readonly pages: number;
}

export interface SyncSummary {
  readonly push: PushSummary;
  readonly pull: PullSummary;
}

export interface OfflineSyncClientOptions {
  readonly store: OfflineStore;
  readonly transport: SyncTransport;
  readonly tenantId: string;
  readonly projectId: string;
  readonly now?: () => Date;
  readonly newId?: () => string;
  readonly batchSize?: number;
  readonly retryBaseMs?: number;
  readonly retryMaxMs?: number;
}
