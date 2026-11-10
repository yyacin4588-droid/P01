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
import { safeNextPath } from '@/lib/redirect';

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
      router.replace(next);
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
      >
        <Field>
          <Label htmlFor="email">{t('email')}</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            autoFocus
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? 'email-error' : undefined}
            {...register('email')}
          />
          <FieldError id="email-error">{errors.email ? common('required') : null}</FieldError>
        </Field>

        <Field>
          <Label htmlFor="password">{t('password')}</Label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={errors.password ? 'password-error' : undefined}
            {...register('password')}
          />
          <FieldError id="password-error">{errors.password ? common('required') : null}</FieldError>
        </Field>

        {authError ? (
          <p
            role="alert"
            className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {messageFor(authError)}
          </p>
        ) : null}

        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? t('signingIn') : t('submitSignIn')}
        </Button>
      </form>

      <p className="text-sm text-muted-foreground">
        {t('noAccount')}{' '}
        <Link href="/sign-up" className="font-medium text-primary hover:underline">
          {t('createAccount')}
        </Link>
      </p>
      <p className="text-xs text-muted-foreground">{t('signUpDisabledHint')}</p>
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
