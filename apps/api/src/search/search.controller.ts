import { Controller, Get, Inject, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { globalSearch } from '@p01/db';
import { globalSearchQuerySchema, uuidSchema, type GlobalSearchQuery } from '@p01/schemas';
import { z } from 'zod';
import {
  CurrentTenant,
  CurrentUser,
  RequirePermission,
  type AuthUser,
} from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

@ApiTags('search')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/search')
@UseGuards(SessionGuard, TenantAccessGuard)
export class SearchController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission([
    'project:read',
    'document:read',
    'snag:read',
    'task:read',
    'meeting:read',
    'member:read',
  ])
  @ApiOperation({ summary: 'Search permitted tenant and project resources' })
  @ApiParam({ name: 'tenantId', format: 'uuid' })
  @ApiQuery({ name: 'q', required: true, schema: { type: 'string', minLength: 2, maxLength: 100 } })
  @ApiQuery({ name: 'projectId', required: false, schema: { type: 'string', format: 'uuid' } })
  async search(
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: { readonly permissions: readonly string[] },
    @Param(new ZodValidationPipe(z.object({ tenantId: uuidSchema })))
    params: { readonly tenantId: string },
    @Query(new ZodValidationPipe(globalSearchQuerySchema)) query: GlobalSearchQuery,
  ) {
    return globalSearch(this.db, params.tenantId, user.id, tenant.permissions, query);
  }
}
