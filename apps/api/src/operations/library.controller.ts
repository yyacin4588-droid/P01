import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  createLibraryResource,
  deleteLibraryResource,
  getLibraryResource,
  listLibraryResources,
  updateLibraryResource,
} from '@p01/db';
import {
  createLibraryResourceSchema,
  libraryResourceIdParamSchema,
  listLibraryResourcesQuerySchema,
  updateLibraryResourceSchema,
  type CreateLibraryResourceInput,
  type LibraryResourceIdParam,
  type ListLibraryResourcesQuery,
  type UpdateLibraryResourceInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = libraryResourceIdParamSchema.pick({
  tenantId: true,
  projectId: true,
});

@ApiTags('technical-library')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/library')
@UseGuards(SessionGuard, TenantAccessGuard)
export class LibraryController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('library:read')
  @ApiOperation({ summary: 'List technical library resources' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<LibraryResourceIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listLibraryResourcesQuerySchema)) query: ListLibraryResourcesQuery,
  ) {
    return listLibraryResources(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('library:manage')
  @ApiOperation({ summary: 'Create a technical library resource' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<LibraryResourceIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createLibraryResourceSchema)) body: CreateLibraryResourceInput,
  ) {
    return {
      resource: await createLibraryResource(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        body,
      ),
    };
  }

  @Get(':resourceId')
  @RequirePermission('library:read')
  @ApiOperation({ summary: 'Get a technical library resource' })
  async get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(libraryResourceIdParamSchema)) params: LibraryResourceIdParam,
  ) {
    return {
      resource: await getLibraryResource(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.resourceId,
      ),
    };
  }

  @Patch(':resourceId')
  @RequirePermission('library:manage')
  @ApiOperation({ summary: 'Update a technical library resource' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(libraryResourceIdParamSchema)) params: LibraryResourceIdParam,
    @Body(new ZodValidationPipe(updateLibraryResourceSchema)) body: UpdateLibraryResourceInput,
  ) {
    return {
      resource: await updateLibraryResource(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.resourceId,
        body,
      ),
    };
  }

  @Delete(':resourceId')
  @RequirePermission('library:manage')
  @HttpCode(204)
  @ApiOperation({ summary: 'Soft-delete a technical library resource' })
  async remove(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(libraryResourceIdParamSchema)) params: LibraryResourceIdParam,
  ) {
    await deleteLibraryResource(
      this.db,
      params.tenantId,
      user.id,
      params.projectId,
      params.resourceId,
    );
  }
}
