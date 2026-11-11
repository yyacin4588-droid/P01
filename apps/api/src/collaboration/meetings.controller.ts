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
import { createMeeting, getMeeting, listMeetings, updateMeeting } from '@p01/db';
import {
  createMeetingSchema,
  listMeetingsQuerySchema,
  meetingIdParamSchema,
  updateMeetingSchema,
  type CreateMeetingInput,
  type ListMeetingsQuery,
  type MeetingIdParam,
  type UpdateMeetingInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = meetingIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('meetings')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/meetings')
@UseGuards(SessionGuard, TenantAccessGuard)
export class MeetingsController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('meeting:read')
  @ApiOperation({ summary: 'List project meetings' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<MeetingIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listMeetingsQuerySchema)) query: ListMeetingsQuery,
  ) {
    return listMeetings(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('meeting:manage')
  @ApiOperation({ summary: 'Schedule a meeting' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<MeetingIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createMeetingSchema)) body: CreateMeetingInput,
  ) {
    return {
      meeting: await createMeeting(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Get(':meetingId')
  @RequirePermission('meeting:read')
  @ApiOperation({ summary: 'Get a meeting' })
  async get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(meetingIdParamSchema)) params: MeetingIdParam,
  ) {
    return {
      meeting: await getMeeting(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.meetingId,
      ),
    };
  }

  @Patch(':meetingId')
  @RequirePermission('meeting:manage')
  @ApiOperation({ summary: 'Update a meeting or attach its minutes' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(meetingIdParamSchema)) params: MeetingIdParam,
    @Body(new ZodValidationPipe(updateMeetingSchema)) body: UpdateMeetingInput,
  ) {
    return {
      meeting: await updateMeeting(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.meetingId,
        body,
      ),
    };
  }
}
