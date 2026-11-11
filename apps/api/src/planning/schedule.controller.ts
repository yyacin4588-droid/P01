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
  createScheduleActivity,
  createScheduleDependency,
  deleteScheduleDependency,
  getCriticalPath,
  getScheduleActivity,
  listScheduleActivities,
  listScheduleDependencies,
  updateScheduleActivity,
} from '@p01/db';
import {
  createScheduleActivitySchema,
  createScheduleDependencySchema,
  listScheduleActivitiesQuerySchema,
  scheduleActivityIdParamSchema,
  scheduleDependencyIdParamSchema,
  updateScheduleActivitySchema,
  type CreateScheduleActivityInput,
  type CreateScheduleDependencyInput,
  type ListScheduleActivitiesQuery,
  type ScheduleActivityIdParam,
  type ScheduleDependencyIdParam,
  type UpdateScheduleActivityInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = scheduleActivityIdParamSchema.pick({
  tenantId: true,
  projectId: true,
});

@ApiTags('planning')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/schedule')
@UseGuards(SessionGuard, TenantAccessGuard)
export class ScheduleController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get('activities')
  @RequirePermission('schedule:read')
  @ApiOperation({ summary: 'List schedule activities' })
  async listActivities(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<ScheduleActivityIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listScheduleActivitiesQuerySchema))
    query: ListScheduleActivitiesQuery,
  ) {
    return listScheduleActivities(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post('activities')
  @RequirePermission('schedule:manage')
  @ApiOperation({ summary: 'Create a schedule activity' })
  async createActivity(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<ScheduleActivityIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createScheduleActivitySchema))
    body: CreateScheduleActivityInput,
  ) {
    return {
      activity: await createScheduleActivity(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        body,
      ),
    };
  }

  @Get('activities/:activityId')
  @RequirePermission('schedule:read')
  @ApiOperation({ summary: 'Get a schedule activity' })
  async getActivity(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(scheduleActivityIdParamSchema)) params: ScheduleActivityIdParam,
  ) {
    return {
      activity: await getScheduleActivity(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.activityId,
      ),
    };
  }

  @Patch('activities/:activityId')
  @RequirePermission('schedule:manage')
  @ApiOperation({ summary: 'Update a schedule activity' })
  async updateActivity(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(scheduleActivityIdParamSchema)) params: ScheduleActivityIdParam,
    @Body(new ZodValidationPipe(updateScheduleActivitySchema))
    body: UpdateScheduleActivityInput,
  ) {
    return {
      activity: await updateScheduleActivity(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.activityId,
        body,
      ),
    };
  }

  @Get('dependencies')
  @RequirePermission('schedule:read')
  @ApiOperation({ summary: 'List schedule dependencies' })
  async listDependencies(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<ScheduleActivityIdParam, 'tenantId' | 'projectId'>,
  ) {
    return {
      dependencies: await listScheduleDependencies(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
      ),
    };
  }

  @Post('dependencies')
  @RequirePermission('schedule:manage')
  @ApiOperation({ summary: 'Create a schedule dependency' })
  async createDependency(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<ScheduleActivityIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createScheduleDependencySchema))
    body: CreateScheduleDependencyInput,
  ) {
    return {
      dependency: await createScheduleDependency(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        body,
      ),
    };
  }

  @Delete('dependencies/:dependencyId')
  @HttpCode(204)
  @RequirePermission('schedule:manage')
  @ApiOperation({ summary: 'Delete a schedule dependency' })
  async deleteDependency(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(scheduleDependencyIdParamSchema))
    params: ScheduleDependencyIdParam,
  ): Promise<void> {
    await deleteScheduleDependency(
      this.db,
      params.tenantId,
      user.id,
      params.projectId,
      params.dependencyId,
    );
  }

  @Get('critical-path')
  @RequirePermission('schedule:read')
  @ApiOperation({ summary: 'Compute the critical path' })
  async criticalPath(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<ScheduleActivityIdParam, 'tenantId' | 'projectId'>,
  ) {
    return {
      criticalPath: await getCriticalPath(this.db, params.tenantId, user.id, params.projectId),
    };
  }
}
