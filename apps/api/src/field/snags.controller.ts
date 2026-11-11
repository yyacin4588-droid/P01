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
import { createSnag, getSnag, listSnags, transitionSnag, updateSnag } from '@p01/db';
import {
  createSnagSchema,
  listSnagsQuerySchema,
  snagIdParamSchema,
  transitionSnagSchema,
  updateSnagSchema,
  type CreateSnagInput,
  type ListSnagsQuery,
  type SnagIdParam,
  type TransitionSnagInput,
  type UpdateSnagInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = snagIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('snags')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/snags')
@UseGuards(SessionGuard, TenantAccessGuard)
export class SnagsController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('snag:read')
  @ApiOperation({ summary: 'List réserves and snags' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<SnagIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listSnagsQuerySchema)) query: ListSnagsQuery,
  ) {
    return listSnags(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('snag:create')
  @ApiOperation({ summary: 'Record a réserve or snag' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<SnagIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createSnagSchema)) body: CreateSnagInput,
  ) {
    return {
      snag: await createSnag(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Get(':snagId')
  @RequirePermission('snag:read')
  @ApiOperation({ summary: 'Get a snag' })
  async get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(snagIdParamSchema)) params: SnagIdParam,
  ) {
    return {
      snag: await getSnag(this.db, params.tenantId, user.id, params.projectId, params.snagId),
    };
  }

  @Patch(':snagId')
  @RequirePermission('snag:update')
  @ApiOperation({ summary: 'Update a snag' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(snagIdParamSchema)) params: SnagIdParam,
    @Body(new ZodValidationPipe(updateSnagSchema)) body: UpdateSnagInput,
  ) {
    return {
      snag: await updateSnag(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.snagId,
        body,
      ),
    };
  }

  @Post(':snagId/transition')
  @RequirePermission('snag:close')
  @ApiOperation({ summary: 'Raise, verify, close or reopen a snag' })
  async transition(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(snagIdParamSchema)) params: SnagIdParam,
    @Body(new ZodValidationPipe(transitionSnagSchema)) body: TransitionSnagInput,
  ) {
    return {
      snag: await transitionSnag(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.snagId,
        body.status,
        body.note,
      ),
    };
  }
}
