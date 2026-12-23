'use client';

import { CalendarClock, CircleDot, FolderKanban, ListChecks, UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';

export type LifecycleStage = 'design' | 'execution' | 'control' | 'handover';

const SIDEBAR_ITEMS = [
  { key: 'dashboard', icon: FolderKanban },
  { key: 'documents', icon: ListChecks },
  { key: 'site', icon: CalendarClock },
  { key: 'quality', icon: CircleDot },
  { key: 'finance', icon: UserRound },
] as const;

export function LandingShowcase({ stage }: { readonly stage: LifecycleStage }) {
  const t = useTranslations('landing');
  const stageNumber =
    stage === 'design'
      ? '01'
      : stage === 'execution'
        ? '02'
        : stage === 'control'
          ? '03'
          : '04';

  return (
    <figure
      className="surface-card elevation-float overflow-hidden rounded-xl"
      aria-label={t('showcase.caption')}
      data-demo="true"
    >
      <div className="flex items-center gap-3 border-b border-border bg-muted/50 px-4 py-2.5">
        <div className="flex gap-1.5" aria-hidden="true">
          <span className="size-2 rounded-full bg-border" />
          <span className="size-2 rounded-full bg-border" />
          <span className="size-2 rounded-full bg-border" />
        </div>
        <div className="mx-auto flex min-w-0 items-center justify-center rounded-md border border-border bg-surface px-2.5 py-1 font-mono text-[10px] text-muted-foreground">
          <span className="truncate">{t('showcase.windowTitle')}</span>
        </div>
        <span className="ltr-numeric shrink-0 rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-medium text-primary">
          {t('lifecycle.stepLabel', { number: stageNumber })}
        </span>
      </div>

      <div className="grid bg-surface sm:grid-cols-[9.5rem_1fr]">
        <div className="hidden border-e border-border bg-muted/25 p-2.5 sm:block">
          <div className="space-y-0.5">
            {SIDEBAR_ITEMS.map((item, index) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.key}
                  className={
                    index === 0
                      ? 'flex items-center gap-2 rounded-md bg-primary/10 px-2 py-1.5 text-[11px] font-medium text-primary'
                      : 'flex items-center gap-2 rounded-md px-2 py-1.5 text-[11px] text-muted-foreground'
                  }
                >
                  <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{t(`showcase.sidebar.${item.key}`)}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-4 rounded-md border border-dashed border-border p-2 text-[10px] leading-4 text-muted-foreground">
            {t('showcase.demoLabel')}
          </div>
        </div>

        <div className="min-w-0 p-3.5 sm:p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-primary">
                {t(`showcase.stageTag`, { number: stageNumber })}
              </p>
              <h3 className="mt-1.5 text-base font-semibold tracking-tight">
                {t(`showcase.stages.${stage}.heading`)}
              </h3>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {t(`showcase.stages.${stage}.summary`)}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-background/60 px-3 py-2">
              <p className="text-[10px] leading-4 text-muted-foreground">
                {t(`showcase.stages.${stage}.kpiLabel`)}
              </p>
              <p className="ltr-numeric mt-0.5 text-xl font-semibold tabular-nums text-foreground">
                {t(`showcase.stages.${stage}.kpiValue`)}
              </p>
            </div>
          </div>

          <dl className="mt-4 grid gap-3 rounded-lg border border-border bg-background/50 p-3 sm:grid-cols-3">
            <div className="min-w-0 sm:col-span-3">
              <dt className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                {t('showcase.record')}
              </dt>
              <dd className="mt-1 text-sm font-medium leading-5">
                {t(`showcase.stages.${stage}.record`)}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                {t('showcase.status')}
              </dt>
              <dd className="mt-1">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                  <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                  {t(`showcase.stages.${stage}.status`)}
                </span>
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                {t('showcase.owner')}
              </dt>
              <dd className="mt-1 text-xs font-medium leading-5">
                {t(`showcase.stages.${stage}.owner`)}
              </dd>
            </div>
            <div className="min-w-0 sm:col-span-3">
              <dt className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                {t('showcase.nextAction')}
              </dt>
              <dd className="mt-1 rounded-md border border-primary/25 bg-primary/5 px-2.5 py-2 text-xs font-medium leading-5 text-foreground">
                {t(`showcase.stages.${stage}.action`)}
              </dd>
            </div>
          </dl>

          <p className="mt-3 text-[11px] text-muted-foreground sm:hidden">
            {t('showcase.demoLabel')}
          </p>
        </div>
      </div>

      <figcaption className="border-t border-border bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground">
        {t('showcase.caption')}
      </figcaption>
    </figure>
  );
}
