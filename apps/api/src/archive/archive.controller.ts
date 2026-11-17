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
import { documentIdParamSchema } from '@p01/schemas';
import type { ExportLocale } from '@p01/shared';
import type { Response } from 'express';
import { z } from 'zod';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { RATE_LIMITS } from '../common/rate-limits.js';
import { ArchiveService } from './archive.service.js';

const projectParamsSchema = documentIdParamSchema.pick({ tenantId: true, projectId: true });
type ProjectParams = { readonly tenantId: string; readonly projectId: string };

const archiveQuerySchema = z.object({
  locale: z.enum(['ar', 'fr', 'en']).default('ar'),
});
type ArchiveQuery = z.infer<typeof archiveQuerySchema>;

@ApiTags('archive')
@ApiBearerAuth()
@Throttle({ default: RATE_LIMITS.archive })
@Controller('api/v1/tenants/:tenantId/projects/:projectId/archive')
@UseGuards(SessionGuard, TenantAccessGuard)
export class ArchiveController {
  constructor(@Inject(ArchiveService) private readonly archive: ArchiveService) {}

  @Get()
  @RequirePermission(['document:read', 'reception:read'])
  @ApiOperation({ summary: 'Download the end-of-project archive as a ZIP with index and DOE' })
  async download(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema)) params: ProjectParams,
    @Query(new ZodValidationPipe(archiveQuerySchema)) query: ArchiveQuery,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const result = await this.archive.generateArchive({
      tenantId: params.tenantId,
      userId: user.id,
      projectId: params.projectId,
      locale: query.locale as ExportLocale,
    });
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Archive-Documents', String(result.documentCount));
    response.setHeader('X-Archive-Files', String(result.fileCount));
    return new StreamableFile(result.buffer, {
      type: result.contentType,
      disposition: `attachment; filename="${result.filename}"`,
      length: result.buffer.byteLength,
    });
  }

  @Get('doe')
  @RequirePermission('reception:read')
  @ApiOperation({ summary: 'Download the operation and maintenance file (DOE) as PDF' })
  async doe(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema)) params: ProjectParams,
    @Query(new ZodValidationPipe(archiveQuerySchema)) query: ArchiveQuery,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const result = await this.archive.generateDoe({
      tenantId: params.tenantId,
      userId: user.id,
      projectId: params.projectId,
      locale: query.locale as ExportLocale,
    });
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Archive-Documents', String(result.documentCount));
    return new StreamableFile(result.buffer, {
      type: result.contentType,
      disposition: `attachment; filename="${result.filename}"`,
      length: result.buffer.byteLength,
    });
  }
}
