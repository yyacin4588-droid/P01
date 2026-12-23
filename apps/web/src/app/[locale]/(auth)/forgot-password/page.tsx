'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button, Field, FieldError, Input, Label } from '@p01/ui';
import { Link } from '@/i18n/navigation';
import { useAuthErrorMessage } from '@/lib/auth-errors';
import { authClient } from '@/lib/auth-client';
import { SITE_URL } from '@/lib/config';

const forgotPasswordSchema = z.object({
  email: z.email(),
});

type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;

export default function ForgotPasswordPage() {
  const t = useTranslations('auth');
  const locale = useLocale();
  const [authError, setAuthError] = useState<{ code?: string; status?: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const messageFor = useAuthErrorMessage();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
    shouldFocusError: true,
    shouldUnregister: false,
  });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitting(true);
    setAuthError(null);
    try {
      const result = await authClient.requestPasswordReset({
        email: values.email,
        redirectTo: `${SITE_URL}/${locale}/reset-password`,
      });
      if (result.error) {
        setAuthError({ code: result.error.code, status: result.error.status });
        return;
      }
      setSent(true);
    } catch {
      setAuthError({ code: 'NETWORK_ERROR' });
    } finally {
      setSubmitting(false);
    }
  });

  if (sent) {
    return (
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">{t('forgotPasswordSentTitle')}</h1>
          <p className="text-sm leading-6 text-muted-foreground">{t('forgotPasswordSentBody')}</p>
        </div>
        <Link
          href="/sign-in"
          className="inline-flex h-9 w-full items-center justify-center rounded-md border border-border bg-background px-4 text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t('backToSignIn')}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">{t('forgotPasswordTitle')}</h1>
        <p className="text-sm leading-6 text-muted-foreground">{t('forgotPasswordSubtitle')}</p>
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
          <Label htmlFor="email">{t('email')}</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            enterKeyHint="send"
            autoFocus
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? 'email-error' : undefined}
            {...register('email')}
          />
          <FieldError id="email-error">{errors.email ? t('emailHint') : null}</FieldError>
        </Field>

        {authError ? (
          <div
            role="alert"
            className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            <p>{messageFor(authError)}</p>
            <p className="mt-1 text-xs leading-5 text-destructive/90">
              {t('forgotPasswordFailureHint')}
            </p>
          </div>
        ) : null}

        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? t('forgotPasswordSending') : t('forgotPasswordSubmit')}
        </Button>
      </form>

      <p className="text-sm text-muted-foreground">
        <Link href="/sign-in" className="font-medium text-primary hover:underline">
          {t('backToSignIn')}
        </Link>
      </p>
    </div>
  );
}
