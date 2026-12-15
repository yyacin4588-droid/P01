import type { SyncPushResult } from '@p01/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  HttpSyncTransport,
  MemoryOfflineStore,
  OfflineRecordNotFoundError,
  OfflineSyncClient,
  SyncHttpError,
  type FetchLike,
  type LocalRecord,
  type OutboxOperation,
  type PullInput,
  type PullResult,
  type PushInput,
  type PushResult,
  type SyncTransport,
} from '../src';

afterEach(() => {
  vi.unstubAllGlobals();
});

class FlexibleTransport implements SyncTransport {
  readonly pullCalls: PullInput[] = [];
  readonly pushCalls: PushInput[] = [];
  readonly pullResponses: PullResult[] = [];
  readonly pushResponses: PushResult[] = [];
  pushImpl: ((input: PushInput) => Promise<PushResult>) | null = null;

  async pull(input: PullInput): Promise<PullResult> {
    this.pullCalls.push(input);
    return (
      this.pullResponses.shift() ?? {
        changes: [],
        serverTime: '2026-11-13T09:00:00.000Z',
        hasMore: false,
      }
    );
  }

  async push(input: PushInput): Promise<PushResult> {
    this.pushCalls.push(input);
    if (this.pushImpl) {
      return this.pushImpl(input);
    }
    return (
      this.pushResponses.shift() ?? {
        results: input.operations.map((operation): SyncPushResult => ({
          clientOperationId: operation.clientOperationId,
          entity: operation.entity,
          entityId: operation.entityId,
          status: 'applied',
          record: { id: operation.entityId, ...operation.values },
        })),
        serverTime: '2026-11-13T09:00:00.000Z',
      }
    );
  }
}

function harness(options: { batchSize?: number } = {}): {
  store: MemoryOfflineStore;
  transport: FlexibleTransport;
  client: OfflineSyncClient;
  advance: (ms: number) => void;
} {
  const store = new MemoryOfflineStore();
  const transport = new FlexibleTransport();
  let current = new Date('2026-11-13T08:00:00.000Z');
  let sequence = 0;
  const client = new OfflineSyncClient({
    store,
    transport,
    tenantId: 'tenant-a',
    projectId: 'project-a',
    now: () => current,
    newId: () => {
      sequence += 1;
      return `generated-${sequence}`;
    },
    retryBaseMs: 5_000,
    retryMaxMs: 60_000,
    ...(options.batchSize !== undefined ? { batchSize: options.batchSize } : {}),
  });
  return {
    store,
    transport,
    client,
    advance: (ms) => {
      current = new Date(current.getTime() + ms);
    },
  };
}

function operation(overrides: Partial<OutboxOperation> = {}): OutboxOperation {
  return {
    clientOperationId: 'op-x',
    entity: 'snag',
    action: 'update',
    entityId: 'snag-1',
    baseUpdatedAt: null,
    clientUpdatedAt: '2026-11-13T08:00:00.000Z',
    values: { title: 'Edited' },
    status: 'pending',
    attempts: 0,
    nextAttemptAt: null,
    lastError: null,
    createdAt: '2026-11-13T08:00:00.000Z',
    ...overrides,
  };
}

function record(overrides: Partial<LocalRecord> = {}): LocalRecord {
  return {
    entity: 'snag',
    id: 'snag-1',
    data: { id: 'snag-1', title: 'Local' },
    serverUpdatedAt: null,
    localUpdatedAt: '2026-11-13T08:00:00.000Z',
    deletedAt: null,
    syncState: 'pending',
    ...overrides,
  };
}

