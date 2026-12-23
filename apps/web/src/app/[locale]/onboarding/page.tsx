'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { createTenantSchema } from '@p01/schemas';
import { ArrowRight, Building2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Field,
  FieldError,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
} from '@p01/ui';
import { LanguageSwitcher } from '@/components/language-switcher';
import { ThemeToggle } from '@/components/theme-toggle';
import { Link, useRouter } from '@/i18n/navigation';
import { routing, type AppLocale } from '@/i18n/routing';
import { isAuthError } from '@/lib/api';
import { useErrorMessage } from '@/lib/errors';
import { useCreateTenant } from '@/lib/mutations';
import { useMe } from '@/lib/queries';

type TenantFormInput = z.input<typeof createTenantSchema>;
type TenantFormOutput = z.output<typeof createTenantSchema>;

export default function OnboardingPage() {
  const t = useTranslations('onboarding');
  const common = useTranslations('common');
  const locale = useLocale() as AppLocale;
  const router = useRouter();
  const me = useMe();
  const createTenant = useCreateTenant();
  const errorMessage = useErrorMessage();
  const rootErrorRef = useRef<HTMLParagraphElement>(null);

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<TenantFormInput, unknown, TenantFormOutput>({
    resolver: zodResolver(createTenantSchema),
    defaultValues: {
      name: '',
      slug: '',
      defaultLocale: locale,
      currency: 'MAD',
      timezone: 'Africa/Casablanca',
    },
    shouldFocusError: true,
    shouldUnregister: false,
  });

  useEffect(() => {
    if (me.isError && isAuthError(me.error)) {
      router.replace('/sign-in');
    }
  }, [me.error, me.isError, router]);

  useEffect(() => {
    const user = me.data?.user;
    if (user && user.emailVerified === false) {
      router.replace(`/verify-email?email=${encodeURIComponent(user.email)}`);
    }
  }, [me.data?.user, router]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      const result = await createTenant.mutateAsync(values);
      toast.success(t('created'));
      router.replace(`/t/${result.tenant.slug}/projects`);
      router.refresh();
    } catch (error) {
      setError('root', { message: errorMessage(error) });
      requestAnimationFrame(() => rootErrorRef.current?.focus());
    }
  });

  if (me.isPending || me.data?.user.emailVerified === false) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg items-center p-6">
        <div className="w-full space-y-4" aria-busy="true">
          <Skeleton className="h-10 w-56" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-64 w-full" />
          <span className="sr-only">{common('loading')}</span>
        </div>
      </main>
    );
  }

  const memberships = me.data?.memberships ?? [];

  return (
    <main id="main-content" className="min-h-dvh bg-muted/30">
      <header className="flex items-center justify-between border-b border-border bg-background px-4 py-3">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground">
            P01
          </span>
          <span className="text-sm font-semibold">{common('appName')}</span>
        </Link>
        <div className="flex items-center gap-1">
          <LanguageSwitcher compact />
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto w-full max-w-2xl space-y-6 p-4 py-10 sm:p-6">
        <div className="space-y-1.5">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-primary">
            {t('eyebrow')}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
          <p className="text-sm leading-6 text-muted-foreground">{t('subtitle')}</p>
        </div>

        {memberships.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>{t('joinWorkspace')}</CardTitle>
              <CardDescription>{t('joinWorkspaceBody')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {memberships.map((membership) => (
                <Link
                  key={membership.tenantId}
                  href={`/t/${membership.tenantSlug}/projects`}
                  className="flex items-center gap-3 rounded-md border border-border bg-background px-3 py-2.5 text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <Building2 className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{membership.tenantName}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {membership.tenantSlug}
                    </span>
                  </span>
                  <ArrowRight
                    className="size-4 shrink-0 text-muted-foreground rtl:-scale-x-100"
                    aria-hidden="true"
                  />
                </Link>
              ))}
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle>{t('createWorkspace')}</CardTitle>
            <CardDescription>{t('createWorkspaceBody')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-primary/25 bg-primary/5 p-3 text-xs leading-5">
              <p className="font-medium text-foreground">{t('destinationTitle')}</p>
              <p className="mt-1 text-muted-foreground">{t('destinationBody')}</p>
            </div>

            <form
              onSubmit={(event) => {
                void onSubmit(event);
              }}
              className="space-y-4"
              noValidate
              aria-busy={createTenant.isPending}
            >
              <Field>
                <Label htmlFor="tenant-name">{t('name')}</Label>
                <Input
                  id="tenant-name"
                  autoFocus={memberships.length === 0}
                  autoComplete="organization"
                  enterKeyHint="next"
                  placeholder={t('namePlaceholder')}
                  aria-invalid={errors.name ? true : undefined}
                  aria-describedby={errors.name ? 'tenant-name-error' : undefined}
                  {...register('name')}
                />
                <FieldError id="tenant-name-error">
                  {errors.name ? t('nameRequired') : null}
                </FieldError>
              </Field>

              <Field>
                <Label htmlFor="tenant-slug">{t('slug')}</Label>
                <Input
                  id="tenant-slug"
                  dir="ltr"
                  autoComplete="off"
                  enterKeyHint="next"
                  placeholder="my-company"
                  aria-invalid={errors.slug ? true : undefined}
                  aria-describedby={
                    errors.slug ? 'tenant-slug-hint tenant-slug-error' : 'tenant-slug-hint'
                  }
                  {...register('slug', {
                    setValueAs: (value: string) => (value.trim() === '' ? undefined : value.trim()),
                  })}
                />
                <p id="tenant-slug-hint" className="text-xs text-muted-foreground">
                  {t('slugHint')}
                </p>
                <FieldError id="tenant-slug-error">
                  {errors.slug ? t('slugInvalid') : null}
                </FieldError>
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <Label htmlFor="tenant-locale">{t('defaultLocale')}</Label>
                  <Controller
                    control={control}
                    name="defaultLocale"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger id="tenant-locale" onBlur={field.onBlur}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {routing.locales.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option === 'ar'
                                ? 'العربية'
                                : option === 'fr'
                                  ? 'Français'
                                  : 'English'}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </Field>

                <Field>
                  <Label htmlFor="tenant-currency">{t('currency')}</Label>
                  <Input
                    id="tenant-currency"
                    dir="ltr"
                    maxLength={3}
                    className="uppercase"
                    enterKeyHint="next"
                    aria-invalid={errors.currency ? true : undefined}
                    aria-describedby={errors.currency ? 'tenant-currency-error' : undefined}
                    {...register('currency', {
                      setValueAs: (value: string) => value.trim().toUpperCase(),
                    })}
                  />
                  <FieldError id="tenant-currency-error">
                    {errors.currency ? t('currencyInvalid') : null}
                  </FieldError>
                </Field>
              </div>

              <Field>
                <Label htmlFor="tenant-timezone">{t('timezone')}</Label>
                <Input
                  id="tenant-timezone"
                  dir="ltr"
                  autoComplete="off"
                  enterKeyHint="done"
                  aria-invalid={errors.timezone ? true : undefined}
                  aria-describedby={errors.timezone ? 'tenant-timezone-error' : undefined}
                  {...register('timezone')}
                />
                <FieldError id="tenant-timezone-error">
                  {errors.timezone ? t('timezoneInvalid') : null}
                </FieldError>
              </Field>

              {errors.root?.message ? (
                <p
                  ref={rootErrorRef}
                  role="alert"
                  tabIndex={-1}
                  className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {errors.root.message}
                </p>
              ) : null}

              <div className="space-y-1.5">
                <Button type="submit" className="w-full" disabled={createTenant.isPending}>
                  {createTenant.isPending ? t('creating') : t('create')}
                </Button>
                <p
                  role="status"
                  aria-live="polite"
                  className="min-h-4 text-xs text-muted-foreground"
                >
                  {createTenant.isPending ? t('creating') : ''}
                </p>
              </div>
            </form>
          </CardContent>
        </Card>

        {memberships.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-background p-4 text-center">
            <p className="text-sm font-medium">{t('noTenantsTitle')}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t('noTenantsBody')}</p>
          </div>
        ) : null}
      </div>
    </main>
  );
}
