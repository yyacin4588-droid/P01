'use client';

import dynamic from 'next/dynamic';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@p01/ui';
import { apiFetch } from '@/lib/api';
import { formatDate, formatNumber, isolateLtr } from '@/lib/format';
import { useBimComparison, useBimModelDirectory } from '@/lib/queries';
import type {
  BimComparisonMode,
  PlannedActualElementResult,
  PlannedActualVerdict,
} from '@/lib/types';
import { todayIso } from './bim-shared';

const BimViewer = dynamic(() => import('./bim-viewer').then((mod) => mod.BimViewer), {
  ssr: false,
  loading: () => <ComparisonViewerLoading />,
});

function ComparisonViewerLoading() {
  const t = useTranslations('bim.viewer');
  return (
    <div
      role="status"
      className="flex h-[520px] items-center justify-center rounded-lg border border-border bg-muted text-sm text-muted-foreground"
    >
      {t('loading')}
    </div>
  );
}

const VERDICTS: readonly PlannedActualVerdict[] = ['ahead', 'on_track', 'behind', 'unlinked'];
const COLOR_MODES: readonly BimComparisonMode[] = ['planned', 'actual', 'variance'];

const LEGEND_COLORS: Readonly<Record<string, string>> = {
  upcoming: '#cbd5e1',
  inProgress: '#2563eb',
  completed: '#16a34a',
  delayed: '#dc2626',
  ahead: '#16a34a',
  on_track: '#2563eb',
  behind: '#dc2626',
  unlinked: '#94a3b8',
};

function legendKeys(mode: BimComparisonMode): readonly string[] {
  if (mode === 'planned') {
    return ['upcoming', 'inProgress', 'completed', 'unlinked'];
  }
  if (mode === 'actual') {
    return ['inProgress', 'completed', 'delayed', 'unlinked'];
  }
  return ['ahead', 'on_track', 'behind', 'unlinked'];
}

function verdictTone(
  verdict: PlannedActualVerdict,
): 'success' | 'info' | 'destructive' | 'secondary' {
  if (verdict === 'ahead') {
    return 'success';
  }
  if (verdict === 'on_track') {
    return 'info';
  }
  if (verdict === 'behind') {
    return 'destructive';
  }
  return 'secondary';
}

function signedPercent(value: number, locale: string): string {
  const formatted = formatNumber(Math.abs(value), locale, { maximumFractionDigits: 1 });
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return isolateLtr(`${sign}${formatted}%`);
}

function percent(value: number, locale: string): string {
  return isolateLtr(`${formatNumber(value, locale, { maximumFractionDigits: 1 })}%`);
}

