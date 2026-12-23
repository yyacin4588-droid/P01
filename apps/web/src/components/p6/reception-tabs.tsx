'use client';

import {
  ACCEPTANCE_STATUSES,
  ACCEPTANCE_TYPES,
  WARRANTY_STATUSES,
  WARRANTY_TYPES,
} from '@p01/shared';
import {
  Building2,
  CalendarClock,
  FileSignature,
  FileText,
  MoreHorizontal,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  TriangleAlert,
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
import { formatDate, formatDateTime, formatNumber } from '@/lib/format';
import { useErrorMessage } from '@/lib/errors';
import { useDeleteAcceptance, useDeleteWarranty } from '@/lib/mutations';
import { useAcceptances, useBuildingPassport, useWarranties } from '@/lib/queries';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { AcceptanceRecord, ProjectStructure, WarrantyRecord } from '@/lib/types';
import { MobileRecordCard, MobileRecordList } from '@/components/p2/record-list';
import { statusTone } from '@/components/p2/status';
import { Pagination, QueryState, SearchField, StatusFilter } from '@/components/p3/finance-tabs';
import { ConfirmDeleteDialog } from './confirm-delete-dialog';
import { AcceptanceFormDialog, WarrantyFormDialog } from './reception-dialogs';

export interface ReceptionTabProps {
  readonly tenantId: string;
  readonly projectId: string;
  readonly structure: ProjectStructure | undefined;
  readonly canManage: boolean;
}

/* ------------------------------------------------------------------ */
/* Acceptances                                                         */
/* ------------------------------------------------------------------ */

export function AcceptancesTab({ tenantId, projectId, structure, canManage }: ReceptionTabProps) {
  const t = useTranslations('reception');
  const common = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AcceptanceRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AcceptanceRecord | null>(null);
  const debouncedSearch = useDebouncedValue(search, 300);
  const acceptances = useAcceptances(tenantId, projectId, {
    search: debouncedSearch || undefined,
    status: status || undefined,
    type: type || undefined,
    page,
  });
  const deleteAcceptance = useDeleteAcceptance(tenantId, projectId);

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (acceptance: AcceptanceRecord) => {
    setEditing(acceptance);
    setDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    try {
      await deleteAcceptance.mutateAsync(deleteTarget.id);
      toast.success(t('acceptances.deleted'));
      setDeleteTarget(null);
      if ((acceptances.data?.items.length ?? 0) === 1 && page > 1) {
        setPage(page - 1);
      }
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t('acceptances.title')}</h2>
        {canManage ? (
          <Button size="sm" onClick={openCreate}>
            <Plus aria-hidden="true" />
            {t('acceptances.new')}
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
          placeholder={t('acceptances.searchPlaceholder')}
        />
        <StatusFilter
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          statuses={ACCEPTANCE_STATUSES}
          allLabel={t('allStatuses')}
          ariaLabel={t('fields.status')}
          labels={(value) => t(`acceptanceStatuses.${value}`)}
        />
        <Select
          value={type || 'all'}
          onValueChange={(value) => {
            setType(value === 'all' ? '' : value);
            setPage(1);
          }}
        >
          <SelectTrigger className="sm:w-44" aria-label={t('fields.type')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('allTypes')}</SelectItem>
            {ACCEPTANCE_TYPES.map((value) => (
              <SelectItem key={value} value={value}>
                {t(`acceptanceTypes.${value}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <QueryState
        isLoading={acceptances.isLoading}
        isError={acceptances.isError}
        error={acceptances.error}
        isEmpty={(acceptances.data?.items.length ?? 0) === 0}
        emptyTitle={t('acceptances.emptyTitle')}
        emptyBody={t('acceptances.emptyBody')}
        emptyAction={
          canManage ? (
            <Button size="sm" onClick={openCreate}>
              <Plus aria-hidden="true" />
              {t('acceptances.new')}
            </Button>
          ) : undefined
        }
        onRetry={() => void acceptances.refetch()}
      >
        <div className="hidden overflow-x-auto md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('fields.reference')}</TableHead>
                <TableHead>{t('fields.title')}</TableHead>
                <TableHead>{t('fields.type')}</TableHead>
                <TableHead>{t('fields.status')}</TableHead>
                <TableHead>{t('fields.plannedDate')}</TableHead>
                <TableHead>{t('fields.actualDate')}</TableHead>
                <TableHead>{t('fields.snags')}</TableHead>
                <TableHead className="text-end">{common('actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(acceptances.data?.items ?? []).map((acceptance) => (
                <TableRow key={acceptance.id}>
                  <TableCell className="font-mono text-xs" dir="ltr">
                    {acceptance.reference}
                  </TableCell>
                  <TableCell className="max-w-64 truncate font-medium">
                    {acceptance.title}
                  </TableCell>
                  <TableCell>{t(`acceptanceTypes.${acceptance.type}`)}</TableCell>
                  <TableCell>
                    <Badge variant={statusTone(acceptance.status)}>
                      {t(`acceptanceStatuses.${acceptance.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell>{formatDate(acceptance.plannedDate, locale)}</TableCell>
                  <TableCell>{formatDate(acceptance.actualDate, locale)}</TableCell>
                  <TableCell>
                    <Badge variant={acceptance.snagCount > 0 ? 'warning' : 'outline'}>
                      {formatNumber(acceptance.snagCount, locale)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-end">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm" aria-label={common('actions')}>
                          <MoreHorizontal aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => openEdit(acceptance)}>
                          <Pencil aria-hidden="true" />
                          {common('edit')}
                        </DropdownMenuItem>
                        {canManage ? (
                          <DropdownMenuItem
                            className="text-destructive"
                            onSelect={() => setDeleteTarget(acceptance)}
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
        <MobileRecordList label={t('acceptances.title')}>
          {(acceptances.data?.items ?? []).map((acceptance) => (
            <MobileRecordCard
              key={acceptance.id}
              reference={acceptance.reference}
              status={
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant={statusTone(acceptance.status)}>
                    {t(`acceptanceStatuses.${acceptance.status}`)}
                  </Badge>
                  <Badge variant="outline">{t(`acceptanceTypes.${acceptance.type}`)}</Badge>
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
                    <DropdownMenuItem onSelect={() => openEdit(acceptance)}>
                      <Pencil aria-hidden="true" />
                      {common('edit')}
                    </DropdownMenuItem>
                    {canManage ? (
                      <DropdownMenuItem
                        className="text-destructive"
                        onSelect={() => setDeleteTarget(acceptance)}
                      >
                        <Trash2 aria-hidden="true" />
                        {common('delete')}
                      </DropdownMenuItem>
                    ) : null}
                  </DropdownMenuContent>
                </DropdownMenu>
              }
              title={acceptance.title}
              meta={[
                {
                  label: t('fields.plannedDate'),
                  value: formatDate(acceptance.plannedDate, locale),
                },
                {
                  label: t('fields.actualDate'),
                  value: formatDate(acceptance.actualDate, locale),
                },
                {
                  label: t('fields.snags'),
                  value: formatNumber(acceptance.snagCount, locale),
                },
              ]}
            />
          ))}
        </MobileRecordList>
        <Pagination page={page} total={acceptances.data?.total ?? 0} onPage={setPage} />
      </QueryState>

      <AcceptanceFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tenantId={tenantId}
        projectId={projectId}
        structure={structure}
        acceptance={editing ?? undefined}
      />

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title={t('acceptances.deleteTitle')}
        description={t('acceptances.deleteBody', {
          reference: deleteTarget?.reference ?? '',
        })}
        pending={deleteAcceptance.isPending}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Warranties                                                          */
/* ------------------------------------------------------------------ */

export function WarrantiesTab({ tenantId, projectId, structure, canManage }: ReceptionTabProps) {
  const t = useTranslations('reception');
  const common = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<WarrantyRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WarrantyRecord | null>(null);
  const debouncedSearch = useDebouncedValue(search, 300);
  const warranties = useWarranties(tenantId, projectId, {
    search: debouncedSearch || undefined,
    status: status || undefined,
    type: type || undefined,
    page,
  });
  const deleteWarranty = useDeleteWarranty(tenantId, projectId);

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (warranty: WarrantyRecord) => {
    setEditing(warranty);
    setDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    try {
      await deleteWarranty.mutateAsync(deleteTarget.id);
      toast.success(t('warranties.deleted'));
      setDeleteTarget(null);
      if ((warranties.data?.items.length ?? 0) === 1 && page > 1) {
        setPage(page - 1);
      }
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t('warranties.title')}</h2>
        {canManage ? (
          <Button size="sm" onClick={openCreate}>
            <Plus aria-hidden="true" />
            {t('warranties.new')}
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
          placeholder={t('warranties.searchPlaceholder')}
        />
        <StatusFilter
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          statuses={WARRANTY_STATUSES}
          allLabel={t('allStatuses')}
          ariaLabel={t('fields.status')}
          labels={(value) => t(`warrantyStatuses.${value}`)}
        />
        <Select
          value={type || 'all'}
          onValueChange={(value) => {
            setType(value === 'all' ? '' : value);
            setPage(1);
          }}
        >
          <SelectTrigger className="sm:w-52" aria-label={t('fields.type')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('allTypes')}</SelectItem>
            {WARRANTY_TYPES.map((value) => (
              <SelectItem key={value} value={value}>
                {t(`warrantyTypes.${value}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <QueryState
        isLoading={warranties.isLoading}
        isError={warranties.isError}
        error={warranties.error}
        isEmpty={(warranties.data?.items.length ?? 0) === 0}
        emptyTitle={t('warranties.emptyTitle')}
        emptyBody={t('warranties.emptyBody')}
        emptyAction={
          canManage ? (
            <Button size="sm" onClick={openCreate}>
              <Plus aria-hidden="true" />
              {t('warranties.new')}
            </Button>
          ) : undefined
        }
        onRetry={() => void warranties.refetch()}
      >
        <div className="hidden overflow-x-auto md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('fields.reference')}</TableHead>
                <TableHead>{t('fields.title')}</TableHead>
                <TableHead>{t('fields.type')}</TableHead>
                <TableHead>{t('fields.status')}</TableHead>
                <TableHead>{t('fields.startDate')}</TableHead>
                <TableHead>{t('fields.endDate')}</TableHead>
                <TableHead>{t('fields.daysRemaining')}</TableHead>
                <TableHead className="text-end">{common('actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(warranties.data?.items ?? []).map((warranty) => (
                <TableRow key={warranty.id}>
                  <TableCell className="font-mono text-xs" dir="ltr">
                    {warranty.reference}
                  </TableCell>
                  <TableCell className="max-w-64 truncate font-medium">{warranty.title}</TableCell>
                  <TableCell>{t(`warrantyTypes.${warranty.type}`)}</TableCell>
                  <TableCell>
                    <Badge variant={statusTone(warranty.status)}>
                      {t(`warrantyStatuses.${warranty.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell>{formatDate(warranty.startDate, locale)}</TableCell>
                  <TableCell>{formatDate(warranty.endDate, locale)}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        warranty.status !== 'active'
                          ? 'outline'
                          : warranty.daysRemaining <= 0
                            ? 'destructive'
                            : warranty.daysRemaining <= 90
                              ? 'warning'
                              : 'success'
                      }
                    >
                      {t('warranties.daysRemaining', {
                        days: formatNumber(warranty.daysRemaining, locale),
                      })}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-end">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm" aria-label={common('actions')}>
                          <MoreHorizontal aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => openEdit(warranty)}>
                          <Pencil aria-hidden="true" />
                          {common('edit')}
                        </DropdownMenuItem>
                        {canManage ? (
                          <DropdownMenuItem
                            className="text-destructive"
                            onSelect={() => setDeleteTarget(warranty)}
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
        <MobileRecordList label={t('warranties.title')}>
          {(warranties.data?.items ?? []).map((warranty) => (
            <MobileRecordCard
              key={warranty.id}
              reference={warranty.reference}
              status={
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant={statusTone(warranty.status)}>
                    {t(`warrantyStatuses.${warranty.status}`)}
                  </Badge>
                  <Badge
                    variant={
                      warranty.status !== 'active'
                        ? 'outline'
                        : warranty.daysRemaining <= 0
                          ? 'destructive'
                          : warranty.daysRemaining <= 90
                            ? 'warning'
                            : 'success'
                    }
                  >
                    {t('warranties.daysRemaining', {
                      days: formatNumber(warranty.daysRemaining, locale),
                    })}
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
                    <DropdownMenuItem onSelect={() => openEdit(warranty)}>
                      <Pencil aria-hidden="true" />
                      {common('edit')}
                    </DropdownMenuItem>
                    {canManage ? (
                      <DropdownMenuItem
                        className="text-destructive"
                        onSelect={() => setDeleteTarget(warranty)}
                      >
                        <Trash2 aria-hidden="true" />
                        {common('delete')}
                      </DropdownMenuItem>
                    ) : null}
                  </DropdownMenuContent>
                </DropdownMenu>
              }
              title={warranty.title}
              meta={[
                { label: t('fields.type'), value: t(`warrantyTypes.${warranty.type}`) },
                {
                  label: t('fields.startDate'),
                  value: formatDate(warranty.startDate, locale),
                },
                { label: t('fields.endDate'), value: formatDate(warranty.endDate, locale) },
              ]}
            />
          ))}
        </MobileRecordList>
        <Pagination page={page} total={warranties.data?.total ?? 0} onPage={setPage} />
      </QueryState>

      <WarrantyFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tenantId={tenantId}
        projectId={projectId}
        structure={structure}
        warranty={editing ?? undefined}
      />

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title={t('warranties.deleteTitle')}
        description={t('warranties.deleteBody', {
          reference: deleteTarget?.reference ?? '',
        })}
        pending={deleteWarranty.isPending}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Building passport                                                   */
/* ------------------------------------------------------------------ */

function PassportStat({
  label,
  value,
  icon: Icon,
}: {
  readonly label: string;
  readonly value: string;
  readonly icon: typeof Building2;
}) {
  return (
    <div className="rounded-lg border border-border p-3">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className="size-4" aria-hidden="true" />
        {label}
      </div>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

export function BuildingPassportTab({
  tenantId,
  projectId,
}: {
  readonly tenantId: string;
  readonly projectId: string;
}) {
  const t = useTranslations('reception');
  const projectsT = useTranslations('projects');
  const resourcesT = useTranslations('resources');
  const operationsT = useTranslations('operations');
  const locale = useLocale();
  const passport = useBuildingPassport(tenantId, projectId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t('passport.title')}</h2>
        {passport.data ? (
          <p className="text-xs text-muted-foreground">
            {t('passport.generatedAt', {
              date: formatDateTime(passport.data.passport.generatedAt, locale),
            })}
          </p>
        ) : null}
      </div>

      <QueryState
        isLoading={passport.isLoading}
        isError={passport.isError}
        error={passport.error}
        isEmpty={false}
        emptyTitle={t('passport.emptyTitle')}
        emptyBody={t('passport.emptyBody')}
        onRetry={() => void passport.refetch()}
      >
        {passport.data ? (
          <div className="space-y-6">
            <div className="rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">{passport.data.passport.project.name}</p>
                  <p className="font-mono text-xs text-muted-foreground" dir="ltr">
                    {passport.data.passport.project.code}
                  </p>
                </div>
                <Badge variant={statusTone(passport.data.passport.project.status)}>
                  {projectsT(`statuses.${passport.data.passport.project.status}`)}
                </Badge>
              </div>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <dt className="text-xs text-muted-foreground">{t('passport.siteAddress')}</dt>
                  <dd>{passport.data.passport.project.siteAddress ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t('passport.plannedStart')}</dt>
                  <dd>{formatDate(passport.data.passport.project.plannedStartDate, locale)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t('passport.plannedEnd')}</dt>
                  <dd>{formatDate(passport.data.passport.project.plannedEndDate, locale)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t('passport.currency')}</dt>
                  <dd>{passport.data.passport.project.currency}</dd>
                </div>
              </dl>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <PassportStat
                label={t('passport.buildings')}
                value={formatNumber(passport.data.passport.structure.buildings, locale)}
                icon={Building2}
              />
              <PassportStat
                label={t('passport.floors')}
                value={formatNumber(passport.data.passport.structure.floors, locale)}
                icon={Building2}
              />
              <PassportStat
                label={t('passport.zones')}
                value={formatNumber(passport.data.passport.structure.zones, locale)}
                icon={Building2}
              />
              <PassportStat
                label={t('passport.rooms')}
                value={formatNumber(passport.data.passport.structure.rooms, locale)}
                icon={Building2}
              />
              <PassportStat
                label={t('passport.lots')}
                value={formatNumber(passport.data.passport.structure.lots, locale)}
                icon={Building2}
              />
              <PassportStat
                label={t('passport.documents')}
                value={formatNumber(passport.data.passport.documents.total, locale)}
                icon={FileText}
              />
              <PassportStat
                label={t('passport.plans')}
                value={formatNumber(passport.data.passport.documents.plans, locale)}
                icon={FileText}
              />
              <PassportStat
                label={t('passport.openSnags')}
                value={formatNumber(passport.data.passport.quality.openSnags, locale)}
                icon={TriangleAlert}
              />
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <section className="space-y-2 rounded-lg border border-border p-4">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <ShieldCheck className="size-4" aria-hidden="true" />
                  {t('passport.activeWarranties')}
                </h3>
                {passport.data.passport.warranties.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('passport.noWarranties')}</p>
                ) : (
                  <>
                    <ul className="hidden space-y-2 md:block">
                      {passport.data.passport.warranties.map((warranty) => (
                        <li
                          key={warranty.id}
                          className="flex items-center justify-between gap-2 text-sm"
                        >
                          <span className="min-w-0 truncate">{warranty.title}</span>
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {formatDate(warranty.endDate, locale)}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <MobileRecordList label={t('passport.activeWarranties')}>
                      {passport.data.passport.warranties.map((warranty) => (
                        <MobileRecordCard
                          key={warranty.id}
                          reference={warranty.reference}
                          status={
                            <Badge variant={statusTone(warranty.status)}>
                              {t(`warrantyStatuses.${warranty.status}`)}
                            </Badge>
                          }
                          title={warranty.title}
                          meta={[
                            {
                              label: t('fields.endDate'),
                              value: formatDate(warranty.endDate, locale),
                            },
                          ]}
                        />
                      ))}
                    </MobileRecordList>
                  </>
                )}
              </section>

              <section className="space-y-2 rounded-lg border border-border p-4">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <CalendarClock className="size-4" aria-hidden="true" />
                  {t('passport.upcomingMaintenance')}
                </h3>
                {passport.data.passport.maintenance.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('passport.noMaintenance')}</p>
                ) : (
                  <>
                    <ul className="hidden space-y-2 md:block">
                      {passport.data.passport.maintenance.map((intervention) => (
                        <li
                          key={intervention.id}
                          className="flex items-center justify-between gap-2 text-sm"
                        >
                          <span className="min-w-0 truncate">{intervention.title}</span>
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {formatDate(intervention.scheduledDate, locale)}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <MobileRecordList label={t('passport.upcomingMaintenance')}>
                      {passport.data.passport.maintenance.map((intervention) => (
                        <MobileRecordCard
                          key={intervention.id}
                          reference={intervention.reference}
                          status={
                            <Badge variant={statusTone(intervention.status)}>
                              {operationsT(`maintenanceStatuses.${intervention.status}`)}
                            </Badge>
                          }
                          title={intervention.title}
                          meta={[
                            {
                              label: operationsT('fields.scheduledDate'),
                              value: formatDate(intervention.scheduledDate, locale),
                            },
                          ]}
                        />
                      ))}
                    </MobileRecordList>
                  </>
                )}
              </section>

              <section className="space-y-2 rounded-lg border border-border p-4">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <FileSignature className="size-4" aria-hidden="true" />
                  {t('passport.acceptances')}
                </h3>
                {passport.data.passport.acceptances.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('passport.noAcceptances')}</p>
                ) : (
                  <>
                    <ul className="hidden space-y-2 md:block">
                      {passport.data.passport.acceptances.map((acceptance) => (
                        <li
                          key={acceptance.id}
                          className="flex items-center justify-between gap-2 text-sm"
                        >
                          <span className="min-w-0 truncate">{acceptance.title}</span>
                          <Badge variant={statusTone(acceptance.status)}>
                            {t(`acceptanceStatuses.${acceptance.status}`)}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                    <MobileRecordList label={t('passport.acceptances')}>
                      {passport.data.passport.acceptances.map((acceptance) => (
                        <MobileRecordCard
                          key={acceptance.id}
                          reference={acceptance.reference}
                          status={
                            <Badge variant={statusTone(acceptance.status)}>
                              {t(`acceptanceStatuses.${acceptance.status}`)}
                            </Badge>
                          }
                          title={acceptance.title}
                          meta={[
                            {
                              label: t('fields.plannedDate'),
                              value: formatDate(acceptance.plannedDate, locale),
                            },
                            {
                              label: t('fields.actualDate'),
                              value: formatDate(acceptance.actualDate, locale),
                            },
                          ]}
                        />
                      ))}
                    </MobileRecordList>
                  </>
                )}
              </section>

              <section className="space-y-2 rounded-lg border border-border p-4">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <Building2 className="size-4" aria-hidden="true" />
                  {t('passport.equipment')}
                </h3>
                {passport.data.passport.equipment.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('passport.noEquipment')}</p>
                ) : (
                  <>
                    <ul className="hidden space-y-2 md:block">
                      {passport.data.passport.equipment.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-2 text-sm"
                        >
                          <span className="min-w-0 truncate">
                            {item.code} — {item.name}
                          </span>
                          <Badge variant={statusTone(item.status)}>
                            {resourcesT(`equipmentStatuses.${item.status}`)}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                    <MobileRecordList label={t('passport.equipment')}>
                      {passport.data.passport.equipment.map((item) => (
                        <MobileRecordCard
                          key={item.id}
                          reference={item.code}
                          status={
                            <Badge variant={statusTone(item.status)}>
                              {resourcesT(`equipmentStatuses.${item.status}`)}
                            </Badge>
                          }
                          title={item.name}
                          subtitle={item.location ?? undefined}
                        />
                      ))}
                    </MobileRecordList>
                  </>
                )}
              </section>
            </div>
          </div>
        ) : null}
      </QueryState>
    </div>
  );
}
