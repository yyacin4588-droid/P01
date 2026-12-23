'use client';

import {
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileSearch,
  FileText,
  FileWarning,
  FolderOpen,
  MessagesSquare,
  MoreHorizontal,
  Plus,
  Search,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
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
import { DOCUMENT_STATUSES } from '@p01/shared';
import { formatDateTime, formatNumber } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import { useDashboardStream } from '@/lib/dashboard-stream';
import { useDocumentDashboard, useDocuments } from '@/lib/queries';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { DocumentRecord } from '@/lib/types';
import { useProjectContext } from '@/components/projects/project-context';
import { useWorkspace } from '@/components/workspace/workspace-context';
import { AnalyticsPanel } from '@/components/p2/analytics-panel';
import { KpiCard } from '@/components/p2/kpi';
import { MobileRecordCard, MobileRecordList } from '@/components/p2/record-list';
import { statusTone } from '@/components/p2/status';
import { DocumentDetailDialog, DocumentFormDialog } from '@/components/p2/document-dialogs';
import { ExportMenu } from '@/components/p2/export-menu';
import { DailyReportsTab } from '@/components/p2/daily-reports-tab';

const PAGE_SIZE = 20;

function DocumentTypeTab({
  tenantId,
  projectId,
  type,
  canUpload,
  canVisa,
}: {
  readonly tenantId: string;
  readonly projectId: string;
  readonly type: 'report' | 'minutes';
  readonly canUpload: boolean;
  readonly canVisa: boolean;
}) {
  const t = useTranslations('reports');
  const documents = useTranslations('documents');
  const common = useTranslations('common');
  const locale = useLocale();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search, 300);
  const [createOpen, setCreateOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);

  const list = useDocuments(tenantId, projectId, {
    search: debouncedSearch || undefined,
    type,
    status: status || undefined,
    page,
  });

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status, type]);

  const total = list.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const items = list.data?.items ?? [];
  const filtersActive = Boolean(debouncedSearch || status);
  const newLabel = type === 'report' ? t('newReport') : t('newMinutes');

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
            value={status || 'all'}
            onValueChange={(value) => setStatus(value === 'all' ? '' : value)}
          >
            <SelectTrigger className="lg:w-48" aria-label={t('filterStatus')}>
              <SelectValue placeholder={t('allStatuses')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allStatuses')}</SelectItem>
              {DOCUMENT_STATUSES.map((option) => (
                <SelectItem key={option} value={option}>
                  {documents(`statuses.${option}`)}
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
              }}
            >
              {t('clearFilters')}
            </Button>
          ) : null}
          <ExportMenu
            tenantId={tenantId}
            projectId={projectId}
            resource="documents"
            filters={{ type }}
          />
          {canUpload ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus aria-hidden="true" />
              {newLabel}
            </Button>
          ) : null}
        </div>
      </Card>

      {list.isPending && !list.data ? (
        <Skeleton className="h-72 w-full" />
      ) : list.isError ? (
        <ErrorState
          title={common('errorTitle')}
          description={common('errorBody')}
          retryLabel={common('retry')}
          onRetry={() => {
            void list.refetch();
          }}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={
            type === 'report' ? (
              <FileText className="size-5" aria-hidden="true" />
            ) : (
              <MessagesSquare className="size-5" aria-hidden="true" />
            )
          }
          title={filtersActive ? t('noResultsTitle') : t('emptyTitle')}
          description={filtersActive ? t('noResultsBody') : t('emptyBody')}
          action={
            canUpload && !filtersActive ? (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus aria-hidden="true" />
                {newLabel}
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
                  <TableHead>{t('table.code')}</TableHead>
                  <TableHead>{t('table.title')}</TableHead>
                  <TableHead>{t('table.status')}</TableHead>
                  <TableHead>{t('table.updatedAt')}</TableHead>
                  <TableHead className="text-end">{common('actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((document: DocumentRecord) => (
                  <TableRow key={document.id}>
                    <TableCell className="font-mono text-xs">{document.code}</TableCell>
                    <TableCell>
                      <button
                        type="button"
                        className="text-start font-medium hover:underline"
                        onClick={() => setDetailId(document.id)}
                      >
                        {document.title}
                      </button>
                      {document.reference ? (
                        <p className="text-xs text-muted-foreground">{document.reference}</p>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusTone(document.status)}>
                        {documents(`statuses.${document.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {formatDateTime(document.updatedAt, locale)}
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
                            <DropdownMenuItem onSelect={() => setDetailId(document.id)}>
                              <FileSearch aria-hidden="true" />
                              {t('open')}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
          <MobileRecordList label={t('title')}>
            {items.map((document: DocumentRecord) => (
              <MobileRecordCard
                key={document.id}
                reference={document.code}
                status={
                  <Badge variant={statusTone(document.status)}>
                    {documents(`statuses.${document.status}`)}
                  </Badge>
                }
                actions={
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label={common('actions')}>
                        <MoreHorizontal aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setDetailId(document.id)}>
                        <FileSearch aria-hidden="true" />
                        {t('open')}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                }
                title={document.title}
                subtitle={document.reference ?? undefined}
                onTitleClick={() => setDetailId(document.id)}
                meta={[
                  {
                    label: t('table.updatedAt'),
                    value: formatDateTime(document.updatedAt, locale),
                  },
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

      <DocumentFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        tenantId={tenantId}
        projectId={projectId}
        defaultType={type}
      />

      <DocumentDetailDialog
        open={detailId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDetailId(null);
          }
        }}
        tenantId={tenantId}
        projectId={projectId}
        documentId={detailId}
        canUpload={canUpload}
        canVisa={canVisa}
        onArchive={() => {
          setDetailId(null);
        }}
      />
    </div>
  );
}

export default function ReportsPage() {
  const t = useTranslations('reports');
  const locale = useLocale();
  const { tenant, permissions } = useWorkspace();
  const { project } = useProjectContext();
  const dashboard = useDocumentDashboard(tenant.id, project.id);
  useDashboardStream({ tenantId: tenant.id, projectId: project.id });

  const canUpload = hasPermission(permissions, 'document:upload');
  const canVisa = hasPermission(permissions, 'document:visa');
  const canCreateReport = hasPermission(permissions, 'site_visit:create');
  const canUpdateReport = hasPermission(permissions, 'site_visit:update');
  const canReadDailyReports = hasPermission(permissions, 'site_visit:read');

  const kpi = dashboard.data?.dashboard;

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      <Tabs defaultValue="reports">
        <TabsList>
          <TabsTrigger value="reports">{t('tabs.reports')}</TabsTrigger>
          <TabsTrigger value="minutes">{t('tabs.minutes')}</TabsTrigger>
          {canReadDailyReports ? <TabsTrigger value="daily">{t('tabs.daily')}</TabsTrigger> : null}
        </TabsList>
        <TabsContent value="reports">
          <DocumentTypeTab
            tenantId={tenant.id}
            projectId={project.id}
            type="report"
            canUpload={canUpload}
            canVisa={canVisa}
          />
        </TabsContent>
        <TabsContent value="minutes">
          <DocumentTypeTab
            tenantId={tenant.id}
            projectId={project.id}
            type="minutes"
            canUpload={canUpload}
            canVisa={canVisa}
          />
        </TabsContent>
        <TabsContent value="daily">
          {canReadDailyReports ? (
            <DailyReportsTab
              tenantId={tenant.id}
              projectId={project.id}
              canCreate={canCreateReport}
              canUpdate={canUpdateReport}
            />
          ) : null}
        </TabsContent>
      </Tabs>

      <AnalyticsPanel id="g06-analytics">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <KpiCard
            label={t('kpi.reportsProduced')}
            value={formatNumber(kpi?.reportsProduced ?? 0, locale)}
            icon={FileText}
            tone="info"
            loading={dashboard.isPending}
          />
          <KpiCard
            label={t('kpi.minutesRecorded')}
            value={formatNumber(kpi?.minutesRecorded ?? 0, locale)}
            icon={MessagesSquare}
            tone="info"
            loading={dashboard.isPending}
          />
          <KpiCard
            label={t('kpi.inReview')}
            value={formatNumber(kpi?.documentsInReview ?? 0, locale)}
            icon={Clock3}
            tone="warning"
            loading={dashboard.isPending}
          />
          <KpiCard
            label={t('kpi.total')}
            value={formatNumber(kpi?.documentsTotal ?? 0, locale)}
            icon={FolderOpen}
            tone="muted"
            loading={dashboard.isPending}
          />
          <KpiCard
            label={t('kpi.missingVersion')}
            value={formatNumber(kpi?.documentsMissingVersion ?? 0, locale)}
            icon={FileWarning}
            tone="destructive"
            loading={dashboard.isPending}
          />
        </div>
      </AnalyticsPanel>
    </div>
  );
}