export function BimComparisonTab({
  tenantId,
  projectId,
}: {
  readonly tenantId: string;
  readonly projectId: string;
}) {
  const t = useTranslations('bim');
  const planning = useTranslations('planning');
  const locale = useLocale();
  const models = useBimModelDirectory(tenantId, projectId);
  const readyModels = useMemo(
    () => (models.data?.items ?? []).filter((model) => model.status === 'ready'),
    [models.data],
  );
  const [modelId, setModelId] = useState('');
  const [date, setDate] = useState(todayIso());
  const [tolerance, setTolerance] = useState(5);
  const [colorMode, setColorMode] = useState<BimComparisonMode>('variance');
  const [verdictFilter, setVerdictFilter] = useState<'all' | PlannedActualVerdict>('all');
  const [selectedExpressId, setSelectedExpressId] = useState<number | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  useEffect(() => {
    if (!modelId && readyModels.length > 0) {
      setModelId(readyModels[0]?.id ?? '');
    }
  }, [modelId, readyModels]);

  useEffect(() => {
    if (!modelId) {
      setFileUrl(null);
      return;
    }
    let cancelled = false;
    setFileUrl(null);
    setFileError(null);
    setSelectedExpressId(null);
    apiFetch<{ download: { url: string } }>(
      `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/models/${modelId}/file`,
    )
      .then((result) => {
        if (!cancelled) {
          setFileUrl(result.download.url);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setFileError(error instanceof Error ? error.message : t('errors.processingFailed'));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [modelId, projectId, t, tenantId]);

  const comparison = useBimComparison(tenantId, projectId, {
    date,
    tolerance,
    modelId: modelId || undefined,
  });

  const elements = comparison.data?.elements ?? [];
  const filteredElements = useMemo(
    () =>
      verdictFilter === 'all'
        ? elements
        : elements.filter((element) => element.verdict === verdictFilter),
    [elements, verdictFilter],
  );
  const selectedElement = useMemo(
    () =>
      selectedExpressId === null
        ? undefined
        : elements.find((element) => element.expressId === selectedExpressId),
    [elements, selectedExpressId],
  );

  if (models.isLoading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-9 w-72" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-[520px] w-full" />
      </div>
    );
  }

  if (models.isError) {
    return (
      <ErrorState
        title={t('comparison.title')}
        description={t('errors.processingFailed')}
        retryLabel={t('actions.refresh')}
        onRetry={() => void models.refetch()}
      />
    );
  }

  if (readyModels.length === 0) {
    return (
      <EmptyState
        title={t('viewer.noModelTitle')}
        description={t('viewer.noModelBody')}
        icon={<span aria-hidden="true">4D</span>}
      />
    );
  }

  const summary = comparison.data?.summary;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">{t('comparison.title')}</h2>
        <p className="text-sm text-muted-foreground">{t('comparison.description')}</p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full max-w-xs space-y-1">
          <Label>{t('viewer.model')}</Label>
          <Select value={modelId} onValueChange={setModelId}>
            <SelectTrigger aria-label={t('viewer.model')}>
              <SelectValue placeholder={t('viewer.selectModel')} />
            </SelectTrigger>
            <SelectContent>
              {readyModels.map((model) => (
                <SelectItem key={model.id} value={model.id}>
                  {model.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="w-44 space-y-1">
          <Label htmlFor="bim-comparison-date">{t('comparison.date')}</Label>
          <Input
            id="bim-comparison-date"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value || todayIso())}
          />
        </div>
        <div className="w-32 space-y-1">
          <Label htmlFor="bim-comparison-tolerance">{t('comparison.tolerance')}</Label>
          <Input
            id="bim-comparison-tolerance"
            type="number"
            min={0}
            max={50}
            step={1}
            value={tolerance}
            onChange={(event) => {
              const value = Number(event.target.value);
              setTolerance(Number.isFinite(value) ? Math.min(50, Math.max(0, value)) : 5);
            }}
          />
        </div>
        <div className="w-44 space-y-1">
          <Label>{t('comparison.colorMode')}</Label>
          <Select
            value={colorMode}
            onValueChange={(value) => setColorMode(value as BimComparisonMode)}
          >
            <SelectTrigger aria-label={t('comparison.colorMode')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {COLOR_MODES.map((mode) => (
                <SelectItem key={mode} value={mode}>
                  {t(`comparison.modes.${mode}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="w-44 space-y-1">
          <Label>{t('comparison.verdictFilter')}</Label>
          <Select
            value={verdictFilter}
            onValueChange={(value) => setVerdictFilter(value as 'all' | PlannedActualVerdict)}
          >
            <SelectTrigger aria-label={t('comparison.verdictFilter')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('comparison.allVerdicts')}</SelectItem>
              {VERDICTS.map((verdict) => (
                <SelectItem key={verdict} value={verdict}>
                  {t(`comparison.verdicts.${verdict}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {comparison.isLoading ? (
        <div className="space-y-4" aria-busy="true">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <Skeleton key={index} className="h-24" />
            ))}
          </div>
          <Skeleton className="h-[520px] w-full" />
        </div>
      ) : comparison.isError || !comparison.data || !summary ? (
        <ErrorState
          title={t('comparison.title')}
          description={t('comparison.loadError')}
          retryLabel={t('actions.refresh')}
          onRetry={() => void comparison.refetch()}
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{t('comparison.plannedProgress')}</p>
                <p className="text-2xl font-semibold tabular-nums">
                  {percent(summary.plannedProgress, locale)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{t('comparison.actualProgress')}</p>
                <p className="text-2xl font-semibold tabular-nums">
                  {percent(summary.actualProgress, locale)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{t('comparison.variance')}</p>
                <p className="text-2xl font-semibold tabular-nums">
                  {signedPercent(summary.variance, locale)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{t('comparison.lateElements')}</p>
                <p className="text-2xl font-semibold tabular-nums">{summary.late}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{t('comparison.verdicts.ahead')}</p>
                <p className="text-2xl font-semibold tabular-nums text-success">{summary.ahead}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{t('comparison.verdicts.on_track')}</p>
                <p className="text-2xl font-semibold tabular-nums text-info">{summary.onTrack}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{t('comparison.verdicts.behind')}</p>
                <p className="text-2xl font-semibold tabular-nums text-destructive">
                  {summary.behind}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{t('comparison.verdicts.unlinked')}</p>
                <p className="text-2xl font-semibold tabular-nums">{summary.unlinked}</p>
              </CardContent>
            </Card>
          </div>

          {fileError ? (
            <p className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              {fileError}
            </p>
          ) : null}

          {!fileUrl && !fileError ? (
            <div className="flex h-[520px] items-center justify-center rounded-lg border border-border bg-muted text-sm text-muted-foreground">
              {t('viewer.loading')}
            </div>
          ) : null}

          {fileUrl ? (
            <BimViewer
              fileUrl={fileUrl}
              timeline={undefined}
              comparison={comparison.data}
              comparisonMode={colorMode}
              modelId={modelId}
              date={date}
              selectedExpressId={selectedExpressId}
              onSelect={setSelectedExpressId}
            />
          ) : null}

          <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-card px-3 py-2 text-xs">
            <span className="font-medium">{t('viewer.legend')}</span>
            {legendKeys(colorMode).map((key) => (
              <span key={key} className="inline-flex items-center gap-1.5">
                <span
                  className="size-3 rounded-sm"
                  style={{ backgroundColor: LEGEND_COLORS[key] ?? '#94a3b8' }}
                  aria-hidden="true"
                />
                {key === 'ahead' || key === 'on_track' || key === 'behind'
                  ? t(`comparison.verdicts.${key}`)
                  : t(`viewer.${key}`)}
              </span>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-1">
              <CardHeader>
                <CardTitle>{t('comparison.elementInfo')}</CardTitle>
                <CardDescription>{t('comparison.selectElement')}</CardDescription>
              </CardHeader>
              <CardContent>
                {!selectedElement ? (
                  <p className="text-sm text-muted-foreground">{t('comparison.noSelection')}</p>
                ) : (
                  <ElementDetails
                    element={selectedElement}
                    locale={locale}
                    t={t}
                    planning={planning}
                  />
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>{t('comparison.elementsTitle')}</CardTitle>
                <CardDescription>
                  {t('comparison.elementsCount', {
                    shown: filteredElements.length,
                    total: elements.length,
                  })}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {filteredElements.length === 0 ? (
                  <EmptyState
                    className="border-0 bg-transparent"
                    title={t('comparison.emptyTitle')}
                    description={t('comparison.emptyBody')}
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t('comparison.element')}</TableHead>
                          <TableHead>{t('fourD.dates')}</TableHead>
                          <TableHead className="text-end">
                            {t('comparison.plannedProgress')}
                          </TableHead>
                          <TableHead className="text-end">
                            {t('comparison.actualProgress')}
                          </TableHead>
                          <TableHead className="text-end">{t('comparison.variance')}</TableHead>
                          <TableHead>{t('viewer.statusLabel')}</TableHead>
                          <TableHead>{t('comparison.verdict')}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredElements.map((element) => (
                          <TableRow
                            key={element.id}
                            className={
                              element.expressId === selectedExpressId ? 'bg-muted/50' : undefined
                            }
                          >
                            <TableCell>
                              <button
                                type="button"
                                className="space-y-0.5 text-start hover:underline"
                                onClick={() => setSelectedExpressId(element.expressId)}
                              >
                                <span className="block font-medium">
                                  {element.name ?? element.ifcType}
                                </span>
                                <span className="block text-xs text-muted-foreground">
                                  {element.ifcType} · {element.storeyName ?? '—'}
                                </span>
                              </button>
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {element.plannedStartDate && element.plannedEndDate
                                ? `${formatDate(element.plannedStartDate, locale)} → ${formatDate(element.plannedEndDate, locale)}`
                                : '—'}
                            </TableCell>
                            <TableCell className="text-end tabular-nums">
                              {percent(element.plannedProgress, locale)}
                            </TableCell>
                            <TableCell className="text-end tabular-nums">
                              {percent(element.actualProgress, locale)}
                            </TableCell>
                            <TableCell className="text-end tabular-nums">
                              {element.verdict === 'unlinked'
                                ? '—'
                                : signedPercent(element.variance, locale)}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline">
                                {element.status === 'unlinked'
                                  ? t('viewer.unlinked')
                                  : planning(`statuses.${element.status}`)}
                              </Badge>
                              {element.late ? (
                                <Badge variant="destructive" className="ms-1">
                                  {t('comparison.late')}
                                </Badge>
                              ) : null}
                            </TableCell>
                            <TableCell>
                              <Badge variant={verdictTone(element.verdict)}>
                                {t(`comparison.verdicts.${element.verdict}`)}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

function ElementDetails({
  element,
  locale,
  t,
  planning,
}: {
  readonly element: PlannedActualElementResult;
  readonly locale: string;
  readonly t: ReturnType<typeof useTranslations<'bim'>>;
  readonly planning: ReturnType<typeof useTranslations<'planning'>>;
}) {
  return (
    <div className="space-y-3 text-sm">
      <div>
        <p className="font-medium">{element.name ?? element.ifcType}</p>
        <p className="text-xs text-muted-foreground">
          {element.ifcType} · {element.storeyName ?? '—'}
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
        <dt className="text-muted-foreground">{t('comparison.plannedProgress')}</dt>
        <dd className="tabular-nums">{percent(element.plannedProgress, locale)}</dd>
        <dt className="text-muted-foreground">{t('comparison.actualProgress')}</dt>
        <dd className="tabular-nums">{percent(element.actualProgress, locale)}</dd>
        <dt className="text-muted-foreground">{t('comparison.variance')}</dt>
        <dd className="tabular-nums">
          {element.verdict === 'unlinked' ? '—' : signedPercent(element.variance, locale)}
        </dd>
        <dt className="text-muted-foreground">{t('comparison.verdict')}</dt>
        <dd>
          <Badge variant={verdictTone(element.verdict)}>
            {t(`comparison.verdicts.${element.verdict}`)}
          </Badge>
        </dd>
        <dt className="text-muted-foreground">{t('viewer.statusLabel')}</dt>
        <dd>
          {element.status === 'unlinked'
            ? t('viewer.unlinked')
            : planning(`statuses.${element.status}`)}
        </dd>
        <dt className="text-muted-foreground">{t('fourD.dates')}</dt>
        <dd className="text-xs">
          {element.plannedStartDate && element.plannedEndDate
            ? `${formatDate(element.plannedStartDate, locale)} → ${formatDate(element.plannedEndDate, locale)}`
            : '—'}
        </dd>
      </dl>
      {element.activities.length > 0 ? (
        <div className="space-y-2 border-t border-border pt-3">
          <p className="text-xs font-medium text-muted-foreground">{t('comparison.activities')}</p>
          <ul className="space-y-2">
            {element.activities.map((activity) => (
              <li key={activity.id} className="rounded-md border border-border p-2">
                <p className="font-medium">
                  <span dir="ltr">{activity.code}</span> · {activity.name}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <span>
                    {t('comparison.plannedShort')} {percent(activity.plannedProgress, locale)}
                  </span>
                  <span>
                    {t('comparison.actualShort')} {percent(activity.actualProgress, locale)}
                  </span>
                  <span className="tabular-nums">{signedPercent(activity.variance, locale)}</span>
                  {activity.late ? (
                    <Badge variant="destructive">{t('comparison.late')}</Badge>
                  ) : null}
                </p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
