'use client';

import { CustomChart, type CustomSeriesOption } from 'echarts/charts';
import {
  DataZoomComponent,
  GridComponent,
  TooltipComponent,
  type DataZoomComponentOption,
  type GridComponentOption,
  type TooltipComponentOption,
} from 'echarts/components';
import * as echarts from 'echarts/core';
import type { ComposeOption, EChartsType } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import type {
  CustomSeriesRenderItem,
  TooltipComponentFormatterCallbackParams,
} from 'echarts';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef } from 'react';
import { formatDate } from '@/lib/format';
import type { ScheduleActivityRecord } from '@/lib/types';

echarts.use([CustomChart, GridComponent, TooltipComponent, DataZoomComponent, CanvasRenderer]);

interface GanttActivity extends ScheduleActivityRecord {
  readonly isCritical?: boolean;
}

interface GanttRow {
  readonly activity: GanttActivity;
  readonly start: number;
  readonly endExclusive: number;
  readonly progress: number;
}

interface GanttModel {
  readonly rows: readonly GanttRow[];
  readonly rangeStart: number;
  readonly rangeEnd: number;
  readonly today: number | null;
  readonly totalDays: number;
  readonly showSlider: boolean;
  readonly monthTicks: boolean;
}

interface Palette {
  readonly primary: string;
  readonly destructive: string;
  readonly warning: string;
  readonly border: string;
  readonly foreground: string;
  readonly mutedForeground: string;
  readonly card: string;
  readonly muted: string;
}

type GanttOption = ComposeOption<
  CustomSeriesOption | GridComponentOption | TooltipComponentOption | DataZoomComponentOption
>;

const DAY_MS = 86_400_000;
const SLIDER_THRESHOLD = 12;

function startOfDay(value: Date): Date {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

function startOfMonth(value: Date): Date {
  return new Date(value.getFullYear(), value.getMonth(), 1);
}

function addMonths(value: Date, months: number): Date {
  return new Date(value.getFullYear(), value.getMonth() + months, 1);
}

function parseDay(value: string): Date {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) {
    return new Date();
  }
  return new Date(year, month - 1, day);
}

function addDays(value: Date, days: number): Date {
  const next = new Date(value);
  next.setDate(next.getDate() + days);
  return next;
}

function dayDiff(from: Date, to: Date): number {
  const utcFrom = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const utcTo = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((utcTo - utcFrom) / DAY_MS);
}

function clampProgress(value: number): number {
  return Math.max(0, Math.min(100, value));
}

function buildModel(activities: readonly GanttActivity[]): GanttModel | null {
  if (activities.length === 0) {
    return null;
  }
  const days = activities.map((activity) => {
    const start = parseDay(activity.startDate);
    const rawEnd = parseDay(activity.endDate);
    const end = rawEnd < start ? start : rawEnd;
    return { activity, start, end };
  });

  let min = days[0]!.start;
  let max = days[0]!.end;
  for (const day of days) {
    if (day.start < min) min = day.start;
    if (day.end > max) max = day.end;
  }

  const paddedStart = addDays(startOfDay(min), -3);
  const paddedEnd = addDays(startOfDay(max), 4);
  // Month-aligned ticks avoid duplicate labels such as Mar 1 and Mar 31 both
  // rendering as "March" on long timelines.
  const monthTicks = dayDiff(paddedStart, paddedEnd) > 90;
  const rangeStart = monthTicks ? startOfMonth(paddedStart) : paddedStart;
  const rangeEnd = monthTicks ? addMonths(startOfMonth(paddedEnd), 1) : paddedEnd;
  const totalDays = Math.max(1, dayDiff(rangeStart, rangeEnd));
  const today = startOfDay(new Date());
  const todayMs =
    today >= rangeStart && today <= rangeEnd ? today.getTime() : null;

  const rows = days.map(({ activity, start, end }) => ({
    activity,
    start: start.getTime(),
    endExclusive: addDays(end, 1).getTime(),
    progress: clampProgress(Number(activity.progress) || 0),
  }));

  return {
    rows,
    rangeStart: rangeStart.getTime(),
    rangeEnd: rangeEnd.getTime(),
    today: todayMs,
    totalDays,
    showSlider: rows.length > SLIDER_THRESHOLD,
    monthTicks,
  };
}

function readPalette(): Palette {
  const root = getComputedStyle(document.documentElement);
  const isDark = document.documentElement.classList.contains('dark');
  const token = (name: string, fallback: string): string =>
    root.getPropertyValue(name).trim() || fallback;
  return {
    primary: token('--primary', '#0f5f7a'),
    destructive: token('--destructive', '#c93c39'),
    warning: token(
      isDark ? '--warning' : '--warning-foreground',
      isDark ? '#e6b84c' : '#4a3a12',
    ),
    border: token('--border', '#d7dde3'),
    foreground: token('--foreground', '#0f172a'),
    mutedForeground: token('--muted-foreground', '#5b6572'),
    card: token('--card', '#ffffff'),
    muted: token('--muted', '#eef2f5'),
  };
}

