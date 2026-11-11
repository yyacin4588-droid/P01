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
import { completeTask, createTask, getTask, listTasks, updateTask } from '@p01/db';
import {
  createTaskSchema,
  listTasksQuerySchema,
  taskIdParamSchema,
  updateTaskSchema,
  type CreateTaskInput,
  type ListTasksQuery,
  type TaskIdParam,
  type UpdateTaskInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = taskIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('tasks')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/tasks')
@UseGuards(SessionGuard, TenantAccessGuard)
export class TasksController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('task:read')
  @ApiOperation({ summary: 'List project tasks' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<TaskIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listTasksQuerySchema)) query: ListTasksQuery,
  ) {
    return listTasks(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('task:manage')
  @ApiOperation({ summary: 'Create a task' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<TaskIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createTaskSchema)) body: CreateTaskInput,
  ) {
    return {
      task: await createTask(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Get(':taskId')
  @RequirePermission('task:read')
  @ApiOperation({ summary: 'Get a task' })
  async get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(taskIdParamSchema)) params: TaskIdParam,
  ) {
    return {
      task: await getTask(this.db, params.tenantId, user.id, params.projectId, params.taskId),
    };
  }

  @Patch(':taskId')
  @RequirePermission('task:manage')
  @ApiOperation({ summary: 'Update a task' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(taskIdParamSchema)) params: TaskIdParam,
    @Body(new ZodValidationPipe(updateTaskSchema)) body: UpdateTaskInput,
  ) {
    return {
      task: await updateTask(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.taskId,
        body,
      ),
    };
  }

  @Post(':taskId/complete')
  @RequirePermission('task:manage')
  @ApiOperation({ summary: 'Mark a task as completed' })
  async complete(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(taskIdParamSchema)) params: TaskIdParam,
  ) {
    return {
      task: await completeTask(this.db, params.tenantId, user.id, params.projectId, params.taskId),
    };
  }
}
