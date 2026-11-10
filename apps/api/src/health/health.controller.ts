import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { DatabaseService } from '../core/database.service.js';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @ApiOperation({ summary: 'Liveness and database readiness probe' })
  async check(): Promise<{ status: 'ok'; database: 'up' }> {
    const databaseUp = await this.db.healthCheck();
    if (!databaseUp) {
      throw new ServiceUnavailableException({
        code: 'DATABASE_UNAVAILABLE',
        message: 'Database is not reachable',
      });
    }
    return { status: 'ok', database: 'up' };
  }
}
