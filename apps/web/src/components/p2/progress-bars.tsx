'use client';

import { BarChart3, Table2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Button, Card, CardContent, CardHeader, CardTitle } from '@p01/ui';
import { formatNumber } from '@/lib/format';

export interface ProgressBarItem {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly hint?: string;
}

/**
 * Accessible comparison chart: every bar carries a visible text label and value,
 * and the same data is available as a table on demand. No charting dependency is
 * loaded for a simple comparison, and the bar direction follows the document
 * direction so RTL renders from the start edge automatically.
 */
export function ProgressBars({
  title,
  question,
  summary,
  items,
  unitLabel,
  periodLabel,
  updatedAtLabel,
  emptyLabel,
  columnLabel,
  valueLabel,
}: {
  readonly title: string;
  readonly question: string;
  readonly summary: string;
  readonly items: readonly ProgressBarItem[];
  readonly unitLabel: string;
  readonly periodLabel: string;
  readonly updatedAtLabel?: string;
  readonly emptyLabel: string;
  readonly columnLabel: string;
  readonly valueLabel: string;
}) {
  const t = useTranslations('dashboard.chart');
  const locale = useLocale();
  const tableId = useId();
  const [showTable, setShowTable] = useState(false);

  return (
    <Card>
      <CardHeader className="space-y-1 pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {title}
            </p>
            <CardTitle className="text-base">{question}</CardTitle>
          </div>
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
            <BarChart3 className="size-4" aria-hidden="true" />
          </span>
        </div>
        {items.length > 0 ? <p className="text-sm text-muted-foreground">{summary}</p> : null}
        <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
          <span>{periodLabel}</span>
          <span>{unitLabel}</span>
          {updatedAtLabel ? <span>{updatedAtLabel}</span> : null}
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {items.length === 0 ? (
          <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
            {emptyLabel}
          </p>
        ) : (
          <>
            <ul aria-hidden={showTable} className="space-y-3" hidden={showTable}>
              {items.map((item) => {
                const clamped = Math.max(0, Math.min(100, item.value));
                return (
                  <li key={item.id} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate font-medium">{item.label}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {item.hint ? `${item.hint} · ` : ''}
                        {formatNumber(clamped, locale, { maximumFractionDigits: 1 })}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${clamped}%` }}
                        aria-hidden="true"
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
            <div
              id={tableId}
              hidden={!showTable}
              className="overflow-x-auto rounded-md border border-border"
              tabIndex={showTable ? 0 : -1}
              aria-label={t('tableCaption')}
            >
              <table className="w-full min-w-64 text-sm">
                <caption className="sr-only">{t('tableCaption')}</caption>
                <thead className="bg-muted/40 text-start text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-3 py-2 text-start font-medium">
                      {columnLabel}
                    </th>
                    <th scope="col" className="px-3 py-2 text-end font-medium">
                      {valueLabel}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map((item) => (
                    <tr key={item.id}>
                      <th scope="row" className="px-3 py-2 text-start font-normal">
                        {item.label}
                      </th>
                      <td className="px-3 py-2 text-end tabular-nums" dir="ltr">
                        {formatNumber(Math.max(0, Math.min(100, item.value)), locale, {
                          maximumFractionDigits: 1,
                        })}
                        %
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-expanded={showTable}
              aria-controls={tableId}
              onClick={() => setShowTable((value) => !value)}
            >
              {showTable ? (
                <BarChart3 className="size-4" aria-hidden="true" />
              ) : (
                <Table2 className="size-4" aria-hidden="true" />
              )}
              {showTable ? t('hideTable') : t('viewTable')}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
