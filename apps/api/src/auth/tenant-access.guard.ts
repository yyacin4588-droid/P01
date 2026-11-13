import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { getMembershipContext } from '@p01/db';
import { uuidSchema } from '@p01/schemas';
import { roleRequiresMfa, type PermissionKey } from '@p01/shared';
import { REQUIRED_PERMISSION, type AuthenticatedRequest } from './decorators.js';
import { AuthService } from './auth.service.js';

@Injectable()
export class TenantAccessGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(AuthService) private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.auth) {
      throw new ForbiddenException({
        code: 'AUTH_REQUIRED',
        message: 'Authentication is required',
      });
    }

    const tenantId = request.params.tenantId;
    if (typeof tenantId !== 'string' || tenantId.length === 0) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'A tenant context is required',
      });
    }
    if (!uuidSchema.safeParse(tenantId).success) {
      throw new BadRequestException({
        code: 'VALIDATION_FAILED',
        message: 'A valid tenant identifier is required',
      });
    }

    const permission = this.reflector.getAllAndOverride<
      PermissionKey | readonly PermissionKey[] | undefined
    >(REQUIRED_PERMISSION, [context.getHandler(), context.getClass()]);
    if (!permission) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'This endpoint does not declare a permission and is denied by default',
      });
    }
    const requiredPermissions: readonly PermissionKey[] = Array.isArray(permission)
      ? permission
      : [permission];

    if (request.apiKey && request.apiKey.tenantId !== tenantId) {
      throw new ForbiddenException({
        code: 'API_KEY_TENANT_MISMATCH',
        message: 'The API key does not belong to this tenant',
      });
    }

    const membership = await getMembershipContext(
      this.authService.database,
      tenantId,
      request.auth.user.id,
    );

    if (membership.tenantStatus !== 'active') {
      throw new ForbiddenException({
        code: 'TENANT_SUSPENDED',
        message: 'This tenant is not active',
        details: { status: membership.tenantStatus },
      });
    }

    if (request.apiKey) {
      const scopes = request.apiKey.scopes;
      const allowed = requiredPermissions.some(
        (required) => scopes.includes(required) && membership.permissions.includes(required),
      );
      if (!allowed) {
        throw new ForbiddenException({
          code: 'FORBIDDEN',
          message: 'The API key does not grant the required scope',
          details: { permissions: requiredPermissions, scopes },
        });
      }
      request.tenant = membership;
      return true;
    }

    if (roleRequiresMfa(membership.roles) && !request.auth.user.twoFactorEnabled) {
      throw new ForbiddenException({
        code: 'MFA_REQUIRED',
        message: 'Multi-factor authentication must be enabled for your role',
        details: { roles: membership.roles },
      });
    }

    if (!requiredPermissions.some((required) => membership.permissions.includes(required))) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'You do not have the required permission',
        details: { permissions: requiredPermissions },
      });
    }

    request.tenant = membership;
    return true;
  }
}
