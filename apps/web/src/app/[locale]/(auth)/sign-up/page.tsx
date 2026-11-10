'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button, Field, FieldError, Input, Label } from '@p01/ui';
import { Link, useRouter } from '@/i18n/navigation';
import { useAuthErrorMessage } from '@/lib/auth-errors';
import { authClient } from '@/lib/auth-client';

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
  const common = useTranslations('common');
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
  });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitting(true);
    setAuthError(null);
    try {
      const result = await authClient.signUp.email({
        name: values.name,
        email: values.email,
        password: values.password,
      });
      if (result.error) {
        setAuthError({ code: result.error.code, status: result.error.status });
        return;
      }
      router.replace('/onboarding');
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

      <form
        onSubmit={(event) => {
          void onSubmit(event);
        }}
        className="space-y-4"
        noValidate
      >
        <Field>
          <Label htmlFor="name">{t('name')}</Label>
          <Input
            id="name"
            autoComplete="name"
            autoFocus
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? 'name-error' : undefined}
            {...register('name')}
          />
          <FieldError id="name-error">{errors.name ? common('required') : null}</FieldError>
        </Field>

        <Field>
          <Label htmlFor="email">{t('email')}</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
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
            autoComplete="new-password"
            aria-invalid={errors.password ? true : undefined}
            aria-describedby="password-hint"
            {...register('password')}
          />
          <p id="password-hint" className="text-xs text-muted-foreground">
            {t('passwordHint')}
          </p>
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
          {submitting ? t('signingUp') : t('submitSignUp')}
        </Button>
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
