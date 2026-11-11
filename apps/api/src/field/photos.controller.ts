import { Body, Controller, Get, Inject, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { createPhoto, getPhoto, listPhotos } from '@p01/db';
import {
  createPhotoSchema,
  listPhotosQuerySchema,
  photoIdParamSchema,
  type CreatePhotoInput,
  type ListPhotosQuery,
  type PhotoIdParam,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = photoIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('photos')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/photos')
@UseGuards(SessionGuard, TenantAccessGuard)
export class PhotosController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('document:read')
  @ApiOperation({ summary: 'List site photographs' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<PhotoIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listPhotosQuerySchema)) query: ListPhotosQuery,
  ) {
    return listPhotos(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('photo:upload')
  @ApiOperation({ summary: 'Attach a scanned file as a site photograph' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<PhotoIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createPhotoSchema)) body: CreatePhotoInput,
  ) {
    return {
      photo: await createPhoto(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Get(':photoId')
  @RequirePermission('document:read')
  @ApiOperation({ summary: 'Get a site photograph record' })
  async get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(photoIdParamSchema)) params: PhotoIdParam,
  ) {
    return {
      photo: await getPhoto(this.db, params.tenantId, user.id, params.projectId, params.photoId),
    };
  }
}
