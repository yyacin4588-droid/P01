import {
  Controller,
  Get,
  Inject,
  Param,
  Sse,
  UseGuards,
  type MessageEvent,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  assertDashboardProjectAccess,
  getArchitectureDashboard,
  getBimDashboard,
  getDocumentDashboard,
  getFieldDashboard,
  getFinanceDashboard,
  getQualityDashboard,
  getResourcesDashboard,
  getTechnicalDashboard,
} from '@p01/db';
import { documentIdParamSchema, type DocumentIdParam } from '@p01/schemas';
import type { Observable } from 'rxjs';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';
import { dashboardStream } from './dashboard-stream.js';

const projectParamsSchema = documentIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('dashboards')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/dashboard')
@UseGuards(SessionGuard, TenantAccessGuard)
export class DashboardController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Sse('stream')
  @RequirePermission('project:read')
  @ApiOperation({ summary: 'Stream G04/G07/G08 dashboard changes as SSE' })
  async stream(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<DocumentIdParam, 'tenantId' | 'projectId'>,
  ): Promise<Observable<MessageEvent>> {
    await assertDashboardProjectAccess(this.db, params.tenantId, user.id, params.projectId);
    return dashboardStream(this.db, {
      tenantId: params.tenantId,
      userId: user.id,
      scope: 'project',
      projectId: params.projectId,
    });
  }

  @Get('quality')
  @RequirePermission('quality_check:read')
  @ApiOperation({ summary: 'G05 quality dashboard indicators' })
  async quality(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<DocumentIdParam, 'tenantId' | 'projectId'>,
  ) {
    return {
      dashboard: await getQualityDashboard(this.db, params.tenantId, user.id, params.projectId),
    };
  }

  @Get('documents')
  @RequirePermission('document:read')
  @ApiOperation({ summary: 'G06 documentary dashboard indicators' })
  async documents(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<DocumentIdParam, 'tenantId' | 'projectId'>,
  ) {
    return {
      dashboard: await getDocumentDashboard(this.db, params.tenantId, user.id, params.projectId),
    };
  }

  @Get('architecture')
  @RequirePermission('document:read')
  @ApiOperation({ summary: 'G02 architecture dashboard indicators' })
  async architecture(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<DocumentIdParam, 'tenantId' | 'projectId'>,
  ) {
    return {
      dashboard: await getArchitectureDashboard(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
      ),
    };
  }

  @Get('field')
  @RequirePermission('schedule:read')
  @ApiOperation({ summary: 'G04 site dashboard indicators' })
  async field(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<DocumentIdParam, 'tenantId' | 'projectId'>,
  ) {
    return {
      dashboard: await getFieldDashboard(this.db, params.tenantId, user.id, params.projectId),
    };
  }

  @Get('finance')
  @RequirePermission('finance:read')
  @ApiOperation({ summary: 'G07 financial dashboard indicators' })
  async finance(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<DocumentIdParam, 'tenantId' | 'projectId'>,
  ) {
    return {
      dashboard: await getFinanceDashboard(this.db, params.tenantId, user.id, params.projectId),
    };
  }

  @Get('resources')
  @RequirePermission('resource:read')
  @ApiOperation({ summary: 'G08 resources dashboard indicators' })
  async resources(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<DocumentIdParam, 'tenantId' | 'projectId'>,
  ) {
    return {
      dashboard: await getResourcesDashboard(this.db, params.tenantId, user.id, params.projectId),
    };
  }

  @Get('technical')
  @RequirePermission('schedule:read')
  @ApiOperation({ summary: 'G03 technical dashboard indicators' })
  async technical(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<DocumentIdParam, 'tenantId' | 'projectId'>,
  ) {
    return {
      dashboard: await getTechnicalDashboard(this.db, params.tenantId, user.id, params.projectId),
    };
  }

  @Get('bim')
  @RequirePermission('bim:read')
  @ApiOperation({ summary: 'G10 BIM/3D/4D dashboard indicators' })
  async bim(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<DocumentIdParam, 'tenantId' | 'projectId'>,
  ) {
    return {
      dashboard: await getBimDashboard(this.db, params.tenantId, user.id, params.projectId),
    };
  }
}
