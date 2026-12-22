import { Building2, Calculator, DraftingCompass, HardHat } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { SectionHeading } from './section-heading';

const STEPS = [
  { key: 'design', icon: DraftingCompass },
  { key: 'execution', icon: HardHat },
  { key: 'control', icon: Calculator },
  { key: 'handover', icon: Building2 },
] as const;

export async function LandingLifecycle() {
  const t = await getTranslations('landing');

  return (
    <section
      id="lifecycle"
      className="scroll-mt-20 border-b border-border/70 bg-surface py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow={t('lifecycle.eyebrow')}
          title={t('lifecycle.title')}
          subtitle={t('lifecycle.subtitle')}
        />

        <ol className="mt-12 grid gap-8 lg:grid-cols-4 lg:gap-6">
          {STEPS.map((step, index) => {
            const Icon = step.icon;
            const number = String(index + 1).padStart(2, '0');
            return (
              <li
                key={step.key}
                className="relative border-s border-border ps-6 lg:border-s-0 lg:border-t lg:ps-0 lg:pt-7"
              >
                <span
                  aria-hidden="true"
                  className="absolute -start-[5px] top-0 size-2.5 rounded-full border-2 border-primary bg-surface lg:-top-[5px] lg:start-0"
                />
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-primary">
                  {t('lifecycle.stepLabel', { number })}
                </p>
                <h3 className="mt-2 flex items-center gap-2 text-lg font-semibold tracking-tight">
                  <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span>{t(`lifecycle.steps.${step.key}.title`)}</span>
                </h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {t(`lifecycle.steps.${step.key}.body`)}
                </p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
