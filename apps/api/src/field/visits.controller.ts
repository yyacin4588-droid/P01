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
import { createSiteVisit, getSiteVisit, listSiteVisits, updateSiteVisit } from '@p01/db';
import {
  createSiteVisitSchema,
  listSiteVisitsQuerySchema,
  siteVisitIdParamSchema,
  updateSiteVisitSchema,
  type CreateSiteVisitInput,
  type ListSiteVisitsQuery,
  type SiteVisitIdParam,
  type UpdateSiteVisitInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = siteVisitIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('site-visits')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/visits')
@UseGuards(SessionGuard, TenantAccessGuard)
export class SiteVisitsController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('site_visit:read')
  @ApiOperation({ summary: 'List site visits' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<SiteVisitIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listSiteVisitsQuerySchema)) query: ListSiteVisitsQuery,
  ) {
    return listSiteVisits(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('site_visit:create')
  @ApiOperation({ summary: 'Schedule or record a site visit' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<SiteVisitIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createSiteVisitSchema)) body: CreateSiteVisitInput,
  ) {
    return {
      visit: await createSiteVisit(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Get(':visitId')
  @RequirePermission('site_visit:read')
  @ApiOperation({ summary: 'Get a site visit' })
  async get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(siteVisitIdParamSchema)) params: SiteVisitIdParam,
  ) {
    return {
      visit: await getSiteVisit(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.visitId,
      ),
    };
  }

  @Patch(':visitId')
  @RequirePermission('site_visit:update')
  @ApiOperation({ summary: 'Update a site visit' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(siteVisitIdParamSchema)) params: SiteVisitIdParam,
    @Body(new ZodValidationPipe(updateSiteVisitSchema)) body: UpdateSiteVisitInput,
  ) {
    return {
      visit: await updateSiteVisit(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.visitId,
        body,
      ),
    };
  }
}
