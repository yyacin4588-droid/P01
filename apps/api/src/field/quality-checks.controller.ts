import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  closeQualityCheck,
  createQualityCheck,
  getQualityCheck,
  listQualityChecks,
  updateQualityCheck,
} from '@p01/db';
import {
  createQualityCheckSchema,
  listQualityChecksQuerySchema,
  qualityCheckIdParamSchema,
  updateQualityCheckSchema,
  type CreateQualityCheckInput,
  type ListQualityChecksQuery,
  type QualityCheckIdParam,
  type UpdateQualityCheckInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = qualityCheckIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('quality-checks')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/quality-checks')
@UseGuards(SessionGuard, TenantAccessGuard)
export class QualityChecksController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('quality_check:read')
  @ApiOperation({ summary: 'List quality checks and non-conformities' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<QualityCheckIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listQualityChecksQuerySchema)) query: ListQualityChecksQuery,
  ) {
    return listQualityChecks(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('quality_check:create')
  @ApiOperation({ summary: 'Record a quality check' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<QualityCheckIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createQualityCheckSchema)) body: CreateQualityCheckInput,
  ) {
    return {
      qualityCheck: await createQualityCheck(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        body,
      ),
    };
  }

  @Get(':qualityCheckId')
  @RequirePermission('quality_check:read')
  @ApiOperation({ summary: 'Get a quality check' })
  async get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(qualityCheckIdParamSchema)) params: QualityCheckIdParam,
  ) {
    return {
      qualityCheck: await getQualityCheck(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.qualityCheckId,
      ),
    };
  }

  @Patch(':qualityCheckId')
  @RequirePermission('quality_check:update')
  @ApiOperation({ summary: 'Update a quality check' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(qualityCheckIdParamSchema)) params: QualityCheckIdParam,
    @Body(new ZodValidationPipe(updateQualityCheckSchema)) body: UpdateQualityCheckInput,
  ) {
    return {
      qualityCheck: await updateQualityCheck(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.qualityCheckId,
        body,
      ),
    };
  }

  @Post(':qualityCheckId/close')
  @RequirePermission('quality_check:update')
  @ApiOperation({ summary: 'Close a failed quality check as a resolved non-conformity' })
  async close(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(qualityCheckIdParamSchema)) params: QualityCheckIdParam,
  ) {
    return {
      qualityCheck: await closeQualityCheck(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.qualityCheckId,
      ),
    };
  }
}
