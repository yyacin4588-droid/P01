'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button, Field, FieldError, Input, Label, Skeleton } from '@p01/ui';
import { Link } from '@/i18n/navigation';
import { useAuthErrorMessage } from '@/lib/auth-errors';
import { authClient } from '@/lib/auth-client';

const resetPasswordSchema = z
  .object({
    newPassword: z
      .string()
      .min(12)
      .max(128)
      .regex(/[a-z]/, 'lowercase')
      .regex(/[A-Z]/, 'uppercase')
      .regex(/[0-9]/, 'digit'),
    confirmPassword: z.string().min(1),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: 'passwordsMismatch',
    path: ['confirmPassword'],
  });

type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

function ResetPasswordForm() {
  const t = useTranslations('auth');
  const common = useTranslations('common');
  const searchParams = useSearchParams();
  const token = searchParams.get('token')?.trim() ?? '';
  const [authError, setAuthError] = useState<{ code?: string; status?: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const messageFor = useAuthErrorMessage();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
    shouldFocusError: true,
    shouldUnregister: false,
  });

  const onSubmit = handleSubmit(async (values) => {
    if (!token) {
      return;
    }
    setSubmitting(true);
    setAuthError(null);
    try {
      const result = await authClient.resetPassword({
        token,
        newPassword: values.newPassword,
      });
      if (result.error) {
        setAuthError({ code: result.error.code, status: result.error.status });
        return;
      }
      setDone(true);
    } catch {
      setAuthError({ code: 'NETWORK_ERROR' });
    } finally {
      setSubmitting(false);
    }
  });

  if (done) {
    return (
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">
            {t('resetPasswordSuccessTitle')}
          </h1>
          <p className="text-sm leading-6 text-muted-foreground">{t('resetPasswordSuccessBody')}</p>
        </div>
        <Link
          href="/sign-in"
          className="inline-flex h-9 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t('submitSignIn')}
        </Link>
      </div>
    );
  }

  if (!token) {
    return (
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">{t('resetPasswordTitle')}</h1>
          <p className="text-sm leading-6 text-muted-foreground">{t('resetPasswordSubtitle')}</p>
        </div>
        <div
          role="alert"
          className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          <p>{t('resetPasswordMissingToken')}</p>
        </div>
        <Link
          href="/forgot-password"
          className="inline-flex h-9 w-full items-center justify-center rounded-md border border-border bg-background px-4 text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t('resetPasswordRequestNew')}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">{t('resetPasswordTitle')}</h1>
        <p className="text-sm leading-6 text-muted-foreground">{t('resetPasswordSubtitle')}</p>
      </div>

      <form
        onSubmit={(event) => {
          void onSubmit(event);
        }}
        className="space-y-4"
        noValidate
        aria-busy={submitting}
      >
        <Field>
          <Label htmlFor="newPassword">{t('newPassword')}</Label>
          <Input
            id="newPassword"
            type="password"
            autoComplete="new-password"
            enterKeyHint="next"
            autoFocus
            aria-invalid={errors.newPassword ? true : undefined}
            aria-describedby={
              errors.newPassword ? 'newPassword-hint newPassword-error' : 'newPassword-hint'
            }
            {...register('newPassword')}
          />
          <p id="newPassword-hint" className="text-xs text-muted-foreground">
            {t('passwordHint')}
          </p>
          <FieldError id="newPassword-error">
            {errors.newPassword ? t('passwordHint') : null}
          </FieldError>
        </Field>

        <Field>
          <Label htmlFor="confirmPassword">{t('confirmPassword')}</Label>
          <Input
            id="confirmPassword"
            type="password"
            autoComplete="new-password"
            enterKeyHint="done"
            aria-invalid={errors.confirmPassword ? true : undefined}
            aria-describedby={errors.confirmPassword ? 'confirmPassword-error' : undefined}
            {...register('confirmPassword')}
          />
          <FieldError id="confirmPassword-error">
            {errors.confirmPassword
              ? errors.confirmPassword.message === 'passwordsMismatch'
                ? t('passwordsMismatch')
                : common('required')
              : null}
          </FieldError>
        </Field>

        {authError ? (
          <div
            role="alert"
            className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            <p>{messageFor(authError)}</p>
            <p className="mt-1 text-xs leading-5 text-destructive/90">
              {t('resetPasswordFailureHint')}
            </p>
          </div>
        ) : null}

        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? t('resetPasswordSubmitting') : t('resetPasswordSubmit')}
        </Button>
      </form>

      <p className="text-sm text-muted-foreground">
        <Link href="/forgot-password" className="font-medium text-primary hover:underline">
          {t('resetPasswordRequestNew')}
        </Link>
      </p>
    </div>
  );
}

function ResetPasswordFallback() {
  const common = useTranslations('common');
  return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-9 w-full" />
      <span className="sr-only">{common('loading')}</span>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<ResetPasswordFallback />}>
      <ResetPasswordForm />
    </Suspense>
  );
}