describe('OfflineSyncClient construction and accessors', () => {
  it('exposes tenant/project/cursor and uses default now/newId/batch options', async () => {
    const store = new MemoryOfflineStore();
    const transport = new FlexibleTransport();
    const client = new OfflineSyncClient({
      store,
      transport,
      tenantId: 'tenant-default',
      projectId: 'project-default',
    });

    expect(client.tenantId).toBe('tenant-default');
    expect(client.projectId).toBe('project-default');
    expect(await client.getCursor()).toBeNull();

    // Default id generator + clock produce a real record and operation.
    const created = await client.create('task', { title: 'Default ids' });
    expect(created.id.length).toBeGreaterThan(8);
    expect(created.localUpdatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    const [op] = await store.listOutbox();
    expect(op?.clientOperationId).toBeTruthy();
    expect(op?.clientOperationId).not.toBe(created.id);
  });

  it('listRecords delegates to the store filtered by entity', async () => {
    const { client, store } = harness();
    await store.putRecord(record());
    await store.putRecord(record({ entity: 'task', id: 'task-1' }));
    expect((await client.listRecords('snag')).map((r) => r.id)).toEqual(['snag-1']);
    expect(await client.getRecord('snag', 'missing')).toBeNull();
  });
});

describe('OfflineSyncClient update branches', () => {
  it('throws OfflineRecordNotFoundError for a missing record', async () => {
    const { client } = harness();
    await expect(client.update('snag', 'ghost', { title: 'x' })).rejects.toBeInstanceOf(
      OfflineRecordNotFoundError,
    );
    await expect(client.update('snag', 'ghost', { title: 'x' })).rejects.toThrow(
      'No offline record snag:ghost',
    );
  });

  it('filters non-editable fields when merging into a pending update', async () => {
    const { client, store } = harness();
    await client.create('snag', { title: 'Created' }, { id: 'snag-1' });
    await client.push(); // now synced, outbox empty
    await client.update('snag', 'snag-1', { title: 'First edit' });
    await client.update('snag', 'snag-1', {
      title: 'Second edit',
      tenantId: 'attacker',
      id: 'spoofed',
      serverUpdatedAt: '2099-01-01T00:00:00.000Z',
    });

    const [op] = await store.listOutbox();
    expect(op?.action).toBe('update');
    expect(op?.values).toEqual({ title: 'Second edit' });
    const local = await client.getRecord('snag', 'snag-1');
    expect(local?.data.title).toBe('Second edit');
  });

  it('creates a fresh update operation with only editable fields when idle', async () => {
    const { client, store } = harness();
    await store.putRecord(
      record({ syncState: 'synced', serverUpdatedAt: '2026-11-13T07:00:00.000Z' }),
    );
    await client.update('snag', 'snag-1', { priority: 'high', tenantId: 'nope' });

    const [op] = await store.listOutbox();
    expect(op).toMatchObject({
      action: 'update',
      baseUpdatedAt: '2026-11-13T07:00:00.000Z',
      values: { priority: 'high' },
    });
  });

  it('merges an edit into a rejected operation and re-queues it', async () => {
    const { client, transport, store } = harness();
    await client.create('snag', { title: 'Needs proof' }, { id: 'snag-1' });
    const [created] = await store.listOutbox();
    transport.pushResponses.push({
      results: [
        {
          clientOperationId: created?.clientOperationId ?? '',
          entity: 'snag',
          entityId: 'snag-1',
          status: 'rejected',
          code: 'PROOF',
          message: 'missing proof',
        },
      ],
      serverTime: '2026-11-13T08:30:00.000Z',
    });
    await client.push();
    expect(await client.rejectedCount()).toBe(1);

    await client.update('snag', 'snag-1', { description: 'With proof now', tenantId: 'nope' });

    expect(await client.pendingCount()).toBe(1);
    expect(await client.rejectedCount()).toBe(0);
    const [op] = await store.listOutbox();
    // The pending op was a create, so all values (not only editable) merge.
    expect(op?.values).toMatchObject({ description: 'With proof now' });
    expect(op?.attempts).toBe(0);
    expect(op?.lastError).toBeNull();
  });
});

describe('OfflineSyncClient push branches', () => {
  it('returns a zero summary and never calls transport when nothing is due', async () => {
    const { client, transport } = harness();
    await expect(client.push()).resolves.toEqual({
      sent: 0,
      applied: 0,
      unchanged: 0,
      duplicates: 0,
      conflicts: 0,
      rejected: 0,
    });
    expect(transport.pushCalls).toHaveLength(0);
  });

  it('schedules a retry when the server omits a result', async () => {
    const { client, transport, store } = harness();
    await client.create('snag', { title: 'Lost result' }, { id: 'snag-1' });
    transport.pushResponses.push({ results: [], serverTime: '2026-11-13T08:10:00.000Z' });

    const summary = await client.push();
    expect(summary.sent).toBe(1);
    const [op] = await store.listOutbox();
    expect(op?.attempts).toBe(1);
    expect(op?.lastError).toBe('SYNC_MISSING_RESULT');
    expect(op?.nextAttemptAt).toBe('2026-11-13T08:00:05.000Z');
  });

  it('uses default rejection code/message and tolerates a missing local record', async () => {
    const { client, transport, store } = harness();
    await store.putOutbox(operation({ clientOperationId: 'op-orphan' }));
    transport.pushResponses.push({
      results: [
        {
          clientOperationId: 'op-orphan',
          entity: 'snag',
          entityId: 'snag-1',
          status: 'rejected',
        },
      ],
      serverTime: '2026-11-13T08:10:00.000Z',
    });

    const summary = await client.push();
    expect(summary.rejected).toBe(1);
    const op = await store.getOutbox('op-orphan');
    expect(op?.status).toBe('rejected');
    expect(op?.lastError).toBe('SYNC_REJECTED: The server rejected the operation');
    expect(await client.getRecord('snag', 'snag-1')).toBeNull();
  });

  it('counts unchanged and duplicate results and marks records synced without a record payload', async () => {
    const { client, transport, store } = harness();
    await store.putRecord(record({ syncState: 'pending' }));
    await store.putOutbox(operation({ clientOperationId: 'op-u', entityId: 'snag-1' }));
    await store.putOutbox(
      operation({
        clientOperationId: 'op-d',
        entityId: 'snag-2',
        createdAt: '2026-11-13T08:00:01.000Z',
      }),
    );
    transport.pushResponses.push({
      results: [
        { clientOperationId: 'op-u', entity: 'snag', entityId: 'snag-1', status: 'unchanged' },
        { clientOperationId: 'op-d', entity: 'snag', entityId: 'snag-2', status: 'duplicate' },
      ],
      serverTime: '2026-11-13T08:10:00.000Z',
    });

    const summary = await client.push();
    expect(summary).toMatchObject({ sent: 2, unchanged: 1, duplicates: 1 });
    const synced = await client.getRecord('snag', 'snag-1');
    expect(synced?.syncState).toBe('synced');
    // serverUpdatedAt was null locally, so the local timestamp is promoted.
    expect(synced?.serverUpdatedAt).toBe('2026-11-13T08:00:00.000Z');
  });

  it('keeps the record pending when another operation for it is still queued', async () => {
    const { client, transport, store } = harness();
    await store.putRecord(record({ syncState: 'pending' }));
    await store.putOutbox(operation({ clientOperationId: 'op-1' }));
    await store.putOutbox(
      operation({ clientOperationId: 'op-2', createdAt: '2026-11-13T08:00:02.000Z' }),
    );
    transport.pushResponses.push({
      results: [
        { clientOperationId: 'op-1', entity: 'snag', entityId: 'snag-1', status: 'applied' },
        // op-2 intentionally missing -> scheduled for retry, still pending.
      ],
      serverTime: '2026-11-13T08:10:00.000Z',
    });

    await client.push();
    const local = await client.getRecord('snag', 'snag-1');
    expect(local?.syncState).toBe('pending');
  });

  it('falls back to the client timestamp when the returned record has a non-string updatedAt', async () => {
    const { client, transport } = harness();
    await client.create('snag', { title: 'T' }, { id: 'snag-1' });
    transport.pushImpl = async (input) => ({
      results: input.operations.map((op) => ({
        clientOperationId: op.clientOperationId,
        entity: op.entity,
        entityId: op.entityId,
        status: 'applied' as const,
        record: { id: op.entityId, title: 'T', updatedAt: 12345 },
      })),
      serverTime: '2026-11-13T08:10:00.000Z',
    });

    await client.push();
    const synced = await client.getRecord('snag', 'snag-1');
    expect(synced?.serverUpdatedAt).toBe('2026-11-13T08:00:00.000Z');
  });

  it('records a conflict result even when no conflict details are returned', async () => {
    const { client, transport, store } = harness();
    await client.create('snag', { title: 'Mine' }, { id: 'snag-1' });
    transport.pushImpl = async (input) => ({
      results: input.operations.map((op) => ({
        clientOperationId: op.clientOperationId,
        entity: op.entity,
        entityId: op.entityId,
        status: 'conflict' as const,
        record: { id: op.entityId, title: 'Theirs', updatedAt: '2026-11-13T08:20:00.000Z' },
      })),
      serverTime: '2026-11-13T08:20:00.000Z',
    });

    const summary = await client.push();
    expect(summary.conflicts).toBe(1);
    expect(await store.listConflicts()).toHaveLength(0);
    expect((await client.getRecord('snag', 'snag-1'))?.data.title).toBe('Theirs');
  });

  it('stringifies non-Error transport failures into lastError', async () => {
    const { client, transport, store } = harness();
    await client.create('snag', { title: 'T' }, { id: 'snag-1' });
    transport.pushImpl = () => Promise.reject('plain string failure');

    await expect(client.push()).rejects.toBe('plain string failure');
    const [op] = await store.listOutbox();
    expect(op?.lastError).toBe('plain string failure');
  });

  it('caps exponential backoff at the configured maximum', async () => {
    const { client, transport, store } = harness();
    await store.putRecord(record());
    await store.putOutbox(operation({ attempts: 20 }));
    transport.pushImpl = async () => {
      throw new Error('down');
    };

    await expect(client.push()).rejects.toThrow('down');
    const op = await store.getOutbox('op-x');
    expect(op?.attempts).toBe(21);
    // 08:00:00 + 60_000ms cap.
    expect(op?.nextAttemptAt).toBe('2026-11-13T08:01:00.000Z');
  });

  it('respects the configured batch size', async () => {
    const { client, transport } = harness({ batchSize: 2 });
    await client.create('snag', { title: 'A' }, { id: 'snag-a' });
    await client.create('snag', { title: 'B' }, { id: 'snag-b' });
    await client.create('snag', { title: 'C' }, { id: 'snag-c' });

    const summary = await client.push();
    expect(summary.sent).toBe(2);
    expect(transport.pushCalls[0]?.operations).toHaveLength(2);
    expect(await client.pendingCount()).toBe(1);
  });
});

describe('OfflineSyncClient pull branches', () => {
  it('walks multiple pages and advances the cursor by the newest change', async () => {
    const { client, transport, store } = harness();
    await store.setCursor('2026-11-13T07:00:00.000Z');
    transport.pullResponses.push(
      {
        changes: [
          {
            entity: 'snag',
            id: 's-1',
            data: { title: 'One' },
            updatedAt: '2026-11-13T06:00:00.000Z', // older than cursor: maxIso keeps cursor
            deletedAt: null,
          },
          {
            entity: 'snag',
            id: 's-2',
            data: { title: 'Two' },
            updatedAt: '2026-11-13T08:30:00.000Z',
            deletedAt: null,
          },
        ],
        serverTime: '2026-11-13T09:00:00.000Z',
        hasMore: true,
      },
      {
        changes: [
          {
            entity: 'task',
            id: 't-1',
            data: { title: 'Three' },
            updatedAt: '2026-11-13T08:45:00.000Z',
            deletedAt: '2026-11-13T08:46:00.000Z',
          },
        ],
        serverTime: '2026-11-13T09:05:00.000Z',
        hasMore: false,
      },
    );

    const summary = await client.pull();
    expect(summary).toEqual({ received: 3, pages: 2 });
    expect(transport.pullCalls[0]?.since).toBe('2026-11-13T07:00:00.000Z');
    expect(transport.pullCalls[1]?.since).toBe('2026-11-13T08:30:00.000Z');
    expect(await store.getCursor()).toBe('2026-11-13T09:05:00.000Z');
    expect((await client.getRecord('task', 't-1'))?.deletedAt).toBe('2026-11-13T08:46:00.000Z');
  });

  it('stops paging when a hasMore page carries no changes', async () => {
    const { client, transport, store } = harness();
    transport.pullResponses.push({
      changes: [],
      serverTime: '2026-11-13T09:10:00.000Z',
      hasMore: true,
    });

    const summary = await client.pull();
    expect(summary).toEqual({ received: 0, pages: 1 });
    expect(await store.getCursor()).toBe('2026-11-13T09:10:00.000Z');
  });

  it('does not store an empty cursor', async () => {
    const { client, transport, store } = harness();
    transport.pullResponses.push({
      changes: [],
      serverTime: '',
      hasMore: false,
    });

    await client.pull();
    expect(await store.getCursor()).toBeNull();
  });

  it('marks records rejected when a rejected op overlays the server copy', async () => {
    const { client, transport, store } = harness();
    await store.putRecord(record({ syncState: 'rejected' }));
    await store.putOutbox(
      operation({ status: 'rejected', values: { title: 'Local rejected title' } }),
    );
    transport.pullResponses.push({
      changes: [
        {
          entity: 'snag',
          id: 'snag-1',
          data: { title: 'Server title' },
          updatedAt: '2026-11-13T08:40:00.000Z',
          deletedAt: null,
        },
      ],
      serverTime: '2026-11-13T08:41:00.000Z',
      hasMore: false,
    });

    await client.pull();
    const local = await client.getRecord('snag', 'snag-1');
    expect(local?.syncState).toBe('rejected');
    expect(local?.data.title).toBe('Local rejected title');
  });

  it('sync returns both summaries on success', async () => {
    const { client, transport } = harness();
    await client.create('snag', { title: 'T' }, { id: 'snag-1' });
    transport.pullResponses.push({
      changes: [],
      serverTime: '2026-11-13T09:00:00.000Z',
      hasMore: false,
    });

    const summary = await client.sync();
    expect(summary.push.applied).toBe(1);
    expect(summary.pull.received).toBe(0);
  });
});

describe('OfflineSyncClient retry/discard branches', () => {
  it('retryRejected is a no-op for missing or non-rejected operations', async () => {
    const { client, store } = harness();
    await client.retryRejected('missing-op');
    await store.putOutbox(operation({ clientOperationId: 'op-pending', attempts: 3 }));
    await client.retryRejected('op-pending');
    const op = await store.getOutbox('op-pending');
    expect(op?.status).toBe('pending');
    expect(op?.attempts).toBe(3);
  });

  it('retryRejected tolerates a rejected operation without a local record', async () => {
    const { client, store } = harness();
    await store.putOutbox(
      operation({ clientOperationId: 'op-r', status: 'rejected', attempts: 2 }),
    );
    await client.retryRejected('op-r');
    const op = await store.getOutbox('op-r');
    expect(op).toMatchObject({ status: 'pending', attempts: 0, lastError: null });
  });

  it('discardOperation is a no-op for missing operations and re-syncs after discarding an update', async () => {
    const { client, store } = harness();
    await client.discardOperation('missing-op');

    await store.putRecord(
      record({ syncState: 'pending', serverUpdatedAt: '2026-11-13T07:30:00.000Z' }),
    );
    await store.putOutbox(operation({ clientOperationId: 'op-upd', action: 'update' }));
    await client.discardOperation('op-upd');

    expect(await store.getOutbox('op-upd')).toBeNull();
    const local = await client.getRecord('snag', 'snag-1');
    expect(local?.syncState).toBe('synced');
    expect(local?.serverUpdatedAt).toBe('2026-11-13T07:30:00.000Z');
  });
});

describe('MemoryOfflineStore branches', () => {
  it('lists records sorted by local update time and filters by entity', async () => {
    const store = new MemoryOfflineStore();
    await store.putRecord(record({ id: 'old', localUpdatedAt: '2026-11-13T07:00:00.000Z' }));
    await store.putRecord(record({ id: 'new', localUpdatedAt: '2026-11-13T09:00:00.000Z' }));
    await store.putRecord(record({ entity: 'task', id: 'other' }));

    expect((await store.listRecords('snag')).map((r) => r.id)).toEqual(['new', 'old']);
    expect(await store.getRecord('snag', 'absent')).toBeNull();
    await store.deleteRecord('snag', 'absent'); // no throw
    await store.deleteRecord('snag', 'old');
    expect(await store.getRecord('snag', 'old')).toBeNull();
  });

  it('filters outbox by status, due time and limit, sorted by creation', async () => {
    const store = new MemoryOfflineStore();
    await store.putOutbox(
      operation({ clientOperationId: 'op-1', createdAt: '2026-11-13T08:00:02.000Z' }),
    );
    await store.putOutbox(
      operation({
        clientOperationId: 'op-2',
        createdAt: '2026-11-13T08:00:01.000Z',
        nextAttemptAt: '2026-11-13T10:00:00.000Z',
      }),
    );
    await store.putOutbox(
      operation({
        clientOperationId: 'op-3',
        createdAt: '2026-11-13T08:00:03.000Z',
        status: 'rejected',
      }),
    );

    expect((await store.listOutbox()).map((o) => o.clientOperationId)).toEqual([
      'op-2',
      'op-1',
      'op-3',
    ]);
    expect(
      (await store.listOutbox({ status: 'rejected' })).map((o) => o.clientOperationId),
    ).toEqual(['op-3']);
    // op-2 is not due before 09:00, op-3 is rejected so filtered by status first.
    expect(
      (await store.listOutbox({ status: 'pending', dueBefore: '2026-11-13T09:00:00.000Z' })).map(
        (o) => o.clientOperationId,
      ),
    ).toEqual(['op-1']);
    expect((await store.listOutbox({ limit: 2 })).map((o) => o.clientOperationId)).toEqual([
      'op-2',
      'op-1',
    ]);
    expect(await store.getOutbox('absent')).toBeNull();

    await store.removeOutbox('op-1');
    expect(await store.getOutbox('op-1')).toBeNull();
  });

  it('finds outbox operations per entity sorted by creation', async () => {
    const store = new MemoryOfflineStore();
    await store.putOutbox(
      operation({ clientOperationId: 'op-b', createdAt: '2026-11-13T08:00:02.000Z' }),
    );
    await store.putOutbox(
      operation({ clientOperationId: 'op-a', createdAt: '2026-11-13T08:00:01.000Z' }),
    );
    await store.putOutbox(
      operation({ clientOperationId: 'op-c', entity: 'task', entityId: 'task-9' }),
    );

    expect(
      (await store.findOutboxForEntity('snag', 'snag-1')).map((o) => o.clientOperationId),
    ).toEqual(['op-a', 'op-b']);
    expect(await store.findOutboxForEntity('snag', 'other')).toEqual([]);
  });

  it('sorts conflicts newest-first and clears them', async () => {
    const store = new MemoryOfflineStore();
    const conflict = (id: string, detectedAt: string) => ({
      id,
      operationId: 'op-1',
      entity: 'snag' as const,
      entityId: 'snag-1',
      field: 'title',
      clientValue: 'a',
      serverValue: 'b',
      resolved: 'server' as const,
      detectedAt,
    });
    await store.addConflict(conflict('c-old', '2026-11-13T08:00:00.000Z'));
    await store.addConflict(conflict('c-new', '2026-11-13T09:00:00.000Z'));

    expect((await store.listConflicts()).map((c) => c.id)).toEqual(['c-new', 'c-old']);
    await store.clearConflicts();
    expect(await store.listConflicts()).toEqual([]);
    await store.setCursor('cursor-1');
    expect(await store.getCursor()).toBe('cursor-1');
  });
});

describe('HttpSyncTransport branches', () => {
  const okResponse =
    (body: unknown): FetchLike =>
    async () => ({ ok: true, status: 200, text: async () => JSON.stringify(body) });
  const errorResponse =
    (status: number, body: string): FetchLike =>
    async () => ({ ok: false, status, text: async () => body });

  it('encodes the since cursor and omits content-type on pull', async () => {
    let seenUrl = '';
    let seenHeaders: Record<string, string> = {};
    const fetchImpl: FetchLike = async (url, init) => {
      seenUrl = url;
      seenHeaders = { ...init.headers };
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ changes: [], serverTime: 't', hasMore: false }),
      };
    };
    const transport = new HttpSyncTransport({
      baseUrl: 'https://api.test',
      getToken: () => 'tok',
      fetchImpl,
    });

    await transport.pull({ tenantId: 't1', projectId: 'p1', since: '2026-01-01T00:00:00.000Z' });
    expect(seenUrl).toContain('since=2026-01-01T00%3A00%3A00.000Z');
    expect(seenHeaders['Content-Type']).toBeUndefined();
    expect(seenHeaders.Accept).toBe('application/json');
  });

  it('parses top-level error bodies and falls back when fields are not strings', async () => {
    const topLevel = new HttpSyncTransport({
      baseUrl: 'https://api.test',
      getToken: () => 'tok',
      fetchImpl: errorResponse(409, JSON.stringify({ code: 'VERSION_CONFLICT', message: 'Stale' })),
    });
    await expect(
      topLevel.pull({ tenantId: 't', projectId: 'p', since: null }),
    ).rejects.toMatchObject({
      status: 409,
      code: 'VERSION_CONFLICT',
      message: 'Stale',
    });

    const numeric = new HttpSyncTransport({
      baseUrl: 'https://api.test',
      getToken: () => 'tok',
      fetchImpl: errorResponse(500, JSON.stringify({ code: 42, message: 7 })),
    });
    await expect(
      numeric.pull({ tenantId: 't', projectId: 'p', since: null }),
    ).rejects.toMatchObject({
      status: 500,
      code: null,
      message: 'Sync pull failed with HTTP 500',
    });
  });

  it('falls back to a status message for invalid JSON, array and scalar error bodies', async () => {
    for (const body of ['not json', '[1,2]', '"oops"', 'null', '{"error":"x"}']) {
      const transport = new HttpSyncTransport({
        baseUrl: 'https://api.test',
        getToken: () => 'tok',
        fetchImpl: errorResponse(502, body),
      });
      await expect(
        transport.push({ tenantId: 't', projectId: 'p', operations: [] }),
      ).rejects.toMatchObject({
        status: 502,
        code: null,
        message: 'Sync push failed with HTTP 502',
      });
    }
  });

  it('reads nested error codes only when they are strings', async () => {
    const transport = new HttpSyncTransport({
      baseUrl: 'https://api.test',
      getToken: () => 'tok',
      fetchImpl: errorResponse(401, JSON.stringify({ error: { code: 123 } })),
    });
    await expect(
      transport.pull({ tenantId: 't', projectId: 'p', since: null }),
    ).rejects.toMatchObject({
      status: 401,
      code: null,
      message: 'Sync pull failed with HTTP 401',
    });
  });

  it('propagates invalid JSON on successful responses', async () => {
    const transport = new HttpSyncTransport({
      baseUrl: 'https://api.test',
      getToken: () => 'tok',
      fetchImpl: async () => ({ ok: true, status: 200, text: async () => 'not json' }),
    });
    await expect(
      transport.pull({ tenantId: 't', projectId: 'p', since: null }),
    ).rejects.toBeInstanceOf(SyntaxError);
  });

  it('uses the global fetch by default and fails cleanly when it is unavailable', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(url);
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ changes: [], serverTime: 't', hasMore: false }),
      };
    });
    const withGlobal = new HttpSyncTransport({
      baseUrl: 'https://api.test///',
      getToken: () => 'tok',
    });
    await withGlobal.pull({ tenantId: 't', projectId: 'p', since: null });
    expect(calls[0]).toBe('https://api.test/api/v1/tenants/t/projects/p/sync/pull');

    vi.stubGlobal('fetch', undefined);
    const withoutFetch = new HttpSyncTransport({
      baseUrl: 'https://api.test',
      getToken: () => 'tok',
    });
    await expect(
      withoutFetch.pull({ tenantId: 't', projectId: 'p', since: null }),
    ).rejects.toMatchObject({ status: 0, message: 'fetch is not available in this runtime' });
  });

  it('SyncHttpError defaults its code to null', () => {
    const error = new SyncHttpError('boom', 500);
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBeNull();
    expect(new SyncHttpError('boom', 500, 'E1').code).toBe('E1');
    void okResponse;
  });
});
