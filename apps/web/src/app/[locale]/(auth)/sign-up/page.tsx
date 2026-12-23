'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button, Field, FieldError, Input, Label } from '@p01/ui';
import { Link, useRouter } from '@/i18n/navigation';
import { useAuthErrorMessage } from '@/lib/auth-errors';
import { authClient } from '@/lib/auth-client';
import { SITE_URL } from '@/lib/config';

const signUpSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email(),
  password: z
    .string()
    .min(12)
    .max(128)
    .regex(/[a-z]/, 'lowercase')
    .regex(/[A-Z]/, 'uppercase')
    .regex(/[0-9]/, 'digit'),
});

type SignUpValues = z.infer<typeof signUpSchema>;

export default function SignUpPage() {
  const t = useTranslations('auth');
  const locale = useLocale();
  const router = useRouter();
  const [authError, setAuthError] = useState<{ code?: string; status?: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const messageFor = useAuthErrorMessage();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { name: '', email: '', password: '' },
    shouldFocusError: true,
    shouldUnregister: false,
  });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitting(true);
    setAuthError(null);
    try {
      const result = await authClient.signUp.email({
        name: values.name,
        email: values.email,
        password: values.password,
        callbackURL: `${SITE_URL}/${locale}/verify-email?verified=1`,
      });
      if (result.error) {
        setAuthError({ code: result.error.code, status: result.error.status });
        return;
      }
      router.replace(`/verify-email?email=${encodeURIComponent(values.email)}`);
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
        <h1 className="text-2xl font-semibold tracking-tight">{t('signUpTitle')}</h1>
        <p className="text-sm text-muted-foreground">{t('signUpSubtitle')}</p>
      </div>

      <div className="rounded-lg border border-border bg-muted/40 p-3">
        <p className="text-balance text-sm font-medium">{t('signUpNextTitle')}</p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{t('signUpNextBody')}</p>
        <ol className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
          <li className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 font-medium text-primary">
            1 · {t('signUpStepAccount')}
          </li>
          <li aria-hidden="true">→</li>
          <li className="rounded-full border border-border bg-surface px-2 py-0.5">
            2 · {t('signUpStepWorkspace')}
          </li>
          <li aria-hidden="true">→</li>
          <li className="rounded-full border border-border bg-surface px-2 py-0.5">
            3 · {t('signUpStepProjects')}
          </li>
        </ol>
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
          <Label htmlFor="name">{t('name')}</Label>
          <Input
            id="name"
            autoComplete="name"
            autoFocus
            enterKeyHint="next"
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? 'name-error' : undefined}
            {...register('name')}
          />
          <FieldError id="name-error">{errors.name ? t('nameHint') : null}</FieldError>
        </Field>

        <Field>
          <Label htmlFor="email">{t('email')}</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            enterKeyHint="next"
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
            autoComplete="new-password"
            enterKeyHint="done"
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={errors.password ? 'password-hint password-error' : 'password-hint'}
            {...register('password')}
          />
          <p id="password-hint" className="text-xs text-muted-foreground">
            {t('passwordHint')}
          </p>
          <FieldError id="password-error">{errors.password ? t('passwordHint') : null}</FieldError>
        </Field>

        {authError ? (
          <div
            role="alert"
            className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            <p>{messageFor(authError)}</p>
            <p className="mt-1 text-xs leading-5 text-destructive/90">{t('signUpFailureHint')}</p>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? t('signingUp') : t('submitSignUp')}
          </Button>
          <p role="status" aria-live="polite" className="min-h-4 text-xs text-muted-foreground">
            {submitting ? t('signingUp') : ''}
          </p>
        </div>
      </form>

      <p className="text-sm text-muted-foreground">
        {t('haveAccount')}{' '}
        <Link href="/sign-in" className="font-medium text-primary hover:underline">
          {t('goToSignIn')}
        </Link>
      </p>
    </div>
  );
}
