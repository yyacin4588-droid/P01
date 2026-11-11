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
  createDecision,
  createDecisionTask,
  getDecision,
  listDecisions,
  updateDecision,
} from '@p01/db';
import {
  createDecisionSchema,
  createDecisionTaskSchema,
  decisionIdParamSchema,
  listDecisionsQuerySchema,
  updateDecisionSchema,
  type CreateDecisionInput,
  type CreateDecisionTaskInput,
  type DecisionIdParam,
  type ListDecisionsQuery,
  type UpdateDecisionInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = decisionIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('decisions')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/decisions')
@UseGuards(SessionGuard, TenantAccessGuard)
export class DecisionsController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('meeting:read')
  @ApiOperation({ summary: 'List decisions' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<DecisionIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listDecisionsQuerySchema)) query: ListDecisionsQuery,
  ) {
    return listDecisions(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('meeting:manage')
  @ApiOperation({ summary: 'Record a decision, optionally creating an assigned task' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<DecisionIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createDecisionSchema)) body: CreateDecisionInput,
  ) {
    return {
      decision: await createDecision(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Get(':decisionId')
  @RequirePermission('meeting:read')
  @ApiOperation({ summary: 'Get a decision with its tasks' })
  async get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(decisionIdParamSchema)) params: DecisionIdParam,
  ) {
    return {
      decision: await getDecision(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.decisionId,
      ),
    };
  }

  @Patch(':decisionId')
  @RequirePermission('meeting:manage')
  @ApiOperation({ summary: 'Update a decision' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(decisionIdParamSchema)) params: DecisionIdParam,
    @Body(new ZodValidationPipe(updateDecisionSchema)) body: UpdateDecisionInput,
  ) {
    return {
      decision: await updateDecision(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.decisionId,
        body,
      ),
    };
  }

  @Post(':decisionId/tasks')
  @RequirePermission('task:manage')
  @ApiOperation({ summary: 'Create an assigned task from a decision' })
  async createTask(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(decisionIdParamSchema)) params: DecisionIdParam,
    @Body(new ZodValidationPipe(createDecisionTaskSchema)) body: CreateDecisionTaskInput,
  ) {
    return {
      task: await createDecisionTask(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.decisionId,
        body,
      ),
    };
  }
}
