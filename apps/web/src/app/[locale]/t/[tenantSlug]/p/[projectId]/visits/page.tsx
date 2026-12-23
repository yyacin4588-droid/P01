'use client';

import {
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  MoreHorizontal,
  Pencil,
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
} from '@p01/ui';
import { VISIT_STATUSES } from '@p01/shared';
import { formatDate, formatDateTime } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import { useSiteVisits } from '@/lib/queries';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { SiteVisitRecord } from '@/lib/types';
import { useProjectContext } from '@/components/projects/project-context';
import { useWorkspace } from '@/components/workspace/workspace-context';
import { VisitFormDialog } from '@/components/p2/field-dialogs';
import { statusTone } from '@/components/p2/status';
import { MobileRecordCard, MobileRecordList } from '@/components/p2/record-list';

const PAGE_SIZE = 20;

function VisitsSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-96 max-w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-72 w-full" />
    </div>
  );
}

export default function VisitsPage() {
  const t = useTranslations('visits');
  const common = useTranslations('common');
  const locale = useLocale();
  const { tenant, permissions } = useWorkspace();
  const { project } = useProjectContext();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search, 300);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<SiteVisitRecord | null>(null);

  const visits = useSiteVisits(tenant.id, project.id, {
    search: debouncedSearch || undefined,
    status: status || undefined,
    page,
  });

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status]);

  const canCreate = hasPermission(permissions, 'site_visit:create');
  const canUpdate = hasPermission(permissions, 'site_visit:update');
  const total = visits.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const items = visits.data?.items ?? [];
  const filtersActive = Boolean(debouncedSearch || status);

  if (visits.isPending && !visits.data) {
    return <VisitsSkeleton />;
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
        {canCreate ? (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus aria-hidden="true" />
            {t('newVisit')}
          </Button>
        ) : null}
      </div>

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
            <SelectTrigger className="lg:w-52" aria-label={t('filterStatus')}>
              <SelectValue placeholder={t('allStatuses')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allStatuses')}</SelectItem>
              {VISIT_STATUSES.map((option) => (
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
              }}
            >
              {t('clearFilters')}
            </Button>
          ) : null}
        </div>
      </Card>

      {visits.isError ? (
        <ErrorState
          title={common('errorTitle')}
          description={common('errorBody')}
          retryLabel={common('retry')}
          onRetry={() => {
            void visits.refetch();
          }}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="size-5" aria-hidden="true" />}
          title={filtersActive ? t('noResultsTitle') : t('emptyTitle')}
          description={filtersActive ? t('noResultsBody') : t('emptyBody')}
          action={
            canCreate && !filtersActive ? (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus aria-hidden="true" />
                {t('newVisit')}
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
                  <TableHead>{t('table.visitDate')}</TableHead>
                  <TableHead>{t('table.status')}</TableHead>
                  <TableHead>{t('table.updatedAt')}</TableHead>
                  <TableHead className="text-end">{common('actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((visit) => (
                  <TableRow key={visit.id}>
                    <TableCell className="font-mono text-xs">{visit.reference}</TableCell>
                    <TableCell>
                      <p className="font-medium">{visit.title}</p>
                      {visit.purpose ? (
                        <p className="line-clamp-1 text-xs text-muted-foreground">
                          {visit.purpose}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDate(visit.visitDate, locale)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusTone(visit.status)}>
                        {t(`statuses.${visit.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {formatDateTime(visit.updatedAt, locale)}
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
                              <DropdownMenuItem onSelect={() => setEditing(visit)}>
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
          <MobileRecordList label={t('table.title')}>
            {items.map((visit) => (
              <MobileRecordCard
                key={visit.id}
                reference={visit.reference}
                status={
                  <Badge variant={statusTone(visit.status)}>{t(`statuses.${visit.status}`)}</Badge>
                }
                actions={
                  canUpdate ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label={common('actions')}>
                          <MoreHorizontal aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setEditing(visit)}>
                          <Pencil aria-hidden="true" />
                          {common('edit')}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : undefined
                }
                title={visit.title}
                subtitle={visit.purpose ?? undefined}
                meta={[
                  { label: t('table.visitDate'), value: formatDate(visit.visitDate, locale) },
                  {
                    label: t('table.updatedAt'),
                    value: formatDateTime(visit.updatedAt, locale),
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

      <VisitFormDialog
        open={createOpen || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setEditing(null);
          }
        }}
        tenantId={tenant.id}
        projectId={project.id}
        visit={editing ?? undefined}
      />
    </div>
  );
}
