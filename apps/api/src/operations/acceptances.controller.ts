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
  createAcceptance,
  deleteAcceptance,
  getAcceptance,
  linkAcceptanceSnag,
  listAcceptances,
  unlinkAcceptanceSnag,
  updateAcceptance,
} from '@p01/db';
import {
  acceptanceIdParamSchema,
  acceptanceSnagParamSchema,
  createAcceptanceSchema,
  linkAcceptanceSnagSchema,
  listAcceptancesQuerySchema,
  updateAcceptanceSchema,
  type AcceptanceIdParam,
  type AcceptanceSnagParam,
  type CreateAcceptanceInput,
  type LinkAcceptanceSnagInput,
  type ListAcceptancesQuery,
  type UpdateAcceptanceInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = acceptanceIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('acceptances')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/acceptances')
@UseGuards(SessionGuard, TenantAccessGuard)
export class AcceptancesController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('reception:read')
  @ApiOperation({ summary: 'List project acceptance processes' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<AcceptanceIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listAcceptancesQuerySchema)) query: ListAcceptancesQuery,
  ) {
    return listAcceptances(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('reception:manage')
  @ApiOperation({ summary: 'Create an acceptance process' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<AcceptanceIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createAcceptanceSchema)) body: CreateAcceptanceInput,
  ) {
    return {
      acceptance: await createAcceptance(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        body,
      ),
    };
  }

  @Get(':acceptanceId')
  @RequirePermission('reception:read')
  @ApiOperation({ summary: 'Get an acceptance process with linked snags' })
  async get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(acceptanceIdParamSchema)) params: AcceptanceIdParam,
  ) {
    return {
      acceptance: await getAcceptance(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.acceptanceId,
      ),
    };
  }

  @Patch(':acceptanceId')
  @RequirePermission('reception:manage')
  @ApiOperation({ summary: 'Update an acceptance process' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(acceptanceIdParamSchema)) params: AcceptanceIdParam,
    @Body(new ZodValidationPipe(updateAcceptanceSchema)) body: UpdateAcceptanceInput,
  ) {
    return {
      acceptance: await updateAcceptance(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.acceptanceId,
        body,
      ),
    };
  }

  @Delete(':acceptanceId')
  @RequirePermission('reception:manage')
  @HttpCode(204)
  @ApiOperation({ summary: 'Soft-delete an acceptance process' })
  async remove(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(acceptanceIdParamSchema)) params: AcceptanceIdParam,
  ) {
    await deleteAcceptance(
      this.db,
      params.tenantId,
      user.id,
      params.projectId,
      params.acceptanceId,
    );
  }

  @Post(':acceptanceId/snags')
  @RequirePermission('reception:manage')
  @ApiOperation({ summary: 'Link a snag to an acceptance process' })
  async linkSnag(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(acceptanceIdParamSchema)) params: AcceptanceIdParam,
    @Body(new ZodValidationPipe(linkAcceptanceSnagSchema)) body: LinkAcceptanceSnagInput,
  ) {
    return {
      acceptance: await linkAcceptanceSnag(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.acceptanceId,
        body.snagId,
      ),
    };
  }

  @Delete(':acceptanceId/snags/:snagId')
  @RequirePermission('reception:manage')
  @HttpCode(204)
  @ApiOperation({ summary: 'Unlink a snag from an acceptance process' })
  async unlinkSnag(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(acceptanceSnagParamSchema)) params: AcceptanceSnagParam,
  ) {
    await unlinkAcceptanceSnag(
      this.db,
      params.tenantId,
      user.id,
      params.projectId,
      params.acceptanceId,
      params.snagId,
    );
  }
}
