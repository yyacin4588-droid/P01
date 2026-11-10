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
import { addMember, listMembers, removeMember, updateMember } from '@p01/db';
import {
  addMemberSchema,
  memberIdParamSchema,
  tenantIdParamSchema,
  updateMemberSchema,
  type AddMemberInput as AddMemberPayload,
  type MemberIdParam,
  type TenantIdParam,
  type UpdateMemberInput as UpdateMemberPayload,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

@ApiTags('members')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/members')
@UseGuards(SessionGuard, TenantAccessGuard)
export class MembersController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('member:read')
  @ApiOperation({ summary: 'List tenant members with their roles' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantIdParamSchema)) params: TenantIdParam,
  ) {
    return { items: await listMembers(this.db, params.tenantId, user.id) };
  }

  @Post()
  @RequirePermission('member:invite')
  @ApiOperation({ summary: 'Add a registered user to the tenant' })
  async add(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantIdParamSchema)) params: TenantIdParam,
    @Body(new ZodValidationPipe(addMemberSchema)) body: AddMemberPayload,
  ) {
    return { member: await addMember(this.db, params.tenantId, user.id, body) };
  }

  @Patch(':membershipId')
  @RequirePermission('member:manage')
  @ApiOperation({ summary: 'Update a member status, roles or department' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(memberIdParamSchema)) params: MemberIdParam,
    @Body(new ZodValidationPipe(updateMemberSchema)) body: UpdateMemberPayload,
  ) {
    return {
      member: await updateMember(this.db, params.tenantId, user.id, params.membershipId, body),
    };
  }

  @Delete(':membershipId')
  @RequirePermission('member:manage')
  @ApiOperation({ summary: 'Remove a member from the tenant' })
  async remove(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(memberIdParamSchema)) params: MemberIdParam,
  ): Promise<{ removed: true }> {
    await removeMember(this.db, params.tenantId, user.id, params.membershipId);
    return { removed: true };
  }
}
