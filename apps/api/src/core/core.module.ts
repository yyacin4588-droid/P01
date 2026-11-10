import { Global, Module } from '@nestjs/common';
import { Database } from '@p01/db';
import { AuthService } from '../auth/auth.service.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { DatabaseService } from './database.service.js';

@Global()
@Module({
  providers: [
    DatabaseService,
    { provide: Database, useExisting: DatabaseService },
    AuthService,
    SessionGuard,
    TenantAccessGuard,
  ],
  exports: [DatabaseService, Database, AuthService, SessionGuard, TenantAccessGuard],
})
export class CoreModule {}
