'use client';

import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Eye,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  TriangleAlert,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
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
import {
  OBSERVATION_SEVERITIES,
  OBSERVATION_STATUSES,
  SNAG_PRIORITIES,
  SNAG_STATUSES,
} from '@p01/shared';
import { useRouter } from '@/i18n/navigation';
import { formatDate, formatNumber } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import { useDashboardStream } from '@/lib/dashboard-stream';
import { useObservations, useQualityDashboard, useSnags } from '@/lib/queries';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { ObservationRecord, SnagRecord } from '@/lib/types';
import { useProjectContext } from '@/components/projects/project-context';
import { useWorkspace } from '@/components/workspace/workspace-context';
import { KpiCard } from '@/components/p2/kpi';
import { AnalyticsPanel } from '@/components/p2/analytics-panel';
import { MobileRecordCard, MobileRecordList } from '@/components/p2/record-list';
import { ExportMenu } from '@/components/p2/export-menu';
import {
  ObservationFormDialog,
  SnagDetailDialog,
  SnagFormDialog,
} from '@/components/p2/field-dialogs';
import { statusTone } from '@/components/p2/status';

const PAGE_SIZE = 20;

function PageSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-4 w-96 max-w-full" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-24 w-full" />
        ))}
      </div>
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-72 w-full" />
    </div>
  );
}

