import {
  newId as createId,
  SYNC_EDITABLE_FIELDS,
  type SyncChange,
  type SyncEntity,
  type SyncPushableEntity,
  type SyncPushOperation,
  type SyncPushResult,
} from '@p01/shared';
import type { OfflineStore } from './store';
import type {
  LocalRecord,
  OfflineSyncClientOptions,
  OutboxOperation,
  PullSummary,
  PushSummary,
  SyncConflict,
  SyncSummary,
} from './types';

const DEFAULT_BATCH_SIZE = 50;
const DEFAULT_RETRY_BASE_MS = 5_000;
const DEFAULT_RETRY_MAX_MS = 5 * 60_000;
const MAX_PULL_PAGES = 100;

export class OfflineRecordNotFoundError extends Error {
  constructor(entity: SyncEntity, id: string) {
    super(`No offline record ${entity}:${id}`);
    this.name = 'OfflineRecordNotFoundError';
  }
}

function isError(value: unknown): value is Error {
  return value instanceof Error;
}

function errorMessage(value: unknown): string {
  return isError(value) ? value.message : String(value);
}

function maxIso(left: string, right: string): string {
  return left > right ? left : right;
}

/**
 * Offline-first client shared by the Expo application and tests. It keeps an
 * optimistic local copy, a durable outbox, a pull cursor and a conflict
 * history. Transport and persistence are injected, so the exact same logic
 * runs against SQLite on a phone and an in-memory store in CI.
 */
export class OfflineSyncClient {
  private readonly store: OfflineStore;
  private readonly options: OfflineSyncClientOptions;
  private readonly now: () => Date;
  private readonly newId: () => string;
  private readonly batchSize: number;
  private readonly retryBaseMs: number;
  private readonly retryMaxMs: number;

  constructor(options: OfflineSyncClientOptions) {
    this.options = options;
    this.store = options.store;
    this.now = options.now ?? (() => new Date());
    this.newId = options.newId ?? createId;
    this.batchSize = options.batchSize ?? DEFAULT_BATCH_SIZE;
    this.retryBaseMs = options.retryBaseMs ?? DEFAULT_RETRY_BASE_MS;
    this.retryMaxMs = options.retryMaxMs ?? DEFAULT_RETRY_MAX_MS;
  }

  get tenantId(): string {
    return this.options.tenantId;
  }

  get projectId(): string {
    return this.options.projectId;
  }

  async getRecord(entity: SyncEntity, id: string): Promise<LocalRecord | null> {
    return this.store.getRecord(entity, id);
  }

  async listRecords(entity: SyncEntity): Promise<readonly LocalRecord[]> {
    return this.store.listRecords(entity);
  }

  async pendingCount(): Promise<number> {
    return (await this.store.listOutbox({ status: 'pending' })).length;
  }

  async rejectedCount(): Promise<number> {
    return (await this.store.listOutbox({ status: 'rejected' })).length;
  }

  async listConflicts(): Promise<readonly SyncConflict[]> {
    return this.store.listConflicts();
  }

  async clearConflicts(): Promise<void> {
    await this.store.clearConflicts();
  }

  async getCursor(): Promise<string | null> {
    return this.store.getCursor();
  }

