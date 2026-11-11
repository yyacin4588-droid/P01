import { Controller, Get, Inject, Param, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { getGeneralDashboard } from '@p01/db';
import { tenantIdParamSchema, type TenantIdParam } from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

@ApiTags('dashboards')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/dashboard')
@UseGuards(SessionGuard, TenantAccessGuard)
export class GeneralDashboardController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get('general')
  @RequirePermission('project:read')
  @ApiOperation({ summary: 'G01 general management dashboard indicators' })
  async general(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantIdParamSchema)) params: TenantIdParam,
  ) {
    return {
      dashboard: await getGeneralDashboard(this.db, params.tenantId, user.id),
    };
  }
}
