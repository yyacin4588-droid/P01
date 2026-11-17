import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  RedisThrottlerStorage,
  type RedisThrottlerClient,
} from '../src/common/redis-throttler.storage.js';

class FakeRedis implements RedisThrottlerClient {
  constructor(private readonly respond: () => Promise<unknown>) {}

  eval(): Promise<unknown> {
    return this.respond();
  }

  on(): this {
    return this;
  }

  disconnect(): void {
    // No socket to close in the fake.
  }
}

describe('RedisThrottlerStorage', () => {
  it('converts Redis millisecond TTLs to seconds', async () => {
    const storage = new RedisThrottlerStorage(
      'redis://127.0.0.1:6379',
      new FakeRedis(async () => [3, 45_000, 0, 0]),
    );
    try {
      await expect(storage.increment('key', 60, 10, 60, 'default')).resolves.toEqual({
        totalHits: 3,
        timeToExpire: 45,
        isBlocked: false,
        timeToBlockExpire: 0,
      });
    } finally {
      storage.onApplicationShutdown();
    }
  });

  it('maps a blocked Redis response', async () => {
    const storage = new RedisThrottlerStorage(
      'redis://127.0.0.1:6379',
      new FakeRedis(async () => [6, 1_000, 1, 30_000]),
    );
    try {
      await expect(storage.increment('key', 60, 5, 60, 'default')).resolves.toEqual({
        totalHits: 6,
        timeToExpire: 1,
        isBlocked: true,
        timeToBlockExpire: 30,
      });
    } finally {
      storage.onApplicationShutdown();
    }
  });

  it('falls back to in-process counting when Redis is unavailable', async () => {
    const storage = new RedisThrottlerStorage(
      'redis://127.0.0.1:6379',
      new FakeRedis(async () => {
        throw new Error('Redis is offline');
      }),
    );
    try {
      const first = await storage.increment('key', 60, 2, 60, 'default');
      expect(first.totalHits).toBe(1);
      expect(first.isBlocked).toBe(false);

      const second = await storage.increment('key', 60, 2, 60, 'default');
      expect(second.totalHits).toBe(2);
      expect(second.isBlocked).toBe(false);

      const third = await storage.increment('key', 60, 2, 60, 'default');
      expect(third.totalHits).toBe(3);
      expect(third.isBlocked).toBe(true);
      expect(third.timeToBlockExpire).toBeGreaterThan(0);
    } finally {
      storage.onApplicationShutdown();
    }
  });
});

process.env.RATE_LIMIT_ENABLED = 'always';
process.env.RATE_LIMIT_MAX = '2';
process.env.RATE_LIMIT_TTL_MS = '60000';
process.env.RATE_LIMIT_BLOCK_MS = '60000';

const { createApp } = await import('../src/bootstrap.js');

describe('global rate limiting', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp({ enableSwagger: false });
    await app.listen(4121, '127.0.0.1');
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns a RATE_LIMITED envelope after the configured limit', async () => {
    const url = 'http://127.0.0.1:4121/health';

    const first = await fetch(url);
    expect(first.status).toBe(200);
    expect(first.headers.get('x-ratelimit-limit')).toBe('2');
    expect(first.headers.get('x-ratelimit-remaining')).toBe('1');

    const second = await fetch(url);
    expect(second.status).toBe(200);
    expect(second.headers.get('x-ratelimit-remaining')).toBe('0');

    const third = await fetch(url);
    expect(third.status).toBe(429);
    expect(third.headers.get('retry-after')).toBe('60');
    const body = (await third.json()) as {
      readonly error: { readonly code: string; readonly message: string };
    };
    expect(body.error.code).toBe('RATE_LIMITED');
    expect(body.error.message).toContain('Too many requests');
  });
});
