import { ArrowLeft, Boxes, ShieldCheck, Workflow } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { LanguageSwitcher } from '@/components/language-switcher';
import { ThemeToggle } from '@/components/theme-toggle';
import { Link } from '@/i18n/navigation';

export default async function AuthLayout({ children }: { readonly children: ReactNode }) {
  const t = await getTranslations('auth');
  const common = await getTranslations('common');

  const points = [
    { icon: Boxes, text: t('brandPointOne') },
    { icon: ShieldCheck, text: t('brandPointTwo') },
    { icon: Workflow, text: t('brandPointThree') },
  ];

  return (
    <div className="grid min-h-dvh bg-canvas lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden border-e border-border bg-surface p-12 lg:flex xl:p-16">
        <div
          aria-hidden="true"
          className="bg-engineering-grid pointer-events-none absolute inset-0 opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -end-28 top-1/3 size-80 rounded-full border border-primary/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -start-24 -bottom-28 size-72 rounded-full border border-primary/10"
        />

        <Link
          href="/"
          className="relative flex w-fit items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        >
          <span className="flex size-10 items-center justify-center rounded-lg bg-primary text-xs font-bold tracking-tight text-primary-foreground shadow-xs">
            P01
          </span>
          <span className="leading-tight">
            <span className="block text-sm font-semibold">{common('appName')}</span>
            <span className="block text-xs text-muted-foreground">{common('tagline')}</span>
          </span>
        </Link>

        <div className="relative max-w-md">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-primary">
            P01 Platform
          </p>
          <h2 className="mt-3 text-balance text-3xl font-semibold leading-tight tracking-tight xl:text-4xl">
            {t('brandTitle')}
          </h2>
          <p className="mt-4 text-pretty text-sm leading-6 text-muted-foreground xl:text-base">
            {t('brandBody')}
          </p>

          <ul className="mt-8 space-y-3 border-t border-border pt-6">
            {points.map((point) => (
              <li key={point.text} className="flex items-start gap-3 text-sm">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-card text-primary">
                  <point.icon className="size-3.5" aria-hidden="true" />
                </span>
                <span className="pt-1 text-foreground/85">{point.text}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
          {common('tagline')}
        </p>
      </section>

      <section className="flex min-h-dvh flex-col">
        <header className="flex items-center justify-between gap-3 p-4 sm:px-6">
          <Link
            href="/"
            aria-label={t('backToHome')}
            className="inline-flex items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden="true" />
            <span className="hidden sm:inline">{t('backToHome')}</span>
            <span className="flex items-center gap-2 sm:hidden">
              <span className="flex size-7 items-center justify-center rounded-md bg-primary text-[10px] font-bold text-primary-foreground">
                P01
              </span>
            </span>
          </Link>
          <div className="flex items-center gap-1">
            <LanguageSwitcher compact />
            <ThemeToggle />
          </div>
        </header>

        <main id="main-content" className="flex flex-1 items-center justify-center px-4 pb-16 pt-2">
          <div className="w-full max-w-sm">{children}</div>
        </main>
      </section>
    </div>
  );
}
