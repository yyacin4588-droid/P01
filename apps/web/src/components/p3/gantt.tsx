'use client';

import { useLocale } from 'next-intl';
import { useMemo } from 'react';
import { formatDate } from '@/lib/format';
import type { ScheduleActivityRecord } from '@/lib/types';

interface GanttActivity extends ScheduleActivityRecord {
  readonly isCritical?: boolean;
}

const DAY_MS = 86_400_000;

function startOfDay(value: Date): Date {
  return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
}

function parseDay(value: string): Date {
  const date = new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

function addDays(value: Date, days: number): Date {
  return new Date(value.getTime() + days * DAY_MS);
}

function dayDiff(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / DAY_MS);
}

export function GanttChart({
  activities,
  labels,
  emptyLabel,
}: {
  readonly activities: readonly GanttActivity[];
  readonly labels: {
    readonly today: string;
    readonly critical: string;
    readonly normal: string;
  };
  readonly emptyLabel: string;
}) {
  const locale = useLocale();

  const model = useMemo(() => {
    if (activities.length === 0) {
      return null;
    }
    let min = parseDay(activities[0]!.startDate);
    let max = parseDay(activities[0]!.endDate);
    for (const activity of activities) {
      const start = parseDay(activity.startDate);
      const end = parseDay(activity.endDate);
      if (start < min) min = start;
      if (end > max) max = end;
    }
    const rangeStart = addDays(startOfDay(min), -3);
    const rangeEnd = addDays(startOfDay(max), 4);
    const totalDays = Math.max(1, dayDiff(rangeStart, rangeEnd));

    const months: Array<{ readonly key: string; readonly label: string; readonly offset: number }> =
      [];
    const cursor = new Date(Date.UTC(rangeStart.getUTCFullYear(), rangeStart.getUTCMonth(), 1));
    const monthFormatter = new Intl.DateTimeFormat(locale, {
      month: 'short',
      year: 'numeric',
      calendar: 'gregory',
      timeZone: 'UTC',
    });
    const step = totalDays > 540 ? 3 : 1;
    let index = 0;
    while (cursor <= rangeEnd) {
      if (index % step === 0) {
        months.push({
          key: cursor.toISOString().slice(0, 10),
          label: monthFormatter.format(cursor),
          offset: (dayDiff(rangeStart, cursor) / totalDays) * 100,
        });
      }
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
      index += 1;
    }

    const today = startOfDay(new Date());
    const todayOffset =
      today >= rangeStart && today <= rangeEnd
        ? (dayDiff(rangeStart, today) / totalDays) * 100
        : null;

    const rows = activities.map((activity) => {
      const start = parseDay(activity.startDate);
      const end = parseDay(activity.endDate);
      const offset = (dayDiff(rangeStart, start) / totalDays) * 100;
      const width = Math.max(0.4, ((dayDiff(start, end) + 1) / totalDays) * 100);
      return {
        activity,
        offset,
        width,
        progress: Math.max(0, Math.min(100, Number(activity.progress) || 0)),
      };
    });

    return { months, todayOffset, rows, totalDays };
  }, [activities, locale]);

  if (!model) {
    return <p className="text-sm text-muted-foreground">{emptyLabel}</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-primary" aria-hidden />
          {labels.normal}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-destructive" aria-hidden />
          {labels.critical}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-px bg-warning" aria-hidden />
          {labels.today}
        </span>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[42rem] space-y-1">
          <div className="relative h-6 border-b border-border">
            {model.months.map((month) => (
              <span
                key={month.key}
                className="absolute top-0 -translate-x-1/2 text-[11px] whitespace-nowrap text-muted-foreground"
                style={{ insetInlineStart: `${month.offset}%` }}
              >
                {month.label}
              </span>
            ))}
          </div>

          <div className="relative space-y-1.5 py-1">
            {model.todayOffset !== null ? (
              <span
                className="pointer-events-none absolute inset-y-0 z-10 w-px bg-warning"
                style={{ insetInlineStart: `${model.todayOffset}%` }}
                aria-hidden
              />
            ) : null}
            {model.rows.map(({ activity, offset, width, progress }) => (
              <div key={activity.id} className="group flex items-center gap-2">
                <div className="w-56 shrink-0 truncate text-xs">
                  <span className="font-medium" dir="auto">
                    {activity.name}
                  </span>
                  <span className="ms-2 text-muted-foreground" dir="ltr">
                    {activity.code}
                  </span>
                </div>
                <div className="relative h-6 flex-1 rounded-sm bg-muted/50" dir="ltr">
                  <div
                    className={
                      activity.isCritical
                        ? 'absolute inset-y-0 rounded-sm bg-destructive/85'
                        : 'absolute inset-y-0 rounded-sm bg-primary/85'
                    }
                    style={{ left: `${offset}%`, width: `${width}%` }}
                    title={`${activity.name} · ${formatDate(activity.startDate, locale)} → ${formatDate(activity.endDate, locale)} · ${progress}%`}
                  >
                    <div
                      className="absolute inset-y-0 left-0 rounded-sm bg-foreground/20"
                      style={{ width: `${progress}%` }}
                      aria-hidden
                    />
                    {activity.isMilestone ? (
                      <span
                        className="absolute top-1/2 size-2.5 -translate-y-1/2 rotate-45 bg-warning ring-1 ring-background"
                        style={{ left: '-5px' }}
                        aria-hidden
                      />
                    ) : null}
                  </div>
                </div>
                <span className="w-10 shrink-0 text-end text-[11px] text-muted-foreground tabular-nums">
                  {progress}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
