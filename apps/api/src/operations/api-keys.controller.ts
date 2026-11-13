import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { createApiKey, listApiKeys, revokeApiKey } from '@p01/db';
import {
  apiKeyIdParamSchema,
  createApiKeySchema,
  listApiKeysQuerySchema,
  tenantIdParamSchema,
  type ApiKeyIdParam,
  type CreateApiKeyInput,
  type ListApiKeysQuery,
  type TenantIdParam,
} from '@p01/schemas';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

@ApiTags('api-keys')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/api-keys')
@UseGuards(SessionGuard, TenantAccessGuard)
export class ApiKeysController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @RequirePermission('admin:manage')
  @ApiOperation({ summary: 'List tenant API keys (metadata only)' })
  async list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantIdParamSchema)) params: TenantIdParam,
    @Query(new ZodValidationPipe(listApiKeysQuerySchema)) query: ListApiKeysQuery,
  ) {
    return listApiKeys(this.db, params.tenantId, user.id, {
      page: query.page,
      pageSize: query.pageSize,
      includeRevoked: query.includeRevoked === 'true',
    });
  }

  @Post()
  @RequirePermission('admin:manage')
  @ApiOperation({ summary: 'Create an API key; the token is returned once' })
  async create(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantIdParamSchema)) params: TenantIdParam,
    @Body(new ZodValidationPipe(createApiKeySchema)) body: CreateApiKeyInput,
  ) {
    return createApiKey(this.db, params.tenantId, user.id, body);
  }

  @Post(':apiKeyId/revoke')
  @RequirePermission('admin:manage')
  @ApiOperation({ summary: 'Revoke an API key' })
  async revoke(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(apiKeyIdParamSchema)) params: ApiKeyIdParam,
  ) {
    return {
      apiKey: await revokeApiKey(this.db, params.tenantId, user.id, params.apiKeyId),
    };
  }
}
