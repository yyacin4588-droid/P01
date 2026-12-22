'use client';

import { Link2, Unlink } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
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
import { BimViewer } from './bim-viewer';
import { addDays, dayDiff, todayIso } from './bim-shared';

const LEGEND: readonly { key: string; color: string }[] = [
  { key: 'upcoming', color: '#cbd5e1' },
  { key: 'inProgress', color: '#2563eb' },
  { key: 'completed', color: '#16a34a' },
  { key: 'delayed', color: '#dc2626' },
  { key: 'unlinked', color: '#94a3b8' },
];

export function BimViewerTab({
  tenantId,
  projectId,
}: {
  readonly tenantId: string;
  readonly projectId: string;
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

  const readyModels = useMemo(
    () => (models.data?.items ?? []).filter((model) => model.status === 'ready'),
    [models.data],
  );
  const [modelId, setModelId] = useState('');
  const [date, setDate] = useState(todayIso());
  const [selectedExpressId, setSelectedExpressId] = useState<number | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [activityId, setActivityId] = useState('');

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
          setFileError(errorMessage(error));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [modelId, tenantId, projectId, errorMessage]);

  const modelElements = useMemo(
    () => (timeline.data?.elements ?? []).filter((element) => element.modelId === modelId),
    [timeline.data, modelId],
  );
  const selectedElement = useMemo(
    () =>
      selectedExpressId === null
        ? null
        : (modelElements.find((element) => element.expressId === selectedExpressId) ?? null),
    [modelElements, selectedExpressId],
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
    if (dayDiff(range.start, date) < 0 || dayDiff(range.start, date) > range.days) {
      setDate(range.start);
    }
  }, [range, date]);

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

  if (models.isLoading || timeline.isLoading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-[520px] w-full" />
      </div>
    );
  }

  if (readyModels.length === 0) {
    return (
      <EmptyState
        title={t('viewer.noModelTitle')}
        description={t('viewer.noModelBody')}
        icon={<span aria-hidden="true">3D</span>}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full max-w-sm space-y-1">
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
          <Label htmlFor="bim-viewer-date">{t('viewer.date')}</Label>
          <Input
            id="bim-viewer-date"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value || todayIso())}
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
            value={Math.min(range.days, Math.max(0, dayDiff(range.start, date)))}
            onChange={(event) => setDate(addDays(range.start, Number(event.target.value)))}
            className="h-2 w-full cursor-pointer appearance-none rounded-full bg-muted accent-primary"
          />
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{formatDate(range.start, locale)}</span>
            <span>{formatDate(range.end, locale)}</span>
          </div>
        </div>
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
          timeline={timeline.data}
          modelId={modelId}
          date={date}
          selectedExpressId={selectedExpressId}
          onSelect={setSelectedExpressId}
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
              <span>{formatDate(date, locale)}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
