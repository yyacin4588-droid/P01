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
import { createEquipment, listEquipment, updateEquipment } from '@p01/db';
import {
  createEquipmentSchema,
  equipmentIdParamSchema,
  listEquipmentQuerySchema,
  updateEquipmentSchema,
  type CreateEquipmentInput,
  type EquipmentIdParam,
  type ListEquipmentQuery,
  type UpdateEquipmentInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = equipmentIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('equipment')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/equipment')
@UseGuards(SessionGuard, TenantAccessGuard)
export class EquipmentController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('resource:read')
  @ApiOperation({ summary: 'List project equipment' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<EquipmentIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listEquipmentQuerySchema)) query: ListEquipmentQuery,
  ) {
    return listEquipment(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('resource:manage')
  @ApiOperation({ summary: 'Create project equipment' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<EquipmentIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createEquipmentSchema)) body: CreateEquipmentInput,
  ) {
    return {
      equipment: await createEquipment(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Patch(':equipmentId')
  @RequirePermission('resource:manage')
  @ApiOperation({ summary: 'Update project equipment' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(equipmentIdParamSchema)) params: EquipmentIdParam,
    @Body(new ZodValidationPipe(updateEquipmentSchema)) body: UpdateEquipmentInput,
  ) {
    return {
      equipment: await updateEquipment(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.equipmentId,
        body,
      ),
    };
  }
}
