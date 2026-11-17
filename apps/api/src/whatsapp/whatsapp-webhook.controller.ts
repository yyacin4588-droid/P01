import {
  Controller,
  ForbiddenException,
  Get,
  Header,
  Headers,
  HttpCode,
  Inject,
  Post,
  Query,
  Req,
  type RawBodyRequest,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { RATE_LIMITS } from '../common/rate-limits.js';
import { WhatsAppService, type WhatsAppWebhookPayload } from './whatsapp.service.js';

@ApiTags('whatsapp-webhooks')
@Throttle({ default: RATE_LIMITS.whatsappWebhook })
@Controller('api/v1/webhooks/whatsapp')
export class WhatsAppWebhookController {
  constructor(@Inject(WhatsAppService) private readonly whatsapp: WhatsAppService) {}

  @Get()
  @Header('content-type', 'text/plain; charset=utf-8')
  @ApiOperation({ summary: 'Verify the Meta WhatsApp webhook subscription' })
  verify(@Query() query: Record<string, string | string[] | undefined>): string {
    const read = (key: string): string | undefined => {
      const value = query[key];
      return typeof value === 'string' ? value : undefined;
    };
    const challenge = this.whatsapp.verifyChallenge(
      read('hub.mode'),
      read('hub.verify_token'),
      read('hub.challenge'),
    );
    if (!challenge) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'WhatsApp webhook verification failed',
      });
    }
    return challenge;
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: 'Receive signed WhatsApp messages and delivery statuses' })
  async receive(
    @Req() request: RawBodyRequest<Request>,
    @Headers('x-hub-signature-256') signature: string | undefined,
  ) {
    if (!this.whatsapp.verifySignature(request.rawBody, signature)) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Invalid WhatsApp webhook signature',
      });
    }
    const payload = (request.body ?? {}) as WhatsAppWebhookPayload;
    return this.whatsapp.handleWebhook(payload);
  }
}
