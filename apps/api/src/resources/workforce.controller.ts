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
import { createWorkforce, listWorkforce, updateWorkforce } from '@p01/db';
import {
  createWorkforceSchema,
  listWorkforceQuerySchema,
  updateWorkforceSchema,
  workforceIdParamSchema,
  type CreateWorkforceInput,
  type ListWorkforceQuery,
  type UpdateWorkforceInput,
  type WorkforceIdParam,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = workforceIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('workforce')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/workforce')
@UseGuards(SessionGuard, TenantAccessGuard)
export class WorkforceController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('resource:read')
  @ApiOperation({ summary: 'List workforce assignments' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<WorkforceIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listWorkforceQuerySchema)) query: ListWorkforceQuery,
  ) {
    return listWorkforce(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('resource:manage')
  @ApiOperation({ summary: 'Create a workforce assignment' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<WorkforceIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createWorkforceSchema)) body: CreateWorkforceInput,
  ) {
    return {
      workforce: await createWorkforce(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Patch(':workforceId')
  @RequirePermission('resource:manage')
  @ApiOperation({ summary: 'Update a workforce assignment' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(workforceIdParamSchema)) params: WorkforceIdParam,
    @Body(new ZodValidationPipe(updateWorkforceSchema)) body: UpdateWorkforceInput,
  ) {
    return {
      workforce: await updateWorkforce(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.workforceId,
        body,
      ),
    };
  }
}
