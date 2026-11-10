'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { createTenantSchema } from '@p01/schemas';
import { ArrowRight, Building2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect } from 'react';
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
  });

  useEffect(() => {
    if (me.isError && isAuthError(me.error)) {
      router.replace('/sign-in');
    }
  }, [me.error, me.isError, router]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      const result = await createTenant.mutateAsync(values);
      toast.success(t('created'));
      router.replace(`/t/${result.tenant.slug}/projects`);
      router.refresh();
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  if (me.isPending) {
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
        <LanguageSwitcher compact />
      </header>

      <div className="mx-auto w-full max-w-2xl space-y-6 p-4 py-10 sm:p-6">
        {memberships.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>{t('selectCompany')}</CardTitle>
              <CardDescription>{t('welcome', { name: me.data?.user.name ?? '' })}</CardDescription>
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
            <CardTitle>{t('title')}</CardTitle>
            <CardDescription>{t('subtitle')}</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(event) => {
                void onSubmit(event);
              }}
              className="space-y-4"
              noValidate
            >
              <Field>
                <Label htmlFor="tenant-name">{t('name')}</Label>
                <Input
                  id="tenant-name"
                  autoFocus
                  autoComplete="organization"
                  placeholder={t('namePlaceholder')}
                  aria-invalid={errors.name ? true : undefined}
                  aria-describedby={errors.name ? 'tenant-name-error' : undefined}
                  {...register('name')}
                />
                <FieldError id="tenant-name-error">
                  {errors.name ? common('required') : null}
                </FieldError>
              </Field>

              <Field>
                <Label htmlFor="tenant-slug">{t('slug')}</Label>
                <Input
                  id="tenant-slug"
                  dir="ltr"
                  autoComplete="off"
                  placeholder="my-company"
                  aria-invalid={errors.slug ? true : undefined}
                  aria-describedby="tenant-slug-hint"
                  {...register('slug', {
                    setValueAs: (value: string) => (value.trim() === '' ? undefined : value.trim()),
                  })}
                />
                <p id="tenant-slug-hint" className="text-xs text-muted-foreground">
                  {t('slugHint')}
                </p>
                <FieldError>{errors.slug ? t('slugHint') : null}</FieldError>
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
                    aria-invalid={errors.currency ? true : undefined}
                    {...register('currency', {
                      setValueAs: (value: string) => value.trim().toUpperCase(),
                    })}
                  />
                  <FieldError>{errors.currency ? t('currency') : null}</FieldError>
                </Field>
              </div>

              <Field>
                <Label htmlFor="tenant-timezone">{t('timezone')}</Label>
                <Input
                  id="tenant-timezone"
                  dir="ltr"
                  autoComplete="off"
                  aria-invalid={errors.timezone ? true : undefined}
                  {...register('timezone')}
                />
                <FieldError>{errors.timezone ? t('timezone') : null}</FieldError>
              </Field>

              {errors.root?.message ? (
                <p
                  role="alert"
                  className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
                >
                  {errors.root.message}
                </p>
              ) : null}

              <Button type="submit" className="w-full" disabled={createTenant.isPending}>
                {createTenant.isPending ? t('creating') : t('create')}
              </Button>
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
