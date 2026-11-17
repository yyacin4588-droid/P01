import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  listWhatsAppMessagesQuerySchema,
  sendWhatsAppSchema,
  upsertWhatsAppConfigSchema,
  type ListWhatsAppMessagesQuery,
  type SendWhatsAppInput,
  type UpsertWhatsAppConfigInput,
} from '@p01/schemas';
import { z } from 'zod';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { RATE_LIMITS } from '../common/rate-limits.js';
import { WhatsAppService } from './whatsapp.service.js';

const tenantParamSchema = z.object({ tenantId: z.uuid() });
type TenantParam = z.infer<typeof tenantParamSchema>;

@ApiTags('whatsapp')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/whatsapp')
@UseGuards(SessionGuard, TenantAccessGuard)
export class WhatsAppController {
  constructor(@Inject(WhatsAppService) private readonly whatsapp: WhatsAppService) {}

  @Get('config')
  @RequirePermission('tenant:update')
  @ApiOperation({ summary: 'Read the tenant WhatsApp Business configuration' })
  async config(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantParamSchema)) params: TenantParam,
  ) {
    return { config: await this.whatsapp.getConfig(params.tenantId, user.id) };
  }

  @Put('config')
  @RequirePermission('tenant:update')
  @ApiOperation({ summary: 'Create or update the WhatsApp Business configuration' })
  async upsertConfig(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantParamSchema)) params: TenantParam,
    @Body(new ZodValidationPipe(upsertWhatsAppConfigSchema)) body: UpsertWhatsAppConfigInput,
  ) {
    return {
      config: await this.whatsapp.upsertConfig(params.tenantId, user.id, {
        phoneNumberId: body.phoneNumberId,
        businessAccountId: body.businessAccountId,
        displayPhone: body.displayPhone,
        accessToken: body.accessToken,
        templateNamespace: body.templateNamespace ?? null,
        isActive: body.isActive,
      }),
    };
  }

  @Delete('config')
  @RequirePermission('tenant:update')
  @ApiOperation({ summary: 'Disable and archive the WhatsApp Business configuration' })
  async deleteConfig(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantParamSchema)) params: TenantParam,
  ) {
    await this.whatsapp.removeConfig(params.tenantId, user.id);
    return { archived: true };
  }

  @Get('messages')
  @RequirePermission('tenant:update')
  @ApiOperation({ summary: 'List inbound and outbound WhatsApp messages' })
  async messages(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantParamSchema)) params: TenantParam,
    @Query(new ZodValidationPipe(listWhatsAppMessagesQuerySchema))
    query: ListWhatsAppMessagesQuery,
  ) {
    return {
      messages: await this.whatsapp.listMessages(params.tenantId, user.id, {
        direction: query.direction,
        limit: query.limit,
      }),
    };
  }

  @Post('send')
  @RequirePermission('tenant:update')
  @Throttle({ default: RATE_LIMITS.whatsapp })
  @ApiOperation({ summary: 'Send a WhatsApp text or approved template message' })
  async send(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantParamSchema)) params: TenantParam,
    @Body(new ZodValidationPipe(sendWhatsAppSchema)) body: SendWhatsAppInput,
  ) {
    return {
      message: await this.whatsapp.send(params.tenantId, user.id, {
        toPhone: body.toPhone,
        projectId: body.projectId ?? null,
        messageType: body.messageType,
        body: body.body,
        templateName: body.templateName,
        languageCode: body.languageCode,
        parameters: body.parameters,
      }),
    };
  }
}
