'use client';

import { Building2, Calculator, DraftingCompass, HardHat } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState, type KeyboardEvent } from 'react';
import { cn } from '@p01/ui';
import { LandingShowcase, type LifecycleStage } from './landing-showcase';
import { SectionHeading } from './section-heading';

const STEPS = [
  { key: 'design', icon: DraftingCompass },
  { key: 'execution', icon: HardHat },
  { key: 'control', icon: Calculator },
  { key: 'handover', icon: Building2 },
] as const satisfies ReadonlyArray<{ key: LifecycleStage; icon: typeof DraftingCompass }>;

export function LandingLifecycle() {
  const t = useTranslations('landing');
  const [stage, setStage] = useState<LifecycleStage>('design');
  const tabRefs = useRef<Partial<Record<LifecycleStage, HTMLButtonElement | null>>>({});

  const moveFocus = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const keys = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
    if (!keys.includes(event.key)) {
      return;
    }
    event.preventDefault();
    const rtl = document.documentElement.dir === 'rtl';
    let next: number;
    if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = STEPS.length - 1;
    } else if (event.key === 'ArrowRight') {
      next = rtl ? (index - 1 + STEPS.length) % STEPS.length : (index + 1) % STEPS.length;
    } else if (event.key === 'ArrowLeft') {
      next = rtl ? (index + 1) % STEPS.length : (index - 1 + STEPS.length) % STEPS.length;
    } else if (event.key === 'ArrowDown') {
      next = (index + 1) % STEPS.length;
    } else {
      next = (index - 1 + STEPS.length) % STEPS.length;
    }
    const nextStep = STEPS[next];
    if (!nextStep) {
      return;
    }
    const nextKey = nextStep.key;
    setStage(nextKey);
    tabRefs.current[nextKey]?.focus();
  };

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

        <div className="mt-10 grid gap-8 lg:grid-cols-[0.82fr_1.18fr] lg:gap-10">
          <div>
            <div
              role="tablist"
              aria-label={t('lifecycle.title')}
              aria-orientation="vertical"
              className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1"
            >
              {STEPS.map((step, index) => {
                const Icon = step.icon;
                const number = String(index + 1).padStart(2, '0');
                const selected = stage === step.key;
                return (
                  <button
                    key={step.key}
                    ref={(node) => {
                      tabRefs.current[step.key] = node;
                    }}
                    type="button"
                    role="tab"
                    id={`lifecycle-tab-${step.key}`}
                    aria-selected={selected}
                    aria-controls="preview"
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setStage(step.key)}
                    onKeyDown={(event) => moveFocus(event, index)}
                    className={cn(
                      'group rounded-xl border p-4 text-start transition-[border-color,background-color,box-shadow] duration-150 ease-[var(--ease-standard)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
                      selected
                        ? 'border-primary/45 bg-primary/5 shadow-[var(--shadow-card)]'
                        : 'border-border bg-card hover:border-primary/30 hover:bg-muted/40',
                    )}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2">
                        <Icon
                          className={cn(
                            'size-4 shrink-0',
                            selected ? 'text-primary' : 'text-muted-foreground',
                          )}
                          aria-hidden="true"
                        />
                        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-primary">
                          {t('lifecycle.stepLabel', { number })}
                        </span>
                      </span>
                      <span
                        aria-hidden="true"
                        className={cn(
                          'size-2 rounded-full border',
                          selected ? 'border-primary bg-primary' : 'border-border bg-transparent',
                        )}
                      />
                    </div>
                    <h3 className="mt-2 text-base font-semibold tracking-tight">
                      {t(`lifecycle.steps.${step.key}.title`)}
                    </h3>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">
                      {t(`lifecycle.steps.${step.key}.body`)}
                    </p>
                  </button>
                );
              })}
            </div>
            <p className="mt-4 text-xs leading-5 text-muted-foreground">
              {t('lifecycle.previewHint')}
            </p>
          </div>

          <div
            id="preview"
            role="tabpanel"
            aria-labelledby={`lifecycle-tab-${stage}`}
            tabIndex={0}
            className="scroll-mt-24 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            <div className="relative">
              <div
                aria-hidden="true"
                className="bg-engineering-grid-fine absolute -inset-3 -z-10 rounded-2xl border border-border/60"
              />
              <LandingShowcase stage={stage} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
