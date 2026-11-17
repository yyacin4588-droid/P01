'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { createDailyReportSchema } from '@p01/schemas';
import { DAILY_REPORT_STATUSES, type DailyReportStatus } from '@p01/shared';
import {
  CalendarDays,
  CheckCircle2,
  Eye,
  HardHat,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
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
  Field,
  FieldError,
  Input,
  Label,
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
  Textarea,
} from '@p01/ui';
import { useErrorMessage } from '@/lib/errors';
import { formatDate, formatDateTime, formatNumber } from '@/lib/format';
import {
  useCreateDailyReport,
  useDeleteDailyReport,
  useUpdateDailyReport,
} from '@/lib/mutations';
import { useDailyReports } from '@/lib/queries';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { DailyReportRecord } from '@/lib/types';
import { ConfirmDeleteDialog } from '@/components/p6/confirm-delete-dialog';
import { Pagination } from '@/components/p3/finance-tabs';
import { dateInputValue, nullIfEmpty } from './form-fields';
import { statusTone } from './status';

type DailyReportFormInput = z.input<typeof createDailyReportSchema>;
type DailyReportFormOutput = z.output<typeof createDailyReportSchema>;

function dailyReportDefaults(report: DailyReportRecord | undefined): DailyReportFormInput {
  return {
    reportDate: dateInputValue(report?.reportDate) || new Date().toISOString().slice(0, 10),
    weather: report?.weather ?? '',
    temperatureCelsius: report?.temperatureCelsius
      ? Number(report.temperatureCelsius)
      : null,
    workforceCount: report?.workforceCount ?? 0,
    equipmentCount: report?.equipmentCount ?? 0,
    worksExecuted: report?.worksExecuted ?? '',
    incidents: report?.incidents ?? '',
    deliveries: report?.deliveries ?? '',
    notes: report?.notes ?? '',
  };
}

