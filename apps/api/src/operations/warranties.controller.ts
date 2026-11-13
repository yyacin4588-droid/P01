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
  createWarranty,
  deleteWarranty,
  getWarranty,
  listWarranties,
  updateWarranty,
} from '@p01/db';
import {
  createWarrantySchema,
  listWarrantiesQuerySchema,
  updateWarrantySchema,
  warrantyIdParamSchema,
  type CreateWarrantyInput,
  type ListWarrantiesQuery,
  type UpdateWarrantyInput,
  type WarrantyIdParam,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = warrantyIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('warranties')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/warranties')
@UseGuards(SessionGuard, TenantAccessGuard)
export class WarrantiesController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('reception:read')
  @ApiOperation({ summary: 'List project warranties' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<WarrantyIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listWarrantiesQuerySchema)) query: ListWarrantiesQuery,
  ) {
    return listWarranties(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('reception:manage')
  @ApiOperation({ summary: 'Create a warranty' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<WarrantyIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createWarrantySchema)) body: CreateWarrantyInput,
  ) {
    return {
      warranty: await createWarranty(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        body,
      ),
    };
  }

  @Get(':warrantyId')
  @RequirePermission('reception:read')
  @ApiOperation({ summary: 'Get a warranty' })
  async get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(warrantyIdParamSchema)) params: WarrantyIdParam,
  ) {
    return {
      warranty: await getWarranty(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.warrantyId,
      ),
    };
  }

  @Patch(':warrantyId')
  @RequirePermission('reception:manage')
  @ApiOperation({ summary: 'Update a warranty' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(warrantyIdParamSchema)) params: WarrantyIdParam,
    @Body(new ZodValidationPipe(updateWarrantySchema)) body: UpdateWarrantyInput,
  ) {
    return {
      warranty: await updateWarranty(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.warrantyId,
        body,
      ),
    };
  }

  @Delete(':warrantyId')
  @RequirePermission('reception:manage')
  @HttpCode(204)
  @ApiOperation({ summary: 'Soft-delete a warranty' })
  async remove(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(warrantyIdParamSchema)) params: WarrantyIdParam,
  ) {
    await deleteWarranty(
      this.db,
      params.tenantId,
      user.id,
      params.projectId,
      params.warrantyId,
    );
  }
}
