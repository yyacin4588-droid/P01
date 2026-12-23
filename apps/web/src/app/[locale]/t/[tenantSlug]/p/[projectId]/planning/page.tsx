'use client';

import {
  CalendarClock,
  CalendarRange,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  GitBranch,
  Milestone,
  Pencil,
  Plus,
  Search,
  Timer,
  TriangleAlert,
  Trash2,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Input,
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
import { SCHEDULE_ACTIVITY_STATUSES } from '@p01/shared';
import { useErrorMessage } from '@/lib/errors';
import { formatDate, formatNumber } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import {
  useCriticalPath,
  useScheduleActivities,
  useScheduleActivityDirectory,
  useScheduleDependencies,
  useStructure,
} from '@/lib/queries';
import { useDeleteScheduleDependency } from '@/lib/mutations';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { ScheduleActivityRecord } from '@/lib/types';
import { useProjectContext } from '@/components/projects/project-context';
import { useWorkspace } from '@/components/workspace/workspace-context';
import { KpiCard } from '@/components/p2/kpi';
import { statusTone } from '@/components/p2/status';
import { GanttChart } from '@/components/p3/gantt';
import { ActivityFormDialog, DependencyFormDialog } from '@/components/p3/planning-dialogs';

function PlanningPageContent() {
  const searchParams = useSearchParams();
  const statusParam = searchParams.get('status') ?? '';
  const normalizedStatus = statusParam === 'stopped' ? 'delayed' : statusParam;
  const initialStatus = SCHEDULE_ACTIVITY_STATUSES.includes(
    normalizedStatus as (typeof SCHEDULE_ACTIVITY_STATUSES)[number],
  )
    ? normalizedStatus
    : '';
  const t = useTranslations('planning');
  const common = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const { tenant, permissions } = useWorkspace();
  const { project } = useProjectContext();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(initialStatus);
  const [lotId, setLotId] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search, 300);
  const [activityDialogOpen, setActivityDialogOpen] = useState(false);
  const [dependencyDialogOpen, setDependencyDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduleActivityRecord | null>(null);

  const canManage = hasPermission(permissions, 'schedule:manage');
  useEffect(() => {
    setStatus(initialStatus);
    setPage(1);
  }, [initialStatus]);
  const activities = useScheduleActivities(tenant.id, project.id, {
    search: debouncedSearch || undefined,
    status: status || undefined,
    lotId: lotId || undefined,
    page,
  });
  const directory = useScheduleActivityDirectory(tenant.id, project.id);
  const dependencies = useScheduleDependencies(tenant.id, project.id);
  const criticalPath = useCriticalPath(tenant.id, project.id);
  const structure = useStructure(tenant.id, project.id);
  const deleteDependency = useDeleteScheduleDependency(tenant.id, project.id);

  const criticalIds = useMemo(
    () => new Set(criticalPath.data?.criticalPath.criticalPath ?? []),
    [criticalPath.data],
  );
  const allActivities = directory.data?.items ?? [];
  const activityById = useMemo(
    () => new Map(allActivities.map((activity) => [activity.id, activity])),
    [allActivities],
  );
  const total = activities.data?.total ?? 0;
  const pageSize = activities.data?.pageSize ?? 100;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const critical = criticalPath.data?.criticalPath;

  const ganttActivities = useMemo(
    () =>
      (activities.data?.items ?? []).map((activity) => ({
        ...activity,
        isCritical: criticalIds.has(activity.id),
      })),
    [activities.data, criticalIds],
  );

  const kpis = useMemo(() => {
    const items = allActivities;
    return {
      total: items.length,
      inProgress: items.filter((activity) => activity.status === 'in_progress').length,
      completed: items.filter((activity) => activity.status === 'completed').length,
      delayed: items.filter((activity) => activity.status === 'delayed').length,
      critical: critical?.criticalPath.length ?? 0,
      duration: critical?.projectDurationDays ?? 0,
    };
  }, [allActivities, critical]);

  const removeDependency = async (dependencyId: string) => {
    try {
      await deleteDependency.mutateAsync(dependencyId);
      toast.success(t('dependencyRemoved'));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  if (activities.isLoading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-96 max-w-full" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (activities.isError) {
    return (
      <ErrorState
        title={common('errorTitle')}
        description={errorMessage(activities.error)}
        retryLabel={common('retry')}
        onRetry={() => void activities.refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
          <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>
        {canManage ? (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => setDependencyDialogOpen(true)}
              disabled={allActivities.length < 2}
            >
              <GitBranch className="size-4" aria-hidden />
              {t('newDependency')}
            </Button>
            <Button
              onClick={() => {
                setEditing(null);
                setActivityDialogOpen(true);
              }}
            >
              <Plus className="size-4" aria-hidden />
              {t('newActivity')}
            </Button>
          </div>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <KpiCard
          label={t('kpi.activitiesTotal')}
          value={kpis.total}
          icon={CalendarRange}
          tone="primary"
        />
        <KpiCard label={t('kpi.inProgress')} value={kpis.inProgress} icon={CircleDot} tone="info" />
        <KpiCard
          label={t('kpi.completed')}
          value={kpis.completed}
          icon={CheckCircle2}
          tone="success"
        />
        <KpiCard
          label={t('kpi.delayed')}
          value={kpis.delayed}
          icon={TriangleAlert}
          tone="destructive"
        />
        <KpiCard
          label={t('kpi.criticalActivities')}
          value={kpis.critical}
          icon={GitBranch}
          tone="warning"
        />
        <KpiCard
          label={t('kpi.projectDuration')}
          value={t('kpi.days', { count: kpis.duration })}
          icon={Timer}
          tone="muted"
        />
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">{t('ganttTitle')}</CardTitle>
          <span className="text-xs text-muted-foreground">{t('ganttHint')}</span>
        </CardHeader>
        <CardContent>
          <GanttChart
            activities={ganttActivities}
            labels={{ today: t('today'), critical: t('critical'), normal: t('normal') }}
            emptyLabel={t('ganttEmpty')}
          />
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t('activitiesTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground"
                  aria-hidden
                />
                <Input
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  placeholder={t('searchPlaceholder')}
                  className="ps-9"
                  aria-label={t('searchPlaceholder')}
                />
              </div>
              <Select
                value={status || 'all'}
                onValueChange={(next) => {
                  setStatus(next === 'all' ? '' : next);
                  setPage(1);
                }}
              >
                <SelectTrigger className="sm:w-48" aria-label={t('filterStatus')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('allStatuses')}</SelectItem>
                  {SCHEDULE_ACTIVITY_STATUSES.map((value) => (
                    <SelectItem key={value} value={value}>
                      {t(`statuses.${value}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={lotId || 'all'}
                onValueChange={(next) => {
                  setLotId(next === 'all' ? '' : next);
                  setPage(1);
                }}
              >
                <SelectTrigger className="sm:w-48" aria-label={t('filterLot')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('allLots')}</SelectItem>
                  {(structure.data?.structure.lots ?? []).map((lot) => (
                    <SelectItem key={lot.id} value={lot.id}>
                      {lot.code} — {lot.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {activities.data && activities.data.items.length === 0 ? (
              <EmptyState
                icon={<CalendarClock className="size-5" aria-hidden />}
                title={search || status || lotId ? t('noResultsTitle') : t('emptyTitle')}
                description={search || status || lotId ? t('noResultsBody') : t('emptyBody')}
                action={
                  canManage && !search && !status && !lotId ? (
                    <Button
                      onClick={() => {
                        setEditing(null);
                        setActivityDialogOpen(true);
                      }}
                    >
                      <Plus className="size-4" aria-hidden />
                      {t('newActivity')}
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('table.code')}</TableHead>
                      <TableHead>{t('table.name')}</TableHead>
                      <TableHead>{t('table.start')}</TableHead>
                      <TableHead>{t('table.end')}</TableHead>
                      <TableHead className="w-40">{t('table.progress')}</TableHead>
                      <TableHead>{t('table.status')}</TableHead>
                      {canManage ? (
                        <TableHead className="w-16">{common('actions')}</TableHead>
                      ) : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(activities.data?.items ?? []).map((activity) => (
                      <TableRow key={activity.id}>
                        <TableCell className="font-mono text-xs" dir="ltr">
                          {activity.code}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{activity.name}</span>
                            {activity.isMilestone ? (
                              <Badge variant="warning" className="gap-1">
                                <Milestone className="size-3" aria-hidden />
                                {t('milestone')}
                              </Badge>
                            ) : null}
                            {criticalIds.has(activity.id) ? (
                              <Badge variant="destructive">{t('critical')}</Badge>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="tabular-nums" dir="ltr">
                          {formatDate(activity.startDate, locale)}
                        </TableCell>
                        <TableCell className="tabular-nums" dir="ltr">
                          {formatDate(activity.endDate, locale)}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{
                                  width: `${Math.min(100, Math.max(0, Number(activity.progress) || 0))}%`,
                                }}
                              />
                            </div>
                            <span className="w-12 text-end text-xs tabular-nums" dir="ltr">
                              {formatNumber(Number(activity.progress) || 0, locale)}%
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={statusTone(activity.status)}>
                            {t(`statuses.${activity.status}`)}
                          </Badge>
                        </TableCell>
                        {canManage ? (
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={common('edit')}
                              onClick={() => {
                                setEditing(activity);
                                setActivityDialogOpen(true);
                              }}
                            >
                              <Pencil className="size-4" aria-hidden />
                            </Button>
                          </TableCell>
                        ) : null}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">{t('count', { count: total })}</p>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="icon"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  aria-label={common('previous')}
                >
                  <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden />
                </Button>
                <span className="px-2 text-xs tabular-nums" dir="ltr">
                  {page} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  disabled={page >= totalPages}
                  onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                  aria-label={common('next')}
                >
                  <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('criticalPathTitle')}</CardTitle>
            </CardHeader>
            <CardContent>
              {criticalPath.isLoading ? (
                <Skeleton className="h-24 w-full" />
              ) : criticalPath.isError ? (
                <p className="text-sm text-muted-foreground">{errorMessage(criticalPath.error)}</p>
              ) : !critical || critical.criticalPath.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('criticalPathEmpty')}</p>
              ) : (
                <ol className="space-y-2">
                  {critical.activities
                    .filter((activity) => activity.isCritical)
                    .map((activity) => (
                      <li
                        key={activity.id}
                        className="flex items-start justify-between gap-2 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium">{activity.name}</p>
                          <p className="text-xs text-muted-foreground" dir="ltr">
                            {formatDate(activity.startDate, locale)} →{' '}
                            {formatDate(activity.endDate, locale)}
                          </p>
                        </div>
                        <Badge variant="destructive" className="shrink-0">
                          {t('durationDays', { count: activity.durationDays })}
                        </Badge>
                      </li>
                    ))}
                </ol>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('dependenciesTitle')}</CardTitle>
            </CardHeader>
            <CardContent>
              {dependencies.isLoading ? (
                <Skeleton className="h-20 w-full" />
              ) : dependencies.isError ? (
                <p className="text-sm text-muted-foreground">{errorMessage(dependencies.error)}</p>
              ) : (dependencies.data?.dependencies.length ?? 0) === 0 ? (
                <p className="text-sm text-muted-foreground">{t('dependenciesEmpty')}</p>
              ) : (
                <ul className="space-y-2">
                  {(dependencies.data?.dependencies ?? []).map((dependency) => {
                    const predecessor = activityById.get(dependency.predecessorId);
                    const successor = activityById.get(dependency.successorId);
                    return (
                      <li
                        key={dependency.id}
                        className="flex items-start justify-between gap-2 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="truncate">
                            <span className="font-medium">{predecessor?.code ?? '—'}</span>
                            <span className="mx-1 text-muted-foreground" dir="ltr">
                              {dependency.type}
                              {dependency.lagDays !== 0 ? ` +${dependency.lagDays}d` : ''}
                            </span>
                            <span className="font-medium">{successor?.code ?? '—'}</span>
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {predecessor?.name ?? ''} → {successor?.name ?? ''}
                          </p>
                        </div>
                        {canManage ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={t('removeDependency')}
                            onClick={() => void removeDependency(dependency.id)}
                            disabled={deleteDependency.isPending}
                          >
                            <Trash2 className="size-4 text-destructive" aria-hidden />
                          </Button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ActivityFormDialog
        open={activityDialogOpen}
        onOpenChange={setActivityDialogOpen}
        tenantId={tenant.id}
        projectId={project.id}
        activity={editing ?? undefined}
        activities={allActivities}
        structure={structure.data?.structure}
      />
      <DependencyFormDialog
        open={dependencyDialogOpen}
        onOpenChange={setDependencyDialogOpen}
        tenantId={tenant.id}
        projectId={project.id}
        activities={allActivities}
      />
    </div>
  );
}

export default function PlanningPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-96 max-w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      }
    >
      <PlanningPageContent />
    </Suspense>
  );
}
