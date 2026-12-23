'use client';

import {
  BadgeCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  Gauge,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Suspense, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@p01/ui';
import { QUALITY_CHECK_RESULTS, QUALITY_CHECK_STATUSES } from '@p01/shared';
import { formatDate, formatNumber } from '@/lib/format';
import { useErrorMessage } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import { useCloseQualityCheck } from '@/lib/mutations';
import { useDashboardStream } from '@/lib/dashboard-stream';
import { useQualityChecks, useQualityDashboard } from '@/lib/queries';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { GroupCount, QualityCheckRecord } from '@/lib/types';
import { useProjectContext } from '@/components/projects/project-context';
import { useWorkspace } from '@/components/workspace/workspace-context';
import { KpiCard } from '@/components/p2/kpi';
import { AnalyticsPanel } from '@/components/p2/analytics-panel';
import { MobileRecordCard, MobileRecordList } from '@/components/p2/record-list';
import { ExportMenu } from '@/components/p2/export-menu';
import { QualityCheckFormDialog } from '@/components/p2/field-dialogs';
import { LabTestsTab } from '@/components/p2/lab-tests-tab';
import { statusTone } from '@/components/p2/status';

const PAGE_SIZE = 20;

function QualitySkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-96 max-w-full" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <Skeleton key={index} className="h-24 w-full" />
        ))}
      </div>
      <Skeleton className="h-72 w-full" />
    </div>
  );
}

