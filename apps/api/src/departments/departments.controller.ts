import { Controller, Get, Inject, Param, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { listDepartments } from '@p01/db';
import { tenantIdParamSchema, type TenantIdParam } from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

@ApiTags('departments')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/departments')
@UseGuards(SessionGuard, TenantAccessGuard)
export class DepartmentsController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('department:read')
  @ApiOperation({ summary: 'List the twenty organisational departments of a tenant' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantIdParamSchema)) params: TenantIdParam,
  ) {
    return { items: await listDepartments(this.db, params.tenantId, user.id) };
  }
}
