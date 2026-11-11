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
import {
  createCertification,
  getCertification,
  listCertifications,
  transitionCertification,
  updateCertification,
} from '@p01/db';
import {
  certificationIdParamSchema,
  createCertificationSchema,
  listCertificationsQuerySchema,
  transitionCertificationSchema,
  updateCertificationSchema,
  type CertificationIdParam,
  type CreateCertificationInput,
  type ListCertificationsQuery,
  type TransitionCertificationInput,
  type UpdateCertificationInput,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

const projectParamsSchema = certificationIdParamSchema.pick({ tenantId: true, projectId: true });

@ApiTags('certifications')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/projects/:projectId/certifications')
@UseGuards(SessionGuard, TenantAccessGuard)
export class CertificationsController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('finance:read')
  @ApiOperation({ summary: 'List work certifications' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<CertificationIdParam, 'tenantId' | 'projectId'>,
    @Query(new ZodValidationPipe(listCertificationsQuerySchema)) query: ListCertificationsQuery,
  ) {
    return listCertifications(this.db, params.tenantId, user.id, params.projectId, query);
  }

  @Post()
  @RequirePermission('finance:manage')
  @ApiOperation({ summary: 'Create a work certification' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(projectParamsSchema))
    params: Pick<CertificationIdParam, 'tenantId' | 'projectId'>,
    @Body(new ZodValidationPipe(createCertificationSchema)) body: CreateCertificationInput,
  ) {
    return {
      certification: await createCertification(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        body,
      ),
    };
  }

  @Get(':certificationId')
  @RequirePermission('finance:read')
  @ApiOperation({ summary: 'Get a work certification' })
  async get(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(certificationIdParamSchema)) params: CertificationIdParam,
  ) {
    return {
      certification: await getCertification(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.certificationId,
      ),
    };
  }

  @Patch(':certificationId')
  @RequirePermission('finance:manage')
  @ApiOperation({ summary: 'Update a draft work certification' })
  async update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(certificationIdParamSchema)) params: CertificationIdParam,
    @Body(new ZodValidationPipe(updateCertificationSchema)) body: UpdateCertificationInput,
  ) {
    return {
      certification: await updateCertification(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.certificationId,
        body,
      ),
    };
  }

  @Post(':certificationId/transition')
  @RequirePermission('finance:manage')
  @ApiOperation({ summary: 'Submit, verify, reject or certify a work certification' })
  async transition(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(certificationIdParamSchema)) params: CertificationIdParam,
    @Body(new ZodValidationPipe(transitionCertificationSchema)) body: TransitionCertificationInput,
  ) {
    return {
      certification: await transitionCertification(
        this.db,
        params.tenantId,
        user.id,
        params.projectId,
        params.certificationId,
        body.status,
        body.note,
      ),
    };
  }
}
