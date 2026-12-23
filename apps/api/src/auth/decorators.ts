import { SetMetadata, createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { ApiKeyPrincipal, MembershipContext } from '@p01/db';
import type { PermissionKey } from '@p01/shared';
import type { Request } from 'express';

export const REQUIRED_PERMISSION = 'p01:required_permission';
export const ALLOW_UNVERIFIED_EMAIL = 'p01:allow_unverified_email';

export const RequirePermission = (permission: PermissionKey | readonly PermissionKey[]) =>
  SetMetadata(REQUIRED_PERMISSION, permission);

export const AllowUnverifiedEmail = () => SetMetadata(ALLOW_UNVERIFIED_EMAIL, true);

export interface AuthUser {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly image?: string | null;
  readonly emailVerified?: boolean;
  readonly twoFactorEnabled?: boolean;
  readonly locale?: string;
}

export interface AuthSessionInfo {
  readonly user: AuthUser;
  readonly session: {
    readonly id: string;
    readonly userId: string;
    readonly expiresAt: Date | string;
  };
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthSessionInfo;
  tenant?: MembershipContext;
  apiKey?: ApiKeyPrincipal;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser => {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.auth) {
      throw new Error('CurrentUser used on an unauthenticated route');
    }
    return request.auth.user;
  },
);

export const CurrentTenant = createParamDecorator(
  (_data: unknown, context: ExecutionContext): MembershipContext => {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.tenant) {
      throw new Error('CurrentTenant used without tenant access guard');
    }
    return request.tenant;
  },
);
