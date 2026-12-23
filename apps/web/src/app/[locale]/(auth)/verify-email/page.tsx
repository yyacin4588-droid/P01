'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button, Field, FieldError, Input, Label, Skeleton } from '@p01/ui';
import { Link } from '@/i18n/navigation';
import { useAuthErrorMessage } from '@/lib/auth-errors';
import { authClient } from '@/lib/auth-client';
import { SITE_URL } from '@/lib/config';
import { safeNextPath, splitLocalePath } from '@/lib/redirect';

const resendSchema = z.object({
  email: z.email(),
});

type ResendValues = z.infer<typeof resendSchema>;

function VerifyEmailContent() {
  const t = useTranslations('auth');
  const locale = useLocale();
  const searchParams = useSearchParams();
  const verified = searchParams.get('verified') === '1';
  const next = safeNextPath(searchParams.get('next'), '/');
  const target = splitLocalePath(next);
  const emailParam = searchParams.get('email')?.trim() ?? '';
  const errorParam = searchParams.get('error');
  const [authError, setAuthError] = useState<{ code?: string; status?: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resent, setResent] = useState(false);
  const messageFor = useAuthErrorMessage();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResendValues>({
    resolver: zodResolver(resendSchema),
    defaultValues: { email: emailParam },
    shouldFocusError: true,
    shouldUnregister: false,
  });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitting(true);
    setAuthError(null);
    setResent(false);
    try {
      const result = await authClient.sendVerificationEmail({
        email: values.email,
        callbackURL: `${SITE_URL}/${locale}/verify-email?verified=1`,
      });
      if (result.error) {
        setAuthError({ code: result.error.code, status: result.error.status });
        return;
      }
      setResent(true);
    } catch {
      setAuthError({ code: 'NETWORK_ERROR' });
    } finally {
      setSubmitting(false);
    }
  });

  if (verified) {
    return (
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">{t('verifyEmailSuccessTitle')}</h1>
          <p className="text-sm leading-6 text-muted-foreground">{t('verifyEmailSuccessBody')}</p>
        </div>
        <Link
          href={target.href}
          locale={target.locale}
          className="inline-flex h-9 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t('verifyEmailContinue')}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">{t('verifyEmailTitle')}</h1>
        <p className="text-sm leading-6 text-muted-foreground">{t('verifyEmailSubtitle')}</p>
      </div>

      {errorParam ? (
        <div
          role="alert"
          className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {t('verifyEmailInvalid')}
        </div>
      ) : null}

      <div className="space-y-4 border-t border-border pt-5">
        <p className="text-sm font-medium">{t('verifyEmailResendPrompt')}</p>

        <form
          onSubmit={(event) => {
            void onSubmit(event);
          }}
          className="space-y-4"
          noValidate
          aria-busy={submitting}
        >
          <Field>
            <Label htmlFor="email">{t('email')}</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              enterKeyHint="send"
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? 'email-error' : undefined}
              {...register('email')}
            />
            <FieldError id="email-error">
              {errors.email ? (emailParam ? t('emailHint') : t('verifyEmailMissingEmail')) : null}
            </FieldError>
          </Field>

          {resent ? (
            <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-foreground">
              {t('verifyEmailResendSuccess')}
            </p>
          ) : null}

          {authError ? (
            <div
              role="alert"
              className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              <p>{messageFor(authError)}</p>
              <p className="mt-1 text-xs leading-5 text-destructive/90">
                {t('verifyEmailResendFailureHint')}
              </p>
            </div>
          ) : null}

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? t('verifyEmailResending') : t('verifyEmailResendSubmit')}
          </Button>
        </form>
      </div>

      <p className="text-sm text-muted-foreground">
        <Link href="/sign-in" className="font-medium text-primary hover:underline">
          {t('backToSignIn')}
        </Link>
      </p>
    </div>
  );
}

function VerifyEmailFallback() {
  const common = useTranslations('common');
  return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-9 w-full" />
      <span className="sr-only">{common('loading')}</span>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<VerifyEmailFallback />}>
      <VerifyEmailContent />
    </Suspense>
  );
}
