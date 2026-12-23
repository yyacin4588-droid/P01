'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button, Field, FieldError, Input, Label, Skeleton } from '@p01/ui';
import { Link, useRouter } from '@/i18n/navigation';
import { useAuthErrorMessage } from '@/lib/auth-errors';
import { authClient } from '@/lib/auth-client';
import { safeNextPath, splitLocalePath } from '@/lib/redirect';

const twoFactorSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Invalid code'),
});

type TwoFactorValues = z.infer<typeof twoFactorSchema>;

function TwoFactorForm() {
  const t = useTranslations('auth');
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeNextPath(searchParams.get('next'), '/');
  const target = splitLocalePath(next);
  const [authError, setAuthError] = useState<{ code?: string; status?: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const messageFor = useAuthErrorMessage();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<TwoFactorValues>({
    resolver: zodResolver(twoFactorSchema),
    defaultValues: { code: '' },
    shouldFocusError: true,
    shouldUnregister: false,
  });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitting(true);
    setAuthError(null);
    try {
      const result = await authClient.twoFactor.verifyTotp({ code: values.code });
      if (result.error) {
        setAuthError({ code: result.error.code, status: result.error.status });
        return;
      }
      router.replace(target.href, target.locale ? { locale: target.locale } : undefined);
      router.refresh();
    } catch {
      setAuthError({ code: 'NETWORK_ERROR' });
    } finally {
      setSubmitting(false);
    }
  });

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">{t('mfaTitle')}</h1>
        <p className="text-sm text-muted-foreground">{t('mfaSubtitle')}</p>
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
          <Label htmlFor="code">{t('mfaCode')}</Label>
          <Input
            id="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            enterKeyHint="done"
            maxLength={6}
            autoFocus
            dir="ltr"
            className="text-center text-lg tracking-[0.4em] tabular"
            aria-invalid={errors.code ? true : undefined}
            aria-describedby={errors.code ? 'code-error' : undefined}
            {...register('code')}
          />
          <FieldError id="code-error">{errors.code ? t('mfaCodeHint') : null}</FieldError>
        </Field>

        {authError ? (
          <div
            role="alert"
            className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            <p>{messageFor(authError)}</p>
            <p className="mt-1 text-xs leading-5 text-destructive/90">
              {t('mfaFailureHint')}
            </p>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? t('verifying') : t('verify')}
          </Button>
          <p role="status" aria-live="polite" className="min-h-4 text-xs text-muted-foreground">
            {submitting ? t('mfaWaiting') : ''}
          </p>
        </div>
      </form>

      <div className="space-y-2 border-t border-border pt-4">
        <p className="text-sm text-muted-foreground">
          <Link href="/sign-in" className="font-medium text-primary hover:underline">
            {t('backToSignIn')}
          </Link>
        </p>
        <p className="text-xs leading-5 text-muted-foreground">{t('mfaRecoveryHint')}</p>
      </div>
    </div>
  );
}

export default function TwoFactorPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      }
    >
      <TwoFactorForm />
    </Suspense>
  );
}