function GroupCounts({
  title,
  emptyLabel,
  groups,
}: {
  readonly title: string;
  readonly emptyLabel: string;
  readonly groups: readonly GroupCount[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">{emptyLabel}</p>
        ) : (
          <ul className="space-y-2">
            {groups.map((group) => (
              <li key={group.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate">{group.name}</span>
                <Badge variant="secondary" className="tabular-nums">
                  {group.count}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function QualityPageContent() {
  const searchParams = useSearchParams();
  const resultParam = searchParams.get('result') ?? '';
  const initialResult =
    resultParam === 'fail' || resultParam === 'pass' || resultParam === 'pending'
      ? resultParam
      : '';
  const t = useTranslations('quality');
  const common = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const { tenant, permissions } = useWorkspace();
  const { project } = useProjectContext();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [result, setResult] = useState(initialResult);
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search, 300);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<QualityCheckRecord | null>(null);

  const checks = useQualityChecks(tenant.id, project.id, {
    search: debouncedSearch || undefined,
    status: status || undefined,
    result: result || undefined,
    page,
  });
  const dashboard = useQualityDashboard(tenant.id, project.id);
  useDashboardStream({ tenantId: tenant.id, projectId: project.id });
  const closeCheck = useCloseQualityCheck(tenant.id, project.id);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status, result]);

  const canCreate = hasPermission(permissions, 'quality_check:create');
  const canUpdate = hasPermission(permissions, 'quality_check:update');
  const total = checks.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const items = checks.data?.items ?? [];
  const filtersActive = Boolean(debouncedSearch || status || result);
  const kpi = dashboard.data?.dashboard;

  if (dashboard.isPending && !dashboard.data && checks.isPending && !checks.data) {
    return <QualitySkeleton />;
  }

  const closeNonConformity = async (check: QualityCheckRecord) => {
    try {
      await closeCheck.mutateAsync(check.id);
      toast.success(t('closed'));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
            <Badge variant="secondary">{t('count', { count: total })}</Badge>
          </div>
          <p className="max-w-3xl text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportMenu tenantId={tenant.id} projectId={project.id} resource="quality-checks" />
          {canCreate ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus aria-hidden="true" />
              {t('newCheck')}
            </Button>
          ) : null}
        </div>
      </div>

      <Tabs defaultValue="checks">
        <TabsList>
          <TabsTrigger value="checks">{t('tabs.checks')}</TabsTrigger>
          <TabsTrigger value="labTests">{t('tabs.labTests')}</TabsTrigger>
        </TabsList>
        <TabsContent value="checks">
          <Card className="p-3">
            <div className="flex flex-col gap-2 lg:flex-row">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={t('searchPlaceholder')}
                  aria-label={t('searchPlaceholder')}
                  className="ps-9"
                />
              </div>
              <Select
                value={result || 'all'}
                onValueChange={(value) => setResult(value === 'all' ? '' : value)}
              >
                <SelectTrigger className="lg:w-44" aria-label={t('filterResult')}>
                  <SelectValue placeholder={t('allResults')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('allResults')}</SelectItem>
                  {QUALITY_CHECK_RESULTS.map((option) => (
                    <SelectItem key={option} value={option}>
                      {t(`results.${option}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={status || 'all'}
                onValueChange={(value) => setStatus(value === 'all' ? '' : value)}
              >
                <SelectTrigger className="lg:w-44" aria-label={t('filterStatus')}>
                  <SelectValue placeholder={t('allStatuses')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('allStatuses')}</SelectItem>
                  {QUALITY_CHECK_STATUSES.map((option) => (
                    <SelectItem key={option} value={option}>
                      {t(`statuses.${option}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {filtersActive ? (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setSearch('');
                    setStatus('');
                    setResult('');
                  }}
                >
                  {t('clearFilters')}
                </Button>
              ) : null}
            </div>
          </Card>

          {checks.isError ? (
            <ErrorState
              title={common('errorTitle')}
              description={common('errorBody')}
              retryLabel={common('retry')}
              onRetry={() => {
                void checks.refetch();
              }}
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={<BadgeCheck className="size-5" aria-hidden="true" />}
              title={filtersActive ? t('noResultsTitle') : t('emptyTitle')}
              description={filtersActive ? t('noResultsBody') : t('emptyBody')}
              action={
                canCreate && !filtersActive ? (
                  <Button size="sm" onClick={() => setCreateOpen(true)}>
                    <Plus aria-hidden="true" />
                    {t('newCheck')}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <Card className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('table.reference')}</TableHead>
                      <TableHead>{t('table.title')}</TableHead>
                      <TableHead>{t('table.result')}</TableHead>
                      <TableHead>{t('table.status')}</TableHead>
                      <TableHead>{t('table.checkedAt')}</TableHead>
                      <TableHead className="text-end">{common('actions')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((check) => {
                      const canClose = canUpdate && check.result === 'fail' && !check.closedAt;
                      return (
                        <TableRow key={check.id}>
                          <TableCell className="font-mono text-xs">{check.reference}</TableCell>
                          <TableCell>
                            <p className="font-medium">{check.title}</p>
                            {check.checklist.length > 0 ? (
                              <p className="text-xs text-muted-foreground">
                                {t('checklistCount', { count: check.checklist.length })}
                              </p>
                            ) : null}
                          </TableCell>
                          <TableCell>
                            <Badge variant={statusTone(check.result)}>
                              {t(`results.${check.result}`)}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant={statusTone(check.status)}>
                              {t(`statuses.${check.status}`)}
                            </Badge>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {formatDate(check.checkedAt, locale)}
                          </TableCell>
                          <TableCell>
                            <div className="flex justify-end">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    aria-label={common('actions')}
                                  >
                                    <MoreHorizontal aria-hidden="true" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  {canUpdate ? (
                                    <DropdownMenuItem onSelect={() => setEditing(check)}>
                                      <Pencil aria-hidden="true" />
                                      {common('edit')}
                                    </DropdownMenuItem>
                                  ) : null}
                                  {canClose ? (
                                    <DropdownMenuItem
                                      onSelect={() => {
                                        void closeNonConformity(check);
                                      }}
                                    >
                                      <BadgeCheck aria-hidden="true" />
                                      {t('close')}
                                    </DropdownMenuItem>
                                  ) : null}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </Card>
              <MobileRecordList label={t('table.title')}>
                {items.map((check) => {
                  const canClose = canUpdate && check.result === 'fail' && !check.closedAt;
                  return (
                    <MobileRecordCard
                      key={check.id}
                      reference={check.reference}
                      status={
                        <div className="flex flex-wrap gap-1.5">
                          <Badge variant={statusTone(check.result)}>
                            {t(`results.${check.result}`)}
                          </Badge>
                          <Badge variant={statusTone(check.status)}>
                            {t(`statuses.${check.status}`)}
                          </Badge>
                        </div>
                      }
                      actions={
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label={common('actions')}>
                              <MoreHorizontal aria-hidden="true" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {canUpdate ? (
                              <DropdownMenuItem onSelect={() => setEditing(check)}>
                                <Pencil aria-hidden="true" />
                                {common('edit')}
                              </DropdownMenuItem>
                            ) : null}
                            {canClose ? (
                              <DropdownMenuItem
                                onSelect={() => {
                                  void closeNonConformity(check);
                                }}
                              >
                                <BadgeCheck aria-hidden="true" />
                                {t('close')}
                              </DropdownMenuItem>
                            ) : null}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      }
                      title={check.title}
                      subtitle={
                        check.checklist.length > 0
                          ? t('checklistCount', { count: check.checklist.length })
                          : undefined
                      }
                      meta={[
                        {
                          label: t('table.checkedAt'),
                          value: formatDate(check.checkedAt, locale),
                        },
                      ]}
                    />
                  );
                })}
              </MobileRecordList>
            </>
          )}

          {total > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                {common('pagination', {
                  from: (page - 1) * PAGE_SIZE + 1,
                  to: Math.min(page * PAGE_SIZE, total),
                  total,
                })}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  <ChevronLeft aria-hidden="true" />
                  {common('previous')}
                </Button>
                <span className="text-sm text-muted-foreground">
                  {common('page', { page, pages })}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= pages}
                  onClick={() => setPage((current) => Math.min(pages, current + 1))}
                >
                  {common('next')}
                  <ChevronRight aria-hidden="true" />
                </Button>
              </div>
            </div>
          ) : null}

          <QualityCheckFormDialog
            open={createOpen || editing !== null}
            onOpenChange={(open) => {
              if (!open) {
                setCreateOpen(false);
                setEditing(null);
              }
            }}
            tenantId={tenant.id}
            projectId={project.id}
            qualityCheck={editing ?? undefined}
          />
        </TabsContent>
        <TabsContent value="labTests">
          <LabTestsTab
            tenantId={tenant.id}
            projectId={project.id}
            canCreate={canCreate}
            canUpdate={canUpdate}
          />
        </TabsContent>
      </Tabs>

      <AnalyticsPanel id="g05-analytics">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label={t('kpi.checksTotal')}
            value={formatNumber(kpi?.checksTotal ?? 0, locale)}
            icon={ClipboardList}
            loading={dashboard.isPending}
          />
          <KpiCard
            label={t('kpi.checksCompleted')}
            value={formatNumber(kpi?.checksCompleted ?? 0, locale)}
            icon={CheckCircle2}
            tone="success"
            loading={dashboard.isPending}
          />
          <KpiCard
            label={t('kpi.checksPending')}
            value={formatNumber(kpi?.checksPending ?? 0, locale)}
            icon={Clock3}
            tone="warning"
            loading={dashboard.isPending}
          />
          <KpiCard
            label={t('kpi.checksFailed')}
            value={formatNumber(kpi?.checksFailed ?? 0, locale)}
            icon={XCircle}
            tone="destructive"
            loading={dashboard.isPending}
          />
          <KpiCard
            label={t('kpi.nonConformitiesOpen')}
            value={formatNumber(kpi?.nonConformitiesOpen ?? 0, locale)}
            icon={ShieldAlert}
            tone="destructive"
            loading={dashboard.isPending}
          />
          <KpiCard
            label={t('kpi.nonConformitiesClosed')}
            value={formatNumber(kpi?.nonConformitiesClosed ?? 0, locale)}
            icon={BadgeCheck}
            tone="success"
            loading={dashboard.isPending}
          />
          <KpiCard
            label={t('kpi.snagsOverdue')}
            value={formatNumber(kpi?.snagsOverdue ?? 0, locale)}
            icon={Clock3}
            tone="warning"
            loading={dashboard.isPending}
          />
          <KpiCard
            label={t('kpi.qualityIndex')}
            value={`${formatNumber(kpi?.qualityIndex ?? 0, locale)}/100`}
            icon={Gauge}
            tone="info"
            loading={dashboard.isPending}
          />
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          <GroupCounts
            title={t('snagsByLot')}
            emptyLabel={t('noGroupData')}
            groups={kpi?.snagsByLot ?? []}
          />
          <GroupCounts
            title={t('snagsByBuilding')}
            emptyLabel={t('noGroupData')}
            groups={kpi?.snagsByBuilding ?? []}
          />
        </div>
      </AnalyticsPanel>
    </div>
  );
}

export default function QualityPage() {
  return (
    <Suspense fallback={<QualitySkeleton />}>
      <QualityPageContent />
    </Suspense>
  );
}
