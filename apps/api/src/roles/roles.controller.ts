import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { createRole, deleteRole, listRoles, updateRole } from '@p01/db';
import {
  createRoleSchema,
  roleIdParamSchema,
  tenantIdParamSchema,
  updateRoleSchema,
  type CreateRoleInput as CreateRolePayload,
  type RoleIdParam,
  type TenantIdParam,
  type UpdateRoleInput as UpdateRolePayload,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

@ApiTags('roles')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/roles')
@UseGuards(SessionGuard, TenantAccessGuard)
export class RolesController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('role:read')
  @ApiOperation({ summary: 'List tenant roles and their permission bundles' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantIdParamSchema)) params: TenantIdParam,
  ) {
    return { items: await listRoles(this.db, params.tenantId, user.id) };
  }

  @Post()
  @RequirePermission('role:manage')
  @ApiOperation({ summary: 'Create a custom tenant role' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantIdParamSchema)) params: TenantIdParam,
    @Body(new ZodValidationPipe(createRoleSchema)) body: CreateRolePayload,
  ) {
    return { role: await createRole(this.db, params.tenantId, user.id, body) };
  }

  @Patch(':roleId')
  @RequirePermission('role:manage')
  @ApiOperation({ summary: 'Update a custom tenant role' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(roleIdParamSchema)) params: RoleIdParam,
    @Body(new ZodValidationPipe(updateRoleSchema)) body: UpdateRolePayload,
  ) {
    return {
      role: await updateRole(this.db, params.tenantId, user.id, params.roleId, body),
    };
  }

  @Delete(':roleId')
  @RequirePermission('role:manage')
  @ApiOperation({ summary: 'Soft delete an unused custom tenant role' })
  async remove(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(roleIdParamSchema)) params: RoleIdParam,
  ): Promise<{ removed: true }> {
    await deleteRole(this.db, params.tenantId, user.id, params.roleId);
    return { removed: true };
  }
}
