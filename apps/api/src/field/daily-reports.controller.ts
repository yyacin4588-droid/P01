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
  createDailyReport,
  deleteDailyReport,
  getDailyReport,
  listDailyReports,
  updateDailyReport,
} from '@p01/db';
import {
  createDailyReportSchema,
  dailyReportIdParamSchema,
  listDailyReportsQuerySchema,
  updateDailyReportSchema,
  type CreateDailyReportInput,
  type DailyReportIdParam,
  type ListDailyReportsQuery,
  type UpdateDailyReportInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = dailyReportIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('daily-reports')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/daily-reports')
@UseGuards(SessionGuard, TenantAccessGuard)
export class DailyReportsController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('site_visit:read')
  @ApiOperation({ summary: 'List daily site reports' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<DailyReportIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listDailyReportsQuerySchema)) query: ListDailyReportsQuery,
  ) {
    return listDailyReports(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('site_visit:create')
  @ApiOperation({ summary: 'Create a daily site report' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<DailyReportIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createDailyReportSchema)) body: CreateDailyReportInput,
  ) {
    return {
      report: await createDailyReport(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Get(':reportId')
  @RequirePermission('site_visit:read')
  @ApiOperation({ summary: 'Get a daily site report' })
  async get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(dailyReportIdParamSchema)) params: DailyReportIdParam,
  ) {
    return {
      report: await getDailyReport(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.reportId,
      ),
    };
  }

  @Patch(':reportId')
  @RequirePermission('site_visit:update')
  @ApiOperation({ summary: 'Update a daily site report or move it through its workflow' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(dailyReportIdParamSchema)) params: DailyReportIdParam,
    @Body(new ZodValidationPipe(updateDailyReportSchema)) body: UpdateDailyReportInput,
  ) {
    return {
      report: await updateDailyReport(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.reportId,
        body,
      ),
    };
  }

  @Delete(':reportId')
  @HttpCode(204)
  @RequirePermission('site_visit:update')
  @ApiOperation({ summary: 'Delete a draft daily site report' })
  async remove(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(dailyReportIdParamSchema)) params: DailyReportIdParam,
  ): Promise<void> {
    await deleteDailyReport(
      this.db,
      params.tenantId,
      user.id,
      params.projectId,
      params.reportId,
    );
  }
}
