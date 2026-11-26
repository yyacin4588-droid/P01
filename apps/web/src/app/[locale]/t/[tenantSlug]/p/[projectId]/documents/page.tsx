'use client';

import {
  Archive,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileSearch,
  FileText,
  FileWarning,
  FolderOpen,
  Gauge,
  GitBranch,
  Inbox,
  MessagesSquare,
  MoreHorizontal,
  Pencil,
  PencilRuler,
  Plus,
  RotateCcw,
  Ruler,
  Search,
  TriangleAlert,
  XCircle,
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
} from '@p01/ui';
import { DOCUMENT_STATUSES, DOCUMENT_TYPES } from '@p01/shared';
import { formatArea, formatDateTime, formatNumber } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import { useDashboardStream } from '@/lib/dashboard-stream';
import { useArchitectureDashboard, useDocumentDashboard, useDocuments } from '@/lib/queries';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { DocumentRecord } from '@/lib/types';
import { useProjectContext } from '@/components/projects/project-context';
import { useWorkspace } from '@/components/workspace/workspace-context';
import { KpiCard } from '@/components/p2/kpi';
import { ExportMenu } from '@/components/p2/export-menu';
import { statusTone } from '@/components/p2/status';
import {
  ArchiveDocumentDialog,
  DocumentDetailDialog,
  DocumentFormDialog,
} from '@/components/p2/document-dialogs';

const PAGE_SIZE = 20;

