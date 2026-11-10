import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { Database } from '@p01/db';
import { env } from '../config/env.js';

@Injectable()
export class DatabaseService extends Database implements OnApplicationShutdown {
  private readonly logger = new Logger(DatabaseService.name);

  constructor() {
    super({
      appDatabaseUrl: env.databaseUrl,
      authDatabaseUrl: env.authDatabaseUrl,
      onPoolError: (error) => {
        this.logger.error('PostgreSQL pool error', error.stack);
      },
    });
  }

  onApplicationShutdown(): void {
    void this.close().catch((error: unknown) => {
      this.logger.error(
        'Failed to close PostgreSQL pools',
        error instanceof Error ? error.stack : String(error),
      );
    });
  }
}