function ObservationsTab({
  tenantId,
  projectId,
  initialSearch,
  initialCreateOpen,
}: {
  readonly tenantId: string;
  readonly projectId: string;
  readonly initialSearch?: string;
  readonly initialCreateOpen?: boolean;
}) {
  const t = useTranslations('observations');
  const common = useTranslations('common');
  const locale = useLocale();
  const { permissions } = useWorkspace();
  const [search, setSearch] = useState(initialSearch ?? '');
  const [status, setStatus] = useState('');
  const [severity, setSeverity] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search, 300);
  const [createOpen, setCreateOpen] = useState(Boolean(initialCreateOpen));
  const [editing, setEditing] = useState<ObservationRecord | null>(null);

  const observations = useObservations(tenantId, projectId, {
    search: debouncedSearch || undefined,
    status: status || undefined,
    severity: severity || undefined,
    page,
  });

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status, severity]);

  useEffect(() => {
    if (initialSearch !== undefined) {
      setSearch(initialSearch);
    }
  }, [initialSearch]);

  useEffect(() => {
    if (initialCreateOpen) {
      setCreateOpen(true);
    }
  }, [initialCreateOpen]);

  const canCreate = hasPermission(permissions, 'observation:create');
  const canUpdate = hasPermission(permissions, 'observation:update');
  const total = observations.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const items = observations.data?.items ?? [];
  const filtersActive = Boolean(debouncedSearch || status || severity);

  return (
    <div className="space-y-4">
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
            value={severity || 'all'}
            onValueChange={(value) => setSeverity(value === 'all' ? '' : value)}
          >
            <SelectTrigger className="lg:w-48" aria-label={t('filterSeverity')}>
              <SelectValue placeholder={t('allSeverities')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allSeverities')}</SelectItem>
              {OBSERVATION_SEVERITIES.map((option) => (
                <SelectItem key={option} value={option}>
                  {t(`severities.${option}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={status || 'all'}
            onValueChange={(value) => setStatus(value === 'all' ? '' : value)}
          >
            <SelectTrigger className="lg:w-48" aria-label={t('filterStatus')}>
              <SelectValue placeholder={t('allStatuses')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allStatuses')}</SelectItem>
              {OBSERVATION_STATUSES.map((option) => (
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
                setSeverity('');
              }}
            >
              {t('clearFilters')}
            </Button>
          ) : null}
          {canCreate ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus aria-hidden="true" />
              {t('newObservation')}
            </Button>
          ) : null}
        </div>
      </Card>

      {observations.isError ? (
        <ErrorState
          title={common('errorTitle')}
          description={common('errorBody')}
          retryLabel={common('retry')}
          onRetry={() => {
            void observations.refetch();
          }}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<TriangleAlert className="size-5" aria-hidden="true" />}
          title={filtersActive ? t('noResultsTitle') : t('emptyTitle')}
          description={filtersActive ? t('noResultsBody') : t('emptyBody')}
          action={
            canCreate && !filtersActive ? (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus aria-hidden="true" />
                {t('newObservation')}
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
                  <TableHead>{t('table.severity')}</TableHead>
                  <TableHead>{t('table.status')}</TableHead>
                  <TableHead>{t('table.dueDate')}</TableHead>
                  <TableHead className="text-end">{common('actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((observation) => (
                  <TableRow key={observation.id}>
                    <TableCell className="font-mono text-xs">{observation.reference}</TableCell>
                    <TableCell>
                      <p className="font-medium">{observation.title}</p>
                      {observation.description ? (
                        <p className="line-clamp-1 text-xs text-muted-foreground">
                          {observation.description}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusTone(observation.severity)}>
                        {t(`severities.${observation.severity}`)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusTone(observation.status)}>
                        {t(`statuses.${observation.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDate(observation.dueDate, locale)}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label={common('actions')}>
                              <MoreHorizontal aria-hidden="true" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {canUpdate ? (
                              <DropdownMenuItem onSelect={() => setEditing(observation)}>
                                <Pencil aria-hidden="true" />
                                {common('edit')}
                              </DropdownMenuItem>
                            ) : null}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
          <MobileRecordList label={t('table.label')}>
            {items.map((observation) => (
              <MobileRecordCard
                key={observation.id}
                reference={observation.reference}
                status={
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant={statusTone(observation.severity)}>
                      {t(`severities.${observation.severity}`)}
                    </Badge>
                    <Badge variant={statusTone(observation.status)}>
                      {t(`statuses.${observation.status}`)}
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
                        <DropdownMenuItem onSelect={() => setEditing(observation)}>
                          <Pencil aria-hidden="true" />
                          {common('edit')}
                        </DropdownMenuItem>
                      ) : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                }
                title={observation.title}
                subtitle={observation.description ?? undefined}
                meta={[
                  { label: t('table.dueDate'), value: formatDate(observation.dueDate, locale) },
                ]}
              />
            ))}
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
            <span className="text-sm text-muted-foreground">{common('page', { page, pages })}</span>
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

      <ObservationFormDialog
        open={createOpen || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setEditing(null);
          }
        }}
        tenantId={tenantId}
        projectId={projectId}
        observation={editing ?? undefined}
      />
    </div>
  );
}

function SnagsTab({
  tenantId,
  projectId,
  initialSearch,
  initialCreateOpen,
  initialOverdue = false,
}: {
  readonly tenantId: string;
  readonly projectId: string;
  readonly initialSearch?: string;
  readonly initialCreateOpen?: boolean;
  readonly initialOverdue?: boolean;
}) {
  const t = useTranslations('snags');
  const common = useTranslations('common');
  const locale = useLocale();
  const { permissions } = useWorkspace();
  const [search, setSearch] = useState(initialSearch ?? '');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [overdue, setOverdue] = useState(Boolean(initialOverdue));
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search, 300);
  const [createOpen, setCreateOpen] = useState(Boolean(initialCreateOpen));
  const [editing, setEditing] = useState<SnagRecord | null>(null);
  const [detail, setDetail] = useState<SnagRecord | null>(null);

  const snags = useSnags(tenantId, projectId, {
    search: debouncedSearch || undefined,
    status: status || undefined,
    priority: priority || undefined,
    overdue: overdue || undefined,
    page,
  });

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status, priority, overdue]);

  useEffect(() => {
    if (initialSearch !== undefined) {
      setSearch(initialSearch);
    }
  }, [initialSearch]);

  useEffect(() => {
    if (initialCreateOpen) {
      setCreateOpen(true);
    }
  }, [initialCreateOpen]);

  useEffect(() => {
    if (initialOverdue) {
      setOverdue(true);
    }
  }, [initialOverdue]);

  const canCreate = hasPermission(permissions, 'snag:create');
  const canUpdate = hasPermission(permissions, 'snag:update');
  const canClose = hasPermission(permissions, 'snag:close');
  const canUpload = hasPermission(permissions, 'photo:upload');
  const total = snags.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const items = snags.data?.items ?? [];
  const filtersActive = Boolean(debouncedSearch || status || priority || overdue);
  const detailSnag = detail ? (items.find((item) => item.id === detail.id) ?? detail) : null;

  return (
    <div className="space-y-4">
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
            value={priority || 'all'}
            onValueChange={(value) => setPriority(value === 'all' ? '' : value)}
          >
            <SelectTrigger className="lg:w-44" aria-label={t('filterPriority')}>
              <SelectValue placeholder={t('allPriorities')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allPriorities')}</SelectItem>
              {SNAG_PRIORITIES.map((option) => (
                <SelectItem key={option} value={option}>
                  {t(`priorities.${option}`)}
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
              {SNAG_STATUSES.map((option) => (
                <SelectItem key={option} value={option}>
                  {t(`statuses.${option}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant={overdue ? 'default' : 'outline'}
            aria-pressed={overdue}
            onClick={() => setOverdue((current) => !current)}
          >
            <Clock3 aria-hidden="true" />
            {t('overdueOnly')}
          </Button>
          {filtersActive ? (
            <Button
              variant="ghost"
              onClick={() => {
                setSearch('');
                setStatus('');
                setPriority('');
                setOverdue(false);
              }}
            >
              {t('clearFilters')}
            </Button>
          ) : null}
          <ExportMenu tenantId={tenantId} projectId={projectId} resource="snags" />
          {canCreate ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus aria-hidden="true" />
              {t('newSnag')}
            </Button>
          ) : null}
        </div>
      </Card>

      {snags.isError ? (
        <ErrorState
          title={common('errorTitle')}
          description={common('errorBody')}
          retryLabel={common('retry')}
          onRetry={() => {
            void snags.refetch();
          }}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ShieldAlert className="size-5" aria-hidden="true" />}
          title={filtersActive ? t('noResultsTitle') : t('emptyTitle')}
          description={filtersActive ? t('noResultsBody') : t('emptyBody')}
          action={
            canCreate && !filtersActive ? (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus aria-hidden="true" />
                {t('newSnag')}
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
                  <TableHead>{t('table.priority')}</TableHead>
                  <TableHead>{t('table.status')}</TableHead>
                  <TableHead>{t('table.dueDate')}</TableHead>
                  <TableHead className="text-end">{common('actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((snag) => (
                  <TableRow key={snag.id}>
                    <TableCell className="font-mono text-xs">{snag.reference}</TableCell>
                    <TableCell>
                      <button
                        type="button"
                        className="text-start font-medium hover:underline"
                        onClick={() => setDetail(snag)}
                      >
                        {snag.title}
                      </button>
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusTone(snag.priority)}>
                        {t(`priorities.${snag.priority}`)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusTone(snag.status)}>
                        {t(`statuses.${snag.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDate(snag.dueDate, locale)}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label={common('actions')}>
                              <MoreHorizontal aria-hidden="true" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => setDetail(snag)}>
                              <Eye aria-hidden="true" />
                              {t('open')}
                            </DropdownMenuItem>
                            {canUpdate ? (
                              <DropdownMenuItem onSelect={() => setEditing(snag)}>
                                <Pencil aria-hidden="true" />
                                {common('edit')}
                              </DropdownMenuItem>
                            ) : null}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
          <MobileRecordList label={t('table.label')}>
            {items.map((snag) => (
              <MobileRecordCard
                key={snag.id}
                reference={snag.reference}
                status={
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant={statusTone(snag.priority)}>
                      {t(`priorities.${snag.priority}`)}
                    </Badge>
                    <Badge variant={statusTone(snag.status)}>{t(`statuses.${snag.status}`)}</Badge>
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
                      <DropdownMenuItem onSelect={() => setDetail(snag)}>
                        <Eye aria-hidden="true" />
                        {t('open')}
                      </DropdownMenuItem>
                      {canUpdate ? (
                        <DropdownMenuItem onSelect={() => setEditing(snag)}>
                          <Pencil aria-hidden="true" />
                          {common('edit')}
                        </DropdownMenuItem>
                      ) : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                }
                title={snag.title}
                subtitle={snag.description ?? undefined}
                meta={[{ label: t('table.dueDate'), value: formatDate(snag.dueDate, locale) }]}
                onTitleClick={() => setDetail(snag)}
              />
            ))}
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
            <span className="text-sm text-muted-foreground">{common('page', { page, pages })}</span>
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

      <SnagFormDialog
        open={createOpen || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setEditing(null);
          }
        }}
        tenantId={tenantId}
        projectId={projectId}
        snag={editing ?? undefined}
      />

      <SnagDetailDialog
        open={detail !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDetail(null);
          }
        }}
        tenantId={tenantId}
        projectId={projectId}
        snag={detailSnag}
        canClose={canClose}
        canUpload={canUpload}
      />
    </div>
  );
}

function ObservationsPageContent() {
  const t = useTranslations('observations');
  const locale = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { tenant } = useWorkspace();
  const { project } = useProjectContext();
  const initialTab = searchParams.get('tab') === 'snags' ? 'snags' : 'observations';
  const [tab, setTab] = useState(initialTab);
  const searchParam = searchParams.get('search') ?? undefined;
  const overdueParam = searchParams.get('overdue') === '1';
  const openNew = searchParams.get('new') === '1';
  const [createForTab, setCreateForTab] = useState<string | null>(openNew ? initialTab : null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (openNew) {
      setCreateForTab(initialTab);
    }
  }, [openNew, initialTab]);
  const dashboard = useQualityDashboard(tenant.id, project.id);
  useDashboardStream({ tenantId: tenant.id, projectId: project.id });

  const kpi = dashboard.data?.dashboard;

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      <Tabs
        value={tab}
        onValueChange={(value) => {
          setTab(value);
          setCreateForTab(null);
          router.replace(
            `/t/${tenant.slug}/p/${project.id}/observations${value === 'snags' ? '?tab=snags' : ''}`,
          );
        }}
      >
        <TabsList>
          <TabsTrigger value="observations">{t('tabs.observations')}</TabsTrigger>
          <TabsTrigger value="snags">{t('tabs.snags')}</TabsTrigger>
        </TabsList>
        <TabsContent value="observations">
          <ObservationsTab
            tenantId={tenant.id}
            projectId={project.id}
            initialSearch={searchParam}
            initialCreateOpen={createForTab === 'observations'}
          />
        </TabsContent>
        <TabsContent value="snags">
          <SnagsTab
            tenantId={tenant.id}
            projectId={project.id}
            initialSearch={searchParam}
            initialCreateOpen={createForTab === 'snags'}
            initialOverdue={overdueParam}
          />
        </TabsContent>
      </Tabs>

      <AnalyticsPanel id="g05-analytics">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label={t('kpi.openSnags')}
            value={formatNumber(kpi?.snagsOpen ?? 0, locale)}
            icon={ShieldAlert}
            tone="warning"
            loading={dashboard.isPending}
          />
          <KpiCard
            label={t('kpi.overdueSnags')}
            value={formatNumber(kpi?.snagsOverdue ?? 0, locale)}
            icon={Clock3}
            tone="destructive"
            loading={dashboard.isPending}
          />
          <KpiCard
            label={t('kpi.closedSnags')}
            value={formatNumber(kpi?.snagsClosed ?? 0, locale)}
            icon={CheckCircle2}
            tone="success"
            loading={dashboard.isPending}
          />
          <KpiCard
            label={t('kpi.closureRate')}
            value={`${formatNumber(kpi?.snagClosureRate ?? 0, locale)}%`}
            icon={TriangleAlert}
            tone="info"
            loading={dashboard.isPending}
          />
        </div>
      </AnalyticsPanel>
    </div>
  );
}

export default function ObservationsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ObservationsPageContent />
    </Suspense>
  );
}
