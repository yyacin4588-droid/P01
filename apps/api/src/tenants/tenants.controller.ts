import { Body, Controller, Get, Inject, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { createTenant, listTenantsForUser } from '@p01/db';
import {
  createTenantSchema,
  type CreateTenantInput as CreateTenantPayload,
} from '@p01/schemas';
import { CurrentUser, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DatabaseService } from '../core/database.service.js';

@ApiTags('tenants')
@ApiBearerAuth()
@Controller('api/v1/tenants')
@UseGuards(SessionGuard)
export class TenantsController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get()
  @ApiOperation({ summary: 'List tenants the authenticated user belongs to' })
  async list(@CurrentUser() user: AuthUser) {
    return { items: await listTenantsForUser(this.db, user.id) };
  }

  @Post()
  @ApiOperation({ summary: 'Create a tenant and become its owner' })
  async create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(createTenantSchema)) body: CreateTenantPayload,
  ) {
    const tenant = await createTenant(this.db, {
      userId: user.id,
      name: body.name,
      slug: body.slug,
      defaultLocale: body.defaultLocale,
      currency: body.currency,
      timezone: body.timezone,
    });
    return { tenant };
  }
}
