import { Controller, Get, Inject, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { listAuditEntries } from '@p01/db';
import {
  paginationSchema,
  tenantIdParamSchema,
  type Pagination,
  type TenantIdParam,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

@ApiTags('audit')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/audit')
@UseGuards(SessionGuard, TenantAccessGuard)
export class AuditController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('audit:read')
  @ApiOperation({ summary: 'List tenant audit trail entries, newest first' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantIdParamSchema)) params: TenantIdParam,
    @Query(new ZodValidationPipe(paginationSchema)) query: Pagination,
  ) {
    return listAuditEntries(this.db, params.tenantId, user.id, query);
  }
}
