import type { SyncEntity } from '@p01/shared';
import type { LocalRecord, OutboxOperation, SyncConflict } from './types';

export interface OutboxFilter {
  readonly status?: 'pending' | 'rejected';
  readonly dueBefore?: string;
  readonly limit?: number;
}

/**
 * Persistence contract implemented by the mobile SQLite adapter and by the
 * in-memory adapter used in tests. Every method is asynchronous so a native
 * SQLite implementation can satisfy it without a second interface.
 */
export interface OfflineStore {
  getRecord(entity: SyncEntity, id: string): Promise<LocalRecord | null>;
  putRecord(record: LocalRecord): Promise<void>;
  deleteRecord(entity: SyncEntity, id: string): Promise<void>;
  listRecords(entity: SyncEntity): Promise<readonly LocalRecord[]>;

  getOutbox(clientOperationId: string): Promise<OutboxOperation | null>;
  listOutbox(filter?: OutboxFilter): Promise<readonly OutboxOperation[]>;
  findOutboxForEntity(
    entity: SyncEntity,
    entityId: string,
  ): Promise<readonly OutboxOperation[]>;
  putOutbox(operation: OutboxOperation): Promise<void>;
  removeOutbox(clientOperationId: string): Promise<void>;

  addConflict(conflict: SyncConflict): Promise<void>;
  listConflicts(): Promise<readonly SyncConflict[]>;
  clearConflicts(): Promise<void>;

  getCursor(): Promise<string | null>;
  setCursor(cursor: string): Promise<void>;
}

function recordKey(entity: SyncEntity, id: string): string {
  return `${entity}:${id}`;
}

/**
 * Reference adapter. It is deliberately dependency-free so tests and web
 * previews can run the exact sync client without a native database.
 */
export class MemoryOfflineStore implements OfflineStore {
  private readonly records = new Map<string, LocalRecord>();
  private readonly outbox = new Map<string, OutboxOperation>();
  private readonly conflicts = new Map<string, SyncConflict>();
  private cursor: string | null = null;

  async getRecord(entity: SyncEntity, id: string): Promise<LocalRecord | null> {
    return this.records.get(recordKey(entity, id)) ?? null;
  }

  async putRecord(record: LocalRecord): Promise<void> {
    this.records.set(recordKey(record.entity, record.id), record);
  }

  async deleteRecord(entity: SyncEntity, id: string): Promise<void> {
    this.records.delete(recordKey(entity, id));
  }

  async listRecords(entity: SyncEntity): Promise<readonly LocalRecord[]> {
    return [...this.records.values()]
      .filter((record) => record.entity === entity)
      .sort((left, right) => right.localUpdatedAt.localeCompare(left.localUpdatedAt));
  }

  async getOutbox(clientOperationId: string): Promise<OutboxOperation | null> {
    return this.outbox.get(clientOperationId) ?? null;
  }

  async listOutbox(filter?: OutboxFilter): Promise<readonly OutboxOperation[]> {
    let operations = [...this.outbox.values()];
    if (filter?.status) {
      const status = filter.status;
      operations = operations.filter((operation) => operation.status === status);
    }
    if (filter?.dueBefore) {
      const dueBefore = filter.dueBefore;
      operations = operations.filter(
        (operation) =>
          operation.nextAttemptAt === null || operation.nextAttemptAt <= dueBefore,
      );
    }
    operations.sort((left, right) => left.createdAt.localeCompare(right.createdAt));
    if (filter?.limit !== undefined) {
      operations = operations.slice(0, filter.limit);
    }
    return operations;
  }

  async findOutboxForEntity(
    entity: SyncEntity,
    entityId: string,
  ): Promise<readonly OutboxOperation[]> {
    return [...this.outbox.values()]
      .filter((operation) => operation.entity === entity && operation.entityId === entityId)
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  }

  async putOutbox(operation: OutboxOperation): Promise<void> {
    this.outbox.set(operation.clientOperationId, operation);
  }

  async removeOutbox(clientOperationId: string): Promise<void> {
    this.outbox.delete(clientOperationId);
  }

  async addConflict(conflict: SyncConflict): Promise<void> {
    this.conflicts.set(conflict.id, conflict);
  }

  async listConflicts(): Promise<readonly SyncConflict[]> {
    return [...this.conflicts.values()].sort((left, right) =>
      right.detectedAt.localeCompare(left.detectedAt),
    );
  }

  async clearConflicts(): Promise<void> {
    this.conflicts.clear();
  }

  async getCursor(): Promise<string | null> {
    return this.cursor;
  }

  async setCursor(cursor: string): Promise<void> {
    this.cursor = cursor;
  }
}
