'use client';

import { ChevronDown, Link2, Loader2, RefreshCw, SlidersHorizontal, Unlink } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Badge,
  Button,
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
} from '@p01/ui';
import { apiFetch } from '@/lib/api';
import { useErrorMessage } from '@/lib/errors';
import { formatDate } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import {
  useBimElementLinks,
  useBimModelDirectory,
  useBimTimeline,
  useScheduleActivityDirectory,
} from '@/lib/queries';
import { useCreateBimElementLink, useDeleteBimElementLink } from '@/lib/mutations';
import { useWorkspace } from '@/components/workspace/workspace-context';
import { addDays, dayDiff, todayIso } from './bim-shared';

const BimViewer = dynamic(() => import('./bim-viewer').then((mod) => mod.BimViewer), {
  ssr: false,
  loading: () => <ViewerLoading />,
});

function ViewerLoading() {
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

const LEGEND: readonly { key: string; color: string }[] = [
  { key: 'upcoming', color: '#cbd5e1' },
  { key: 'inProgress', color: '#2563eb' },
  { key: 'completed', color: '#16a34a' },
  { key: 'delayed', color: '#dc2626' },
  { key: 'unlinked', color: '#94a3b8' },
];

const STATUS_FILTERS = [
  { value: 'all', label: 'viewer.allStatuses' },
  { value: 'upcoming', label: 'viewer.upcoming' },
  { value: 'in_progress', label: 'viewer.inProgress' },
  { value: 'completed', label: 'viewer.completed' },
  { value: 'delayed', label: 'viewer.delayed' },
  { value: 'unlinked', label: 'viewer.unlinked' },
] as const;

export interface BimViewerTabState {
  readonly modelId: string;
  readonly date: string;
  readonly selectedExpressId: number | null;
  readonly statusFilter: string;
  readonly storeyFilter: string;
  readonly modelPanelOpen: boolean;
  readonly propertiesPanelOpen: boolean;
}

export function createBimViewerState(): BimViewerTabState {
  return {
    modelId: '',
    date: todayIso(),
    selectedExpressId: null,
    statusFilter: 'all',
    storeyFilter: 'all',
    modelPanelOpen: true,
    propertiesPanelOpen: true,
  };
}

export function BimViewerTab({
  tenantId,
  projectId,
  state,
  onPatch,
  onNavigate,
}: {
  readonly tenantId: string;
  readonly projectId: string;
  readonly state: BimViewerTabState;
  readonly onPatch: (patch: Partial<BimViewerTabState>) => void;
  readonly onNavigate: (tab: 'models') => void;
}) {
  const t = useTranslations('bim');
  const planning = useTranslations('planning');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const { permissions } = useWorkspace();
  const canManage = hasPermission(permissions, 'bim:manage');
  const models = useBimModelDirectory(tenantId, projectId);
  const timeline = useBimTimeline(tenantId, projectId);
  const activities = useScheduleActivityDirectory(tenantId, projectId);
  const createLink = useCreateBimElementLink(tenantId, projectId);
  const deleteLink = useDeleteBimElementLink(tenantId, projectId);

  const allModels = useMemo(() => models.data?.items ?? [], [models.data]);
  const readyModels = useMemo(
    () => allModels.filter((model) => model.status === 'ready'),
    [allModels],
  );
  const pendingModels = useMemo(
    () =>
      allModels.filter((model) => model.status === 'uploaded' || model.status === 'processing'),
    [allModels],
  );
  const failedModels = useMemo(
    () => allModels.filter((model) => model.status === 'failed'),
    [allModels],
  );

  const activeModel = readyModels.find((model) => model.id === state.modelId);
  const activeModelId = activeModel?.id ?? '';
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileAttempt, setFileAttempt] = useState(0);
  const [activityId, setActivityId] = useState('');

  useEffect(() => {
    if (readyModels.length === 0) {
      if (state.modelId) {
        onPatch({ modelId: '', selectedExpressId: null });
      }
      return;
    }
    if (!readyModels.some((model) => model.id === state.modelId)) {
      onPatch({ modelId: readyModels[0]?.id ?? '', selectedExpressId: null });
    }
  }, [readyModels, state.modelId, onPatch]);

  useEffect(() => {
    if (!activeModelId) {
      setFileUrl(null);
      setFileError(null);
      return;
    }
    let cancelled = false;
    setFileUrl(null);
    setFileError(null);
    apiFetch<{ download: { url: string } }>(
      `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/models/${activeModelId}/file`,
    )
      .then((result) => {
        if (!cancelled) {
          setFileUrl(result.download.url);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setFileError(errorMessage(error));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeModelId, tenantId, projectId, errorMessage, fileAttempt]);

  const modelElements = useMemo(
    () =>
      (timeline.data?.elements ?? []).filter((element) => element.modelId === activeModelId),
    [timeline.data, activeModelId],
  );
  const storeys = useMemo(
    () =>
      Array.from(
        new Set(
          modelElements
            .map((element) => element.storeyName)
            .filter((value): value is string => Boolean(value)),
        ),
      ).sort((left, right) => left.localeCompare(right)),
    [modelElements],
  );
  const selectedElement = useMemo(
    () =>
      state.selectedExpressId === null
        ? null
        : (modelElements.find((element) => element.expressId === state.selectedExpressId) ??
          null),
    [modelElements, state.selectedExpressId],
  );
  const links = useBimElementLinks(tenantId, projectId, selectedElement?.id);

  const range = useMemo(() => {
    const starts = modelElements
      .map((element) => element.startDate)
      .filter((value): value is string => Boolean(value))
      .sort();
    const ends = modelElements
      .map((element) => element.endDate)
      .filter((value): value is string => Boolean(value))
      .sort();
    const start = starts[0] ?? todayIso();
    const end = ends[ends.length - 1] ?? addDays(start, 30);
    return { start, end, days: Math.max(1, dayDiff(start, end)) };
  }, [modelElements]);

  useEffect(() => {
    if (!activeModelId) {
      return;
    }
    if (dayDiff(range.start, state.date) < 0 || dayDiff(range.start, state.date) > range.days) {
      onPatch({ date: range.start });
    }
  }, [range, state.date, activeModelId, onPatch]);

  const link = async () => {
    if (!selectedElement || !activityId) {
      return;
    }
    try {
      await createLink.mutateAsync({ elementId: selectedElement.id, activityId });
      setActivityId('');
      toast.success(t('toasts.linkCreated'));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const unlink = async (linkId: string) => {
    try {
      await deleteLink.mutateAsync(linkId);
      toast.success(t('toasts.linkRemoved'));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const handleSelectElement = useCallback(
    (expressId: number | null) => onPatch({ selectedExpressId: expressId }),
    [onPatch],
  );

  if (models.isLoading || timeline.isLoading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-[520px] w-full" />
      </div>
    );
  }

  if (models.isError || !models.data) {
    return (
      <ErrorState
        title={t('viewer.title')}
        description={errorMessage(models.error)}
        retryLabel={t('actions.refresh')}
        onRetry={() => void models.refetch()}
      />
    );
  }

  if (allModels.length === 0) {
    return (
      <EmptyState
        title={t('viewer.importTitle')}
        description={t('viewer.importBody')}
        icon={<span aria-hidden="true">3D</span>}
        action={
          <Button onClick={() => onNavigate('models')}>
            {t('viewer.importAction')}
          </Button>
        }
      />
    );
  }

  if (readyModels.length === 0) {
    const hasPending = pendingModels.length > 0;
    return (
      <Card>
        <CardHeader>
          <CardTitle>
            {hasPending ? t('viewer.processingTitle') : t('viewer.failedTitle')}
          </CardTitle>
          <CardDescription>
            {hasPending ? t('viewer.processingBody') : t('viewer.failedBody')}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ul className="space-y-2">
            {pendingModels.map((model) => (
              <li
                key={model.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-3 py-2 text-sm"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Loader2 className="size-4 shrink-0 animate-spin text-primary" aria-hidden="true" />
                  <span className="truncate font-medium">{model.name}</span>
                </span>
                <Badge variant="info">{t(`models.statuses.${model.status}`)}</Badge>
              </li>
            ))}
            {failedModels.map((model) => (
              <li
                key={model.id}
                className="space-y-1 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="truncate font-medium">{model.name}</span>
                  <Badge variant="destructive">{t(`models.statuses.${model.status}`)}</Badge>
                </div>
                {model.processingError ? (
                  <p className="text-xs leading-5 text-destructive">
                    {t('models.failedMessage', { message: model.processingError })}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => void models.refetch()}>
              <RefreshCw aria-hidden="true" />
              {t('actions.refresh')}
            </Button>
            <Button variant="ghost" onClick={() => onNavigate('models')}>
              {t('viewer.openModels')}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {pendingModels.length > 0 || failedModels.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-primary/25 bg-primary/5 p-3 text-sm">
          <p>{t('viewer.pendingNote')}</p>
          <Button variant="outline" size="sm" onClick={() => onNavigate('models')}>
            {t('viewer.openModels')}
          </Button>
        </div>
      ) : null}

      {timeline.isError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-primary/25 bg-primary/5 p-3 text-sm">
          <p>{errorMessage(timeline.error)}</p>
          <Button variant="outline" size="sm" onClick={() => void timeline.refetch()}>
            {t('actions.refresh')}
          </Button>
        </div>
      ) : null}

      <section className="rounded-lg border border-border bg-card">
        <button
          type="button"
          aria-expanded={state.modelPanelOpen}
          aria-controls="bim-model-panel"
          onClick={() => onPatch({ modelPanelOpen: !state.modelPanelOpen })}
          className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-start text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex items-center gap-2">
            <SlidersHorizontal className="size-4 text-muted-foreground" aria-hidden="true" />
            {t('viewer.modelPanel')}
          </span>
          <ChevronDown
            className={`size-4 text-muted-foreground transition-transform ${
              state.modelPanelOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>
        {state.modelPanelOpen ? (
          <div
            id="bim-model-panel"
            className="flex flex-wrap items-end gap-3 border-t border-border p-3"
          >
            <div className="w-full max-w-sm space-y-1">
              <Label>{t('viewer.model')}</Label>
              <Select
                value={activeModelId}
                onValueChange={(value) =>
                  onPatch({
                    modelId: value,
                    selectedExpressId: null,
                    statusFilter: 'all',
                    storeyFilter: 'all',
                  })
                }
              >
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
              <Label htmlFor="bim-viewer-date">{t('viewer.date')}</Label>
              <Input
                id="bim-viewer-date"
                type="date"
                value={state.date}
                onChange={(event) =>
                  onPatch({ date: event.target.value || todayIso() })
                }
              />
            </div>
            <div className="min-w-56 flex-1 space-y-1">
              <Label htmlFor="bim-viewer-slider">{t('viewer.dateHint')}</Label>
              <input
                id="bim-viewer-slider"
                type="range"
                min={0}
                max={range.days}
                step={1}
                value={Math.min(range.days, Math.max(0, dayDiff(range.start, state.date)))}
                onChange={(event) =>
                  onPatch({ date: addDays(range.start, Number(event.target.value)) })
                }
                className="h-2 w-full cursor-pointer appearance-none rounded-full bg-muted accent-primary"
              />
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>{formatDate(range.start, locale)}</span>
                <span>{formatDate(range.end, locale)}</span>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      <section className="rounded-lg border border-border bg-card">
        <button
          type="button"
          aria-expanded={state.propertiesPanelOpen}
          aria-controls="bim-properties-panel"
          onClick={() => onPatch({ propertiesPanelOpen: !state.propertiesPanelOpen })}
          className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-start text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex items-center gap-2">
            <SlidersHorizontal className="size-4 text-muted-foreground" aria-hidden="true" />
            {t('viewer.propertiesPanel')}
          </span>
          <ChevronDown
            className={`size-4 text-muted-foreground transition-transform ${
              state.propertiesPanelOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>
        {state.propertiesPanelOpen ? (
          <div
            id="bim-properties-panel"
            className="grid gap-3 border-t border-border p-3 sm:grid-cols-2"
          >
            <div className="space-y-1">
              <Label>{t('viewer.statusFilter')}</Label>
              <Select
                value={state.statusFilter}
                onValueChange={(value) => onPatch({ statusFilter: value })}
              >
                <SelectTrigger aria-label={t('viewer.statusFilter')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_FILTERS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {t(option.label)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>{t('viewer.storeyFilter')}</Label>
              <Select
                value={storeys.includes(state.storeyFilter) ? state.storeyFilter : 'all'}
                onValueChange={(value) => onPatch({ storeyFilter: value })}
              >
                <SelectTrigger aria-label={t('viewer.storeyFilter')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('viewer.allStoreys')}</SelectItem>
                  {storeys.map((storey) => (
                    <SelectItem key={storey} value={storey}>
                      {storey}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        ) : null}
      </section>

      {fileError ? (
        <Card>
          <CardContent className="space-y-3 p-4">
            <div role="alert">
              <p className="text-sm font-medium text-destructive">{t('viewer.fileErrorTitle')}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{fileError}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setFileAttempt((value) => value + 1)}
              >
                {t('viewer.retry')}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => onNavigate('models')}>
                {t('viewer.openModels')}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {!fileUrl && !fileError ? (
        <div className="flex h-[520px] items-center justify-center rounded-lg border border-border bg-muted text-sm text-muted-foreground">
          {t('viewer.loading')}
        </div>
      ) : null}

      {fileUrl ? (
        <BimViewer
          fileUrl={fileUrl}
          timeline={timeline.data}
          modelId={activeModelId}
          date={state.date}
          statusFilter={state.statusFilter}
          storeyFilter={state.storeyFilter}
          selectedExpressId={state.selectedExpressId}
          onSelect={handleSelectElement}
          onOpenModels={() => onNavigate('models')}
        />
      ) : null}

      <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-card px-3 py-2 text-xs">
        <span className="font-medium">{t('viewer.legend')}</span>
        {LEGEND.map((entry) => (
          <span key={entry.key} className="inline-flex items-center gap-1.5">
            <span
              className="size-3 rounded-sm"
              style={{ backgroundColor: entry.color }}
              aria-hidden="true"
            />
            {t(`viewer.${entry.key}`)}
          </span>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t('viewer.elementInfo')}</CardTitle>
            <CardDescription>{t('viewer.selectElement')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {!selectedElement ? (
              <p className="text-sm text-muted-foreground">{t('viewer.noSelection')}</p>
            ) : (
              <>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <dt className="text-muted-foreground">{t('viewer.element')}</dt>
                  <dd className="font-medium">{selectedElement.name ?? '—'}</dd>
                  <dt className="text-muted-foreground">{t('viewer.type')}</dt>
                  <dd>{selectedElement.ifcType}</dd>
                  <dt className="text-muted-foreground">{t('viewer.storey')}</dt>
                  <dd>{selectedElement.storeyName ?? '—'}</dd>
                  <dt className="text-muted-foreground">{t('viewer.expressId')}</dt>
                  <dd className="tabular-nums">{selectedElement.expressId}</dd>
                  <dt className="text-muted-foreground">{t('viewer.globalId')}</dt>
                  <dd className="truncate text-xs" dir="ltr">
                    {selectedElement.globalId ?? '—'}
                  </dd>
                  <dt className="text-muted-foreground">{t('viewer.statusLabel')}</dt>
                  <dd>
                    <Badge variant="outline">
                      {selectedElement.status === 'unlinked'
                        ? t('viewer.unlinked')
                        : planning(`statuses.${selectedElement.status}`)}
                    </Badge>
                  </dd>
                </dl>
                <div className="space-y-2 border-t border-border pt-3">
                  <p className="text-sm font-medium">{t('viewer.activities')}</p>
                  {(links.data?.links ?? []).length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t('viewer.noActivity')}</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {(links.data?.links ?? []).map((entry) => (
                        <li
                          key={entry.id}
                          className="flex items-center justify-between gap-2 rounded-md border border-border px-2 py-1.5 text-sm"
                        >
                          <span className="min-w-0">
                            <span className="font-medium">{entry.activityCode}</span>{' '}
                            <span className="text-muted-foreground">{entry.activityName}</span>
                          </span>
                          {canManage ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={t('actions.unlink')}
                              onClick={() => void unlink(entry.id)}
                              disabled={deleteLink.isPending}
                            >
                              <Unlink className="size-4 text-destructive" aria-hidden="true" />
                            </Button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                  {canManage ? (
                    <div className="flex items-end gap-2">
                      <div className="flex-1 space-y-1">
                        <Label>{t('viewer.linkActivity')}</Label>
                        <Select value={activityId} onValueChange={setActivityId}>
                          <SelectTrigger aria-label={t('viewer.linkActivity')}>
                            <SelectValue placeholder={t('viewer.selectActivity')} />
                          </SelectTrigger>
                          <SelectContent>
                            {(activities.data?.items ?? []).map((activity) => (
                              <SelectItem key={activity.id} value={activity.id}>
                                {activity.code} — {activity.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <Button
                        onClick={() => void link()}
                        disabled={!activityId || createLink.isPending}
                      >
                        <Link2 aria-hidden="true" />
                        {t('actions.link')}
                      </Button>
                    </div>
                  ) : null}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('viewer.title')}</CardTitle>
            <CardDescription>{t('viewer.description')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">{t('models.elements')}</span>
              <span className="tabular-nums">{modelElements.length}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">{t('kpi.elementsLinked')}</span>
              <span className="tabular-nums">
                {modelElements.filter((element) => element.status !== 'unlinked').length}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">{t('viewer.unlinked')}</span>
              <span className="tabular-nums">
                {modelElements.filter((element) => element.status === 'unlinked').length}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">{t('viewer.date')}</span>
              <span>{formatDate(state.date, locale)}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
