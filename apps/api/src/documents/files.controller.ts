import { Body, Controller, Get, Inject, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { getFileRecord } from '@p01/db';
import {
  documentUploadCompleteSchema,
  fileIdParamSchema,
  initFileUploadSchema,
  type DocumentUploadCompleteInput,
  type FileIdParam,
  type InitFileUploadInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { RATE_LIMITS } from '../common/rate-limits.js';
import { DatabaseService } from '../core/database.service.js';
import { FilesService } from './files.service.js';

const projectParamsSchema = fileIdParamSchema.pick({ tenantId: true, projectId: true });
const uploadPermissions = ['document:upload', 'photo:upload', 'bim:manage'] as const;

@ApiTags('files')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/files')
@UseGuards(SessionGuard, TenantAccessGuard)
export class FilesController {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(FilesService) private readonly files: FilesService,
  ) {}

  @Post()
  @RequirePermission(uploadPermissions)
  @Throttle({ default: RATE_LIMITS.uploads })
  @ApiOperation({ summary: 'Initialize a direct upload and return a time-limited upload URL' })
  async initialize(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<FileIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(initFileUploadSchema)) body: InitFileUploadInput,
  ) {
    return this.files.initializeUpload(params.tenantId, user.id, params.projectId, body);
  }

  @Post(':fileId/complete')
  @RequirePermission(uploadPermissions)
  @Throttle({ default: RATE_LIMITS.uploads })
  @ApiOperation({ summary: 'Verify, checksum and scan an uploaded file' })
  async complete(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(fileIdParamSchema)) params: FileIdParam,
    @Body(new ZodValidationPipe(documentUploadCompleteSchema)) body: DocumentUploadCompleteInput,
  ) {
    return {
      file: await this.files.completeUpload(
        params.tenantId,
        user.id,
        params.projectId,
        params.fileId,
        body,
      ),
    };
  }

  @Get(':fileId')
  @RequirePermission('document:read')
  @ApiOperation({ summary: 'Get a file record' })
  async get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(fileIdParamSchema)) params: FileIdParam,
  ) {
    return {
      file: await getFileRecord(this.db, params.tenantId, user.id, params.projectId, params.fileId),
    };
  }

  @Get(':fileId/download')
  @RequirePermission('document:read')
  @ApiOperation({ summary: 'Get a short-lived download URL for a clean file' })
  async download(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(fileIdParamSchema)) params: FileIdParam,
  ) {
    return {
      download: await this.files.getDownloadUrl(
        params.tenantId,
        user.id,
        params.projectId,
        params.fileId,
      ),
    };
  }
}
