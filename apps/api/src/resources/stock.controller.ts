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
  createStockItem,
  createStockMovement,
  listStockItems,
  listStockMovements,
  updateStockItem,
} from '@p01/db';
import {
  createStockItemSchema,
  createStockMovementSchema,
  listStockItemsQuerySchema,
  listStockMovementsQuerySchema,
  stockItemIdParamSchema,
  updateStockItemSchema,
  type CreateStockItemInput,
  type CreateStockMovementInput,
  type ListStockItemsQuery,
  type ListStockMovementsQuery,
  type StockItemIdParam,
  type UpdateStockItemInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = stockItemIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('stock')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/stock-items')
@UseGuards(SessionGuard, TenantAccessGuard)
export class StockController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('resource:read')
  @ApiOperation({ summary: 'List project stock items' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<StockItemIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listStockItemsQuerySchema)) query: ListStockItemsQuery,
  ) {
    return listStockItems(this.db, params.tenantId, user.id, params.projectId, {
      ...query,
      belowMinimum: query.belowMinimum === undefined ? undefined : query.belowMinimum === 'true',
    });
  }

  @Post()
  @RequirePermission('resource:manage')
  @ApiOperation({ summary: 'Create a stock item' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<StockItemIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createStockItemSchema)) body: CreateStockItemInput,
  ) {
    return {
      stockItem: await createStockItem(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Patch(':stockItemId')
  @RequirePermission('resource:manage')
  @ApiOperation({ summary: 'Update a stock item' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(stockItemIdParamSchema)) params: StockItemIdParam,
    @Body(new ZodValidationPipe(updateStockItemSchema)) body: UpdateStockItemInput,
  ) {
    return {
      stockItem: await updateStockItem(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.stockItemId,
        body,
      ),
    };
  }

  @Get(':stockItemId/movements')
  @RequirePermission('resource:read')
  @ApiOperation({ summary: 'List stock movements' })
  async listMovements(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(stockItemIdParamSchema)) params: StockItemIdParam,
    @Query(new ZodValidationPipe(listStockMovementsQuerySchema)) query: ListStockMovementsQuery,
  ) {
    return listStockMovements(
      this.db,
      params.tenantId,
      user.id,
      params.projectId,
      params.stockItemId,
      query,
    );
  }

  @Post(':stockItemId/movements')
  @RequirePermission('resource:manage')
  @ApiOperation({ summary: 'Record a stock movement and update the balance' })
  async createMovement(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(stockItemIdParamSchema)) params: StockItemIdParam,
    @Body(new ZodValidationPipe(createStockMovementSchema)) body: CreateStockMovementInput,
  ) {
    return {
      movement: await createStockMovement(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.stockItemId,
        body,
      ),
    };
  }
}
