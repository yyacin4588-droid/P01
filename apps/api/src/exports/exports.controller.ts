import {
  Controller,
  Get,
  Inject,
  Param,
  Query,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { documentIdParamSchema, exportQuerySchema, type ExportQuery } from '@p01/schemas';
import type { ExportResource } from '@p01/shared';
import type { Response } from 'express';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { RATE_LIMITS } from '../common/rate-limits.js';
import { ExportsService } from './exports.service.js';

const projectParamsSchema = documentIdParamSchema.pick({ tenantId: true, projectId: true });
type ProjectParams = { readonly tenantId: string; readonly projectId: string };

@ApiTags('exports')
@ApiBearerAuth()
@Throttle({ default: RATE_LIMITS.exports })
@Controller('api/v1/tenants/:tenantId/projects/:projectId/exports')
@UseGuards(SessionGuard, TenantAccessGuard)
export class ExportsController {
  constructor(@Inject(ExportsService) private readonly exports: ExportsService) {}

  @Get('documents')
  @RequirePermission('document:read')
  @ApiOperation({ summary: 'Export project documents as Excel or PDF' })
  async documents(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema)) params: ProjectParams,
    @Query(new ZodValidationPipe(exportQuerySchema)) query: ExportQuery,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return this.send(response, 'documents', user, params, query);
  }

  @Get('snags')
  @RequirePermission('snag:read')
  @ApiOperation({ summary: 'Export project réserves as Excel or PDF' })
  async snags(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema)) params: ProjectParams,
    @Query(new ZodValidationPipe(exportQuerySchema)) query: ExportQuery,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return this.send(response, 'snags', user, params, query);
  }

  @Get('quality-checks')
  @RequirePermission('quality_check:read')
  @ApiOperation({ summary: 'Export project quality checks as Excel or PDF' })
  async qualityChecks(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema)) params: ProjectParams,
    @Query(new ZodValidationPipe(exportQuerySchema)) query: ExportQuery,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return this.send(response, 'quality-checks', user, params, query);
  }

  @Get('tasks')
  @RequirePermission('task:read')
  @ApiOperation({ summary: 'Export project tasks as Excel or PDF' })
  async tasks(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema)) params: ProjectParams,
    @Query(new ZodValidationPipe(exportQuerySchema)) query: ExportQuery,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return this.send(response, 'tasks', user, params, query);
  }

  private async send(
    response: Response,
    resource: ExportResource,
    user: AuthUser,
    params: ProjectParams,
    query: ExportQuery,
  ): Promise<StreamableFile> {
    const result = await this.exports.generate({
      tenantId: params.tenantId,
      userId: user.id,
      projectId: params.projectId,
      resource,
      format: query.format,
      locale: query.locale,
      documentType: query.type,
    });
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Export-Rows', String(result.rowCount));
    return new StreamableFile(result.buffer, {
      type: result.contentType,
      disposition: `attachment; filename="${result.filename}"`,
      length: result.buffer.byteLength,
    });
  }
}
