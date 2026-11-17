import { Body, Controller, Get, Inject, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { pullProjectChanges, pushProjectChanges } from '@p01/db';
import {
  syncPullQuerySchema,
  syncPushRequestSchema,
  type SyncPullQuery,
  type SyncPushRequest,
} from '@p01/schemas';
import { SYNC_PULL_PERMISSIONS, SYNC_PUSH_PERMISSIONS } from '@p01/shared';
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
import { RATE_LIMITS } from '../common/rate-limits.js';
import { DatabaseService } from '../core/database.service.js';

const syncParamsSchema = z.object({
  tenantId: z.uuid(),
  projectId: z.uuid(),
});

type SyncParams = z.infer<typeof syncParamsSchema>;

@ApiTags('sync')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/sync')
@UseGuards(SessionGuard, TenantAccessGuard)
export class SyncController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get('pull')
  @RequirePermission(SYNC_PULL_PERMISSIONS)
  @Throttle({ default: RATE_LIMITS.sync })
  @ApiOperation({ summary: 'Pull project changes for the offline mobile database' })
  async pull(
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: { readonly permissions: readonly string[] },
    @Param(new ZodValidationPipe(syncParamsSchema)) params: SyncParams,
    @Query(new ZodValidationPipe(syncPullQuerySchema)) query: SyncPullQuery,
  ) {
    const since = query.since ? new Date(query.since) : new Date(0);
    return pullProjectChanges(
      this.db,
      params.tenantId,
      user.id,
      params.projectId,
      since,
      tenant.permissions,
    );
  }

  @Post('push')
  @RequirePermission(SYNC_PUSH_PERMISSIONS)
  @Throttle({ default: RATE_LIMITS.sync })
  @ApiOperation({ summary: 'Push an offline batch with idempotency and conflict reporting' })
  async push(
    @CurrentUser() user: AuthUser,
    @CurrentTenant() tenant: { readonly permissions: readonly string[] },
    @Param(new ZodValidationPipe(syncParamsSchema)) params: SyncParams,
    @Body(new ZodValidationPipe(syncPushRequestSchema)) body: SyncPushRequest,
  ) {
    return pushProjectChanges(
      this.db,
      {
        tenantId: params.tenantId,
        userId: user.id,
        projectId: params.projectId,
        permissions: tenant.permissions,
      },
      body.operations,
    );
  }
}
