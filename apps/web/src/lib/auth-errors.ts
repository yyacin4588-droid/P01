'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

interface AuthErrorLike {
  readonly code?: string;
  readonly status?: number;
}

export function useAuthErrorMessage(): (error: AuthErrorLike | null) => string {
  const auth = useTranslations('auth');
  const errors = useTranslations('errors');

  return useCallback(
    (error: AuthErrorLike | null): string => {
      if (!error) {
        return errors('generic');
      }
      if (error.status === 429 || error.code === 'TOO_MANY_REQUESTS') {
        return errors('rateLimited');
      }
      if (error.code === 'USER_ALREADY_EXISTS' || error.code === 'EMAIL_ALREADY_EXISTS') {
        return auth('emailTaken');
      }
      if (
        error.code === 'PASSWORD_TOO_SHORT' ||
        error.code === 'PASSWORD_TOO_LONG' ||
        error.code === 'INVALID_PASSWORD'
      ) {
        return auth('passwordHint');
      }
      if (
        error.code === 'INVALID_EMAIL_OR_PASSWORD' ||
        error.code === 'INVALID_EMAIL' ||
        error.code === 'USER_NOT_FOUND'
      ) {
        return auth('invalidCredentials');
      }
      if (error.code === 'INVALID_CODE' || error.code === 'INVALID_TWO_FACTOR_COOKIE') {
        return auth('mfaInvalid');
      }
      if (error.code === 'EMAIL_ALREADY_VERIFIED') {
        return auth('emailAlreadyVerified');
      }
      if (error.code === 'INVALID_TOKEN' || error.code === 'TOKEN_EXPIRED') {
        return auth('resetLinkInvalid');
      }
      return errors('generic');
    },
    [auth, errors],
  );
}
