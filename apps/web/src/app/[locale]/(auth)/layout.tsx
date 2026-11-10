import { getTranslations } from 'next-intl/server';
import { Boxes, ShieldCheck, Workflow } from 'lucide-react';
import type { ReactNode } from 'react';
import { LanguageSwitcher } from '@/components/language-switcher';

export default async function AuthLayout({ children }: { readonly children: ReactNode }) {
  const t = await getTranslations('auth');
  const common = await getTranslations('common');

  const points = [
    { icon: Boxes, text: t('brandPointOne') },
    { icon: ShieldCheck, text: t('brandPointTwo') },
    { icon: Workflow, text: t('brandPointThree') },
  ];

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-primary p-12 text-primary-foreground lg:flex">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -end-24 -top-24 size-96 rounded-full border border-primary-foreground/15"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -start-16 size-80 rounded-full border border-primary-foreground/10"
        />
        <div className="relative flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-lg bg-primary-foreground/15 text-sm font-bold tracking-tight">
            P01
          </span>
          <div className="leading-tight">
            <p className="text-sm font-semibold">{common('appName')}</p>
            <p className="text-xs text-primary-foreground/70">{common('tagline')}</p>
          </div>
        </div>

        <div className="relative max-w-lg space-y-6">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight">{t('brandTitle')}</h1>
          <p className="text-sm leading-relaxed text-primary-foreground/80">{t('brandBody')}</p>
          <ul className="space-y-3">
            {points.map((point) => (
              <li key={point.text} className="flex items-start gap-3 text-sm">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-primary-foreground/15">
                  <point.icon className="size-4" aria-hidden="true" />
                </span>
                <span className="text-primary-foreground/85">{point.text}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-primary-foreground/60">{common('tagline')}</p>
      </section>

      <section className="flex flex-col">
        <header className="flex items-center justify-between p-4 lg:justify-end">
          <div className="flex items-center gap-2 lg:hidden">
            <span className="flex size-8 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground">
              P01
            </span>
            <span className="text-sm font-semibold">{common('appName')}</span>
          </div>
          <LanguageSwitcher compact />
        </header>
        <main id="main-content" className="flex flex-1 items-center justify-center px-4 pb-16 pt-4">
          <div className="w-full max-w-sm">{children}</div>
        </main>
      </section>
    </div>
  );
}
