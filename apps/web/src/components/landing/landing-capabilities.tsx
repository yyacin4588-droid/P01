import { Boxes, Files, LayoutDashboard, ShieldCheck, Smartphone, Sparkles } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { SectionHeading } from './section-heading';

const ITEMS = [
  { key: 'tenancy', icon: ShieldCheck },
  { key: 'dashboards', icon: LayoutDashboard },
  { key: 'ged', icon: Files },
  { key: 'bim', icon: Boxes },
  { key: 'ai', icon: Sparkles },
  { key: 'field', icon: Smartphone },
] as const;

export async function LandingCapabilities() {
  const t = await getTranslations('landing');

  return (
    <section
      id="features"
      className="scroll-mt-20 border-b border-border/70 py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow={t('capabilities.eyebrow')}
          title={t('capabilities.title')}
          subtitle={t('capabilities.subtitle')}
        />

        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
          {ITEMS.map((item, index) => {
            const Icon = item.icon;
            return (
              <article
                key={item.key}
                className="group flex flex-col rounded-xl border border-border bg-card p-5 shadow-[var(--shadow-card)] transition-[border-color,box-shadow,transform] duration-200 ease-[var(--ease-standard)] hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-[var(--shadow-float)]"
              >
                <div className="flex items-center justify-between">
                  <span className="flex size-9 items-center justify-center rounded-lg border border-border bg-muted/60 text-primary transition-colors duration-200 group-hover:border-primary/30 group-hover:bg-primary/10">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                </div>
                <h3 className="mt-4 text-base font-semibold tracking-tight">
                  {t(`capabilities.items.${item.key}.title`)}
                </h3>
                <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
                  {t(`capabilities.items.${item.key}.body`)}
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
