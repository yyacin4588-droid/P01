import { Controller, Get, Inject, Param, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { getBuildingPassport } from '@p01/db';
import { acceptanceIdParamSchema, type AcceptanceIdParam } from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

@ApiTags('building-passport')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/passport')
@UseGuards(SessionGuard, TenantAccessGuard)
export class BuildingPassportController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('reception:read')
  @ApiOperation({ summary: 'Get the building passport for a project' })
  async get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(acceptanceIdParamSchema.pick({ tenantId: true, projectId: true })))
    params: Pick<AcceptanceIdParam, 'tenantId' | 'projectId'>,
  ) {
    return {
      passport: await getBuildingPassport(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
      ),
    };
  }
}
