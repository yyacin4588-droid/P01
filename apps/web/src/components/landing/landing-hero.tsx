import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { buttonVariants } from '@p01/ui';
import { Link } from '@/i18n/navigation';
import { HeroIllustration } from './hero-illustration';

export async function LandingHero() {
  const t = await getTranslations('landing');

  const trustItems = [t('hero.trustOne'), t('hero.trustTwo'), t('hero.trustThree')];

  return (
    <section className="landing-drafting-surface relative overflow-hidden border-b border-border/70">
      <div
        aria-hidden="true"
        className="bg-engineering-grid pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_top,black,transparent_78%)]"
      />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:px-8 lg:py-24">
        <div className="max-w-xl">
          <p className="inline-flex items-center gap-2 rounded-full border border-border bg-surface/80 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur">
            <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
            <span>{t('hero.badge')}</span>
          </p>

          <h1 className="mt-5 text-balance text-4xl font-semibold leading-[1.15] tracking-tight sm:text-5xl lg:text-[3.35rem]">
            {t('hero.title')}{' '}
            <span className="text-primary">{t('hero.titleAccent')}</span>
          </h1>

          <p className="mt-5 max-w-lg text-pretty text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">
            {t('hero.subtitle')}
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/sign-up" className={buttonVariants({ size: 'lg' })}>
              {t('hero.primaryCta')}
              <ArrowRight className="rtl:-scale-x-100" aria-hidden="true" />
            </Link>
            <a href="#preview" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
              {t('hero.secondaryCta')}
            </a>
          </div>

          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2.5 text-sm text-muted-foreground">
            {trustItems.map((item) => (
              <li key={item} className="flex items-center gap-2">
                <CheckCircle2 className="size-4 shrink-0 text-primary" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="motion-safe:animate-slide-up">
          <HeroIllustration label={t('hero.visualLabel')} caption={t('hero.visualCaption')} />
        </div>
      </div>
    </section>
  );
}
