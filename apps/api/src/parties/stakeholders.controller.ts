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
import { createStakeholder, getStakeholder, listStakeholders, updateStakeholder } from '@p01/db';
import {
  createStakeholderSchema,
  listStakeholdersQuerySchema,
  stakeholderIdParamSchema,
  updateStakeholderSchema,
  type CreateStakeholderInput,
  type ListStakeholdersQuery,
  type StakeholderIdParam,
  type UpdateStakeholderInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const tenantParamsSchema = stakeholderIdParamSchema.pick({ tenantId: true });

@ApiTags('stakeholders')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/stakeholders')
@UseGuards(SessionGuard, TenantAccessGuard)
export class StakeholdersController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('project:read')
  @ApiOperation({ summary: 'List companies and project partners' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantParamsSchema)) params: Pick<StakeholderIdParam, 'tenantId'>,
    @Query(new ZodValidationPipe(listStakeholdersQuerySchema)) query: ListStakeholdersQuery,
  ) {
    return listStakeholders(this.db, params.tenantId, user.id, {
      ...query,
      active: query.active === undefined ? undefined : query.active === 'true',
    });
  }

  @Post()
  @RequirePermission('project:update')
  @ApiOperation({ summary: 'Register a company or partner' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantParamsSchema)) params: Pick<StakeholderIdParam, 'tenantId'>,
    @Body(new ZodValidationPipe(createStakeholderSchema)) body: CreateStakeholderInput,
  ) {
    return {
      stakeholder: await createStakeholder(this.db, params.tenantId, user.id, body),
    };
  }

  @Get(':stakeholderId')
  @RequirePermission('project:read')
  @ApiOperation({ summary: 'Get a company or partner' })
  async get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(stakeholderIdParamSchema)) params: StakeholderIdParam,
  ) {
    return {
      stakeholder: await getStakeholder(this.db, params.tenantId, user.id, params.stakeholderId),
    };
  }

  @Patch(':stakeholderId')
  @RequirePermission('project:update')
  @ApiOperation({ summary: 'Update a company or partner' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(stakeholderIdParamSchema)) params: StakeholderIdParam,
    @Body(new ZodValidationPipe(updateStakeholderSchema)) body: UpdateStakeholderInput,
  ) {
    return {
      stakeholder: await updateStakeholder(
        this.db,
        params.tenantId,
        user.id,
        params.stakeholderId,
        body,
      ),
    };
  }
}
