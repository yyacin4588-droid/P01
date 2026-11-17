import { afterEach, describe, expect, it, vi } from 'vitest';
import { S3StorageDriver } from '../src/storage/s3-storage.driver.js';

interface FetchCall {
  readonly url: string;
  readonly method: string | undefined;
  readonly headers: Record<string, string>;
}

function createDriver(): S3StorageDriver {
  return new S3StorageDriver({
    endpoint: 'https://storage.example.test',
    region: 'eu-west-1',
    bucket: 'p01-documents',
    accessKeyId: 'test-access-key',
    secretAccessKey: 'test-secret-key',
    forcePathStyle: true,
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('S3StorageDriver.moveObject', () => {
  it('signs the copy source header and deletes the quarantine object', async () => {
    const calls: FetchCall[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL, init?: RequestInit) => {
        calls.push({
          url: String(input),
          method: init?.method,
          headers: (init?.headers ?? {}) as Record<string, string>,
        });
        return new Response('', { status: 200 });
      }),
    );

    await createDriver().moveObject(
      'tenant/t1/quarantine/p1/files/f1/plan.pdf',
      'tenant/t1/project/p1/files/f1/plan.pdf',
    );

    expect(calls).toHaveLength(2);
    const copy = calls[0]!;
    expect(copy.method).toBe('PUT');
    expect(copy.url).toBe(
      'https://storage.example.test/p01-documents/tenant/t1/project/p1/files/f1/plan.pdf',
    );
    expect(copy.headers['x-amz-copy-source']).toBe(
      '/p01-documents/tenant/t1/quarantine/p1/files/f1/plan.pdf',
    );
    expect(copy.headers.Authorization).toContain(
      'SignedHeaders=host;x-amz-content-sha256;x-amz-copy-source;x-amz-date',
    );

    const remove = calls[1]!;
    expect(remove.method).toBe('DELETE');
    expect(remove.url).toBe(
      'https://storage.example.test/p01-documents/tenant/t1/quarantine/p1/files/f1/plan.pdf',
    );
  });

  it('treats an already promoted destination as success', async () => {
    const calls: FetchCall[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL, init?: RequestInit) => {
        calls.push({
          url: String(input),
          method: init?.method,
          headers: (init?.headers ?? {}) as Record<string, string>,
        });
        if (init?.method === 'PUT') {
          return new Response('', { status: 404 });
        }
        return new Response('', { status: 200, headers: { 'content-length': '12' } });
      }),
    );

    await createDriver().moveObject(
      'tenant/t1/quarantine/p1/files/f1/plan.pdf',
      'tenant/t1/project/p1/files/f1/plan.pdf',
    );

    expect(calls.map((call) => call.method)).toEqual(['PUT', 'HEAD']);
  });
});
