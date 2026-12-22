import { Check } from 'lucide-react';
import Image from 'next/image';
import { getTranslations } from 'next-intl/server';
import { SectionHeading } from './section-heading';

const POINTS = ['dashboards', 'planning', 'bim', 'assistant'] as const;

export async function LandingShowcase() {
  const t = await getTranslations('landing');

  return (
    <section
      id="preview"
      className="scroll-mt-20 border-b border-border/70 py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-[0.85fr_1.15fr] lg:gap-14 lg:px-8">
        <div>
          <SectionHeading
            eyebrow={t('showcase.eyebrow')}
            title={t('showcase.title')}
            subtitle={t('showcase.subtitle')}
          />
          <ul className="mt-8 space-y-3">
            {POINTS.map((point) => (
              <li key={point} className="flex items-start gap-3 text-sm leading-6">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Check className="size-3" aria-hidden="true" />
                </span>
                <span>{t(`showcase.points.${point}`)}</span>
              </li>
            ))}
          </ul>
        </div>

        <figure className="relative">
          <div
            aria-hidden="true"
            className="bg-engineering-grid-fine absolute -inset-3 -z-10 rounded-2xl border border-border/60"
          />
          <div className="surface-card elevation-float overflow-hidden rounded-xl">
            <div className="flex items-center gap-3 border-b border-border bg-muted/40 px-4 py-2.5">
              <div className="flex gap-1.5" aria-hidden="true">
                <span className="size-2 rounded-full bg-border" />
                <span className="size-2 rounded-full bg-border" />
                <span className="size-2 rounded-full bg-border" />
              </div>
              <div className="mx-auto flex h-6 w-1/2 items-center justify-center rounded-md border border-border bg-surface px-2 font-mono text-[10px] text-muted-foreground">
                P01 · workspace
              </div>
              <span className="w-8" aria-hidden="true" />
            </div>
            <div className="relative aspect-[16/10] bg-muted">
              <Image
                src="/landing/dashboard-ar.webp"
                alt={t('showcase.imageAlt')}
                fill
                loading="lazy"
                sizes="(min-width: 1024px) 640px, 100vw"
                className="object-cover object-top"
              />
            </div>
          </div>
          <figcaption className="mt-3 text-xs text-muted-foreground">
            {t('showcase.caption')}
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
