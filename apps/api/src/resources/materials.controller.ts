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
import { createMaterial, listMaterials, updateMaterial } from '@p01/db';
import {
  createMaterialSchema,
  listMaterialsQuerySchema,
  materialIdParamSchema,
  updateMaterialSchema,
  type CreateMaterialInput,
  type ListMaterialsQuery,
  type MaterialIdParam,
  type UpdateMaterialInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = materialIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('materials')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/materials')
@UseGuards(SessionGuard, TenantAccessGuard)
export class MaterialsController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('resource:read')
  @ApiOperation({ summary: 'List the project material catalogue' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<MaterialIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listMaterialsQuerySchema)) query: ListMaterialsQuery,
  ) {
    return listMaterials(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('resource:manage')
  @ApiOperation({ summary: 'Create a material' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<MaterialIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createMaterialSchema)) body: CreateMaterialInput,
  ) {
    return {
      material: await createMaterial(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Patch(':materialId')
  @RequirePermission('resource:manage')
  @ApiOperation({ summary: 'Update a material' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(materialIdParamSchema)) params: MaterialIdParam,
    @Body(new ZodValidationPipe(updateMaterialSchema)) body: UpdateMaterialInput,
  ) {
    return {
      material: await updateMaterial(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.materialId,
        body,
      ),
    };
  }
}
