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

const signInSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

type SignInValues = z.infer<typeof signInSchema>;

function SignInForm() {
  const t = useTranslations('auth');
  const common = useTranslations('common');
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
  } = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
    shouldFocusError: true,
    shouldUnregister: false,
  });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitting(true);
    setAuthError(null);
    try {
      const result = await authClient.signIn.email({
        email: values.email,
        password: values.password,
        rememberMe: true,
      });
      if (result.error) {
        setAuthError({ code: result.error.code, status: result.error.status });
        return;
      }
      const data = result.data;
      if (data && 'twoFactorRedirect' in data && data.twoFactorRedirect) {
        router.push(`/two-factor?next=${encodeURIComponent(next)}`);
        return;
      }
      const signedInUser = (data as { user?: { emailVerified?: boolean } } | null)?.user;
      if (signedInUser?.emailVerified === false) {
        router.replace(
          `/verify-email?email=${encodeURIComponent(values.email)}&next=${encodeURIComponent(next)}`,
        );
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
        <h1 className="text-2xl font-semibold tracking-tight">{t('signInTitle')}</h1>
        <p className="text-sm text-muted-foreground">{t('signInSubtitle')}</p>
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
            enterKeyHint="next"
            autoFocus
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? 'email-error' : undefined}
            {...register('email')}
          />
          <FieldError id="email-error">{errors.email ? t('emailHint') : null}</FieldError>
        </Field>

        <Field>
          <Label htmlFor="password">{t('password')}</Label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            enterKeyHint="done"
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={errors.password ? 'password-error' : undefined}
            {...register('password')}
          />
          <FieldError id="password-error">{errors.password ? common('required') : null}</FieldError>
        </Field>

        <div className="flex justify-end">
          <Link
            href="/forgot-password"
            className="rounded-sm text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t('forgotPasswordLink')}
          </Link>
        </div>

        {authError ? (
          <div
            role="alert"
            className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            <p>{messageFor(authError)}</p>
            <p className="mt-1 text-xs leading-5 text-destructive/90">{t('signInFailureHint')}</p>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? t('signingIn') : t('submitSignIn')}
          </Button>
          <p role="status" aria-live="polite" className="min-h-4 text-xs text-muted-foreground">
            {submitting ? t('signInWaiting') : ''}
          </p>
        </div>
      </form>

      <div className="space-y-2 border-t border-border pt-4">
        <p className="text-sm text-muted-foreground">
          {t('noAccount')}{' '}
          <Link href="/sign-up" className="font-medium text-primary hover:underline">
            {t('createAccount')}
          </Link>
        </p>
        <p className="text-xs leading-5 text-muted-foreground">{t('signUpDisabledHint')}</p>
      </div>
    </div>
  );
}

function SignInFallback() {
  const common = useTranslations('common');
  return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-9 w-full" />
      <span className="sr-only">{common('loading')}</span>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={<SignInFallback />}>
      <SignInForm />
    </Suspense>
  );
}
