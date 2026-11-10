export type ErrorCode =
  | 'AUTH_REQUIRED'
  | 'MFA_REQUIRED'
  | 'FORBIDDEN'
  | 'TENANT_NOT_FOUND'
  | 'TENANT_SLUG_TAKEN'
  | 'TENANT_SUSPENDED'
  | 'MEMBERSHIP_NOT_FOUND'
  | 'MEMBERSHIP_ALREADY_EXISTS'
  | 'USER_NOT_FOUND'
  | 'ROLE_NOT_FOUND'
  | 'ROLE_CODE_TAKEN'
  | 'ROLE_IN_USE'
  | 'SYSTEM_ROLE_IMMUTABLE'
  | 'LAST_OWNER_REQUIRED'
  | 'PERMISSION_NOT_FOUND'
  | 'DEPARTMENT_NOT_FOUND'
  | 'PROJECT_NOT_FOUND'
  | 'PROJECT_CODE_TAKEN'
  | 'PROJECT_MEMBER_EXISTS'
  | 'PROJECT_MEMBER_NOT_FOUND'
  | 'BUILDING_NOT_FOUND'
  | 'BUILDING_CODE_TAKEN'
  | 'FLOOR_NOT_FOUND'
  | 'FLOOR_CODE_TAKEN'
  | 'ZONE_NOT_FOUND'
  | 'ZONE_CODE_TAKEN'
  | 'ZONE_FLOOR_MISMATCH'
  | 'ROOM_NOT_FOUND'
  | 'ROOM_CODE_TAKEN'
  | 'LOT_NOT_FOUND'
  | 'LOT_CODE_TAKEN'
  | 'PARENT_NOT_FOUND'
  | 'NOTIFICATION_NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'INTERNAL_ERROR';

export class DomainError extends Error {
  readonly code: ErrorCode;
  readonly statusCode: number;
  readonly details?: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    message: string,
    statusCode: number,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function isDomainError(error: unknown): error is DomainError {
  return error instanceof DomainError;
}
