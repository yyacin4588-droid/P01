import { All, Controller, Inject, Req, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { sendWebResponse, toWebRequest } from '../common/http.js';
import { AuthService } from './auth.service.js';

/**
 * Mounts the Better Auth handler. The handler owns the complete /api/auth namespace:
 * sign-up, sign-in, sessions, two-factor enrollment and verification. Better Auth
 * applies its own stricter per-route rate limits, so the global throttler skips it.
 */
@ApiExcludeController()
@SkipThrottle()
@Controller()
export class AuthController {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  @All('api/auth/*path')
  async handle(@Req() request: Request, @Res() response: Response): Promise<void> {
    const webResponse = await this.authService.instance.handler(toWebRequest(request));
    await sendWebResponse(webResponse, response);
  }
}
