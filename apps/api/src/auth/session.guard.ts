import {
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { authenticateApiKey } from '@p01/db';
import { toHeaders } from '../common/http.js';
import { ALLOW_UNVERIFIED_EMAIL, type AuthenticatedRequest } from './decorators.js';
import { AuthService } from './auth.service.js';

function readApiKeyToken(headers: AuthenticatedRequest['headers']): string | null {
  const headerKey = headers['x-api-key'];
  if (typeof headerKey === 'string' && headerKey.startsWith('p01_')) {
    return headerKey.trim();
  }
  const authorization = headers.authorization;
  if (typeof authorization === 'string') {
    const match = /^Bearer\s+(p01_\S+)$/i.exec(authorization.trim());
    if (match?.[1]) {
      return match[1];
    }
  }
  return null;
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    const apiKeyToken = readApiKeyToken(request.headers);
    if (apiKeyToken) {
      const tenantId = request.params.tenantId;
      if (typeof tenantId !== 'string' || tenantId.length === 0) {
        throw new UnauthorizedException({
          code: 'API_KEY_TENANT_REQUIRED',
          message: 'API keys can only access tenant-scoped endpoints',
        });
      }
      const principal = await authenticateApiKey(this.authService.database, apiKeyToken);
      if (!principal) {
        throw new UnauthorizedException({
          code: 'API_KEY_INVALID',
          message: 'The API key is invalid, expired or revoked',
        });
      }
      request.apiKey = principal;
      request.auth = {
        user: {
          id: principal.userId,
          email: '',
          name: `API key ${principal.apiKeyId.slice(0, 8)}`,
          emailVerified: true,
          twoFactorEnabled: true,
        },
        session: {
          id: principal.apiKeyId,
          userId: principal.userId,
          expiresAt: new Date(Date.now() + 60_000),
        },
      };
      return true;
    }

    const session = await this.authService.getSession(toHeaders(request.headers));
    if (!session) {
      throw new UnauthorizedException({
        code: 'AUTH_REQUIRED',
        message: 'Authentication is required',
      });
    }
    const allowUnverified = this.reflector.getAllAndOverride<boolean>(ALLOW_UNVERIFIED_EMAIL, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (session.user.emailVerified === false && !allowUnverified) {
      throw new ForbiddenException({
        code: 'EMAIL_VERIFICATION_REQUIRED',
        message: 'Verify your email address before accessing the workspace',
      });
    }
    request.auth = session;
    return true;
  }
}