function DocumentsSkeleton() {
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

export default function DocumentsPage() {
  const t = useTranslations('documents');
  const g02 = useTranslations('architecture');
  const common = useTranslations('common');
  const locale = useLocale();
  const { tenant, permissions } = useWorkspace();
  const { project } = useProjectContext();
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search, 300);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<DocumentRecord | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [archiving, setArchiving] = useState<DocumentRecord | null>(null);

  const documents = useDocuments(tenant.id, project.id, {
    search: debouncedSearch || undefined,
    type: type || undefined,
    status: status || undefined,
    page,
  });
  const dashboard = useDocumentDashboard(tenant.id, project.id);
  const architecture = useArchitectureDashboard(tenant.id, project.id);
  useDashboardStream({ tenantId: tenant.id, projectId: project.id });

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, type, status]);

  const canUpload = hasPermission(permissions, 'document:upload');
  const canVisa = hasPermission(permissions, 'document:visa');
  const total = documents.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const items = documents.data?.items ?? [];
  const filtersActive = Boolean(debouncedSearch || type || status);
  const kpi = dashboard.data?.dashboard;
  const arch = architecture.data?.dashboard;

  if (documents.isPending && !documents.data) {
    return <DocumentsSkeleton />;
  }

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
          <ExportMenu tenantId={tenant.id} projectId={project.id} resource="documents" />
          {canUpload ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus aria-hidden="true" />
              {t('newDocument')}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label={t('kpi.total')}
          value={formatNumber(kpi?.documentsTotal ?? 0, locale)}
          icon={FolderOpen}
          loading={dashboard.isPending}
        />
        <KpiCard
          label={t('kpi.plans')}
          value={formatNumber(kpi?.plansTotal ?? 0, locale)}
          hint={t('kpi.plansHint', { approved: kpi?.plansApproved ?? 0 })}
          icon={FileText}
          tone="info"
          loading={dashboard.isPending}
        />
        <KpiCard
          label={t('kpi.approved')}
          value={formatNumber(kpi?.plansApproved ?? 0, locale)}
          icon={CheckCircle2}
          tone="success"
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
          label={t('kpi.missingVersion')}
          value={formatNumber(kpi?.documentsMissingVersion ?? 0, locale)}
          icon={FileWarning}
          tone="destructive"
          loading={dashboard.isPending}
        />
        <KpiCard
          label={t('kpi.reports')}
          value={formatNumber(kpi?.reportsProduced ?? 0, locale)}
          icon={FileSearch}
          tone="muted"
          loading={dashboard.isPending}
        />
        <KpiCard
          label={t('kpi.minutes')}
          value={formatNumber(kpi?.minutesRecorded ?? 0, locale)}
          icon={MessagesSquare}
          tone="muted"
          loading={dashboard.isPending}
        />
        <KpiCard
          label={t('kpi.correspondence')}
          value={formatNumber(
            (kpi?.correspondenceIncoming ?? 0) + (kpi?.correspondenceOutgoing ?? 0),
            locale,
          )}
          hint={t('kpi.correspondenceHint', {
            incoming: kpi?.correspondenceIncoming ?? 0,
            outgoing: kpi?.correspondenceOutgoing ?? 0,
          })}
          icon={Inbox}
          tone="muted"
          loading={dashboard.isPending}
        />
      </div>

      <section aria-labelledby="architecture-dashboard-heading" className="space-y-3">
        <div className="space-y-1">
          <h2 id="architecture-dashboard-heading" className="text-base font-semibold">
            {g02('title')}
          </h2>
          <p className="max-w-3xl text-sm text-muted-foreground">{g02('subtitle')}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <KpiCard
            label={g02('kpi.projectsInDesign')}
            value={formatNumber(arch?.projectsInDesign ?? 0, locale)}
            icon={Building2}
            tone="info"
            loading={architecture.isPending}
          />
          <KpiCard
            label={g02('kpi.plansInProduction')}
            value={formatNumber(arch?.plansInProduction ?? 0, locale)}
            icon={PencilRuler}
            loading={architecture.isPending}
          />
          <KpiCard
            label={g02('kpi.plansSubmittedForReview')}
            value={formatNumber(arch?.plansSubmittedForReview ?? 0, locale)}
            icon={Clock3}
            tone="warning"
            loading={architecture.isPending}
          />
          <KpiCard
            label={g02('kpi.plansApproved')}
            value={formatNumber(arch?.plansApproved ?? 0, locale)}
            icon={CheckCircle2}
            tone="success"
            loading={architecture.isPending}
          />
          <KpiCard
            label={g02('kpi.plansRejected')}
            value={formatNumber(arch?.plansRejected ?? 0, locale)}
            icon={XCircle}
            tone="destructive"
            loading={architecture.isPending}
          />
          <KpiCard
            label={g02('kpi.plansAwaitingRevision')}
            value={formatNumber(arch?.plansAwaitingRevision ?? 0, locale)}
            icon={RotateCcw}
            tone="warning"
            loading={architecture.isPending}
          />
          <KpiCard
            label={g02('kpi.revisionsCount')}
            value={formatNumber(arch?.revisionsCount ?? 0, locale)}
            icon={GitBranch}
            tone="muted"
            loading={architecture.isPending}
          />
          <KpiCard
            label={g02('kpi.designedArea')}
            value={formatArea(arch?.designedArea ?? 0, locale)}
            icon={Ruler}
            tone="info"
            loading={architecture.isPending}
          />
          <KpiCard
            label={g02('kpi.designProgress')}
            value={`${formatNumber(arch?.designProgress ?? 0, locale)}%`}
            hint={g02('plansTotalHint', { total: arch?.plansTotal ?? 0 })}
            icon={Gauge}
            loading={architecture.isPending}
          />
          <KpiCard
            label={g02('kpi.coordinationAlerts')}
            value={formatNumber(arch?.coordinationAlerts ?? 0, locale)}
            icon={TriangleAlert}
            tone="destructive"
            loading={architecture.isPending}
          />
        </div>
      </section>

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
            value={type || 'all'}
            onValueChange={(value) => setType(value === 'all' ? '' : value)}
          >
            <SelectTrigger className="lg:w-56" aria-label={t('filterType')}>
              <SelectValue placeholder={t('allTypes')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allTypes')}</SelectItem>
              {DOCUMENT_TYPES.map((option) => (
                <SelectItem key={option} value={option}>
                  {t(`types.${option}`)}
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
              {DOCUMENT_STATUSES.map((option) => (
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
                setType('');
                setStatus('');
              }}
            >
              {t('clearFilters')}
            </Button>
          ) : null}
        </div>
      </Card>

      {documents.isError ? (
        <ErrorState
          title={common('errorTitle')}
          description={common('errorBody')}
          retryLabel={common('retry')}
          onRetry={() => {
            void documents.refetch();
          }}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<FolderOpen className="size-5" aria-hidden="true" />}
          title={filtersActive ? t('noResultsTitle') : t('emptyTitle')}
          description={filtersActive ? t('noResultsBody') : t('emptyBody')}
          action={
            canUpload && !filtersActive ? (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus aria-hidden="true" />
                {t('newDocument')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('table.code')}</TableHead>
                <TableHead>{t('table.title')}</TableHead>
                <TableHead>{t('table.type')}</TableHead>
                <TableHead>{t('table.status')}</TableHead>
                <TableHead>{t('table.confidentiality')}</TableHead>
                <TableHead>{t('table.updatedAt')}</TableHead>
                <TableHead className="text-end">{common('actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((document) => (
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
                    {document.planType ? (
                      <p className="text-xs text-muted-foreground">{document.planType}</p>
                    ) : null}
                  </TableCell>
                  <TableCell>{t(`types.${document.type}`)}</TableCell>
                  <TableCell>
                    <Badge variant={statusTone(document.status)}>
                      {t(`statuses.${document.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusTone(document.confidentiality)}>
                      {t(`confidentialities.${document.confidentiality}`)}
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
                          {canUpload ? (
                            <DropdownMenuItem onSelect={() => setEditing(document)}>
                              <Pencil aria-hidden="true" />
                              {common('edit')}
                            </DropdownMenuItem>
                          ) : null}
                          {canUpload && document.status !== 'archived' ? (
                            <DropdownMenuItem onSelect={() => setArchiving(document)}>
                              <Archive aria-hidden="true" />
                              {t('archive')}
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
        open={createOpen || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setEditing(null);
          }
        }}
        tenantId={tenant.id}
        projectId={project.id}
        document={editing ?? undefined}
      />

      <DocumentDetailDialog
        open={detailId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDetailId(null);
          }
        }}
        tenantId={tenant.id}
        projectId={project.id}
        documentId={detailId}
        canUpload={canUpload}
        canVisa={canVisa}
        onArchive={(document) => {
          setDetailId(null);
          setArchiving(document);
        }}
      />

      <ArchiveDocumentDialog
        open={archiving !== null}
        onOpenChange={(open) => {
          if (!open) {
            setArchiving(null);
          }
        }}
        tenantId={tenant.id}
        projectId={project.id}
        document={archiving}
      />
    </div>
  );
}
