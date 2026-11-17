import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import {
  ThrottlerGuard,
  ThrottlerModule,
  ThrottlerStorageService,
  type ThrottlerModuleOptions,
  type ThrottlerStorage,
} from '@nestjs/throttler';
import { ApiModule } from './api.module.js';
import { RedisThrottlerStorage } from './common/redis-throttler.storage.js';
import { env } from './config/env.js';
import { CoreModule } from './core/core.module.js';
import { StorageModule } from './storage/storage.module.js';

function createRateLimitStorage(): ThrottlerStorage {
  if (env.redisUrl) {
    return new RedisThrottlerStorage(env.redisUrl);
  }
  return new ThrottlerStorageService();
}

@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      useFactory: (): ThrottlerModuleOptions => ({
        throttlers: [
          {
            name: 'default',
            ttl: env.rateLimit.ttlMs,
            limit: env.rateLimit.max,
            blockDuration: env.rateLimit.blockMs,
          },
        ],
        storage: createRateLimitStorage(),
        skipIf: () => !env.rateLimit.enabled,
        errorMessage: 'Too many requests. Retry later.',
        setHeaders: true,
      }),
    }),
    CoreModule,
    StorageModule,
    ApiModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