  /**
   * Creates a record locally and queues it. The caller may pass a stable id so
   * a retry after an app restart cannot create the same record twice.
   */
  async create(
    entity: SyncPushableEntity,
    values: Readonly<Record<string, unknown>>,
    options?: { readonly id?: string; readonly clientOperationId?: string },
  ): Promise<LocalRecord> {
    const id = options?.id ?? this.newId();
    const timestamp = this.now().toISOString();
    const data: Record<string, unknown> = {
      ...values,
      id,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const record: LocalRecord = {
      entity,
      id,
      data,
      serverUpdatedAt: null,
      localUpdatedAt: timestamp,
      deletedAt: null,
      syncState: 'pending',
    };
    await this.store.putRecord(record);
    await this.store.putOutbox({
      clientOperationId: options?.clientOperationId ?? this.newId(),
      entity,
      action: 'create',
      entityId: id,
      baseUpdatedAt: null,
      clientUpdatedAt: timestamp,
      values: { ...values },
      status: 'pending',
      attempts: 0,
      nextAttemptAt: null,
      lastError: null,
      createdAt: timestamp,
    });
    return record;
  }

  /**
   * Applies an offline edit. A pending create absorbs the edit so the server
   * receives one create operation; a pending update is merged in place.
   */
  async update(
    entity: SyncPushableEntity,
    id: string,
    values: Readonly<Record<string, unknown>>,
  ): Promise<LocalRecord> {
    const current = await this.store.getRecord(entity, id);
    if (!current) {
      throw new OfflineRecordNotFoundError(entity, id);
    }

    const timestamp = this.now().toISOString();
    const existing = await this.store.findOutboxForEntity(entity, id);
    const active = existing.find(
      (operation) => operation.status === 'pending' || operation.status === 'rejected',
    );

    if (active) {
      const allowed =
        active.action === 'create'
          ? values
          : Object.fromEntries(
              Object.entries(values).filter(([field]) =>
                SYNC_EDITABLE_FIELDS[entity].includes(field),
              ),
            );
      await this.store.putOutbox({
        ...active,
        clientUpdatedAt: timestamp,
        values: { ...active.values, ...allowed },
        status: 'pending',
        attempts: 0,
        nextAttemptAt: null,
        lastError: null,
      });
    } else {
      const allowed = Object.fromEntries(
        Object.entries(values).filter(([field]) => SYNC_EDITABLE_FIELDS[entity].includes(field)),
      );
      await this.store.putOutbox({
        clientOperationId: this.newId(),
        entity,
        action: 'update',
        entityId: id,
        baseUpdatedAt: current.serverUpdatedAt,
        clientUpdatedAt: timestamp,
        values: allowed,
        status: 'pending',
        attempts: 0,
        nextAttemptAt: null,
        lastError: null,
        createdAt: timestamp,
      });
    }

    const record: LocalRecord = {
      ...current,
      data: { ...current.data, ...values, updatedAt: timestamp },
      localUpdatedAt: timestamp,
      syncState: 'pending',
    };
    await this.store.putRecord(record);
    return record;
  }

  /**
   * Sends due operations. Transport failures are retried with exponential
   * backoff; rejected operations stay in the outbox until the user corrects or
   * discards them.
   */
  async push(): Promise<PushSummary> {
    const nowIso = this.now().toISOString();
    const operations = await this.store.listOutbox({
      status: 'pending',
      dueBefore: nowIso,
      limit: this.batchSize,
    });
    if (operations.length === 0) {
      return {
        sent: 0,
        applied: 0,
        unchanged: 0,
        duplicates: 0,
        conflicts: 0,
        rejected: 0,
      };
    }

    const payload: SyncPushOperation[] = operations.map((operation) => ({
      clientOperationId: operation.clientOperationId,
      entity: operation.entity,
      action: operation.action,
      entityId: operation.entityId,
      baseUpdatedAt: operation.baseUpdatedAt,
      clientUpdatedAt: operation.clientUpdatedAt,
      values: operation.values,
    }));

    let response;
    try {
      response = await this.options.transport.push({
        tenantId: this.options.tenantId,
        projectId: this.options.projectId,
        operations: payload,
      });
    } catch (error) {
      for (const operation of operations) {
        await this.scheduleRetry(operation, errorMessage(error));
      }
      throw error;
    }

    const results = new Map<string, SyncPushResult>();
    for (const result of response.results) {
      results.set(result.clientOperationId, result);
    }

    const summary = {
      sent: operations.length,
      applied: 0,
      unchanged: 0,
      duplicates: 0,
      conflicts: 0,
      rejected: 0,
    };

    for (const operation of operations) {
      const result = results.get(operation.clientOperationId);
      if (!result) {
        await this.scheduleRetry(operation, 'SYNC_MISSING_RESULT');
        continue;
      }

      if (result.status === 'rejected') {
        const code = result.code ?? 'SYNC_REJECTED';
        const message = result.message ?? 'The server rejected the operation';
        await this.store.putOutbox({
          ...operation,
          status: 'rejected',
          attempts: operation.attempts + 1,
          nextAttemptAt: null,
          lastError: `${code}: ${message}`,
        });
        const record = await this.store.getRecord(operation.entity, operation.entityId);
        if (record) {
          await this.store.putRecord({ ...record, syncState: 'rejected' });
        }
        summary.rejected += 1;
        continue;
      }

      await this.store.removeOutbox(operation.clientOperationId);

      if (result.status === 'conflict') {
        await this.recordConflicts(operation, result);
        summary.conflicts += 1;
      } else if (result.status === 'applied') {
        summary.applied += 1;
      } else if (result.status === 'unchanged') {
        summary.unchanged += 1;
      } else if (result.status === 'duplicate') {
        summary.duplicates += 1;
      }

      if (result.record) {
        const updatedAt =
          typeof result.record.updatedAt === 'string'
            ? result.record.updatedAt
            : operation.clientUpdatedAt;
        await this.applyServerRecord(
          operation.entity,
          operation.entityId,
          result.record,
          updatedAt,
          null,
        );
      } else {
        await this.markSyncedIfIdle(operation.entity, operation.entityId);
      }
    }

    return summary;
  }

  /**
   * Pulls every page newer than the cursor and applies it to the local store.
   * Pending offline edits are re-applied on top of the server copy so they
   * remain visible until the outbox is pushed.
   */
  async pull(): Promise<PullSummary> {
    let cursor = await this.store.getCursor();
    let received = 0;
    let pages = 0;

    for (let page = 0; page < MAX_PULL_PAGES; page += 1) {
      const response = await this.options.transport.pull({
        tenantId: this.options.tenantId,
        projectId: this.options.projectId,
        since: cursor,
      });
      pages += 1;
      for (const change of response.changes) {
        await this.applyChange(change);
        received += 1;
      }

      if (!response.hasMore) {
        cursor = response.serverTime;
        break;
      }

      if (response.changes.length === 0) {
        cursor = response.serverTime;
        break;
      }

      cursor = response.changes.reduce(
        (latest, change) => maxIso(latest, change.updatedAt),
        cursor ?? response.changes[0]?.updatedAt ?? response.serverTime,
      );
    }

    if (cursor) {
      await this.store.setCursor(cursor);
    }
    return { received, pages };
  }

  /**
   * Pushes the outbox, then pulls. A push failure does not block the pull, so
   * field teams still receive server updates while their outbox is retrying.
   */
  async sync(): Promise<SyncSummary> {
    let pushSummary: PushSummary = {
      sent: 0,
      applied: 0,
      unchanged: 0,
      duplicates: 0,
      conflicts: 0,
      rejected: 0,
    };
    let pushError: unknown = null;
    try {
      pushSummary = await this.push();
    } catch (error) {
      pushError = error;
    }
    const pullSummary = await this.pull();
    if (pushError) {
      throw pushError;
    }
    return { push: pushSummary, pull: pullSummary };
  }

  async retryRejected(clientOperationId: string): Promise<void> {
    const operation = await this.store.getOutbox(clientOperationId);
    if (!operation || operation.status !== 'rejected') {
      return;
    }
    await this.store.putOutbox({
      ...operation,
      status: 'pending',
      attempts: 0,
      nextAttemptAt: null,
      lastError: null,
    });
    const record = await this.store.getRecord(operation.entity, operation.entityId);
    if (record) {
      await this.store.putRecord({ ...record, syncState: 'pending' });
    }
  }

  async discardOperation(clientOperationId: string): Promise<void> {
    const operation = await this.store.getOutbox(clientOperationId);
    if (!operation) {
      return;
    }
    await this.store.removeOutbox(clientOperationId);
    if (operation.action === 'create') {
      await this.store.deleteRecord(operation.entity, operation.entityId);
      return;
    }
    await this.markSyncedIfIdle(operation.entity, operation.entityId);
  }

  private async scheduleRetry(
    operation: OutboxOperation,
    message: string,
  ): Promise<void> {
    const attempts = operation.attempts + 1;
    const delay = Math.min(this.retryMaxMs, this.retryBaseMs * 2 ** (attempts - 1));
    await this.store.putOutbox({
      ...operation,
      attempts,
      nextAttemptAt: new Date(this.now().getTime() + delay).toISOString(),
      lastError: message,
    });
  }

  private async recordConflicts(
    operation: OutboxOperation,
    result: SyncPushResult,
  ): Promise<void> {
    const detectedAt = this.now().toISOString();
    for (const conflict of result.conflicts ?? []) {
      await this.store.addConflict({
        id: this.newId(),
        operationId: operation.clientOperationId,
        entity: operation.entity,
        entityId: operation.entityId,
        field: conflict.field,
        clientValue: conflict.clientValue,
        serverValue: conflict.serverValue,
        resolved: 'server',
        detectedAt,
      });
    }
  }

  private async applyChange(change: SyncChange): Promise<void> {
    await this.applyServerRecord(
      change.entity,
      change.id,
      { ...change.data, id: change.id },
      change.updatedAt,
      change.deletedAt,
    );
  }

  private async applyServerRecord(
    entity: SyncEntity,
    id: string,
    serverData: Readonly<Record<string, unknown>>,
    serverUpdatedAt: string,
    deletedAt: string | null,
  ): Promise<void> {
    const pending = (
      await this.store.findOutboxForEntity(entity, id)
    ).filter(
      (operation) => operation.status === 'pending' || operation.status === 'rejected',
    );

    let data: Record<string, unknown> = { ...serverData, id };
    let localUpdatedAt = serverUpdatedAt;
    for (const operation of pending) {
      data = { ...data, ...operation.values };
      localUpdatedAt = maxIso(localUpdatedAt, operation.clientUpdatedAt);
    }

    const syncState =
      pending.length === 0
        ? 'synced'
        : pending.some((operation) => operation.status === 'rejected')
          ? 'rejected'
          : 'pending';

    await this.store.putRecord({
      entity,
      id,
      data,
      serverUpdatedAt,
      localUpdatedAt,
      deletedAt,
      syncState,
    });
  }

  private async markSyncedIfIdle(entity: SyncEntity, id: string): Promise<void> {
    const record = await this.store.getRecord(entity, id);
    if (!record) {
      return;
    }
    const pending = (
      await this.store.findOutboxForEntity(entity, id)
    ).filter(
      (operation) => operation.status === 'pending' || operation.status === 'rejected',
    );
    if (pending.length > 0) {
      return;
    }
    await this.store.putRecord({
      ...record,
      serverUpdatedAt: record.serverUpdatedAt ?? record.localUpdatedAt,
      syncState: 'synced',
    });
  }
}
