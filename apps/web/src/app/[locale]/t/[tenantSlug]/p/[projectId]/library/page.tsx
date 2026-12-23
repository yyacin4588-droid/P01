'use client';

import {
  BookOpen,
  BookMarked,
  ExternalLink,
  FileBadge,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  ErrorState,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@p01/ui';
import { LIBRARY_CATEGORIES, LIBRARY_STATUSES } from '@p01/shared';
import { formatDate, formatNumber } from '@/lib/format';
import { useErrorMessage } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import { useDeleteLibraryResource } from '@/lib/mutations';
import { useLibraryResources } from '@/lib/queries';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { LibraryResourceRecord } from '@/lib/types';
import { useProjectContext } from '@/components/projects/project-context';
import { useWorkspace } from '@/components/workspace/workspace-context';
import { AnalyticsPanel } from '@/components/p2/analytics-panel';
import { KpiCard } from '@/components/p2/kpi';
import { MobileRecordCard, MobileRecordList } from '@/components/p2/record-list';
import { statusTone } from '@/components/p2/status';
import { Pagination, QueryState, SearchField, StatusFilter } from '@/components/p3/finance-tabs';
import { ConfirmDeleteDialog } from '@/components/p6/confirm-delete-dialog';
import { LibraryResourceFormDialog } from '@/components/p6/library-dialogs';

const LANGUAGES = ['ar', 'fr', 'en'] as const;

export default function LibraryPage() {
  const t = useTranslations('library');
  const common = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const { tenant, permissions } = useWorkspace();
  const { project } = useProjectContext();
  const canRead = hasPermission(permissions, 'library:read');
  const canManage = hasPermission(permissions, 'library:manage');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [language, setLanguage] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<LibraryResourceRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LibraryResourceRecord | null>(null);
  const debouncedSearch = useDebouncedValue(search, 300);
  const resources = useLibraryResources(
    tenant.id,
    project.id,
    {
      search: debouncedSearch || undefined,
      category: category || undefined,
      status: status || undefined,
      language: language || undefined,
      page,
    },
    canRead,
  );
  const total = useLibraryResources(tenant.id, project.id, { page: 1 }, canRead);
  const published = useLibraryResources(
    tenant.id,
    project.id,
    { status: 'published', page: 1 },
    canRead,
  );
  const standards = useLibraryResources(
    tenant.id,
    project.id,
    { category: 'standard', page: 1 },
    canRead,
  );
  const guides = useLibraryResources(
    tenant.id,
    project.id,
    { category: 'guide', page: 1 },
    canRead,
  );
  const deleteResource = useDeleteLibraryResource(tenant.id, project.id);

  if (!canRead) {
    return (
      <ErrorState
        title={common('errorTitle')}
        description={t('noAccess')}
        retryLabel={common('retry')}
      />
    );
  }

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (resource: LibraryResourceRecord) => {
    setEditing(resource);
    setDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    try {
      await deleteResource.mutateAsync(deleteTarget.id);
      toast.success(t('deleted'));
      setDeleteTarget(null);
      if ((resources.data?.items.length ?? 0) === 1 && page > 1) {
        setPage(page - 1);
      }
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
          <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>
        {canManage ? (
          <Button size="sm" onClick={openCreate}>
            <Plus aria-hidden="true" />
            {t('new')}
          </Button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          value={search}
          onChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
          placeholder={t('searchPlaceholder')}
        />
        <Select
          value={category || 'all'}
          onValueChange={(value) => {
            setCategory(value === 'all' ? '' : value);
            setPage(1);
          }}
        >
          <SelectTrigger className="sm:w-48" aria-label={t('fields.category')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('allCategories')}</SelectItem>
            {LIBRARY_CATEGORIES.map((value) => (
              <SelectItem key={value} value={value}>
                {t(`categories.${value}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <StatusFilter
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          statuses={LIBRARY_STATUSES}
          allLabel={t('allStatuses')}
          ariaLabel={t('fields.status')}
          labels={(value) => t(`statuses.${value}`)}
        />
        <Select
          value={language || 'all'}
          onValueChange={(value) => {
            setLanguage(value === 'all' ? '' : value);
            setPage(1);
          }}
        >
          <SelectTrigger className="sm:w-40" aria-label={t('fields.language')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('allLanguages')}</SelectItem>
            {LANGUAGES.map((value) => (
              <SelectItem key={value} value={value}>
                {t(`languages.${value}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <QueryState
        isLoading={resources.isLoading}
        isError={resources.isError}
        error={resources.error}
        isEmpty={(resources.data?.items.length ?? 0) === 0}
        emptyTitle={t('emptyTitle')}
        emptyBody={t('emptyBody')}
        emptyAction={
          canManage ? (
            <Button size="sm" onClick={openCreate}>
              <Plus aria-hidden="true" />
              {t('new')}
            </Button>
          ) : undefined
        }
        onRetry={() => void resources.refetch()}
      >
        <div className="hidden overflow-x-auto md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('fields.title')}</TableHead>
                <TableHead>{t('fields.category')}</TableHead>
                <TableHead>{t('fields.status')}</TableHead>
                <TableHead>{t('fields.issuer')}</TableHead>
                <TableHead>{t('fields.version')}</TableHead>
                <TableHead>{t('fields.language')}</TableHead>
                <TableHead>{t('fields.publishedAt')}</TableHead>
                <TableHead className="text-end">{common('actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(resources.data?.items ?? []).map((resource) => (
                <TableRow key={resource.id}>
                  <TableCell className="max-w-72">
                    <p className="truncate font-medium">{resource.title}</p>
                    {resource.reference ? (
                      <p className="truncate font-mono text-xs text-muted-foreground" dir="ltr">
                        {resource.reference}
                      </p>
                    ) : null}
                  </TableCell>
                  <TableCell>{t(`categories.${resource.category}`)}</TableCell>
                  <TableCell>
                    <Badge variant={statusTone(resource.status)}>
                      {t(`statuses.${resource.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="max-w-40 truncate">{resource.issuer ?? '—'}</TableCell>
                  <TableCell className="font-mono text-xs" dir="ltr">
                    {resource.version ?? '—'}
                  </TableCell>
                  <TableCell>{t(`languages.${resource.language}`)}</TableCell>
                  <TableCell>{formatDate(resource.publishedAt, locale)}</TableCell>
                  <TableCell className="text-end">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm" aria-label={common('actions')}>
                          <MoreHorizontal aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {resource.externalUrl ? (
                          <DropdownMenuItem asChild>
                            <a
                              href={resource.externalUrl}
                              target="_blank"
                              rel="noreferrer noopener"
                            >
                              <ExternalLink aria-hidden="true" />
                              {t('open')}
                            </a>
                          </DropdownMenuItem>
                        ) : null}
                        <DropdownMenuItem onSelect={() => openEdit(resource)}>
                          <Pencil aria-hidden="true" />
                          {common('edit')}
                        </DropdownMenuItem>
                        {canManage ? (
                          <DropdownMenuItem
                            className="text-destructive"
                            onSelect={() => setDeleteTarget(resource)}
                          >
                            <Trash2 aria-hidden="true" />
                            {common('delete')}
                          </DropdownMenuItem>
                        ) : null}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <MobileRecordList label={t('title')}>
          {(resources.data?.items ?? []).map((resource) => (
            <MobileRecordCard
              key={resource.id}
              reference={resource.reference ?? undefined}
              status={
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="outline">{t(`categories.${resource.category}`)}</Badge>
                  <Badge variant={statusTone(resource.status)}>
                    {t(`statuses.${resource.status}`)}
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
                    {resource.externalUrl ? (
                      <DropdownMenuItem asChild>
                        <a
                          href={resource.externalUrl}
                          target="_blank"
                          rel="noreferrer noopener"
                        >
                          <ExternalLink aria-hidden="true" />
                          {t('open')}
                        </a>
                      </DropdownMenuItem>
                    ) : null}
                    <DropdownMenuItem onSelect={() => openEdit(resource)}>
                      <Pencil aria-hidden="true" />
                      {common('edit')}
                    </DropdownMenuItem>
                    {canManage ? (
                      <DropdownMenuItem
                        className="text-destructive"
                        onSelect={() => setDeleteTarget(resource)}
                      >
                        <Trash2 aria-hidden="true" />
                        {common('delete')}
                      </DropdownMenuItem>
                    ) : null}
                  </DropdownMenuContent>
                </DropdownMenu>
              }
              title={resource.title}
              meta={[
                { label: t('fields.issuer'), value: resource.issuer ?? '—' },
                { label: t('fields.version'), value: resource.version ?? '—' },
                {
                  label: t('fields.language'),
                  value: t(`languages.${resource.language}`),
                },
                {
                  label: t('fields.publishedAt'),
                  value: formatDate(resource.publishedAt, locale),
                },
              ]}
            />
          ))}
        </MobileRecordList>
        <Pagination page={page} total={resources.data?.total ?? 0} onPage={setPage} />
      </QueryState>

      <AnalyticsPanel id="g-library-analytics">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label={t('kpi.total')}
            value={formatNumber(total.data?.total, locale)}
            icon={BookOpen}
            tone="primary"
            loading={total.isLoading}
          />
          <KpiCard
            label={t('kpi.published')}
            value={formatNumber(published.data?.total, locale)}
            icon={BookMarked}
            tone="success"
            loading={published.isLoading}
          />
          <KpiCard
            label={t('kpi.standards')}
            value={formatNumber(standards.data?.total, locale)}
            icon={FileBadge}
            tone="info"
            loading={standards.isLoading}
          />
          <KpiCard
            label={t('kpi.guides')}
            value={formatNumber(guides.data?.total, locale)}
            icon={BookOpen}
            tone="muted"
            loading={guides.isLoading}
          />
        </div>
      </AnalyticsPanel>

      <LibraryResourceFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tenantId={tenant.id}
        projectId={project.id}
        resource={editing ?? undefined}
      />

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title={t('deleteTitle')}
        description={t('deleteBody', { title: deleteTarget?.title ?? '' })}
        pending={deleteResource.isPending}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
