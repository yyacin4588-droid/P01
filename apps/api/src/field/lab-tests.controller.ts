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
  createLabTest,
  deleteLabTest,
  getLabTest,
  listLabTests,
  updateLabTest,
} from '@p01/db';
import {
  createLabTestSchema,
  labTestIdParamSchema,
  listLabTestsQuerySchema,
  updateLabTestSchema,
  type CreateLabTestInput,
  type LabTestIdParam,
  type ListLabTestsQuery,
  type UpdateLabTestInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = labTestIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('lab-tests')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/lab-tests')
@UseGuards(SessionGuard, TenantAccessGuard)
export class LabTestsController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('quality_check:read')
  @ApiOperation({ summary: 'List laboratory tests and material samples' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<LabTestIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listLabTestsQuerySchema)) query: ListLabTestsQuery,
  ) {
    return listLabTests(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('quality_check:create')
  @ApiOperation({ summary: 'Record a laboratory test' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<LabTestIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createLabTestSchema)) body: CreateLabTestInput,
  ) {
    return {
      labTest: await createLabTest(this.db, params.tenantId, user.id, params.projectId, body),
    };
  }

  @Get(':labTestId')
  @RequirePermission('quality_check:read')
  @ApiOperation({ summary: 'Get a laboratory test' })
  async get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(labTestIdParamSchema)) params: LabTestIdParam,
  ) {
    return {
      labTest: await getLabTest(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.labTestId,
      ),
    };
  }

  @Patch(':labTestId')
  @RequirePermission('quality_check:update')
  @ApiOperation({ summary: 'Update a laboratory test' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(labTestIdParamSchema)) params: LabTestIdParam,
    @Body(new ZodValidationPipe(updateLabTestSchema)) body: UpdateLabTestInput,
  ) {
    return {
      labTest: await updateLabTest(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.labTestId,
        body,
      ),
    };
  }

  @Delete(':labTestId')
  @RequirePermission('quality_check:update')
  @ApiOperation({ summary: 'Delete a laboratory test that has no recorded result' })
  async remove(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(labTestIdParamSchema)) params: LabTestIdParam,
  ) {
    await deleteLabTest(this.db, params.tenantId, user.id, params.projectId, params.labTestId);
    return { deleted: true };
  }
}
