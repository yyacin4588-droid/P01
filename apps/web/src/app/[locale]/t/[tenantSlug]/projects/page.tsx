'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  Gauge,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  TrendingUp,
  TriangleAlert,
  UsersRound,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
  buttonVariants,
} from '@p01/ui';
import { Link, useRouter } from '@/i18n/navigation';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { formatCurrency, formatDate, formatNumber } from '@/lib/format';
import { useErrorMessage } from '@/lib/errors';
import { useArchiveProject } from '@/lib/mutations';
import { hasPermission } from '@/lib/permissions';
import { projectStatusVariant } from '@/lib/project-status';
import { useGeneralDashboard, useProjects } from '@/lib/queries';
import { queryKeys } from '@/lib/query-keys';
import { useDashboardStream } from '@/lib/dashboard-stream';
import { tenantPath } from '@/lib/nav';
import { PROJECT_STATUSES } from '@p01/shared';
import type { Project } from '@/lib/types';
import { ProjectFormDialog } from '@/components/projects/project-form-dialog';
import { useWorkspace } from '@/components/workspace/workspace-context';

const PAGE_SIZE = 20;

function ProjectsSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-80 max-w-full" />
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-72 w-full" />
    </div>
  );
}

function ProjectsContent() {
  const t = useTranslations('projects');
  const common = useTranslations('common');
  const locale = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { tenant, permissions } = useWorkspace();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search, 300);
  const [createOpen, setCreateOpen] = useState(searchParams.get('new') === '1');
  const [editing, setEditing] = useState<Project | null>(null);
  const [archiving, setArchiving] = useState<Project | null>(null);
  const archiveProject = useArchiveProject(tenant.id);
  const errorMessage = useErrorMessage();

  const projects = useProjects(tenant.id, {
    search: debouncedSearch || undefined,
    status: status || undefined,
    page,
  });
  const general = useGeneralDashboard(tenant.id);
  useDashboardStream({ tenantId: tenant.id, enabled: hasPermission(permissions, 'project:read') });

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status]);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setCreateOpen(true);
    }
  }, [searchParams]);

  const canCreate = hasPermission(permissions, 'project:create');
  const canUpdate = hasPermission(permissions, 'project:update');
  const canDelete = hasPermission(permissions, 'project:delete');

  const total = projects.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtersActive = Boolean(debouncedSearch || status);
  const hasProjects = (projects.data?.items.length ?? 0) > 0;

  const summary = useMemo(() => t('count', { count: total }), [t, total]);
  const generalDashboard = general.data?.dashboard;
  const financials = generalDashboard?.financialByCurrency ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
            <Badge variant="secondary">{summary}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">{t('subtitle', { tenant: tenant.name })}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={tenantPath(tenant.slug, 'partners')}
            className={buttonVariants({ variant: 'outline' })}
          >
            <UsersRound aria-hidden="true" />
            {t('g01.partners')}
          </Link>
          {canCreate ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus aria-hidden="true" />
              {t('newProject')}
            </Button>
          ) : null}
        </div>
      </div>

      {general.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-24 w-full" />
          ))}
        </div>
      ) : general.isError ? (
        <p className="text-sm text-muted-foreground">{t('g01.unavailable')}</p>
      ) : generalDashboard ? (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <FolderKanban className="size-4" aria-hidden="true" />
                {t('g01.activeProjects')}
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums">
                {generalDashboard.activeProjects}
              </p>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <TrendingUp className="size-4" aria-hidden="true" />
                {t('g01.averageProgress')}
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums">
                {formatNumber(generalDashboard.averageProgress, locale, {
                  maximumFractionDigits: 1,
                })}
                %
              </p>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <TriangleAlert className="size-4" aria-hidden="true" />
                {t('g01.openSnags')}
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums">
                {generalDashboard.openSnags}
              </p>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Gauge className="size-4" aria-hidden="true" />
                {t('g01.performance')}
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums">
                {generalDashboard.projectsTotal === 0
                  ? '—'
                  : formatNumber(generalDashboard.performanceIndex, locale, {
                      maximumFractionDigits: 1,
                    })}
              </p>
              {generalDashboard.projectsTotal === 0 ? (
                <p className="mt-1 text-xs text-muted-foreground">{t('g01.noProjectsYet')}</p>
              ) : null}
            </Card>
          </div>
          <Card className="p-4">
            <p className="text-xs font-medium text-muted-foreground">
              {t('g01.financialPosition')}
            </p>
            {financials.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">{t('g01.noFinancials')}</p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {financials.map((row) => (
                  <Badge key={row.currency} variant="secondary" className="tabular-nums" dir="ltr">
                    {formatCurrency(row.position, row.currency, locale)}
                  </Badge>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : null}

      <Card className="p-3">
        <div className="flex flex-col gap-2 sm:flex-row">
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
            <SelectTrigger className="sm:w-52" aria-label={t('filterStatus')}>
              <SelectValue placeholder={t('allStatuses')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allStatuses')}</SelectItem>
              {PROJECT_STATUSES.map((option) => (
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

      {projects.isPending ? (
        <ProjectsSkeleton />
      ) : projects.isError ? (
        <ErrorState
          title={common('errorTitle')}
          description={errorMessage(projects.error)}
          retryLabel={common('retry')}
          onRetry={() => {
            void projects.refetch();
          }}
        />
      ) : !hasProjects ? (
        filtersActive ? (
          <EmptyState
            icon={<Search className="size-5" aria-hidden="true" />}
            title={t('noResultsTitle')}
            description={t('noResultsBody')}
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setStatus('');
                }}
              >
                {t('clearFilters')}
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={<FolderKanban className="size-5" aria-hidden="true" />}
            title={t('emptyTitle')}
            description={t('emptyBody')}
            action={
              canCreate ? (
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus aria-hidden="true" />
                  {t('newProject')}
                </Button>
              ) : undefined
            }
          />
        )
      ) : (
        <>
          <Card className="overflow-hidden">
            <div className="hidden md:block">
              <Table aria-label={t('title')}>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('table.code')}</TableHead>
                    <TableHead>{t('table.name')}</TableHead>
                    <TableHead>{t('table.status')}</TableHead>
                    <TableHead>{t('table.client')}</TableHead>
                    <TableHead>{t('table.budget')}</TableHead>
                    <TableHead>{t('table.dates')}</TableHead>
                    <TableHead className="w-12">
                      <span className="sr-only">{t('table.actions')}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {projects.data.items.map((project) => (
                    <TableRow key={project.id}>
                      <TableCell className="font-mono text-xs" dir="ltr">
                        {project.code}
                      </TableCell>
                      <TableCell className="max-w-72">
                        <Link
                          href={`/t/${tenant.slug}/p/${project.id}/dashboard`}
                          className="block truncate font-medium hover:text-primary hover:underline"
                        >
                          {project.name}
                        </Link>
                        {project.description ? (
                          <span className="block truncate text-xs text-muted-foreground">
                            {project.description}
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <Badge variant={projectStatusVariant(project.status)}>
                          {t(`statuses.${project.status}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-48 truncate text-muted-foreground">
                        {project.clientName ?? '—'}
                      </TableCell>
                      <TableCell className="whitespace-nowrap tabular-nums" dir="ltr">
                        {formatCurrency(project.budget, project.currency, locale)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {project.plannedStartDate || project.plannedEndDate
                          ? t('dateRange', {
                              start: formatDate(project.plannedStartDate, locale),
                              end: formatDate(project.plannedEndDate, locale),
                            })
                          : t('noDates')}
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`${t('table.actions')} — ${project.name}`}
                            >
                              <MoreHorizontal aria-hidden="true" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onSelect={() =>
                                router.push(`/t/${tenant.slug}/p/${project.id}/dashboard`)
                              }
                            >
                              <FolderKanban aria-hidden="true" />
                              {t('open')}
                            </DropdownMenuItem>
                            {canUpdate ? (
                              <DropdownMenuItem onSelect={() => setEditing(project)}>
                                <Pencil aria-hidden="true" />
                                {t('edit')}
                              </DropdownMenuItem>
                            ) : null}
                            {canDelete ? (
                              <DropdownMenuItem
                                onSelect={() => setArchiving(project)}
                                className="text-destructive focus:text-destructive"
                              >
                                <Archive aria-hidden="true" />
                                {t('archive')}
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

            <ul className="divide-y divide-border md:hidden">
              {projects.data.items.map((project) => (
                <li key={project.id} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/t/${tenant.slug}/p/${project.id}/dashboard`}
                        className="block truncate font-medium hover:text-primary"
                      >
                        {project.name}
                      </Link>
                      <p className="mt-0.5 font-mono text-xs text-muted-foreground" dir="ltr">
                        {project.code}
                      </p>
                    </div>
                    <Badge variant={projectStatusVariant(project.status)}>
                      {t(`statuses.${project.status}`)}
                    </Badge>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <dt className="text-muted-foreground">{t('table.budget')}</dt>
                      <dd className="tabular-nums" dir="ltr">
                        {formatCurrency(project.budget, project.currency, locale)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t('table.client')}</dt>
                      <dd className="truncate">{project.clientName ?? '—'}</dd>
                    </div>
                  </dl>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link
                      href={`/t/${tenant.slug}/p/${project.id}/dashboard`}
                      className={buttonVariants({ variant: 'outline', size: 'sm' })}
                    >
                      {t('open')}
                    </Link>
                    {canUpdate ? (
                      <Button variant="ghost" size="sm" onClick={() => setEditing(project)}>
                        <Pencil aria-hidden="true" />
                        {t('edit')}
                      </Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          {total > PAGE_SIZE ? (
            <div className="flex items-center justify-between gap-3">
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
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                >
                  <ChevronLeft className="rtl:-scale-x-100" aria-hidden="true" />
                  {common('previous')}
                </Button>
                <span className="text-xs text-muted-foreground">
                  {common('page', { page, pages })}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= pages}
                  onClick={() => setPage((value) => Math.min(pages, value + 1))}
                >
                  {common('next')}
                  <ChevronRight className="rtl:-scale-x-100" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}

      <ProjectFormDialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open && searchParams.get('new') === '1') {
            router.replace(`/t/${tenant.slug}/projects`);
          }
        }}
        tenantId={tenant.id}
      />

      <ProjectFormDialog
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) {
            setEditing(null);
          }
        }}
        tenantId={tenant.id}
        project={editing ?? undefined}
      />

      <Dialog
        open={Boolean(archiving)}
        onOpenChange={(open) => {
          if (!open) {
            setArchiving(null);
          }
        }}
      >
        <DialogContent closeLabel={common('close')}>
          <DialogHeader>
            <DialogTitle>{t('archiveTitle')}</DialogTitle>
            <DialogDescription>
              {t('archiveBody', { name: archiving?.name ?? '' })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setArchiving(null)}>
              {common('cancel')}
            </Button>
            <Button
              variant="destructive"
              disabled={archiveProject.isPending}
              onClick={() => {
                if (!archiving) {
                  return;
                }
                archiveProject.mutate(archiving.id, {
                  onSuccess: () => {
                    toast.success(t('archived'));
                    setArchiving(null);
                    void queryClient.invalidateQueries({
                      queryKey: queryKeys.projectDirectory(tenant.id),
                    });
                  },
                  onError: (error) => {
                    toast.error(errorMessage(error));
                  },
                });
              }}
            >
              {t('archiveConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense fallback={<ProjectsSkeleton />}>
      <ProjectsContent />
    </Suspense>
  );
}
