'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { ApiError, validationIssues } from './api';

export function useErrorMessage(): (error: unknown) => string {
  const t = useTranslations('errors');
  const codes = useTranslations('errors.codes');

  return useCallback(
    (error: unknown): string => {
      if (!(error instanceof ApiError)) {
        return t('generic');
      }
      if (error.code === 'NETWORK_ERROR') {
        return t('network');
      }
      if (error.status === 401) {
        return t('unauthorized');
      }
      if (error.status === 403) {
        return t('forbidden');
      }
      if (error.status === 429) {
        return t('rateLimited');
      }
      if (error.code === 'VALIDATION_FAILED') {
        return t('validation');
      }
      if (codes.has(error.code)) {
        return codes(error.code);
      }
      return t('generic');
    },
    [codes, t],
  );
}

export function useServerFieldErrors(): (
  error: unknown,
) => readonly { path: string; message: string }[] {
  const t = useTranslations('errors');
  return useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && error.code === 'VALIDATION_FAILED') {
        return validationIssues(error).map((issue) => ({
          path: issue.path,
          message: issue.message,
        }));
      }
      if (error instanceof ApiError && error.status === 403) {
        return [{ path: 'root', message: t('forbidden') }];
      }
      return [{ path: 'root', message: t('generic') }];
    },
    [t],
  );
}
