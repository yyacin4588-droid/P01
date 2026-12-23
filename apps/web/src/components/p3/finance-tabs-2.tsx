'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { createInvoiceSchema, createPenaltySchema } from '@p01/schemas';
import {
  INVOICE_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  PENALTY_STATUSES,
  RETENTION_STATUSES,
} from '@p01/shared';
import { Lock, Pencil, Plus } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldError,
  Input,
  Label,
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
  Textarea,
} from '@p01/ui';
import { useErrorMessage } from '@/lib/errors';
import { formatCurrency, formatDate } from '@/lib/format';
import {
  useContractDirectory,
  useInvoiceDirectory,
  useInvoices,
  usePayments,
  usePenalties,
  useRetentions,
  useStakeholderDirectory,
  useStatementDirectory,
} from '@/lib/queries';
import {
  useCreateInvoice,
  useCreatePayment,
  useCreatePenalty,
  useReleaseRetention,
  useUpdateInvoice,
  useUpdatePenalty,
} from '@/lib/mutations';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { InvoiceRecord, PenaltyRecord, RetentionRecord } from '@/lib/types';
import { statusTone } from '@/components/p2/status';
import { MobileRecordCard, MobileRecordList } from '@/components/p2/record-list';
import { dateInputValue, nullIfEmpty } from '@/components/p2/form-fields';
import {
  Pagination,
  QueryState,
  SearchField,
  StatusFilter,
  type FinanceTabProps,
} from './finance-tabs';

/* ------------------------------------------------------------------ */
/* Invoices                                                            */
/* ------------------------------------------------------------------ */

type InvoiceFormInput = z.input<typeof createInvoiceSchema>;
type InvoiceFormOutput = z.output<typeof createInvoiceSchema>;

function invoiceDefaults(invoice: InvoiceRecord | undefined): InvoiceFormInput {
  return {
    stakeholderId: invoice?.stakeholderId ?? '',
    statementId: invoice?.statementId ?? null,
    reference: invoice?.reference ?? '',
    title: invoice?.title ?? '',
    invoiceDate: dateInputValue(invoice?.invoiceDate) || new Date().toISOString().slice(0, 10),
    dueDate: dateInputValue(invoice?.dueDate),
    amount: invoice?.amount ?? '0',
    currency: invoice?.currency ?? 'MAD',
    status: invoice?.status ?? 'received',
    notes: invoice?.notes ?? '',
  };
}

function InvoiceDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  invoice,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly invoice?: InvoiceRecord;
}) {
  const t = useTranslations('finance');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createInvoice = useCreateInvoice(tenantId, projectId);
  const updateInvoice = useUpdateInvoice(tenantId, projectId);
  const stakeholders = useStakeholderDirectory(tenantId);
  const statements = useStatementDirectory(tenantId, projectId);
  const isEdit = Boolean(invoice);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<InvoiceFormInput, unknown, InvoiceFormOutput>({
    resolver: zodResolver(createInvoiceSchema),
    defaultValues: invoiceDefaults(invoice),
  });

  useEffect(() => {
    if (open) reset(invoiceDefaults(invoice));
  }, [open, invoice, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const payload = {
      stakeholderId: values.stakeholderId,
      statementId: values.statementId ?? null,
      reference: values.reference,
      title: values.title,
      invoiceDate: values.invoiceDate,
      dueDate: values.dueDate ?? null,
      amount: values.amount,
      currency: values.currency,
      status: values.status,
      notes: nullIfEmpty(values.notes),
    };
    try {
      if (invoice) {
        await updateInvoice.mutateAsync({ invoiceId: invoice.id, input: payload });
        toast.success(t('updated'));
      } else {
        await createInvoice.mutateAsync(payload);
        toast.success(t('created'));
      }
      onOpenChange(false);
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] max-w-2xl overflow-y-auto"
        closeLabel={common('close')}
      >
        <DialogHeader>
          <DialogTitle>{isEdit ? t('invoices.editTitle') : t('invoices.createTitle')}</DialogTitle>
          <DialogDescription>{t('invoices.formDescription')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label>{t('fields.stakeholder')}</Label>
              <Controller
                control={control}
                name="stakeholderId"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.stakeholder')}>
                      <SelectValue placeholder={t('fields.selectStakeholder')} />
                    </SelectTrigger>
                    <SelectContent>
                      {(stakeholders.data?.items ?? []).map((stakeholder) => (
                        <SelectItem key={stakeholder.id} value={stakeholder.id}>
                          {stakeholder.code} — {stakeholder.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <FieldError>{errors.stakeholderId ? t('fields.required') : null}</FieldError>
            </Field>
            <Field>
              <Label>{t('fields.statement')}</Label>
              <Controller
                control={control}
                name="statementId"
                render={({ field }) => (
                  <Select
                    value={field.value ?? 'none'}
                    onValueChange={(next) => field.onChange(next === 'none' ? null : next)}
                  >
                    <SelectTrigger aria-label={t('fields.statement')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t('fields.none')}</SelectItem>
                      {(statements.data?.items ?? []).map((statement) => (
                        <SelectItem key={statement.id} value={statement.id}>
                          {statement.reference}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label htmlFor="invoice-reference">{t('fields.reference')}</Label>
              <Input id="invoice-reference" dir="ltr" {...register('reference')} />
              <FieldError>{errors.reference ? t('fields.codeHint') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="invoice-title">{t('fields.title')}</Label>
              <Input id="invoice-title" {...register('title')} />
            </Field>
            <Field>
              <Label htmlFor="invoice-date">{t('fields.invoiceDate')}</Label>
              <Input id="invoice-date" type="date" dir="ltr" {...register('invoiceDate')} />
            </Field>
            <Field>
              <Label htmlFor="invoice-due">{t('fields.dueDate')}</Label>
              <Input id="invoice-due" type="date" dir="ltr" {...register('dueDate')} />
            </Field>
            <Field>
              <Label htmlFor="invoice-amount">{t('fields.amount')}</Label>
              <Input id="invoice-amount" dir="ltr" inputMode="decimal" {...register('amount')} />
              <FieldError>{errors.amount ? t('fields.positive') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="invoice-currency">{t('fields.currency')}</Label>
              <Input id="invoice-currency" dir="ltr" maxLength={3} {...register('currency')} />
            </Field>
            <Field>
              <Label>{t('fields.status')}</Label>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value ?? 'received'} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.status')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {INVOICE_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>
                          {t(`invoiceStatuses.${status}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>
          <Field>
            <Label htmlFor="invoice-notes">{t('fields.notes')}</Label>
            <Textarea id="invoice-notes" rows={2} {...register('notes')} />
          </Field>
          {errors.root?.message ? (
            <p className="text-sm text-destructive" role="alert">
              {errors.root.message}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {common('cancel')}
            </Button>
            <Button type="submit" disabled={createInvoice.isPending || updateInvoice.isPending}>
              {common('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function InvoicesTab({ tenantId, projectId, canManage }: FinanceTabProps) {
  const t = useTranslations('finance');
  const common = useTranslations('common');
  const locale = useLocale();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<InvoiceRecord | null>(null);
  const debouncedSearch = useDebouncedValue(search, 300);
  const invoices = useInvoices(tenantId, projectId, {
    search: debouncedSearch || undefined,
    status: status || undefined,
    page,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t('invoices.title')}</h2>
        {canManage ? (
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="size-4" aria-hidden />
            {t('invoices.new')}
          </Button>
        ) : null}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <SearchField
          value={search}
          onChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
          placeholder={t('searchPlaceholder')}
        />
        <StatusFilter
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          statuses={INVOICE_STATUSES}
          allLabel={t('allStatuses')}
          ariaLabel={t('filterStatus')}
          labels={(value) => t(`invoiceStatuses.${value}`)}
        />
      </div>
      <QueryState
        isLoading={invoices.isLoading}
        isError={invoices.isError}
        error={invoices.error}
        isEmpty={(invoices.data?.items.length ?? 0) === 0}
        emptyTitle={t('invoices.emptyTitle')}
        emptyBody={t('invoices.emptyBody')}
        onRetry={() => void invoices.refetch()}
        emptyAction={
          canManage ? (
            <Button
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <Plus className="size-4" aria-hidden />
              {t('invoices.new')}
            </Button>
          ) : undefined
        }
      >
        <div className="hidden md:block">
          <Table label={t('tabs.invoices')}>
            <TableHeader>
              <TableRow>
                <TableHead>{t('fields.reference')}</TableHead>
                <TableHead>{t('fields.title')}</TableHead>
                <TableHead>{t('fields.invoiceDate')}</TableHead>
                <TableHead>{t('fields.dueDate')}</TableHead>
                <TableHead className="text-end">{t('fields.amount')}</TableHead>
                <TableHead>{t('fields.status')}</TableHead>
                {canManage ? <TableHead className="w-16">{common('actions')}</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {(invoices.data?.items ?? []).map((invoice) => (
                <TableRow key={invoice.id}>
                  <TableCell className="font-mono text-xs" dir="ltr">
                    {invoice.reference}
                  </TableCell>
                  <TableCell className="font-medium">{invoice.title}</TableCell>
                  <TableCell dir="ltr">{formatDate(invoice.invoiceDate, locale)}</TableCell>
                  <TableCell dir="ltr">{formatDate(invoice.dueDate, locale)}</TableCell>
                  <TableCell className="text-end tabular-nums" dir="ltr">
                    {formatCurrency(invoice.amount, invoice.currency, locale)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusTone(invoice.status)}>
                      {t(`invoiceStatuses.${invoice.status}`)}
                    </Badge>
                  </TableCell>
                  {canManage ? (
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={common('edit')}
                        onClick={() => {
                          setEditing(invoice);
                          setDialogOpen(true);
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
        <MobileRecordList label={t('tabs.invoices')}>
          {(invoices.data?.items ?? []).map((invoice) => (
            <MobileRecordCard
              key={invoice.id}
              reference={<span dir="ltr">{invoice.reference}</span>}
              status={
                <Badge variant={statusTone(invoice.status)}>
                  {t(`invoiceStatuses.${invoice.status}`)}
                </Badge>
              }
              actions={
                canManage ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={common('edit')}
                    onClick={() => {
                      setEditing(invoice);
                      setDialogOpen(true);
                    }}
                  >
                    <Pencil className="size-4" aria-hidden />
                  </Button>
                ) : undefined
              }
              title={invoice.title}
              meta={[
                {
                  label: t('fields.amount'),
                  value: (
                    <span dir="ltr">
                      {formatCurrency(invoice.amount, invoice.currency, locale)}
                    </span>
                  ),
                },
                {
                  label: t('fields.dueDate'),
                  value: <span dir="ltr">{formatDate(invoice.dueDate, locale)}</span>,
                },
              ]}
            />
          ))}
        </MobileRecordList>
        <Pagination page={page} total={invoices.data?.total ?? 0} onPage={setPage} />
      </QueryState>
      <InvoiceDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tenantId={tenantId}
        projectId={projectId}
        invoice={editing ?? undefined}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Payments                                                            */
/* ------------------------------------------------------------------ */

function PaymentDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
}) {
  const t = useTranslations('finance');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createPayment = useCreatePayment(tenantId, projectId);
  const invoices = useInvoiceDirectory(tenantId, projectId);
  const [invoiceId, setInvoiceId] = useState('');
  const [reference, setReference] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState('0');
  const [currency, setCurrency] = useState('MAD');
  const [method, setMethod] = useState('bank_transfer');
  const [status, setStatus] = useState('completed');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setInvoiceId('');
      setReference('');
      setPaymentDate(new Date().toISOString().slice(0, 10));
      setAmount('0');
      setCurrency('MAD');
      setMethod('bank_transfer');
      setStatus('completed');
      setNotes('');
      setFormError(null);
    }
  }, [open]);

  const submit = async () => {
    if (!invoiceId || !reference.trim()) {
      setFormError(t('payments.requiredError'));
      return;
    }
    try {
      await createPayment.mutateAsync({
        invoiceId,
        reference: reference.trim(),
        paymentDate: new Date(paymentDate),
        amount,
        currency,
        method: method as (typeof PAYMENT_METHODS)[number],
        status: status as (typeof PAYMENT_STATUSES)[number],
        notes: nullIfEmpty(notes),
      });
      toast.success(t('created'));
      onOpenChange(false);
    } catch (error) {
      setFormError(errorMessage(error));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto" closeLabel={common('close')}>
        <DialogHeader>
          <DialogTitle>{t('payments.createTitle')}</DialogTitle>
          <DialogDescription>{t('payments.formDescription')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field>
            <Label>{t('fields.invoice')}</Label>
            <Select value={invoiceId} onValueChange={setInvoiceId}>
              <SelectTrigger aria-label={t('fields.invoice')}>
                <SelectValue placeholder={t('fields.selectInvoice')} />
              </SelectTrigger>
              <SelectContent>
                {(invoices.data?.items ?? []).map((invoice) => (
                  <SelectItem key={invoice.id} value={invoice.id}>
                    {invoice.reference} — {invoice.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="payment-reference">{t('fields.reference')}</Label>
              <Input
                id="payment-reference"
                dir="ltr"
                value={reference}
                onChange={(event) => setReference(event.target.value)}
              />
            </Field>
            <Field>
              <Label htmlFor="payment-date">{t('fields.paymentDate')}</Label>
              <Input
                id="payment-date"
                type="date"
                dir="ltr"
                value={paymentDate}
                onChange={(event) => setPaymentDate(event.target.value)}
              />
            </Field>
            <Field>
              <Label htmlFor="payment-amount">{t('fields.amount')}</Label>
              <Input
                id="payment-amount"
                dir="ltr"
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </Field>
            <Field>
              <Label htmlFor="payment-currency">{t('fields.currency')}</Label>
              <Input
                id="payment-currency"
                dir="ltr"
                maxLength={3}
                value={currency}
                onChange={(event) => setCurrency(event.target.value)}
              />
            </Field>
            <Field>
              <Label>{t('fields.method')}</Label>
              <Select value={method} onValueChange={setMethod}>
                <SelectTrigger aria-label={t('fields.method')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map((value) => (
                    <SelectItem key={value} value={value}>
                      {t(`paymentMethods.${value}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <Label>{t('fields.status')}</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger aria-label={t('fields.status')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_STATUSES.map((value) => (
                    <SelectItem key={value} value={value}>
                      {t(`paymentStatuses.${value}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field>
            <Label htmlFor="payment-notes">{t('fields.notes')}</Label>
            <Textarea
              id="payment-notes"
              rows={2}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </Field>
          {formError ? (
            <p className="text-sm text-destructive" role="alert">
              {formError}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {common('cancel')}
            </Button>
            <Button type="button" onClick={() => void submit()} disabled={createPayment.isPending}>
              {common('create')}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function PaymentsTab({ tenantId, projectId, canManage }: FinanceTabProps) {
  const t = useTranslations('finance');
  const locale = useLocale();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const payments = usePayments(tenantId, projectId, { status: status || undefined, page });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t('payments.title')}</h2>
        {canManage ? (
          <Button size="sm" onClick={() => setDialogOpen(true)}>
            <Plus className="size-4" aria-hidden />
            {t('payments.new')}
          </Button>
        ) : null}
      </div>
      <StatusFilter
        value={status}
        onChange={(value) => {
          setStatus(value);
          setPage(1);
        }}
        statuses={PAYMENT_STATUSES}
        allLabel={t('allStatuses')}
        ariaLabel={t('filterStatus')}
        labels={(value) => t(`paymentStatuses.${value}`)}
      />
      <QueryState
        isLoading={payments.isLoading}
        isError={payments.isError}
        error={payments.error}
        isEmpty={(payments.data?.items.length ?? 0) === 0}
        emptyTitle={t('payments.emptyTitle')}
        emptyBody={t('payments.emptyBody')}
        onRetry={() => void payments.refetch()}
        emptyAction={
          canManage ? (
            <Button onClick={() => setDialogOpen(true)}>
              <Plus className="size-4" aria-hidden />
              {t('payments.new')}
            </Button>
          ) : undefined
        }
      >
        <div className="overflow-x-auto">
          <Table label={t('tabs.payments')}>
            <TableHeader>
              <TableRow>
                <TableHead>{t('fields.reference')}</TableHead>
                <TableHead>{t('fields.paymentDate')}</TableHead>
                <TableHead className="text-end">{t('fields.amount')}</TableHead>
                <TableHead>{t('fields.method')}</TableHead>
                <TableHead>{t('fields.status')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(payments.data?.items ?? []).map((payment) => (
                <TableRow key={payment.id}>
                  <TableCell className="font-mono text-xs" dir="ltr">
                    {payment.reference}
                  </TableCell>
                  <TableCell dir="ltr">{formatDate(payment.paymentDate, locale)}</TableCell>
                  <TableCell className="text-end tabular-nums" dir="ltr">
                    {formatCurrency(payment.amount, payment.currency, locale)}
                  </TableCell>
                  <TableCell>{t(`paymentMethods.${payment.method}`)}</TableCell>
                  <TableCell>
                    <Badge variant={statusTone(payment.status)}>
                      {t(`paymentStatuses.${payment.status}`)}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <Pagination page={page} total={payments.data?.total ?? 0} onPage={setPage} />
      </QueryState>
      <PaymentDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tenantId={tenantId}
        projectId={projectId}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Retentions                                                          */
/* ------------------------------------------------------------------ */

function ReleaseRetentionDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  retention,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly retention: RetentionRecord | null;
}) {
  const t = useTranslations('finance');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const release = useReleaseRetention(tenantId, projectId);
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setNote('');
      setFormError(null);
    }
  }, [open]);

  const submit = async () => {
    if (!retention) return;
    try {
      await release.mutateAsync({ retentionId: retention.id, note: nullIfEmpty(note) });
      toast.success(t('retentions.released'));
      onOpenChange(false);
    } catch (error) {
      setFormError(errorMessage(error));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg" closeLabel={common('close')}>
        <DialogHeader>
          <DialogTitle>{t('retentions.releaseTitle')}</DialogTitle>
          <DialogDescription>{t('retentions.releaseDescription')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field>
            <Label htmlFor="retention-note">{t('fields.notes')}</Label>
            <Textarea
              id="retention-note"
              rows={3}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </Field>
          {formError ? (
            <p className="text-sm text-destructive" role="alert">
              {formError}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {common('cancel')}
            </Button>
            <Button type="button" onClick={() => void submit()} disabled={release.isPending}>
              {t('retentions.release')}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function RetentionsTab({ tenantId, projectId, canManage }: FinanceTabProps) {
  const t = useTranslations('finance');
  const locale = useLocale();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<RetentionRecord | null>(null);
  const retentions = useRetentions(tenantId, projectId, { status: status || undefined, page });

  return (
    <div className="space-y-4">
      <h2 className="text-base font-semibold">{t('retentions.title')}</h2>
      <StatusFilter
        value={status}
        onChange={(value) => {
          setStatus(value);
          setPage(1);
        }}
        statuses={RETENTION_STATUSES}
        allLabel={t('allStatuses')}
        ariaLabel={t('filterStatus')}
        labels={(value) => t(`retentionStatuses.${value}`)}
      />
      <QueryState
        isLoading={retentions.isLoading}
        isError={retentions.isError}
        error={retentions.error}
        isEmpty={(retentions.data?.items.length ?? 0) === 0}
        emptyTitle={t('retentions.emptyTitle')}
        emptyBody={t('retentions.emptyBody')}
        onRetry={() => void retentions.refetch()}
      >
        <div className="overflow-x-auto">
          <Table label={t('tabs.retentions')}>
            <TableHeader>
              <TableRow>
                <TableHead>{t('fields.statement')}</TableHead>
                <TableHead className="text-end">{t('fields.amount')}</TableHead>
                <TableHead>{t('fields.status')}</TableHead>
                <TableHead>{t('fields.releasedAt')}</TableHead>
                {canManage ? <TableHead className="w-24">{t('fields.actions')}</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {(retentions.data?.items ?? []).map((retention) => (
                <TableRow key={retention.id}>
                  <TableCell className="font-mono text-xs" dir="ltr">
                    {retention.statementId.slice(0, 8)}
                  </TableCell>
                  <TableCell className="text-end tabular-nums" dir="ltr">
                    {formatCurrency(retention.amount, retention.currency, locale)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusTone(retention.status)}>
                      {t(`retentionStatuses.${retention.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell dir="ltr">{formatDate(retention.releasedAt, locale)}</TableCell>
                  {canManage ? (
                    <TableCell>
                      {retention.status === 'held' ? (
                        <Button variant="outline" size="sm" onClick={() => setSelected(retention)}>
                          <Lock className="size-4" aria-hidden />
                          {t('retentions.release')}
                        </Button>
                      ) : null}
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <Pagination page={page} total={retentions.data?.total ?? 0} onPage={setPage} />
      </QueryState>
      <ReleaseRetentionDialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        tenantId={tenantId}
        projectId={projectId}
        retention={selected}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Penalties                                                           */
/* ------------------------------------------------------------------ */

type PenaltyFormInput = z.input<typeof createPenaltySchema>;
type PenaltyFormOutput = z.output<typeof createPenaltySchema>;

function penaltyDefaults(penalty: PenaltyRecord | undefined): PenaltyFormInput {
  return {
    contractId: penalty?.contractId ?? null,
    stakeholderId: penalty?.stakeholderId ?? '',
    reference: penalty?.reference ?? '',
    reason: penalty?.reason ?? '',
    amount: penalty?.amount ?? '0',
    currency: penalty?.currency ?? 'MAD',
    appliedDate: dateInputValue(penalty?.appliedDate) || new Date().toISOString().slice(0, 10),
    status: penalty?.status ?? 'draft',
    notes: penalty?.notes ?? '',
  };
}

function PenaltyDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  penalty,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly penalty?: PenaltyRecord;
}) {
  const t = useTranslations('finance');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createPenalty = useCreatePenalty(tenantId, projectId);
  const updatePenalty = useUpdatePenalty(tenantId, projectId);
  const stakeholders = useStakeholderDirectory(tenantId);
  const contracts = useContractDirectory(tenantId, projectId);
  const isEdit = Boolean(penalty);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<PenaltyFormInput, unknown, PenaltyFormOutput>({
    resolver: zodResolver(createPenaltySchema),
    defaultValues: penaltyDefaults(penalty),
  });

  useEffect(() => {
    if (open) reset(penaltyDefaults(penalty));
  }, [open, penalty, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const payload = {
      contractId: values.contractId ?? null,
      stakeholderId: values.stakeholderId,
      reference: values.reference,
      reason: values.reason,
      amount: values.amount,
      currency: values.currency,
      appliedDate: values.appliedDate,
      status: values.status,
      notes: nullIfEmpty(values.notes),
    };
    try {
      if (penalty) {
        await updatePenalty.mutateAsync({ penaltyId: penalty.id, input: payload });
        toast.success(t('updated'));
      } else {
        await createPenalty.mutateAsync(payload);
        toast.success(t('created'));
      }
      onOpenChange(false);
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] max-w-2xl overflow-y-auto"
        closeLabel={common('close')}
      >
        <DialogHeader>
          <DialogTitle>
            {isEdit ? t('penalties.editTitle') : t('penalties.createTitle')}
          </DialogTitle>
          <DialogDescription>{t('penalties.formDescription')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label>{t('fields.stakeholder')}</Label>
              <Controller
                control={control}
                name="stakeholderId"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.stakeholder')}>
                      <SelectValue placeholder={t('fields.selectStakeholder')} />
                    </SelectTrigger>
                    <SelectContent>
                      {(stakeholders.data?.items ?? []).map((stakeholder) => (
                        <SelectItem key={stakeholder.id} value={stakeholder.id}>
                          {stakeholder.code} — {stakeholder.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <FieldError>{errors.stakeholderId ? t('fields.required') : null}</FieldError>
            </Field>
            <Field>
              <Label>{t('fields.contract')}</Label>
              <Controller
                control={control}
                name="contractId"
                render={({ field }) => (
                  <Select
                    value={field.value ?? 'none'}
                    onValueChange={(next) => field.onChange(next === 'none' ? null : next)}
                  >
                    <SelectTrigger aria-label={t('fields.contract')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t('fields.none')}</SelectItem>
                      {(contracts.data?.items ?? []).map((contract) => (
                        <SelectItem key={contract.id} value={contract.id}>
                          {contract.reference} — {contract.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label htmlFor="penalty-reference">{t('fields.reference')}</Label>
              <Input id="penalty-reference" dir="ltr" {...register('reference')} />
              <FieldError>{errors.reference ? t('fields.codeHint') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="penalty-reason">{t('fields.reason')}</Label>
              <Input id="penalty-reason" {...register('reason')} />
            </Field>
            <Field>
              <Label htmlFor="penalty-amount">{t('fields.amount')}</Label>
              <Input id="penalty-amount" dir="ltr" inputMode="decimal" {...register('amount')} />
              <FieldError>{errors.amount ? t('fields.positive') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="penalty-currency">{t('fields.currency')}</Label>
              <Input id="penalty-currency" dir="ltr" maxLength={3} {...register('currency')} />
            </Field>
            <Field>
              <Label htmlFor="penalty-date">{t('fields.appliedDate')}</Label>
              <Input id="penalty-date" type="date" dir="ltr" {...register('appliedDate')} />
            </Field>
            <Field>
              <Label>{t('fields.status')}</Label>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value ?? 'draft'} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.status')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PENALTY_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>
                          {t(`penaltyStatuses.${status}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>
          <Field>
            <Label htmlFor="penalty-notes">{t('fields.notes')}</Label>
            <Textarea id="penalty-notes" rows={2} {...register('notes')} />
          </Field>
          {errors.root?.message ? (
            <p className="text-sm text-destructive" role="alert">
              {errors.root.message}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {common('cancel')}
            </Button>
            <Button type="submit" disabled={createPenalty.isPending || updatePenalty.isPending}>
              {common('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PenaltiesTab({ tenantId, projectId, canManage }: FinanceTabProps) {
  const t = useTranslations('finance');
  const common = useTranslations('common');
  const locale = useLocale();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<PenaltyRecord | null>(null);
  const debouncedSearch = useDebouncedValue(search, 300);
  const penalties = usePenalties(tenantId, projectId, {
    search: debouncedSearch || undefined,
    status: status || undefined,
    page,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t('penalties.title')}</h2>
        {canManage ? (
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="size-4" aria-hidden />
            {t('penalties.new')}
          </Button>
        ) : null}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <SearchField
          value={search}
          onChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
          placeholder={t('searchPlaceholder')}
        />
        <StatusFilter
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          statuses={PENALTY_STATUSES}
          allLabel={t('allStatuses')}
          ariaLabel={t('filterStatus')}
          labels={(value) => t(`penaltyStatuses.${value}`)}
        />
      </div>
      <QueryState
        isLoading={penalties.isLoading}
        isError={penalties.isError}
        error={penalties.error}
        isEmpty={(penalties.data?.items.length ?? 0) === 0}
        emptyTitle={t('penalties.emptyTitle')}
        emptyBody={t('penalties.emptyBody')}
        onRetry={() => void penalties.refetch()}
        emptyAction={
          canManage ? (
            <Button
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <Plus className="size-4" aria-hidden />
              {t('penalties.new')}
            </Button>
          ) : undefined
        }
      >
        <div className="overflow-x-auto">
          <Table label={t('tabs.penalties')}>
            <TableHeader>
              <TableRow>
                <TableHead>{t('fields.reference')}</TableHead>
                <TableHead>{t('fields.reason')}</TableHead>
                <TableHead>{t('fields.appliedDate')}</TableHead>
                <TableHead className="text-end">{t('fields.amount')}</TableHead>
                <TableHead>{t('fields.status')}</TableHead>
                {canManage ? <TableHead className="w-16">{common('actions')}</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {(penalties.data?.items ?? []).map((penalty) => (
                <TableRow key={penalty.id}>
                  <TableCell className="font-mono text-xs" dir="ltr">
                    {penalty.reference}
                  </TableCell>
                  <TableCell className="font-medium">{penalty.reason}</TableCell>
                  <TableCell dir="ltr">{formatDate(penalty.appliedDate, locale)}</TableCell>
                  <TableCell className="text-end tabular-nums" dir="ltr">
                    {formatCurrency(penalty.amount, penalty.currency, locale)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusTone(penalty.status)}>
                      {t(`penaltyStatuses.${penalty.status}`)}
                    </Badge>
                  </TableCell>
                  {canManage ? (
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={common('edit')}
                        onClick={() => {
                          setEditing(penalty);
                          setDialogOpen(true);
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
        <Pagination page={page} total={penalties.data?.total ?? 0} onPage={setPage} />
      </QueryState>
      <PenaltyDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tenantId={tenantId}
        projectId={projectId}
        penalty={editing ?? undefined}
      />
    </div>
  );
}
