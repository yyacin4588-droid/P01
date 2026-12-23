import { Global, Module } from '@nestjs/common';
import { Database } from '@p01/db';
import { AuthService } from '../auth/auth.service.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { MailerService } from '../mail/mailer.service.js';
import { DatabaseService } from './database.service.js';

@Global()
@Module({
  providers: [
    DatabaseService,
    { provide: Database, useExisting: DatabaseService },
    MailerService,
    AuthService,
    SessionGuard,
    TenantAccessGuard,
  ],
  exports: [DatabaseService, Database, MailerService, AuthService, SessionGuard, TenantAccessGuard],
})
export class CoreModule {}
