import type {
  SyncPushResponse,
  SyncPushResult,
} from '@p01/shared';
import { describe, expect, it } from 'vitest';
import {
  HttpSyncTransport,
  MemoryOfflineStore,
  OfflineSyncClient,
  type FetchLike,
  type PullInput,
  type PullResult,
  type PushInput,
  type PushResult,
  type SyncTransport,
} from '../src';

class FakeTransport implements SyncTransport {
  readonly pullCalls: PullInput[] = [];
  readonly pushCalls: PushInput[] = [];
  readonly pullResponses: PullResult[] = [];
  readonly pushResponses: PushResult[] = [];
  pushError: Error | null = null;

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
    if (this.pushError) {
      throw this.pushError;
    }
    return (
      this.pushResponses.shift() ?? {
        results: input.operations.map(
          (operation): SyncPushResult => ({
            clientOperationId: operation.clientOperationId,
            entity: operation.entity,
            entityId: operation.entityId,
            status: 'applied',
            record: { id: operation.entityId, ...operation.values },
          }),
        ),
        serverTime: '2026-11-13T09:00:00.000Z',
      }
    );
  }
}

function createHarness(): {
  store: MemoryOfflineStore;
  transport: FakeTransport;
  client: OfflineSyncClient;
  advance: (ms: number) => void;
} {
  const store = new MemoryOfflineStore();
  const transport = new FakeTransport();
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

describe('offline outbox', () => {
  it('creates an optimistic record and queues one operation', async () => {
    const { client, transport, store } = createHarness();

    const record = await client.create(
      'snag',
      { title: 'Offline snag', priority: 'high' },
      { id: 'snag-1', clientOperationId: 'op-1' },
    );

    expect(record.syncState).toBe('pending');
    expect(record.serverUpdatedAt).toBeNull();
    expect(record.data.title).toBe('Offline snag');
    expect(await client.pendingCount()).toBe(1);
    expect(await store.getOutbox('op-1')).toMatchObject({
      action: 'create',
      entity: 'snag',
      entityId: 'snag-1',
      baseUpdatedAt: null,
    });

    transport.pushResponses.push({
      results: [
        {
          clientOperationId: 'op-1',
          entity: 'snag',
          entityId: 'snag-1',
          status: 'applied',
          record: {
            id: 'snag-1',
            reference: 'SNAG-20261113-ABC123',
            title: 'Offline snag',
            updatedAt: '2026-11-13T08:05:00.000Z',
          },
        },
      ],
      serverTime: '2026-11-13T08:05:00.000Z',
    });

    const summary = await client.push();
    expect(summary.applied).toBe(1);
    expect(transport.pushCalls[0]?.operations[0]).toMatchObject({
      clientOperationId: 'op-1',
      entity: 'snag',
      action: 'create',
      entityId: 'snag-1',
      baseUpdatedAt: null,
    });

    const synced = await client.getRecord('snag', 'snag-1');
    expect(synced?.syncState).toBe('synced');
    expect(synced?.serverUpdatedAt).toBe('2026-11-13T08:05:00.000Z');
    expect(synced?.data.reference).toBe('SNAG-20261113-ABC123');
    expect(await client.pendingCount()).toBe(0);
  });

  it('merges a second offline edit into the pending create', async () => {
    const { client, transport } = createHarness();

    await client.create('snag', { title: 'First' }, { id: 'snag-1' });
    await client.update('snag', 'snag-1', { title: 'Second', description: 'Field note' });

    expect(await client.pendingCount()).toBe(1);
    await client.push();

    const operations = transport.pushCalls[0]?.operations ?? [];
    expect(operations).toHaveLength(1);
    expect(operations[0]?.action).toBe('create');
    expect(operations[0]?.values).toMatchObject({
      title: 'Second',
      description: 'Field note',
    });
  });

  it('sends an update with the last server version as base', async () => {
    const { client, transport, store } = createHarness();

    await client.create('snag', { title: 'Created' }, { id: 'snag-1' });
    const createOperation = (await store.listOutbox())[0];
    transport.pushResponses.push({
      results: [
        {
          clientOperationId: createOperation?.clientOperationId ?? '',
          entity: 'snag',
          entityId: 'snag-1',
          status: 'applied',
          record: {
            id: 'snag-1',
            title: 'Created',
            updatedAt: '2026-11-13T08:10:00.000Z',
          },
        },
      ],
      serverTime: '2026-11-13T08:10:00.000Z',
    });
    await client.push();

    await client.update('snag', 'snag-1', { title: 'Edited offline' });
    await client.push();

    const update = transport.pushCalls[1]?.operations[0];
    expect(update).toMatchObject({
      action: 'update',
      entityId: 'snag-1',
      baseUpdatedAt: '2026-11-13T08:10:00.000Z',
      values: { title: 'Edited offline' },
    });
  });
});

describe('retry and conflict handling', () => {
  it('backs off after a transport failure and retries when due', async () => {
    const { client, transport, store, advance } = createHarness();
    await client.create('snag', { title: 'Retry me' }, { id: 'snag-1' });
    transport.pushError = new Error('network down');

    await expect(client.push()).rejects.toThrow('network down');
    const failed = await store.listOutbox({ status: 'pending' });
    expect(failed[0]?.attempts).toBe(1);
    expect(failed[0]?.nextAttemptAt).toBe('2026-11-13T08:00:05.000Z');
    expect(failed[0]?.lastError).toBe('network down');

    await client.push();
    expect(transport.pushCalls).toHaveLength(1);

    advance(5_000);
    transport.pushError = null;
    await client.push();
    expect(transport.pushCalls).toHaveLength(2);
    expect(await client.pendingCount()).toBe(0);
  });

  it('records a field conflict and keeps the server value', async () => {
    const { client, transport, store } = createHarness();
    await client.create('snag', { title: 'Offline title' }, { id: 'snag-1' });
    const operation = (await store.listOutbox())[0];
    transport.pushResponses.push({
      results: [
        {
          clientOperationId: operation?.clientOperationId ?? '',
          entity: 'snag',
          entityId: 'snag-1',
          status: 'conflict',
          record: {
            id: 'snag-1',
            title: 'Server title',
            updatedAt: '2026-11-13T08:20:00.000Z',
          },
          conflicts: [
            {
              field: 'title',
              clientValue: 'Offline title',
              serverValue: 'Server title',
              resolved: 'server',
            },
          ],
        },
      ],
      serverTime: '2026-11-13T08:20:00.000Z',
    });

    const summary = await client.push();
    expect(summary.conflicts).toBe(1);
    expect(await client.pendingCount()).toBe(0);

    const record = await client.getRecord('snag', 'snag-1');
    expect(record?.data.title).toBe('Server title');
    expect(record?.syncState).toBe('synced');

    const conflicts = await client.listConflicts();
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({
      entity: 'snag',
      entityId: 'snag-1',
      field: 'title',
      clientValue: 'Offline title',
      serverValue: 'Server title',
      resolved: 'server',
    });

    await client.clearConflicts();
    expect(await store.listConflicts()).toHaveLength(0);
  });

  it('keeps a rejected operation for correction and retries on demand', async () => {
    const { client, transport, store } = createHarness();
    await client.create('snag', { title: 'Needs proof' }, { id: 'snag-1' });
    const operation = (await store.listOutbox())[0];
    transport.pushResponses.push({
      results: [
        {
          clientOperationId: operation?.clientOperationId ?? '',
          entity: 'snag',
          entityId: 'snag-1',
          status: 'rejected',
          code: 'SNAG_PROOF_REQUIRED',
          message: 'A clean proof photograph is required',
        },
      ],
      serverTime: '2026-11-13T08:30:00.000Z',
    });

    await client.push();
    expect(await client.pendingCount()).toBe(0);
    expect(await client.rejectedCount()).toBe(1);
    const record = await client.getRecord('snag', 'snag-1');
    expect(record?.syncState).toBe('rejected');

    await client.push();
    expect(transport.pushCalls).toHaveLength(1);

    const rejected = await client.getRecord('snag', 'snag-1');
    expect(rejected).not.toBeNull();
    const rejectedOperation = (await store.listOutbox({ status: 'rejected' }))[0];
    await client.retryRejected(rejectedOperation?.clientOperationId ?? '');
    expect(await client.pendingCount()).toBe(1);
  });

  it('discards an offline create and removes the local record', async () => {
    const { client, store } = createHarness();
    await client.create('snag', { title: 'Discard me' }, { id: 'snag-1' });
    const operation = (await store.listOutbox())[0];
    await client.discardOperation(operation?.clientOperationId ?? '');
    expect(await client.getRecord('snag', 'snag-1')).toBeNull();
    expect(await client.pendingCount()).toBe(0);
  });
});

describe('pull', () => {
  it('applies changes and advances the cursor', async () => {
    const { client, transport, store } = createHarness();
    transport.pullResponses.push({
      changes: [
        {
          entity: 'snag',
          id: 'snag-server',
          data: { title: 'Server snag', reference: 'SNG-1' },
          updatedAt: '2026-11-13T08:40:00.000Z',
          deletedAt: null,
        },
      ],
      serverTime: '2026-11-13T08:41:00.000Z',
      hasMore: false,
    });

    const summary = await client.pull();
    expect(summary.received).toBe(1);
    expect(transport.pullCalls[0]?.since).toBeNull();

    const record = await client.getRecord('snag', 'snag-server');
    expect(record).toMatchObject({
      syncState: 'synced',
      serverUpdatedAt: '2026-11-13T08:40:00.000Z',
      deletedAt: null,
    });
    expect(record?.data.title).toBe('Server snag');
    expect(await store.getCursor()).toBe('2026-11-13T08:41:00.000Z');

    await client.pull();
    expect(transport.pullCalls[1]?.since).toBe('2026-11-13T08:41:00.000Z');
  });

  it('keeps a pending offline edit on top of the server copy', async () => {
    const { client, transport } = createHarness();
    await client.create('snag', { title: 'Offline title' }, { id: 'snag-1' });
    transport.pullResponses.push({
      changes: [
        {
          entity: 'snag',
          id: 'snag-1',
          data: { title: 'Server title', reference: 'SNG-1' },
          updatedAt: '2026-11-13T08:45:00.000Z',
          deletedAt: null,
        },
      ],
      serverTime: '2026-11-13T08:45:30.000Z',
      hasMore: false,
    });

    await client.pull();
    const record = await client.getRecord('snag', 'snag-1');
    expect(record?.data.title).toBe('Offline title');
    expect(record?.syncState).toBe('pending');
    expect(record?.serverUpdatedAt).toBe('2026-11-13T08:45:00.000Z');
  });

  it('still pulls when the push fails', async () => {
    const { client, transport } = createHarness();
    await client.create('snag', { title: 'Offline' }, { id: 'snag-1' });
    transport.pushError = new Error('offline');
    transport.pullResponses.push({
      changes: [
        {
          entity: 'task',
          id: 'task-1',
          data: { title: 'Server task', status: 'todo' },
          updatedAt: '2026-11-13T08:50:00.000Z',
          deletedAt: null,
        },
      ],
      serverTime: '2026-11-13T08:50:30.000Z',
      hasMore: false,
    });

    await expect(client.sync()).rejects.toThrow('offline');
    expect((await client.getRecord('task', 'task-1'))?.data.title).toBe('Server task');
  });
});

describe('HTTP transport', () => {
  it('sends the bearer token and maps API errors', async () => {
    const calls: { url: string; init: Parameters<FetchLike>[1] }[] = [];
    const fetchImpl: FetchLike = async (url, init) => {
      calls.push({ url, init });
      return {
        ok: false,
        status: 403,
        text: async () => JSON.stringify({ error: { code: 'FORBIDDEN', message: 'Denied' } }),
      };
    };
    const transport = new HttpSyncTransport({
      baseUrl: 'https://api.p01.test/',
      getToken: () => 'token-1',
      fetchImpl,
    });

    await expect(
      transport.pull({ tenantId: 't1', projectId: 'p1', since: null }),
    ).rejects.toMatchObject({
      name: 'SyncHttpError',
      status: 403,
      code: 'FORBIDDEN',
      message: 'Denied',
    });

    expect(calls[0]?.url).toBe(
      'https://api.p01.test/api/v1/tenants/t1/projects/p1/sync/pull',
    );
    expect(calls[0]?.init.headers.Authorization).toBe('Bearer token-1');
  });

  it('posts the operation batch as JSON', async () => {
    let body: unknown = null;
    let contentType: string | undefined;
    const fetchImpl: FetchLike = async (_url, init) => {
      body = JSON.parse(init.body ?? '{}');
      contentType = init.headers['Content-Type'];
      return {
        ok: true,
        status: 201,
        text: async () =>
          JSON.stringify({
            results: [],
            serverTime: '2026-11-13T09:00:00.000Z',
          } satisfies SyncPushResponse),
      };
    };
    const transport = new HttpSyncTransport({
      baseUrl: 'https://api.p01.test',
      getToken: async () => 'token-2',
      fetchImpl,
    });

    await transport.push({
      tenantId: 't1',
      projectId: 'p1',
      operations: [
        {
          clientOperationId: 'op-1',
          entity: 'snag',
          action: 'create',
          entityId: 'snag-1',
          baseUpdatedAt: null,
          clientUpdatedAt: '2026-11-13T08:00:00.000Z',
          values: { title: 'Offline' },
        },
      ],
    });

    expect(contentType).toBe('application/json');
    expect(body).toEqual({
      operations: [
        {
          clientOperationId: 'op-1',
          entity: 'snag',
          action: 'create',
          entityId: 'snag-1',
          baseUpdatedAt: null,
          clientUpdatedAt: '2026-11-13T08:00:00.000Z',
          values: { title: 'Offline' },
        },
      ],
    });
  });
});