const HTML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ENTITIES[char] ?? char);
}

function buildOption(
  model: GanttModel,
  palette: Palette,
  fontFamily: string,
  locale: string,
  labels: { readonly today: string; readonly critical: string; readonly normal: string },
  reducedMotion: boolean,
): GanttOption {
  const rows = model.rows;
  const categoryCount = Math.max(1, rows.length);
  const tickFormatter = new Intl.DateTimeFormat(
    locale,
    model.monthTicks
      ? { month: 'short', year: 'numeric', calendar: 'gregory' }
      : { day: 'numeric', month: 'short', calendar: 'gregory' },
  );

  const rowHeightOf = (api: Parameters<CustomSeriesRenderItem>[1]): number => {
    if (categoryCount < 2) {
      return api.getHeight();
    }
    const first = api.coord([0, 0])[1]!;
    const last = api.coord([0, categoryCount - 1])[1]!;
    return Math.abs(last - first) / (categoryCount - 1);
  };

  const renderBar: CustomSeriesRenderItem = (_params, api) => {
    const rowIndex = Number(api.value(1));
    const progress = clampProgress(Number(api.value(3)));
    const isCritical = Number(api.value(4)) === 1;
    const isMilestone = Number(api.value(5)) === 1;
    const start = api.coord([Number(api.value(0)), rowIndex]);
    const end = api.coord([Number(api.value(2)), rowIndex]);
    const rowHeight = rowHeightOf(api);
    const barHeight = Math.max(8, Math.min(18, rowHeight * 0.55));
    const x = Math.min(start[0]!, end[0]!);
    const width = Math.max(2, Math.abs(end[0]! - start[0]!));
    const y = start[1]! - barHeight / 2;
    const color = isCritical ? palette.destructive : palette.primary;
    const centerX = x;
    const centerY = y + barHeight / 2;
    const radius = 5;
    const milestone = isMilestone
      ? [
          {
            type: 'polygon' as const,
            shape: {
              points: [
                [centerX, centerY - radius],
                [centerX + radius, centerY],
                [centerX, centerY + radius],
                [centerX - radius, centerY],
              ],
            },
            style: { fill: palette.warning, stroke: palette.card, lineWidth: 1 },
          },
        ]
      : [];
    return {
      type: 'group',
      children: [
        {
          type: 'rect' as const,
          shape: { x, y, width, height: barHeight, r: 2 },
          style: { fill: color, opacity: 0.3 },
        },
        {
          type: 'rect' as const,
          shape: {
            x,
            y,
            width: Math.max(0, (width * progress) / 100),
            height: barHeight,
            r: 2,
          },
          style: { fill: color },
        },
        ...milestone,
      ],
    };
  };

  const renderToday: CustomSeriesRenderItem = (_params, api) => {
    const rowHeight = rowHeightOf(api);
    const [x, firstY] = api.coord([Number(api.value(0)), 0]);
    const [, lastY] = api.coord([Number(api.value(0)), categoryCount - 1]);
    const top = Math.min(firstY!, lastY!) - rowHeight / 2;
    const bottom = Math.max(firstY!, lastY!) + rowHeight / 2;
    return {
      type: 'line',
      shape: { x1: x!, y1: top, x2: x!, y2: bottom },
      style: { stroke: palette.warning, lineWidth: 1, lineDash: [4, 4] },
    };
  };

  const tooltipFormatter = (params: TooltipComponentFormatterCallbackParams): string => {
    const item = Array.isArray(params) ? params[0] : params;
    if (!item) {
      return '';
    }
    const activity = rows[item.dataIndex]?.activity;
    if (!activity) {
      return '';
    }
    const progress = Math.round(clampProgress(Number(activity.progress) || 0));
    const dates = `${escapeHtml(formatDate(activity.startDate, locale))} → ${escapeHtml(
      formatDate(activity.endDate, locale),
    )}`;
    return [
      '<div dir="auto" style="font-size:12px;line-height:1.5">',
      `<div style="font-weight:600">${escapeHtml(activity.name)}</div>`,
      `<div style="opacity:.75">${escapeHtml(activity.code)} · ${dates}</div>`,
      `<div>${progress}%</div>`,
      '</div>',
    ].join('');
  };

  return {
    backgroundColor: 'transparent',
    animation: !reducedMotion,
    animationDuration: 240,
    textStyle: { fontFamily, color: palette.foreground },
    tooltip: {
      trigger: 'item',
      confine: true,
      backgroundColor: palette.card,
      borderColor: palette.border,
      textStyle: { color: palette.foreground, fontFamily },
      formatter: tooltipFormatter,
    },
    grid: {
      left: 200,
      right: 24,
      top: 44,
      bottom: model.showSlider ? 54 : 16,
    },
    xAxis: {
      type: 'time',
      position: 'top',
      min: model.rangeStart,
      max: model.rangeEnd,
      axisLine: { show: true, lineStyle: { color: palette.border } },
      axisTick: { show: false },
      axisLabel: {
        color: palette.mutedForeground,
        fontFamily,
        fontSize: 11,
        hideOverlap: true,
        margin: 10,
        formatter: (value: number) => {
          const date = new Date(value);
          if (model.monthTicks && date.getDate() !== 1) {
            return '';
          }
          return tickFormatter.format(date);
        },
      },
      splitLine: { show: true, lineStyle: { color: palette.border, opacity: 0.45 } },
    },
    yAxis: {
      type: 'category',
      data: rows.map((row) => `${row.activity.code} · ${row.activity.name}`),
      inverse: true,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: palette.foreground,
        fontFamily,
        fontSize: 11,
        width: 180,
        overflow: 'truncate',
      },
      splitLine: { show: true, lineStyle: { color: palette.border, opacity: 0.35 } },
    },
    dataZoom: model.showSlider
      ? [
          {
            type: 'inside',
            xAxisIndex: 0,
            filterMode: 'weakFilter',
            zoomOnMouseWheel: 'shift',
          },
          {
            type: 'slider',
            xAxisIndex: 0,
            filterMode: 'weakFilter',
            height: 16,
            bottom: 10,
            borderColor: palette.border,
            handleStyle: { color: palette.primary },
            textStyle: { color: palette.mutedForeground, fontFamily },
            dataBackground: {
              lineStyle: { color: palette.border },
              areaStyle: { color: palette.muted },
            },
          },
        ]
      : [
          {
            type: 'inside',
            xAxisIndex: 0,
            filterMode: 'weakFilter',
            zoomOnMouseWheel: 'shift',
          },
        ],
    series: [
      {
        type: 'custom',
        name: labels.normal,
        renderItem: renderBar,
        encode: { x: [0, 2], y: 1 },
        data: rows.map((row, index) => [
          row.start,
          index,
          row.endExclusive,
          row.progress,
          row.activity.isCritical ? 1 : 0,
          row.activity.isMilestone ? 1 : 0,
        ]),
        z: 5,
      },
      {
        type: 'custom',
        name: labels.today,
        renderItem: renderToday,
        data: model.today === null ? [] : [[model.today, 0]],
        silent: true,
        z: 8,
      },
    ],
  };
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
  const table = useTranslations('planning');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const model = useMemo(() => buildModel(activities), [activities]);

  const todayLabel = labels.today;
  const criticalLabel = labels.critical;
  const normalLabel = labels.normal;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !model) {
      return;
    }

    const chart: EChartsType = echarts.init(container, undefined, { renderer: 'canvas' });
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const apply = () => {
      const palette = readPalette();
      const fontFamily = getComputedStyle(container).fontFamily || 'sans-serif';
      chart.setOption(
        buildOption(
          model,
          palette,
          fontFamily,
          locale,
          { today: todayLabel, critical: criticalLabel, normal: normalLabel },
          reducedMotion,
        ),
      );
    };

    apply();

    const resizeObserver = new ResizeObserver(() => chart.resize());
    resizeObserver.observe(container);

    const themeObserver = new MutationObserver(() => apply());
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    const scheme = window.matchMedia('(prefers-color-scheme: dark)');
    scheme.addEventListener('change', apply);

    return () => {
      resizeObserver.disconnect();
      themeObserver.disconnect();
      scheme.removeEventListener('change', apply);
      chart.dispose();
    };
  }, [model, locale, todayLabel, criticalLabel, normalLabel]);

  if (!model) {
    return <p className="text-sm text-muted-foreground">{emptyLabel}</p>;
  }

  const chartHeight = Math.max(
    220,
    model.rows.length * 26 + (model.showSlider ? 96 : 60),
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-primary" aria-hidden />
          {normalLabel}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-destructive" aria-hidden />
          {criticalLabel}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-px bg-warning-foreground dark:bg-warning" aria-hidden />
          {todayLabel}
        </span>
      </div>

      <div className="overflow-x-auto">
        <div
          ref={containerRef}
          dir="ltr"
          aria-hidden="true"
          className="min-w-[42rem]"
          style={{ height: chartHeight }}
        />
      </div>

      <table className="sr-only">
        <caption>{table('ganttTitle')}</caption>
        <thead>
          <tr>
            <th scope="col">{table('table.name')}</th>
            <th scope="col">{table('table.start')}</th>
            <th scope="col">{table('table.end')}</th>
            <th scope="col">{table('table.progress')}</th>
          </tr>
        </thead>
        <tbody>
          {model.rows.map(({ activity, progress }) => (
            <tr key={activity.id}>
              <th scope="row">{`${activity.code} · ${activity.name}`}</th>
              <td>{formatDate(activity.startDate, locale)}</td>
              <td>{formatDate(activity.endDate, locale)}</td>
              <td>{`${Math.round(progress)}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
