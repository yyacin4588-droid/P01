import { Global, Module } from '@nestjs/common';
import { StorageController } from './storage.controller.js';
import { StorageService } from './storage.service.js';
import { VirusScannerService } from './virus-scanner.service.js';

@Global()
@Module({
  controllers: [StorageController],
  providers: [StorageService, VirusScannerService],
  exports: [StorageService, VirusScannerService],
})
export class StorageModule {}