export function DailyReportFormDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  report,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly report?: DailyReportRecord;
}) {
  const t = useTranslations('dailyReports');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createReport = useCreateDailyReport(tenantId, projectId);
  const updateReport = useUpdateDailyReport(tenantId, projectId);
  const isEdit = Boolean(report);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<DailyReportFormInput, unknown, DailyReportFormOutput>({
    resolver: zodResolver(createDailyReportSchema),
    defaultValues: dailyReportDefaults(report),
  });

  useEffect(() => {
    if (open) {
      reset(dailyReportDefaults(report));
    }
  }, [open, report, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const payload = {
      reportDate: values.reportDate,
      weather: nullIfEmpty(values.weather),
      temperatureCelsius: values.temperatureCelsius ?? null,
      workforceCount: values.workforceCount,
      equipmentCount: values.equipmentCount,
      worksExecuted: nullIfEmpty(values.worksExecuted),
      incidents: nullIfEmpty(values.incidents),
      deliveries: nullIfEmpty(values.deliveries),
      notes: nullIfEmpty(values.notes),
    };
    try {
      if (report) {
        await updateReport.mutateAsync({ reportId: report.id, input: payload });
        toast.success(t('updated'));
      } else {
        await createReport.mutateAsync(payload);
        toast.success(t('created'));
      }
      onOpenChange(false);
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl" closeLabel={common('close')}>
        <DialogHeader>
          <DialogTitle>{isEdit ? t('editTitle') : t('createTitle')}</DialogTitle>
          <DialogDescription>{t('formDescription')}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            void onSubmit(event);
          }}
          className="space-y-4"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field>
              <Label htmlFor="daily-report-date">{t('fields.reportDate')}</Label>
              <Input id="daily-report-date" type="date" {...register('reportDate')} />
              <FieldError>{errors.reportDate ? common('required') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="daily-report-weather">{t('fields.weather')}</Label>
              <Input id="daily-report-weather" {...register('weather')} />
            </Field>
            <Field>
              <Label htmlFor="daily-report-temperature">{t('fields.temperatureCelsius')}</Label>
              <Input
                id="daily-report-temperature"
                type="number"
                step="0.1"
                min={-80}
                max={80}
                dir="ltr"
                {...register('temperatureCelsius', {
                  setValueAs: (value: string) => (value === '' ? null : Number(value)),
                })}
              />
              <FieldError>{errors.temperatureCelsius ? t('fields.temperatureHint') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="daily-report-workforce">{t('fields.workforceCount')}</Label>
              <Input
                id="daily-report-workforce"
                type="number"
                min={0}
                step={1}
                dir="ltr"
                {...register('workforceCount', {
                  setValueAs: (value: string) => (value === '' ? 0 : Number(value)),
                })}
              />
            </Field>
            <Field>
              <Label htmlFor="daily-report-equipment">{t('fields.equipmentCount')}</Label>
              <Input
                id="daily-report-equipment"
                type="number"
                min={0}
                step={1}
                dir="ltr"
                {...register('equipmentCount', {
                  setValueAs: (value: string) => (value === '' ? 0 : Number(value)),
                })}
              />
            </Field>
          </div>

          <Field>
            <Label htmlFor="daily-report-works">{t('fields.worksExecuted')}</Label>
            <Textarea id="daily-report-works" rows={3} {...register('worksExecuted')} />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="daily-report-incidents">{t('fields.incidents')}</Label>
              <Textarea id="daily-report-incidents" rows={3} {...register('incidents')} />
            </Field>
            <Field>
              <Label htmlFor="daily-report-deliveries">{t('fields.deliveries')}</Label>
              <Textarea id="daily-report-deliveries" rows={3} {...register('deliveries')} />
            </Field>
          </div>

          <Field>
            <Label htmlFor="daily-report-notes">{t('fields.notes')}</Label>
            <Textarea id="daily-report-notes" rows={3} {...register('notes')} />
          </Field>

          <FieldError>{errors.root?.message}</FieldError>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {common('cancel')}
            </Button>
            <Button type="submit" disabled={createReport.isPending || updateReport.isPending}>
              {isEdit ? common('save') : common('create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DetailRow({ label, value }: { readonly label: string; readonly value: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm">{value}</dd>
    </div>
  );
}

function DetailBlock({ label, value }: { readonly label: string; readonly value: string | null }) {
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="whitespace-pre-wrap text-sm">{value && value.length > 0 ? value : '—'}</p>
    </div>
  );
}

export function DailyReportDetailDialog({
  open,
  onOpenChange,
  report,
  canUpdate,
  onEdit,
  onTransition,
  pending,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly report: DailyReportRecord | null;
  readonly canUpdate: boolean;
  readonly onEdit: (report: DailyReportRecord) => void;
  readonly onTransition: (report: DailyReportRecord, status: DailyReportStatus) => void;
  readonly pending: boolean;
}) {
  const t = useTranslations('dailyReports');
  const common = useTranslations('common');
  const locale = useLocale();

  if (!report) {
    return null;
  }

  const canEdit = canUpdate && report.status !== 'approved';
  const canSubmit = canUpdate && report.status === 'draft';
  const canApprove = canUpdate && report.status === 'submitted';
  const canReturn = canUpdate && report.status === 'submitted';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl" closeLabel={common('close')}>
        <DialogHeader>
          <DialogTitle>
            {t('detailTitle', { date: formatDate(report.reportDate, locale) })}
          </DialogTitle>
          <DialogDescription>{t('detailDescription')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <DetailRow
              label={t('fields.reportDate')}
              value={formatDate(report.reportDate, locale)}
            />
            <DetailRow
              label={t('table.status')}
              value={
                <Badge variant={statusTone(report.status)}>
                  {t(`statuses.${report.status}`)}
                </Badge>
              }
            />
            <DetailRow label={t('fields.weather')} value={report.weather ?? '—'} />
            <DetailRow
              label={t('fields.temperatureCelsius')}
              value={
                report.temperatureCelsius
                  ? `${formatNumber(report.temperatureCelsius, locale)} °C`
                  : '—'
              }
            />
            <DetailRow
              label={t('fields.workforceCount')}
              value={formatNumber(report.workforceCount, locale)}
            />
            <DetailRow
              label={t('fields.equipmentCount')}
              value={formatNumber(report.equipmentCount, locale)}
            />
            <DetailRow
              label={t('table.updatedAt')}
              value={formatDateTime(report.updatedAt, locale)}
            />
          </dl>

          <div className="space-y-4">
            <DetailBlock label={t('fields.worksExecuted')} value={report.worksExecuted} />
            <DetailBlock label={t('fields.incidents')} value={report.incidents} />
            <DetailBlock label={t('fields.deliveries')} value={report.deliveries} />
            <DetailBlock label={t('fields.notes')} value={report.notes} />
          </div>
        </div>

        <DialogFooter className="flex-wrap">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {common('close')}
          </Button>
          {canEdit ? (
            <Button type="button" variant="outline" onClick={() => onEdit(report)}>
              <Pencil aria-hidden="true" />
              {common('edit')}
            </Button>
          ) : null}
          {canReturn ? (
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => onTransition(report, 'draft')}
            >
              <RotateCcw aria-hidden="true" />
              {t('returnToDraft')}
            </Button>
          ) : null}
          {canSubmit ? (
            <Button
              type="button"
              disabled={pending}
              onClick={() => onTransition(report, 'submitted')}
            >
              <Send aria-hidden="true" />
              {t('submit')}
            </Button>
          ) : null}
          {canApprove ? (
            <Button
              type="button"
              disabled={pending}
              onClick={() => onTransition(report, 'approved')}
            >
              <CheckCircle2 aria-hidden="true" />
              {t('approve')}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DailyReportsTab({
  tenantId,
  projectId,
  canCreate,
  canUpdate,
}: {
  readonly tenantId: string;
  readonly projectId: string;
  readonly canCreate: boolean;
  readonly canUpdate: boolean;
}) {
  const t = useTranslations('dailyReports');
  const common = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search, 300);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<DailyReportRecord | null>(null);
  const [detail, setDetail] = useState<DailyReportRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DailyReportRecord | null>(null);
  const reports = useDailyReports(tenantId, projectId, {
    search: debouncedSearch || undefined,
    status: status || undefined,
    page,
  });
  const updateReport = useUpdateDailyReport(tenantId, projectId);
  const deleteReport = useDeleteDailyReport(tenantId, projectId);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status]);

  const items = reports.data?.items ?? [];
  const total = reports.data?.total ?? 0;
  const filtersActive = Boolean(debouncedSearch || status);

  const openCreate = () => {
    setEditing(null);
    setCreateOpen(true);
  };

  const openEdit = (report: DailyReportRecord) => {
    setDetail(null);
    setEditing(report);
    setCreateOpen(true);
  };

  const transition = async (report: DailyReportRecord, nextStatus: DailyReportStatus) => {
    try {
      const response = await updateReport.mutateAsync({
        reportId: report.id,
        input: { status: nextStatus },
      });
      setDetail(response.report);
      toast.success(t(`transitions.${nextStatus}`));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    try {
      await deleteReport.mutateAsync(deleteTarget.id);
      toast.success(t('deleted'));
      setDeleteTarget(null);
      if (items.length === 1 && page > 1) {
        setPage(page - 1);
      }
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-3">
        <div className="flex flex-col gap-2 lg:flex-row">
          <div className="relative flex-1">
            <CalendarDays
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
              {DAILY_REPORT_STATUSES.map((option) => (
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
          {canCreate ? (
            <Button onClick={openCreate}>
              <Plus aria-hidden="true" />
              {t('newReport')}
            </Button>
          ) : null}
        </div>
      </Card>

      {reports.isPending && !reports.data ? (
        <Skeleton className="h-64 w-full" />
      ) : reports.isError ? (
        <ErrorState
          title={common('errorTitle')}
          description={errorMessage(reports.error)}
          retryLabel={common('retry')}
          onRetry={() => {
            void reports.refetch();
          }}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="size-5" aria-hidden="true" />}
          title={filtersActive ? t('noResultsTitle') : t('emptyTitle')}
          description={filtersActive ? t('noResultsBody') : t('emptyBody')}
          action={
            canCreate && !filtersActive ? (
              <Button size="sm" onClick={openCreate}>
                <Plus aria-hidden="true" />
                {t('newReport')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('table.reportDate')}</TableHead>
                  <TableHead>{t('table.weather')}</TableHead>
                  <TableHead>{t('table.workforce')}</TableHead>
                  <TableHead>{t('table.equipment')}</TableHead>
                  <TableHead>{t('table.status')}</TableHead>
                  <TableHead>{t('table.updatedAt')}</TableHead>
                  <TableHead className="text-end">{common('actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((report) => (
                  <TableRow key={report.id}>
                    <TableCell className="whitespace-nowrap font-medium">
                      <button
                        type="button"
                        className="text-start hover:underline"
                        onClick={() => setDetail(report)}
                      >
                        {formatDate(report.reportDate, locale)}
                      </button>
                    </TableCell>
                    <TableCell>{report.weather ?? '—'}</TableCell>
                    <TableCell className="tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Users className="size-4 text-muted-foreground" aria-hidden="true" />
                        {formatNumber(report.workforceCount, locale)}
                      </span>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <HardHat className="size-4 text-muted-foreground" aria-hidden="true" />
                        {formatNumber(report.equipmentCount, locale)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusTone(report.status)}>
                        {t(`statuses.${report.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">
                      {formatDateTime(report.updatedAt, locale)}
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
                            <DropdownMenuItem onSelect={() => setDetail(report)}>
                              <Eye aria-hidden="true" />
                              {t('open')}
                            </DropdownMenuItem>
                            {canUpdate && report.status !== 'approved' ? (
                              <DropdownMenuItem onSelect={() => openEdit(report)}>
                                <Pencil aria-hidden="true" />
                                {common('edit')}
                              </DropdownMenuItem>
                            ) : null}
                            {canUpdate && report.status === 'draft' ? (
                              <DropdownMenuItem
                                onSelect={() => void transition(report, 'submitted')}
                              >
                                <Send aria-hidden="true" />
                                {t('submit')}
                              </DropdownMenuItem>
                            ) : null}
                            {canUpdate && report.status === 'submitted' ? (
                              <>
                                <DropdownMenuItem
                                  onSelect={() => void transition(report, 'approved')}
                                >
                                  <CheckCircle2 aria-hidden="true" />
                                  {t('approve')}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onSelect={() => void transition(report, 'draft')}
                                >
                                  <RotateCcw aria-hidden="true" />
                                  {t('returnToDraft')}
                                </DropdownMenuItem>
                              </>
                            ) : null}
                            {canUpdate && report.status === 'draft' ? (
                              <DropdownMenuItem
                                className="text-destructive"
                                onSelect={() => setDeleteTarget(report)}
                              >
                                <Trash2 aria-hidden="true" />
                                {common('delete')}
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
          <Pagination page={page} total={total} onPage={setPage} />
        </div>
      )}

      <DailyReportFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        tenantId={tenantId}
        projectId={projectId}
        report={editing ?? undefined}
      />

      <DailyReportDetailDialog
        open={Boolean(detail)}
        onOpenChange={(open) => {
          if (!open) {
            setDetail(null);
          }
        }}
        report={detail}
        canUpdate={canUpdate}
        onEdit={openEdit}
        onTransition={(report, nextStatus) => void transition(report, nextStatus)}
        pending={updateReport.isPending}
      />

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title={t('deleteTitle')}
        description={t('deleteBody', {
          date: deleteTarget ? formatDate(deleteTarget.reportDate, locale) : '',
        })}
        pending={deleteReport.isPending}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
