'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { createQuantitySchema } from '@p01/schemas';
import { CERTIFICATION_FILTER_STATUSES, MATERIAL_UNITS, STATEMENT_STATUSES } from '@p01/shared';
import { ChevronLeft, ChevronRight, FileSpreadsheet, Pencil, Plus, Search } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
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
import { formatCurrency, formatDate, formatNumber } from '@/lib/format';
import {
  useCertificationDirectory,
  useCertifications,
  useQuantities,
  useQuantityDirectory,
  useStatements,
} from '@/lib/queries';
import {
  useCreateCertification,
  useCreateQuantity,
  useCreateStatement,
  useTransitionCertification,
  useTransitionStatement,
  useUpdateQuantity,
} from '@/lib/mutations';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type {
  CertificationRecord,
  ProjectStructure,
  QuantityRecord,
  StatementRecord,
} from '@/lib/types';
import { statusTone } from '@/components/p2/status';
import { nullIfEmpty } from '@/components/p2/form-fields';

const PAGE_SIZE = 20;

export interface FinanceTabProps {
  readonly tenantId: string;
  readonly projectId: string;
  readonly currency: string;
  readonly structure: ProjectStructure | undefined;
  readonly canManage: boolean;
}

export function Pagination({
  page,
  total,
  onPage,
}: {
  readonly page: number;
  readonly total: number;
  readonly onPage: (page: number) => void;
}) {
  const common = useTranslations('common');
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return (
    <div className="flex items-center justify-between gap-2">
      <p className="text-xs text-muted-foreground">{common('totalItems', { count: total })}</p>
      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="icon"
          disabled={page <= 1}
          onClick={() => onPage(Math.max(1, page - 1))}
          aria-label={common('previous')}
        >
          <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden />
        </Button>
        <span className="px-2 text-xs tabular-nums" dir="ltr">
          {page} / {totalPages}
        </span>
        <Button
          variant="outline"
          size="icon"
          disabled={page >= totalPages}
          onClick={() => onPage(Math.min(totalPages, page + 1))}
          aria-label={common('next')}
        >
          <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
        </Button>
      </div>
    </div>
  );
}

export function QueryState({
  isLoading,
  isError,
  error,
  isEmpty,
  emptyTitle,
  emptyBody,
  emptyAction,
  onRetry,
  children,
}: {
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly error: unknown;
  readonly isEmpty: boolean;
  readonly emptyTitle: string;
  readonly emptyBody: string;
  readonly emptyAction?: React.ReactNode;
  readonly onRetry: () => void;
  readonly children: React.ReactNode;
}) {
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  if (isLoading) {
    return <Skeleton className="h-64 w-full" />;
  }
  if (isError) {
    return (
      <ErrorState
        title={common('errorTitle')}
        description={errorMessage(error)}
        retryLabel={common('retry')}
        onRetry={onRetry}
      />
    );
  }
  if (isEmpty) {
    return (
      <EmptyState
        icon={<FileSpreadsheet className="size-5" aria-hidden />}
        title={emptyTitle}
        description={emptyBody}
        action={emptyAction}
      />
    );
  }
  return <>{children}</>;
}

export function SearchField({
  value,
  onChange,
  placeholder,
}: {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly placeholder: string;
}) {
  return (
    <div className="relative flex-1">
      <Search
        className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground"
        aria-hidden
      />
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="ps-9"
        aria-label={placeholder}
      />
    </div>
  );
}

