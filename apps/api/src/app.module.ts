import { Module } from '@nestjs/common';
import { ApiModule } from './api.module.js';
import { CoreModule } from './core/core.module.js';
import { StorageModule } from './storage/storage.module.js';

@Module({
  imports: [CoreModule, StorageModule, ApiModule],
})
export class AppModule {}
