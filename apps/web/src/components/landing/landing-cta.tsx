import { ArrowRight } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { buttonVariants, cn } from '@p01/ui';
import { Link } from '@/i18n/navigation';

export async function LandingCta() {
  const t = await getTranslations('landing');

  return (
    <section className="overflow-hidden py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-2xl bg-primary px-6 py-12 text-primary-foreground sm:px-10 lg:px-14 lg:py-16">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -end-20 -top-24 size-72 rounded-full border border-primary-foreground/15"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-28 -start-16 size-72 rounded-full border border-primary-foreground/10"
          />
          <div className="relative grid items-center gap-8 lg:grid-cols-[1fr_auto]">
            <div className="max-w-xl">
              <h2 className="text-balance text-2xl font-semibold tracking-tight sm:text-3xl">
                {t('cta.title')}
              </h2>
              <p className="mt-3 text-pretty text-sm leading-6 text-primary-foreground/80 sm:text-base">
                {t('cta.body')}
              </p>
            </div>
            <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Link
                href="/sign-up"
                className={cn(
                  buttonVariants({ size: 'lg' }),
                  'bg-primary-foreground text-primary hover:bg-primary-foreground/90',
                )}
              >
                {t('cta.primary')}
                <ArrowRight className="rtl:-scale-x-100" aria-hidden="true" />
              </Link>
              <Link
                href="/sign-in"
                className={cn(
                  buttonVariants({ variant: 'outline', size: 'lg' }),
                  'border-primary-foreground/35 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground',
                )}
              >
                {t('cta.existingAccount')}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
