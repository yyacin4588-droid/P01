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
  createMaintenance,
  deleteMaintenance,
  getMaintenance,
  listMaintenance,
  updateMaintenance,
} from '@p01/db';
import {
  createMaintenanceSchema,
  listMaintenanceQuerySchema,
  maintenanceIdParamSchema,
  updateMaintenanceSchema,
  type CreateMaintenanceInput,
  type ListMaintenanceQuery,
  type MaintenanceIdParam,
  type UpdateMaintenanceInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = maintenanceIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('maintenance')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/maintenance')
@UseGuards(SessionGuard, TenantAccessGuard)
export class MaintenanceController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('maintenance:read')
  @ApiOperation({ summary: 'List maintenance interventions' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<MaintenanceIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listMaintenanceQuerySchema)) query: ListMaintenanceQuery,
  ) {
    return listMaintenance(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('maintenance:manage')
  @ApiOperation({ summary: 'Create a maintenance intervention' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<MaintenanceIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createMaintenanceSchema)) body: CreateMaintenanceInput,
  ) {
    return {
      maintenance: await createMaintenance(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        body,
      ),
    };
  }

  @Get(':maintenanceId')
  @RequirePermission('maintenance:read')
  @ApiOperation({ summary: 'Get a maintenance intervention' })
  async get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(maintenanceIdParamSchema)) params: MaintenanceIdParam,
  ) {
    return {
      maintenance: await getMaintenance(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.maintenanceId,
      ),
    };
  }

  @Patch(':maintenanceId')
  @RequirePermission('maintenance:manage')
  @ApiOperation({ summary: 'Update a maintenance intervention' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(maintenanceIdParamSchema)) params: MaintenanceIdParam,
    @Body(new ZodValidationPipe(updateMaintenanceSchema)) body: UpdateMaintenanceInput,
  ) {
    return {
      maintenance: await updateMaintenance(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.maintenanceId,
        body,
      ),
    };
  }

  @Delete(':maintenanceId')
  @RequirePermission('maintenance:manage')
  @HttpCode(204)
  @ApiOperation({ summary: 'Soft-delete a maintenance intervention' })
  async remove(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(maintenanceIdParamSchema)) params: MaintenanceIdParam,
  ) {
    await deleteMaintenance(
      this.db,
      params.tenantId,
      user.id,
      params.projectId,
      params.maintenanceId,
    );
  }
}
