import {
  Body,
  Controller,
  Delete,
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
  addProjectMember,
  archiveProject,
  createProject,
  getProject,
  getProjectStructure,
  listProjectMembers,
  listProjects,
  removeProjectMember,
  updateProject,
  updateProjectMember,
} from '@p01/db';
import {
  addProjectMemberSchema,
  createProjectSchema,
  listProjectsQuerySchema,
  projectIdParamSchema,
  projectMembershipIdParamSchema,
  updateProjectMemberSchema,
  updateProjectSchema,
  type AddProjectMemberInput as AddProjectMemberPayload,
  type CreateProjectInput as CreateProjectPayload,
  type ListProjectsQuery,
  type ProjectIdParam,
  type ProjectMembershipIdParam,
  type UpdateProjectInput as UpdateProjectPayload,
  type UpdateProjectMemberInput as UpdateProjectMemberPayload,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

@ApiTags('projects')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects')
@UseGuards(SessionGuard, TenantAccessGuard)
export class ProjectsController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('project:read')
  @ApiOperation({ summary: 'List projects visible to the authenticated user' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectIdParamSchema.pick({ tenantId: true })))
    params: Pick<ProjectIdParam, 'tenantId'>,
    @Query(new ZodValidationPipe(listProjectsQuerySchema)) query: ListProjectsQuery,
  ) {
    return listProjects(this.db, params.tenantId, user.id, query);
  }

  @Post()
  @RequirePermission('project:create')
  @ApiOperation({ summary: 'Create a project and assign the creator as project manager' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectIdParamSchema.pick({ tenantId: true })))
    params: Pick<ProjectIdParam, 'tenantId'>,
    @Body(new ZodValidationPipe(createProjectSchema)) body: CreateProjectPayload,
  ) {
    return { project: await createProject(this.db, params.tenantId, user.id, body) };
  }

  @Get(':projectId')
  @RequirePermission('project:read')
  @ApiOperation({ summary: 'Get a project' })
  async get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectIdParamSchema)) params: ProjectIdParam,
  ) {
    return { project: await getProject(this.db, params.tenantId, user.id, params.projectId) };
  }

  @Patch(':projectId')
  @RequirePermission('project:update')
  @ApiOperation({ summary: 'Update a project' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectIdParamSchema)) params: ProjectIdParam,
    @Body(new ZodValidationPipe(updateProjectSchema)) body: UpdateProjectPayload,
  ) {
    return {
      project: await updateProject(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Delete(':projectId')
  @RequirePermission('project:delete')
  @ApiOperation({ summary: 'Archive a project' })
  async archive(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectIdParamSchema)) params: ProjectIdParam,
  ): Promise<{ archived: true }> {
    await archiveProject(this.db, params.tenantId, user.id, params.projectId);
    return { archived: true };
  }

  @Get(':projectId/structure')
  @RequirePermission('project:read')
  @ApiOperation({ summary: 'Get the building, floor, zone, room and lot hierarchy' })
  async structure(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectIdParamSchema)) params: ProjectIdParam,
  ) {
    return {
      structure: await getProjectStructure(this.db, params.tenantId, user.id, params.projectId),
    };
  }

  @Get(':projectId/members')
  @RequirePermission('project:read')
  @ApiOperation({ summary: 'List the members assigned to a project' })
  async members(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectIdParamSchema)) params: ProjectIdParam,
  ) {
    return {
      items: await listProjectMembers(this.db, params.tenantId, user.id, params.projectId),
    };
  }

  @Post(':projectId/members')
  @RequirePermission('project:manage_members')
  @ApiOperation({ summary: 'Assign a tenant member to a project' })
  async addMember(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectIdParamSchema)) params: ProjectIdParam,
    @Body(new ZodValidationPipe(addProjectMemberSchema)) body: AddProjectMemberPayload,
  ) {
    return {
      member: await addProjectMember(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Patch(':projectId/members/:projectMembershipId')
  @RequirePermission('project:manage_members')
  @ApiOperation({ summary: 'Update a project member role' })
  async updateMember(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectMembershipIdParamSchema))
    params: ProjectMembershipIdParam,
    @Body(new ZodValidationPipe(updateProjectMemberSchema))
    body: UpdateProjectMemberPayload,
  ) {
    return {
      member: await updateProjectMember(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.projectMembershipId,
        body,
      ),
    };
  }

  @Delete(':projectId/members/:projectMembershipId')
  @RequirePermission('project:manage_members')
  @ApiOperation({ summary: 'Remove a member from a project' })
  async removeMember(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectMembershipIdParamSchema))
    params: ProjectMembershipIdParam,
  ): Promise<{ removed: true }> {
    await removeProjectMember(
      this.db,
      params.tenantId,
      user.id,
      params.projectId,
      params.projectMembershipId,
    );
    return { removed: true };
  }
}
