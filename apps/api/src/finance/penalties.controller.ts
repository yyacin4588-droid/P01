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
import { createPenalty, listPenalties, updatePenalty } from '@p01/db';
import {
  createPenaltySchema,
  listPenaltiesQuerySchema,
  penaltyIdParamSchema,
  updatePenaltySchema,
  type CreatePenaltyInput,
  type ListPenaltiesQuery,
  type PenaltyIdParam,
  type UpdatePenaltyInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = penaltyIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('penalties')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/penalties')
@UseGuards(SessionGuard, TenantAccessGuard)
export class PenaltiesController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('finance:read')
  @ApiOperation({ summary: 'List contractual penalties' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<PenaltyIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listPenaltiesQuerySchema)) query: ListPenaltiesQuery,
  ) {
    return listPenalties(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('finance:manage')
  @ApiOperation({ summary: 'Record a contractual penalty' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<PenaltyIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createPenaltySchema)) body: CreatePenaltyInput,
  ) {
    return {
      penalty: await createPenalty(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Patch(':penaltyId')
  @RequirePermission('finance:manage')
  @ApiOperation({ summary: 'Update a contractual penalty' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(penaltyIdParamSchema)) params: PenaltyIdParam,
    @Body(new ZodValidationPipe(updatePenaltySchema)) body: UpdatePenaltyInput,
  ) {
    return {
      penalty: await updatePenalty(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.penaltyId,
        body,
      ),
    };
  }
}
