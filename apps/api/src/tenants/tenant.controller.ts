import { Body, Controller, Get, Inject, Param, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { getTenant, updateTenant } from '@p01/db';
import {
  tenantIdParamSchema,
  updateTenantSchema,
  type TenantIdParam,
  type UpdateTenantInput as UpdateTenantPayload,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

@ApiTags('tenants')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId')
@UseGuards(SessionGuard, TenantAccessGuard)
export class TenantController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('tenant:read')
  @ApiOperation({ summary: 'Get a tenant profile' })
  async get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantIdParamSchema)) params: TenantIdParam,
  ) {
    return { tenant: await getTenant(this.db, params.tenantId, user.id) };
  }

  @Patch()
  @RequirePermission('tenant:update')
  @ApiOperation({ summary: 'Update a tenant profile and settings' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantIdParamSchema)) params: TenantIdParam,
    @Body(new ZodValidationPipe(updateTenantSchema)) body: UpdateTenantPayload,
  ) {
    return {
      tenant: await updateTenant(this.db, params.tenantId, user.id, body),
    };
  }
}
