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
import { createObservation, getObservation, listObservations, updateObservation } from '@p01/db';
import {
  createObservationSchema,
  listObservationsQuerySchema,
  observationIdParamSchema,
  updateObservationSchema,
  type CreateObservationInput,
  type ListObservationsQuery,
  type ObservationIdParam,
  type UpdateObservationInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = observationIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('observations')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/observations')
@UseGuards(SessionGuard, TenantAccessGuard)
export class ObservationsController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('observation:read')
  @ApiOperation({ summary: 'List site observations' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<ObservationIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listObservationsQuerySchema)) query: ListObservationsQuery,
  ) {
    return listObservations(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('observation:create')
  @ApiOperation({ summary: 'Record a site observation' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<ObservationIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createObservationSchema)) body: CreateObservationInput,
  ) {
    return {
      observation: await createObservation(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        body,
      ),
    };
  }

  @Get(':observationId')
  @RequirePermission('observation:read')
  @ApiOperation({ summary: 'Get an observation' })
  async get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(observationIdParamSchema)) params: ObservationIdParam,
  ) {
    return {
      observation: await getObservation(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.observationId,
      ),
    };
  }

  @Patch(':observationId')
  @RequirePermission('observation:update')
  @ApiOperation({ summary: 'Update an observation' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(observationIdParamSchema)) params: ObservationIdParam,
    @Body(new ZodValidationPipe(updateObservationSchema)) body: UpdateObservationInput,
  ) {
    return {
      observation: await updateObservation(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.observationId,
        body,
      ),
    };
  }
}
