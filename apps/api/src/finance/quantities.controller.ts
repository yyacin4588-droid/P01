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
import { createQuantity, listQuantities, updateQuantity } from '@p01/db';
import {
  createQuantitySchema,
  listQuantitiesQuerySchema,
  quantityIdParamSchema,
  updateQuantitySchema,
  type CreateQuantityInput,
  type ListQuantitiesQuery,
  type QuantityIdParam,
  type UpdateQuantityInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = quantityIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('quantities')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/quantities')
@UseGuards(SessionGuard, TenantAccessGuard)
export class QuantitiesController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('quantity:read')
  @ApiOperation({ summary: 'List the quantity ledger' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<QuantityIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listQuantitiesQuerySchema)) query: ListQuantitiesQuery,
  ) {
    return listQuantities(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('quantity:manage')
  @ApiOperation({ summary: 'Create a quantity line' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<QuantityIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createQuantitySchema)) body: CreateQuantityInput,
  ) {
    return {
      quantity: await createQuantity(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Patch(':quantityId')
  @RequirePermission('quantity:manage')
  @ApiOperation({ summary: 'Update a quantity line' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(quantityIdParamSchema)) params: QuantityIdParam,
    @Body(new ZodValidationPipe(updateQuantitySchema)) body: UpdateQuantityInput,
  ) {
    return {
      quantity: await updateQuantity(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.quantityId,
        body,
      ),
    };
  }
}
