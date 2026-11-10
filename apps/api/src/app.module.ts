import { Module } from '@nestjs/common';
import { ApiModule } from './api.module.js';
import { CoreModule } from './core/core.module.js';

@Module({
  imports: [CoreModule, ApiModule],
})
export class AppModule {}
