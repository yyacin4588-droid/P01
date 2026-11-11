import { Body, Controller, Get, Inject, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { listRetentions, releaseRetention } from '@p01/db';
import {
  listRetentionsQuerySchema,
  releaseRetentionSchema,
  retentionIdParamSchema,
  type ListRetentionsQuery,
  type ReleaseRetentionInput,
  type RetentionIdParam,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = retentionIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('retentions')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/retentions')
@UseGuards(SessionGuard, TenantAccessGuard)
export class RetentionsController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('finance:read')
  @ApiOperation({ summary: 'List retentions held on progress statements' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<RetentionIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listRetentionsQuerySchema)) query: ListRetentionsQuery,
  ) {
    return listRetentions(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post(':retentionId/release')
  @RequirePermission('finance:manage')
  @ApiOperation({ summary: 'Release a held retention' })
  async release(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(retentionIdParamSchema)) params: RetentionIdParam,
    @Body(new ZodValidationPipe(releaseRetentionSchema)) body: ReleaseRetentionInput,
  ) {
    return {
      retention: await releaseRetention(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.retentionId,
        body.note,
      ),
    };
  }
}
