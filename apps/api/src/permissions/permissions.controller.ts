import { Controller, Get, Inject, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { listPermissions } from '@p01/db';
import { AllowUnverifiedEmail, CurrentUser, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { DatabaseService } from '../core/database.service.js';

@ApiTags('permissions')
@ApiBearerAuth()
@Controller('api/v1/permissions')
@UseGuards(SessionGuard)
@AllowUnverifiedEmail()
export class PermissionsController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @ApiOperation({ summary: 'List the global permission catalog' })
  async list(@CurrentUser() user: AuthUser) {
    return { items: await listPermissions(this.db, user.id) };
  }
}
