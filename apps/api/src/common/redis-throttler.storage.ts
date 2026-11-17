import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { ThrottlerStorageService, type ThrottlerStorage } from '@nestjs/throttler';
import { Redis } from 'ioredis';

type ThrottlerRecord = Awaited<ReturnType<ThrottlerStorage['increment']>>;

/**
 * Minimal surface of the Redis client used by the throttler. Keeping it narrow
 * makes the storage testable without a live Redis server.
 */
export interface RedisThrottlerClient {
  eval(script: string, numKeys: number, ...args: Array<string | number>): Promise<unknown>;
  on(event: 'error', listener: (error: unknown) => void): unknown;
  disconnect(): void;
}

/**
 * Redis-backed throttler storage with an in-process fallback.
 *
 * The fallback keeps the API available during a Redis outage while preserving
 * per-instance limits; production should still treat Redis as required so all
 * replicas share the same counters.
 */
const INCREMENT_SCRIPT = `
local hitsKey = KEYS[1]
local blockKey = KEYS[2]
local ttl = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
local blockDuration = tonumber(ARGV[3])

if redis.call('EXISTS', blockKey) == 1 then
  local hits = tonumber(redis.call('GET', hitsKey) or '0')
  local timeToExpire = redis.call('PTTL', hitsKey)
  local timeToBlockExpire = redis.call('PTTL', blockKey)
  return {hits, timeToExpire, 1, timeToBlockExpire}
end

local hits = redis.call('INCR', hitsKey)
if hits == 1 then
  redis.call('PEXPIRE', hitsKey, ttl)
end
local timeToExpire = redis.call('PTTL', hitsKey)
local isBlocked = 0
local timeToBlockExpire = 0
if blockDuration > 0 and hits > limit then
  redis.call('SET', blockKey, '1', 'PX', blockDuration)
  redis.call('PEXPIRE', hitsKey, blockDuration)
  isBlocked = 1
  timeToBlockExpire = blockDuration
end
return {hits, timeToExpire, isBlocked, timeToBlockExpire}
`;

const ERROR_LOG_INTERVAL_MS = 60_000;

@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage, OnApplicationShutdown {
  private readonly logger = new Logger(RedisThrottlerStorage.name);
  private readonly client: RedisThrottlerClient;
  private readonly fallback = new ThrottlerStorageService();
  private lastErrorLogAt = 0;
  private closed = false;

  constructor(url: string, client?: RedisThrottlerClient) {
    this.client =
      client ??
      (new Redis(url, {
        lazyConnect: false,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        retryStrategy: (attempt) => Math.min(attempt * 200, 2_000),
      }) as RedisThrottlerClient);
    this.client.on('error', (error: unknown) => {
      this.logFailure(error);
    });
  }

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerRecord> {
    try {
      const result = await this.client.eval(
        INCREMENT_SCRIPT,
        2,
        `p01:throttle:hits:${key}`,
        `p01:throttle:block:${key}`,
        ttl,
        limit,
        blockDuration,
      );
      if (!Array.isArray(result) || result.length < 4) {
        throw new Error('Unexpected Redis throttler response');
      }
      const [totalHits = 0, timeToExpireMs = 0, isBlocked = 0, timeToBlockExpireMs = 0] =
        result.map(Number);
      return {
        totalHits,
        timeToExpire: Math.max(0, Math.ceil(timeToExpireMs / 1_000)),
        isBlocked: isBlocked === 1,
        timeToBlockExpire: Math.max(0, Math.ceil(timeToBlockExpireMs / 1_000)),
      };
    } catch (error) {
      this.logFailure(error);
      return this.fallback.increment(key, ttl, limit, blockDuration, throttlerName);
    }
  }

  onApplicationShutdown(): void {
    if (this.closed) {
      return;
    }
    this.closed = true;
    this.fallback.onApplicationShutdown();
    this.client.disconnect();
  }

  private logFailure(error: unknown): void {
    const now = Date.now();
    if (now - this.lastErrorLogAt < ERROR_LOG_INTERVAL_MS) {
      return;
    }
    this.lastErrorLogAt = now;
    this.logger.warn(
      `Redis rate-limit storage unavailable, using the in-process fallback: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}
