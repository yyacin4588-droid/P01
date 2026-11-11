import { Body, Controller, Get, Inject, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { createStatement, listStatements, transitionStatement } from '@p01/db';
import {
  createStatementSchema,
  listStatementsQuerySchema,
  statementIdParamSchema,
  transitionStatementSchema,
  type CreateStatementInput,
  type ListStatementsQuery,
  type StatementIdParam,
  type TransitionStatementInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = statementIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('statements')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/statements')
@UseGuards(SessionGuard, TenantAccessGuard)
export class StatementsController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('finance:read')
  @ApiOperation({ summary: 'List progress statements' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<StatementIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listStatementsQuerySchema)) query: ListStatementsQuery,
  ) {
    return listStatements(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('finance:manage')
  @ApiOperation({ summary: 'Create a progress statement from verified certifications' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<StatementIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createStatementSchema)) body: CreateStatementInput,
  ) {
    return {
      statement: await createStatement(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Post(':statementId/transition')
  @RequirePermission('finance:manage')
  @ApiOperation({ summary: 'Submit, approve, pay or reject a progress statement' })
  async transition(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(statementIdParamSchema)) params: StatementIdParam,
    @Body(new ZodValidationPipe(transitionStatementSchema)) body: TransitionStatementInput,
  ) {
    return {
      statement: await transitionStatement(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.statementId,
        body.status,
      ),
    };
  }
}
