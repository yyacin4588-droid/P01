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
  createSnagFromClash,
  deleteBimModel,
  deleteBimPointCloud,
  detectAndStoreClashes,
  getBimClash,
  getBimElement,
  getBimModel,
  getBimQuantitiesSummary,
  getFourDTimeline,
  linkBimElementToActivity,
  listBimClashes,
  listBimElementLinks,
  listBimElements,
  listBimModels,
  listBimPointClouds,
  listBimProgressRenders,
  getBimProgressRender,
  unlinkBimElementLink,
  updateBimClash,
  updateBimModel,
} from '@p01/db';
import {
  bimClashIdParamSchema,
  bimElementIdParamSchema,
  bimElementLinkParamSchema,
  bimModelIdParamSchema,
  bimPlannedActualQuerySchema,
  bimPointCloudIdParamSchema,
  bimProgressRenderIdParamSchema,
  bimQuantitiesQuerySchema,
  createBimElementLinkSchema,
  createBimModelSchema,
  createBimPointCloudSchema,
  createBimProgressRenderSchema,
  createSnagFromClashSchema,
  detectBimClashesSchema,
  listBimClashesQuerySchema,
  listBimElementLinksQuerySchema,
  listBimElementsQuerySchema,
  listBimModelsQuerySchema,
  updateBimClashSchema,
  updateBimModelSchema,
  type BimClashIdParam,
  type BimElementIdParam,
  type BimElementLinkParam,
  type BimModelIdParam,
  type BimPlannedActualQuery,
  type BimPointCloudIdParam,
  type BimProgressRenderIdParam,
  type BimQuantitiesQuery,
  type CreateBimElementLinkInput,
  type CreateBimModelInput,
  type CreateBimPointCloudInput,
  type CreateBimProgressRenderInput,
  type CreateSnagFromClashInput,
  type DetectBimClashesInput,
  type ListBimClashesQuery,
  type ListBimElementLinksQuery,
  type ListBimElementsQuery,
  type ListBimModelsQuery,
  type UpdateBimClashInput,
  type UpdateBimModelInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';
import { BimService } from './bim.service.js';

const projectParamsSchema = bimModelIdParamSchema.pick({ tenantId: true, projectId: true });
const elementLinkParamsSchema = bimElementLinkParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('bim')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/bim')
@UseGuards(SessionGuard, TenantAccessGuard)
export class BimController {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(BimService) private readonly bim: BimService,
  ) {}

  @Get('models')
  @RequirePermission('bim:read')
  @ApiOperation({ summary: 'List BIM models' })
  async listModels(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<BimModelIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listBimModelsQuerySchema)) query: ListBimModelsQuery,
  ) {
    return listBimModels(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post('models')
  @RequirePermission('bim:manage')
  @ApiOperation({ summary: 'Create a BIM model from an uploaded IFC file and import it' })
  async createModel(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<BimModelIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createBimModelSchema)) body: CreateBimModelInput,
  ) {
    return {
      model: await this.bim.createAndImportModel(params.tenantId, user.id, params.projectId, body),
    };
  }

  @Get('models/:modelId')
  @RequirePermission('bim:read')
  @ApiOperation({ summary: 'Get a BIM model' })
  async getModel(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(bimModelIdParamSchema)) params: BimModelIdParam,
  ) {
    return {
      model: await getBimModel(this.db, params.tenantId, user.id, params.projectId, params.modelId),
    };
  }

  @Patch('models/:modelId')
  @RequirePermission('bim:manage')
  @ApiOperation({ summary: 'Update a BIM model' })
  async updateModel(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(bimModelIdParamSchema)) params: BimModelIdParam,
    @Body(new ZodValidationPipe(updateBimModelSchema)) body: UpdateBimModelInput,
  ) {
    return {
      model: await updateBimModel(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.modelId,
        body,
      ),
    };
  }

  @Delete('models/:modelId')
  @RequirePermission('bim:manage')
  @HttpCode(204)
  @ApiOperation({ summary: 'Soft-delete a BIM model' })
  async removeModel(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(bimModelIdParamSchema)) params: BimModelIdParam,
  ): Promise<void> {
    await deleteBimModel(this.db, params.tenantId, user.id, params.projectId, params.modelId);
  }

  @Get('models/:modelId/file')
  @RequirePermission('bim:read')
  @ApiOperation({ summary: 'Create a short-lived download URL for the model IFC file' })
  async downloadModelFile(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(bimModelIdParamSchema)) params: BimModelIdParam,
  ) {
    return {
      download: await this.bim.createModelFileDownload(
        params.tenantId,
        user.id,
        params.projectId,
        params.modelId,
      ),
    };
  }

  @Get('elements')
  @RequirePermission('bim:read')
  @ApiOperation({ summary: 'List BIM elements' })
  async listElements(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<BimModelIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listBimElementsQuerySchema)) query: ListBimElementsQuery,
  ) {
    return listBimElements(this.db, params.tenantId, user.id, params.projectId, {
      ...query,
      linked: query.linked === undefined ? undefined : query.linked === 'true',
    });
  }

  @Get('elements/:elementId')
  @RequirePermission('bim:read')
  @ApiOperation({ summary: 'Get a BIM element' })
  async getElement(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(bimElementIdParamSchema)) params: BimElementIdParam,
  ) {
    return {
      element: await getBimElement(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.elementId,
      ),
    };
  }

  @Get('element-links')
  @RequirePermission('bim:read')
  @ApiOperation({ summary: 'List 4D element links' })
  async listElementLinks(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(elementLinkParamsSchema))
    params: Pick<BimElementLinkParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listBimElementLinksQuerySchema)) query: ListBimElementLinksQuery,
  ) {
    return {
      links: await listBimElementLinks(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        query.elementId,
      ),
    };
  }

  @Post('element-links')
  @RequirePermission('bim:manage')
  @ApiOperation({ summary: 'Link a BIM element to a schedule activity' })
  async createElementLink(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(elementLinkParamsSchema))
    params: Pick<BimElementLinkParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createBimElementLinkSchema)) body: CreateBimElementLinkInput,
  ) {
    return {
      link: await linkBimElementToActivity(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        body.elementId,
        body.activityId,
      ),
    };
  }

  @Delete('element-links/:linkId')
  @RequirePermission('bim:manage')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove a 4D element link' })
  async removeElementLink(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(bimElementLinkParamSchema)) params: BimElementLinkParam,
  ): Promise<void> {
    await unlinkBimElementLink(this.db, params.tenantId, user.id, params.projectId, params.linkId);
  }

  @Get('4d/timeline')
  @RequirePermission('bim:read')
  @ApiOperation({ summary: 'Get the 4D timeline of BIM elements' })
  async fourDTimeline(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<BimModelIdParam, 'tenantId' | 'projectId'>,
  ) {
    return getFourDTimeline(this.db, params.tenantId, user.id, params.projectId);
  }

  @Get('4d/planned-actual')
  @RequirePermission('bim:read')
  @ApiOperation({ summary: 'Compare planned and actual 4D progress of BIM elements' })
  async plannedActualComparison(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<BimModelIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(bimPlannedActualQuerySchema)) query: BimPlannedActualQuery,
  ) {
    return this.bim.getPlannedActualComparison(params.tenantId, user.id, params.projectId, query);
  }

  @Get('quantities')
  @RequirePermission('bim:read')
  @ApiOperation({ summary: 'Get BIM quantities (QTO) summary' })
  async quantities(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<BimModelIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(bimQuantitiesQuerySchema)) query: BimQuantitiesQuery,
  ) {
    return {
      summary: await getBimQuantitiesSummary(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        query.modelId,
      ),
    };
  }

  @Post('clashes/detect')
  @RequirePermission('bim:manage')
  @ApiOperation({ summary: 'Run clash detection between two models' })
  async detectClashes(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<BimModelIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(detectBimClashesSchema)) body: DetectBimClashesInput,
  ) {
    return {
      result: await detectAndStoreClashes(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        body.modelAId,
        body.modelBId,
        { tolerance: body.tolerance, maxClashes: body.maxClashes },
      ),
    };
  }

  @Get('clashes')
  @RequirePermission('bim:read')
  @ApiOperation({ summary: 'List BIM clashes' })
  async listClashes(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<BimModelIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listBimClashesQuerySchema)) query: ListBimClashesQuery,
  ) {
    return listBimClashes(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Get('clashes/:clashId')
  @RequirePermission('bim:read')
  @ApiOperation({ summary: 'Get a BIM clash' })
  async getClash(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(bimClashIdParamSchema)) params: BimClashIdParam,
  ) {
    return {
      clash: await getBimClash(this.db, params.tenantId, user.id, params.projectId, params.clashId),
    };
  }

  @Patch('clashes/:clashId')
  @RequirePermission('bim:manage')
  @ApiOperation({ summary: 'Update a BIM clash' })
  async updateClash(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(bimClashIdParamSchema)) params: BimClashIdParam,
    @Body(new ZodValidationPipe(updateBimClashSchema)) body: UpdateBimClashInput,
  ) {
    return {
      clash: await updateBimClash(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.clashId,
        body,
      ),
    };
  }

  @Post('clashes/:clashId/snag')
  @RequirePermission('bim:manage')
  @ApiOperation({ summary: 'Create a snag from a BIM clash' })
  async createClashSnag(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(bimClashIdParamSchema)) params: BimClashIdParam,
    @Body(new ZodValidationPipe(createSnagFromClashSchema)) body: CreateSnagFromClashInput,
  ) {
    return createSnagFromClash(
      this.db,
      params.tenantId,
      user.id,
      params.projectId,
      params.clashId,
      body,
    );
  }

  @Get('point-clouds')
  @RequirePermission('bim:read')
  @ApiOperation({ summary: 'List point clouds' })
  async listPointClouds(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<BimModelIdParam, 'tenantId' | 'projectId'>,
  ) {
    return {
      pointClouds: await listBimPointClouds(this.db, params.tenantId, user.id, params.projectId),
    };
  }

  @Post('point-clouds')
  @RequirePermission('bim:manage')
  @ApiOperation({ summary: 'Create a point cloud from an uploaded XYZ/PTS file' })
  async createPointCloud(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<BimModelIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createBimPointCloudSchema)) body: CreateBimPointCloudInput,
  ) {
    return {
      pointCloud: await this.bim.createAndImportPointCloud(
        params.tenantId,
        user.id,
        params.projectId,
        body,
      ),
    };
  }

  @Get('point-clouds/:pointCloudId/file')
  @RequirePermission('bim:read')
  @ApiOperation({ summary: 'Create a short-lived download URL for the point cloud file' })
  async downloadPointCloudFile(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(bimPointCloudIdParamSchema)) params: BimPointCloudIdParam,
  ) {
    return {
      download: await this.bim.createPointCloudFileDownload(
        params.tenantId,
        user.id,
        params.projectId,
        params.pointCloudId,
      ),
    };
  }

  @Delete('point-clouds/:pointCloudId')
  @RequirePermission('bim:manage')
  @HttpCode(204)
  @ApiOperation({ summary: 'Soft-delete a point cloud' })
  async removePointCloud(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(bimPointCloudIdParamSchema)) params: BimPointCloudIdParam,
  ): Promise<void> {
    await deleteBimPointCloud(
      this.db,
      params.tenantId,
      user.id,
      params.projectId,
      params.pointCloudId,
    );
  }

  @Get('progress-renders')
  @RequirePermission('bim:read')
  @ApiOperation({ summary: 'List 4D progress renders' })
  async listProgressRenders(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<BimModelIdParam, 'tenantId' | 'projectId'>,
  ) {
    return {
      renders: await listBimProgressRenders(this.db, params.tenantId, user.id, params.projectId),
    };
  }

  @Post('progress-renders')
  @RequirePermission('bim:manage')
  @ApiOperation({ summary: 'Generate a 4D progress animation from the timeline' })
  async createProgressRender(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<BimModelIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createBimProgressRenderSchema)) body: CreateBimProgressRenderInput,
  ) {
    return {
      render: await this.bim.createAndRenderProgress(
        params.tenantId,
        user.id,
        params.projectId,
        body,
      ),
    };
  }

  @Get('progress-renders/:renderId')
  @RequirePermission('bim:read')
  @ApiOperation({ summary: 'Get a 4D progress render' })
  async getProgressRender(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(bimProgressRenderIdParamSchema)) params: BimProgressRenderIdParam,
  ) {
    return {
      render: await getBimProgressRender(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.renderId,
      ),
    };
  }

  @Get('progress-renders/:renderId/download')
  @RequirePermission('bim:read')
  @ApiOperation({ summary: 'Create a short-lived download URL for a 4D render' })
  async downloadProgressRender(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(bimProgressRenderIdParamSchema)) params: BimProgressRenderIdParam,
  ) {
    return {
      download: await this.bim.createProgressRenderDownload(
        params.tenantId,
        user.id,
        params.projectId,
        params.renderId,
      ),
    };
  }
}
