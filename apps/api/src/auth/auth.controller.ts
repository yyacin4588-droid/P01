import { All, Controller, Inject, Req, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { sendWebResponse, toWebRequest } from '../common/http.js';
import { env } from '../config/env.js';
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
    // React Native strips the forbidden Origin header. Better Auth's CSRF
    // middleware requires a trusted Origin as soon as a request carries a
    // cookie (such as the two-factor challenge). Native requests identify
    // themselves with a custom header, which a cross-site browser form cannot
    // send and a cross-origin fetch cannot set without an allowed preflight.
    if (
      request.headers['x-p01-client'] === 'mobile' &&
      request.headers.origin === undefined &&
      request.headers.referer === undefined
    ) {
      request.headers.origin = env.apiPublicUrl;
    }
    const webResponse = await this.authService.instance.handler(toWebRequest(request));
    await sendWebResponse(webResponse, response);
  }
}