export function StatusFilter({
  value,
  onChange,
  statuses,
  allLabel,
  ariaLabel,
  labels,
}: {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly statuses: readonly string[];
  readonly allLabel: string;
  readonly ariaLabel: string;
  readonly labels: (status: string) => string;
}) {
  return (
    <Select value={value || 'all'} onValueChange={(next) => onChange(next === 'all' ? '' : next)}>
      <SelectTrigger className="sm:w-48" aria-label={ariaLabel}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{allLabel}</SelectItem>
        {statuses.map((status) => (
          <SelectItem key={status} value={status}>
            {labels(status)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function TransitionMenu({
  options,
  onSelect,
  pending,
}: {
  readonly options: ReadonlyArray<{ readonly status: string; readonly label: string }>;
  readonly onSelect: (status: string) => void;
  readonly pending: boolean;
}) {
  const common = useTranslations('common');
  if (options.length === 0) {
    return null;
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" disabled={pending}>
          {common('actions')}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {options.map((option) => (
          <DropdownMenuItem key={option.status} onSelect={() => onSelect(option.status)}>
            {option.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* ------------------------------------------------------------------ */
/* Quantities                                                          */
/* ------------------------------------------------------------------ */

type QuantityFormInput = z.input<typeof createQuantitySchema>;
type QuantityFormOutput = z.output<typeof createQuantitySchema>;

function quantityDefaults(quantity: QuantityRecord | undefined): QuantityFormInput {
  return {
    lotId: quantity?.lotId ?? null,
    code: quantity?.code ?? '',
    description: quantity?.description ?? '',
    unit: quantity?.unit ?? 'm3',
    contractQuantity: quantity?.contractQuantity ?? '0',
    unitPrice: quantity?.unitPrice ?? '0',
    currency: quantity?.currency ?? 'MAD',
    executedQuantity: quantity?.executedQuantity ?? '0',
    sortOrder: quantity?.sortOrder ?? 0,
  };
}

function QuantityDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  quantity,
  structure,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly quantity?: QuantityRecord;
  readonly structure: ProjectStructure | undefined;
}) {
  const t = useTranslations('finance');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createQuantity = useCreateQuantity(tenantId, projectId);
  const updateQuantity = useUpdateQuantity(tenantId, projectId);
  const isEdit = Boolean(quantity);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<QuantityFormInput, unknown, QuantityFormOutput>({
    resolver: zodResolver(createQuantitySchema),
    defaultValues: quantityDefaults(quantity),
  });

  useEffect(() => {
    if (open) reset(quantityDefaults(quantity));
  }, [open, quantity, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const payload = {
      lotId: values.lotId ?? null,
      code: values.code,
      description: values.description,
      unit: values.unit,
      contractQuantity: values.contractQuantity,
      unitPrice: values.unitPrice,
      currency: values.currency,
      executedQuantity: values.executedQuantity,
      sortOrder: values.sortOrder,
    };
    try {
      if (quantity) {
        await updateQuantity.mutateAsync({ quantityId: quantity.id, input: payload });
        toast.success(t('updated'));
      } else {
        await createQuantity.mutateAsync(payload);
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
            {isEdit ? t('quantities.editTitle') : t('quantities.createTitle')}
          </DialogTitle>
          <DialogDescription>{t('quantities.formDescription')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="quantity-code">{t('fields.code')}</Label>
              <Input id="quantity-code" dir="ltr" {...register('code')} />
              <FieldError>{errors.code ? t('fields.codeHint') : null}</FieldError>
            </Field>
            <Field>
              <Label>{t('fields.lot')}</Label>
              <Controller
                control={control}
                name="lotId"
                render={({ field }) => (
                  <Select
                    value={field.value ?? 'none'}
                    onValueChange={(next) => field.onChange(next === 'none' ? null : next)}
                  >
                    <SelectTrigger aria-label={t('fields.lot')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t('fields.none')}</SelectItem>
                      {(structure?.lots ?? []).map((lot) => (
                        <SelectItem key={lot.id} value={lot.id}>
                          {lot.code} — {lot.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>
          <Field>
            <Label htmlFor="quantity-description">{t('fields.description')}</Label>
            <Input id="quantity-description" {...register('description')} />
            <FieldError>{errors.description ? t('fields.required') : null}</FieldError>
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field>
              <Label>{t('fields.unit')}</Label>
              <Controller
                control={control}
                name="unit"
                render={({ field }) => (
                  <Select value={field.value ?? 'unit'} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.unit')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MATERIAL_UNITS.map((unit) => (
                        <SelectItem key={unit} value={unit}>
                          {t(`units.${unit}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label htmlFor="quantity-contract">{t('fields.contractQuantity')}</Label>
              <Input
                id="quantity-contract"
                dir="ltr"
                inputMode="decimal"
                {...register('contractQuantity')}
              />
              <FieldError>{errors.contractQuantity ? t('fields.positive') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="quantity-executed">{t('fields.executedQuantity')}</Label>
              <Input
                id="quantity-executed"
                dir="ltr"
                inputMode="decimal"
                {...register('executedQuantity')}
              />
            </Field>
            <Field>
              <Label htmlFor="quantity-price">{t('fields.unitPrice')}</Label>
              <Input id="quantity-price" dir="ltr" inputMode="decimal" {...register('unitPrice')} />
            </Field>
            <Field>
              <Label htmlFor="quantity-currency">{t('fields.currency')}</Label>
              <Input id="quantity-currency" dir="ltr" maxLength={3} {...register('currency')} />
            </Field>
            <Field>
              <Label htmlFor="quantity-order">{t('fields.sortOrder')}</Label>
              <Input
                id="quantity-order"
                type="number"
                min={0}
                dir="ltr"
                {...register('sortOrder', { valueAsNumber: true })}
              />
            </Field>
          </div>
          {errors.root?.message ? (
            <p className="text-sm text-destructive" role="alert">
              {errors.root.message}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {common('cancel')}
            </Button>
            <Button type="submit" disabled={createQuantity.isPending || updateQuantity.isPending}>
              {common('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function QuantitiesTab({
  tenantId,
  projectId,
  currency,
  structure,
  canManage,
}: FinanceTabProps) {
  const t = useTranslations('finance');
  const common = useTranslations('common');
  const locale = useLocale();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<QuantityRecord | null>(null);
  const debouncedSearch = useDebouncedValue(search, 300);
  const quantities = useQuantities(tenantId, projectId, {
    search: debouncedSearch || undefined,
    page,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t('quantities.title')}</h2>
        {canManage ? (
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="size-4" aria-hidden />
            {t('quantities.new')}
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
      </div>
      <QueryState
        isLoading={quantities.isLoading}
        isError={quantities.isError}
        error={quantities.error}
        isEmpty={(quantities.data?.items.length ?? 0) === 0}
        emptyTitle={t('quantities.emptyTitle')}
        emptyBody={t('quantities.emptyBody')}
        onRetry={() => void quantities.refetch()}
        emptyAction={
          canManage ? (
            <Button
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <Plus className="size-4" aria-hidden />
              {t('quantities.new')}
            </Button>
          ) : undefined
        }
      >
        <div className="overflow-x-auto">
          <Table label={t('tabs.quantities')}>
            <TableHeader>
              <TableRow>
                <TableHead>{t('fields.code')}</TableHead>
                <TableHead>{t('fields.description')}</TableHead>
                <TableHead>{t('fields.unit')}</TableHead>
                <TableHead className="text-end">{t('fields.contractQuantity')}</TableHead>
                <TableHead className="text-end">{t('fields.executedQuantity')}</TableHead>
                <TableHead className="text-end">{t('fields.unitPrice')}</TableHead>
                {canManage ? <TableHead className="w-16">{common('actions')}</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {(quantities.data?.items ?? []).map((quantity) => (
                <TableRow key={quantity.id}>
                  <TableCell className="font-mono text-xs" dir="ltr">
                    {quantity.code}
                  </TableCell>
                  <TableCell className="font-medium">{quantity.description}</TableCell>
                  <TableCell>{t(`units.${quantity.unit}`)}</TableCell>
                  <TableCell className="text-end tabular-nums" dir="ltr">
                    {formatNumber(quantity.contractQuantity, locale)}
                  </TableCell>
                  <TableCell className="text-end tabular-nums" dir="ltr">
                    {formatNumber(quantity.executedQuantity, locale)}
                  </TableCell>
                  <TableCell className="text-end tabular-nums" dir="ltr">
                    {formatCurrency(quantity.unitPrice, quantity.currency || currency, locale)}
                  </TableCell>
                  {canManage ? (
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={common('edit')}
                        onClick={() => {
                          setEditing(quantity);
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
        <Pagination page={page} total={quantities.data?.total ?? 0} onPage={setPage} />
      </QueryState>
      <QuantityDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tenantId={tenantId}
        projectId={projectId}
        quantity={editing ?? undefined}
        structure={structure}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Certifications                                                      */
/* ------------------------------------------------------------------ */

interface CertificationLineDraft {
  readonly key: string;
  readonly quantityId: string;
  readonly quantity: string;
}

function CertificationDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  structure,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly structure: ProjectStructure | undefined;
}) {
  const t = useTranslations('finance');
  const common = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const createCertification = useCreateCertification(tenantId, projectId);
  const quantityDirectory = useQuantityDirectory(tenantId, projectId);
  const [lines, setLines] = useState<CertificationLineDraft[]>([]);
  const [lineQuantityId, setLineQuantityId] = useState('');
  const [lineQuantity, setLineQuantity] = useState('');
  const [reference, setReference] = useState('');
  const [title, setTitle] = useState('');
  const [lotId, setLotId] = useState('none');
  const [periodStart, setPeriodStart] = useState(new Date().toISOString().slice(0, 10));
  const [periodEnd, setPeriodEnd] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setLines([]);
      setLineQuantityId('');
      setLineQuantity('');
      setReference('');
      setTitle('');
      setLotId('none');
      setPeriodStart(new Date().toISOString().slice(0, 10));
      setPeriodEnd(new Date().toISOString().slice(0, 10));
      setNotes('');
      setFormError(null);
    }
  }, [open]);

  const quantityById = useMemo(
    () => new Map((quantityDirectory.data?.items ?? []).map((item) => [item.id, item])),
    [quantityDirectory.data],
  );
  const total = lines.reduce((sum, line) => {
    const unitPrice = Number(quantityById.get(line.quantityId)?.unitPrice ?? 0);
    return sum + (Number(line.quantity) || 0) * unitPrice;
  }, 0);

  const addLine = () => {
    const quantity = quantityById.get(lineQuantityId);
    if (!quantity || !lineQuantity || Number(lineQuantity) <= 0) {
      setFormError(t('certifications.lineError'));
      return;
    }
    setLines((current) => [
      ...current,
      {
        key: `${lineQuantityId}-${current.length}`,
        quantityId: lineQuantityId,
        quantity: lineQuantity,
      },
    ]);
    setLineQuantityId('');
    setLineQuantity('');
    setFormError(null);
  };

  const submit = async () => {
    if (!reference.trim() || !title.trim() || lines.length === 0) {
      setFormError(t('certifications.requiredError'));
      return;
    }
    try {
      await createCertification.mutateAsync({
        reference: reference.trim(),
        title: title.trim(),
        lotId: lotId === 'none' ? null : lotId,
        periodStart: new Date(periodStart),
        periodEnd: new Date(periodEnd),
        notes: nullIfEmpty(notes),
        lines: lines.map((line) => ({ quantityId: line.quantityId, quantity: line.quantity })),
      });
      toast.success(t('created'));
      onOpenChange(false);
    } catch (error) {
      setFormError(errorMessage(error));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] max-w-3xl overflow-y-auto"
        closeLabel={common('close')}
      >
        <DialogHeader>
          <DialogTitle>{t('certifications.createTitle')}</DialogTitle>
          <DialogDescription>{t('certifications.formDescription')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="cert-reference">{t('fields.reference')}</Label>
              <Input
                id="cert-reference"
                dir="ltr"
                value={reference}
                onChange={(event) => setReference(event.target.value)}
              />
            </Field>
            <Field>
              <Label htmlFor="cert-title">{t('fields.title')}</Label>
              <Input
                id="cert-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </Field>
            <Field>
              <Label>{t('fields.lot')}</Label>
              <Select value={lotId} onValueChange={setLotId}>
                <SelectTrigger aria-label={t('fields.lot')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t('fields.none')}</SelectItem>
                  {(structure?.lots ?? []).map((lot) => (
                    <SelectItem key={lot.id} value={lot.id}>
                      {lot.code} — {lot.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field>
                <Label htmlFor="cert-start">{t('fields.periodStart')}</Label>
                <Input
                  id="cert-start"
                  type="date"
                  dir="ltr"
                  value={periodStart}
                  onChange={(event) => setPeriodStart(event.target.value)}
                />
              </Field>
              <Field>
                <Label htmlFor="cert-end">{t('fields.periodEnd')}</Label>
                <Input
                  id="cert-end"
                  type="date"
                  dir="ltr"
                  value={periodEnd}
                  onChange={(event) => setPeriodEnd(event.target.value)}
                />
              </Field>
            </div>
          </div>

          <div className="space-y-2 rounded-md border border-border p-3">
            <p className="text-sm font-medium">{t('certifications.linesTitle')}</p>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Label>{t('fields.quantity')}</Label>
                <Select value={lineQuantityId} onValueChange={setLineQuantityId}>
                  <SelectTrigger aria-label={t('fields.quantity')}>
                    <SelectValue placeholder={t('fields.selectQuantity')} />
                  </SelectTrigger>
                  <SelectContent>
                    {(quantityDirectory.data?.items ?? []).map((quantity) => (
                      <SelectItem key={quantity.id} value={quantity.id}>
                        {quantity.code} — {quantity.description}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="w-full sm:w-40">
                <Label htmlFor="cert-line-quantity">{t('fields.quantityValue')}</Label>
                <Input
                  id="cert-line-quantity"
                  dir="ltr"
                  inputMode="decimal"
                  value={lineQuantity}
                  onChange={(event) => setLineQuantity(event.target.value)}
                />
              </div>
              <Button type="button" variant="outline" onClick={addLine}>
                <Plus className="size-4" aria-hidden />
                {t('certifications.addLine')}
              </Button>
            </div>
            {lines.length === 0 ? (
              <p className="text-xs text-muted-foreground">{t('certifications.noLines')}</p>
            ) : (
              <ul className="divide-y divide-border">
                {lines.map((line) => {
                  const quantity = quantityById.get(line.quantityId);
                  return (
                    <li
                      key={line.key}
                      className="flex items-center justify-between gap-2 py-2 text-sm"
                    >
                      <span className="min-w-0 truncate">
                        <span className="font-mono text-xs" dir="ltr">
                          {quantity?.code}
                        </span>{' '}
                        {quantity?.description}
                      </span>
                      <span className="flex items-center gap-3">
                        <span className="tabular-nums" dir="ltr">
                          {formatNumber(line.quantity, locale)}{' '}
                          {quantity ? t(`units.${quantity.unit}`) : ''}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setLines((current) => current.filter((item) => item.key !== line.key))
                          }
                        >
                          {common('removed')}
                        </Button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="text-end text-sm font-medium tabular-nums" dir="ltr">
              {formatCurrency(
                total,
                lines[0] ? (quantityById.get(lines[0].quantityId)?.currency ?? 'MAD') : 'MAD',
                locale,
              )}
            </p>
          </div>

          <Field>
            <Label htmlFor="cert-notes">{t('fields.notes')}</Label>
            <Textarea
              id="cert-notes"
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
            <Button
              type="button"
              onClick={() => void submit()}
              disabled={createCertification.isPending}
            >
              {common('create')}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const CERTIFICATION_TRANSITIONS: Readonly<Record<string, readonly string[]>> = {
  draft: ['submitted'],
  submitted: ['verified', 'rejected'],
  verified: ['certified'],
  rejected: ['submitted'],
  certified: [],
};

export function CertificationsTab({
  tenantId,
  projectId,
  structure,
  canManage,
  initialStatus,
}: FinanceTabProps & { readonly initialStatus?: string }) {
  const t = useTranslations('finance');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const [status, setStatus] = useState(initialStatus ?? '');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const certifications = useCertifications(tenantId, projectId, {
    status: status || undefined,
    page,
  });
  const transition = useTransitionCertification(tenantId, projectId);

  const applyTransition = async (certification: CertificationRecord, next: string) => {
    try {
      await transition.mutateAsync({ certificationId: certification.id, status: next });
      toast.success(t('transitioned'));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t('certifications.title')}</h2>
        {canManage ? (
          <Button size="sm" onClick={() => setDialogOpen(true)}>
            <Plus className="size-4" aria-hidden />
            {t('certifications.new')}
          </Button>
        ) : null}
      </div>
      <StatusFilter
        value={status}
        onChange={(value) => {
          setStatus(value);
          setPage(1);
        }}
        statuses={CERTIFICATION_FILTER_STATUSES}
        allLabel={t('allStatuses')}
        ariaLabel={t('filterStatus')}
        labels={(value) => t(`certificationStatuses.${value}`)}
      />
      <QueryState
        isLoading={certifications.isLoading}
        isError={certifications.isError}
        error={certifications.error}
        isEmpty={(certifications.data?.items.length ?? 0) === 0}
        emptyTitle={t('certifications.emptyTitle')}
        emptyBody={t('certifications.emptyBody')}
        onRetry={() => void certifications.refetch()}
        emptyAction={
          canManage ? (
            <Button onClick={() => setDialogOpen(true)}>
              <Plus className="size-4" aria-hidden />
              {t('certifications.new')}
            </Button>
          ) : undefined
        }
      >
        <div className="overflow-x-auto">
          <Table label={t('tabs.certifications')}>
            <TableHeader>
              <TableRow>
                <TableHead>{t('fields.reference')}</TableHead>
                <TableHead>{t('fields.title')}</TableHead>
                <TableHead>{t('fields.period')}</TableHead>
                <TableHead className="text-end">{t('fields.amount')}</TableHead>
                <TableHead>{t('fields.status')}</TableHead>
                {canManage ? (
                  <TableHead className="w-24">{t('fields.transition')}</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {(certifications.data?.items ?? []).map((certification) => (
                <TableRow key={certification.id}>
                  <TableCell className="font-mono text-xs" dir="ltr">
                    {certification.reference}
                  </TableCell>
                  <TableCell className="font-medium">{certification.title}</TableCell>
                  <TableCell className="text-xs" dir="ltr">
                    {formatDate(certification.periodStart, locale)} →{' '}
                    {formatDate(certification.periodEnd, locale)}
                  </TableCell>
                  <TableCell className="text-end tabular-nums" dir="ltr">
                    {formatCurrency(certification.totalAmount, certification.currency, locale)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusTone(certification.status)}>
                      {t(`certificationStatuses.${certification.status}`)}
                    </Badge>
                  </TableCell>
                  {canManage ? (
                    <TableCell>
                      <TransitionMenu
                        options={(CERTIFICATION_TRANSITIONS[certification.status] ?? []).map(
                          (next) => ({
                            status: next,
                            label: t(`certificationActions.${next}`),
                          }),
                        )}
                        onSelect={(next) => void applyTransition(certification, next)}
                        pending={transition.isPending}
                      />
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <Pagination page={page} total={certifications.data?.total ?? 0} onPage={setPage} />
      </QueryState>
      <CertificationDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tenantId={tenantId}
        projectId={projectId}
        structure={structure}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Statements                                                          */
/* ------------------------------------------------------------------ */

function StatementDialog({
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
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const createStatement = useCreateStatement(tenantId, projectId);
  const certifications = useCertificationDirectory(tenantId, projectId);
  const [reference, setReference] = useState('');
  const [periodStart, setPeriodStart] = useState(new Date().toISOString().slice(0, 10));
  const [periodEnd, setPeriodEnd] = useState(new Date().toISOString().slice(0, 10));
  const [retentionRate, setRetentionRate] = useState('5');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [selected, setSelected] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReference('');
      setPeriodStart(new Date().toISOString().slice(0, 10));
      setPeriodEnd(new Date().toISOString().slice(0, 10));
      setRetentionRate('5');
      setDiscountAmount('0');
      setSelected([]);
      setNotes('');
      setFormError(null);
    }
  }, [open]);

  const eligible = (certifications.data?.items ?? []).filter(
    (certification) => certification.status === 'verified' || certification.status === 'certified',
  );
  const totalWork = eligible
    .filter((certification) => selected.includes(certification.id))
    .reduce((sum, certification) => sum + Number(certification.totalAmount), 0);
  const retention = (totalWork * (Number(retentionRate) || 0)) / 100;
  const net = totalWork - retention - (Number(discountAmount) || 0);

  const submit = async () => {
    if (!reference.trim() || selected.length === 0) {
      setFormError(t('statements.requiredError'));
      return;
    }
    try {
      await createStatement.mutateAsync({
        reference: reference.trim(),
        periodStart: new Date(periodStart),
        periodEnd: new Date(periodEnd),
        retentionRate,
        discountAmount,
        certificationIds: selected,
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
      <DialogContent
        className="max-h-[90vh] max-w-2xl overflow-y-auto"
        closeLabel={common('close')}
      >
        <DialogHeader>
          <DialogTitle>{t('statements.createTitle')}</DialogTitle>
          <DialogDescription>{t('statements.formDescription')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="statement-reference">{t('fields.reference')}</Label>
              <Input
                id="statement-reference"
                dir="ltr"
                value={reference}
                onChange={(event) => setReference(event.target.value)}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field>
                <Label htmlFor="statement-start">{t('fields.periodStart')}</Label>
                <Input
                  id="statement-start"
                  type="date"
                  dir="ltr"
                  value={periodStart}
                  onChange={(event) => setPeriodStart(event.target.value)}
                />
              </Field>
              <Field>
                <Label htmlFor="statement-end">{t('fields.periodEnd')}</Label>
                <Input
                  id="statement-end"
                  type="date"
                  dir="ltr"
                  value={periodEnd}
                  onChange={(event) => setPeriodEnd(event.target.value)}
                />
              </Field>
            </div>
            <Field>
              <Label htmlFor="statement-retention">{t('fields.retentionRate')}</Label>
              <Input
                id="statement-retention"
                dir="ltr"
                inputMode="decimal"
                value={retentionRate}
                onChange={(event) => setRetentionRate(event.target.value)}
              />
            </Field>
            <Field>
              <Label htmlFor="statement-discount">{t('fields.discountAmount')}</Label>
              <Input
                id="statement-discount"
                dir="ltr"
                inputMode="decimal"
                value={discountAmount}
                onChange={(event) => setDiscountAmount(event.target.value)}
              />
            </Field>
          </div>

          <div className="space-y-2 rounded-md border border-border p-3">
            <p className="text-sm font-medium">{t('statements.certificationsTitle')}</p>
            {eligible.length === 0 ? (
              <p className="text-xs text-muted-foreground">{t('statements.noCertifications')}</p>
            ) : (
              <ul className="max-h-48 space-y-1 overflow-y-auto">
                {eligible.map((certification) => (
                  <li key={certification.id}>
                    <label className="flex cursor-pointer items-center justify-between gap-2 rounded px-1 py-1 text-sm hover:bg-muted">
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          className="size-4 rounded border-input accent-primary"
                          checked={selected.includes(certification.id)}
                          onChange={(event) =>
                            setSelected((current) =>
                              event.target.checked
                                ? [...current, certification.id]
                                : current.filter((id) => id !== certification.id),
                            )
                          }
                        />
                        <span className="font-mono text-xs" dir="ltr">
                          {certification.reference}
                        </span>
                        <span className="truncate">{certification.title}</span>
                      </span>
                      <span className="tabular-nums" dir="ltr">
                        {formatCurrency(certification.totalAmount, certification.currency, locale)}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <dl className="grid gap-2 rounded-md bg-muted/40 p-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">{t('statements.totalWork')}</dt>
              <dd className="font-medium tabular-nums" dir="ltr">
                {formatCurrency(totalWork, 'MAD', locale)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t('statements.retention')}</dt>
              <dd className="font-medium tabular-nums" dir="ltr">
                {formatCurrency(retention, 'MAD', locale)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t('statements.net')}</dt>
              <dd className="font-medium tabular-nums" dir="ltr">
                {formatCurrency(net, 'MAD', locale)}
              </dd>
            </div>
          </dl>

          <Field>
            <Label htmlFor="statement-notes">{t('fields.notes')}</Label>
            <Textarea
              id="statement-notes"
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
            <Button
              type="button"
              onClick={() => void submit()}
              disabled={createStatement.isPending}
            >
              {common('create')}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const STATEMENT_TRANSITIONS: Readonly<Record<string, readonly string[]>> = {
  draft: ['submitted'],
  submitted: ['approved', 'rejected'],
  approved: ['paid'],
  rejected: ['submitted'],
  paid: [],
};

export function StatementsTab({ tenantId, projectId, canManage }: FinanceTabProps) {
  const t = useTranslations('finance');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const statements = useStatements(tenantId, projectId, { status: status || undefined, page });
  const transition = useTransitionStatement(tenantId, projectId);

  const applyTransition = async (statement: StatementRecord, next: string) => {
    try {
      await transition.mutateAsync({ statementId: statement.id, status: next });
      toast.success(t('transitioned'));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t('statements.title')}</h2>
        {canManage ? (
          <Button size="sm" onClick={() => setDialogOpen(true)}>
            <Plus className="size-4" aria-hidden />
            {t('statements.new')}
          </Button>
        ) : null}
      </div>
      <StatusFilter
        value={status}
        onChange={(value) => {
          setStatus(value);
          setPage(1);
        }}
        statuses={STATEMENT_STATUSES}
        allLabel={t('allStatuses')}
        ariaLabel={t('filterStatus')}
        labels={(value) => t(`statementStatuses.${value}`)}
      />
      <QueryState
        isLoading={statements.isLoading}
        isError={statements.isError}
        error={statements.error}
        isEmpty={(statements.data?.items.length ?? 0) === 0}
        emptyTitle={t('statements.emptyTitle')}
        emptyBody={t('statements.emptyBody')}
        onRetry={() => void statements.refetch()}
        emptyAction={
          canManage ? (
            <Button onClick={() => setDialogOpen(true)}>
              <Plus className="size-4" aria-hidden />
              {t('statements.new')}
            </Button>
          ) : undefined
        }
      >
        <div className="overflow-x-auto">
          <Table label={t('tabs.statements')}>
            <TableHeader>
              <TableRow>
                <TableHead>{t('fields.reference')}</TableHead>
                <TableHead>{t('fields.period')}</TableHead>
                <TableHead className="text-end">{t('statements.totalWork')}</TableHead>
                <TableHead className="text-end">{t('statements.retention')}</TableHead>
                <TableHead className="text-end">{t('statements.net')}</TableHead>
                <TableHead>{t('fields.status')}</TableHead>
                {canManage ? (
                  <TableHead className="w-24">{t('fields.transition')}</TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {(statements.data?.items ?? []).map((statement) => (
                <TableRow key={statement.id}>
                  <TableCell className="font-mono text-xs" dir="ltr">
                    {statement.reference}
                  </TableCell>
                  <TableCell className="text-xs" dir="ltr">
                    {formatDate(statement.periodStart, locale)} →{' '}
                    {formatDate(statement.periodEnd, locale)}
                  </TableCell>
                  <TableCell className="text-end tabular-nums" dir="ltr">
                    {formatCurrency(statement.totalWork, statement.currency, locale)}
                  </TableCell>
                  <TableCell className="text-end tabular-nums" dir="ltr">
                    {formatCurrency(statement.retentionAmount, statement.currency, locale)}
                  </TableCell>
                  <TableCell className="text-end font-medium tabular-nums" dir="ltr">
                    {formatCurrency(statement.netAmount, statement.currency, locale)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusTone(statement.status)}>
                      {t(`statementStatuses.${statement.status}`)}
                    </Badge>
                  </TableCell>
                  {canManage ? (
                    <TableCell>
                      <TransitionMenu
                        options={(STATEMENT_TRANSITIONS[statement.status] ?? []).map((next) => ({
                          status: next,
                          label: t(`statementActions.${next}`),
                        }))}
                        onSelect={(next) => void applyTransition(statement, next)}
                        pending={transition.isPending}
                      />
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <Pagination page={page} total={statements.data?.total ?? 0} onPage={setPage} />
      </QueryState>
      <StatementDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tenantId={tenantId}
        projectId={projectId}
      />
    </div>
  );
}
