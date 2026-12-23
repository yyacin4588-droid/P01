'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  createEquipmentSchema,
  createMaterialSchema,
  createStockItemSchema,
  createStockMovementSchema,
  createWorkforceSchema,
} from '@p01/schemas';
import {
  EQUIPMENT_OWNERSHIPS,
  EQUIPMENT_STATUSES,
  MATERIAL_UNITS,
  STOCK_MOVEMENT_TYPES,
  WORKFORCE_STATUSES,
} from '@p01/shared';
import { ArrowLeftRight, Boxes, History, Pencil, Plus, Truck, UsersRound } from 'lucide-react';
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
  useEquipment,
  useMaterialDirectory,
  useMaterials,
  useStakeholderDirectory,
  useStockItems,
  useStockMovements,
  useWorkforce,
} from '@/lib/queries';
import {
  useCreateEquipment,
  useCreateMaterial,
  useCreateStockItem,
  useCreateStockMovement,
  useCreateWorkforce,
  useUpdateEquipment,
  useUpdateMaterial,
  useUpdateStockItem,
  useUpdateWorkforce,
} from '@/lib/mutations';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type {
  EquipmentRecord,
  MaterialRecord,
  StockItemRecord,
  WorkforceRecord,
} from '@/lib/types';
import { statusTone } from '@/components/p2/status';
import { dateInputValue, nullIfEmpty } from '@/components/p2/form-fields';
import {
  Pagination,
  QueryState,
  SearchField,
  StatusFilter,
  type FinanceTabProps,
} from './finance-tabs';

/* ------------------------------------------------------------------ */
/* Materials                                                           */
/* ------------------------------------------------------------------ */

type MaterialFormInput = z.input<typeof createMaterialSchema>;
type MaterialFormOutput = z.output<typeof createMaterialSchema>;

function materialDefaults(material: MaterialRecord | undefined): MaterialFormInput {
  return {
    code: material?.code ?? '',
    name: material?.name ?? '',
    unit: material?.unit ?? 'unit',
    specification: material?.specification ?? '',
    unitCost: material?.unitCost ?? '0',
    currency: material?.currency ?? 'MAD',
  };
}

function MaterialDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  material,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly material?: MaterialRecord;
}) {
  const t = useTranslations('resources');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createMaterial = useCreateMaterial(tenantId, projectId);
  const updateMaterial = useUpdateMaterial(tenantId, projectId);
  const isEdit = Boolean(material);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<MaterialFormInput, unknown, MaterialFormOutput>({
    resolver: zodResolver(createMaterialSchema),
    defaultValues: materialDefaults(material),
  });

  useEffect(() => {
    if (open) reset(materialDefaults(material));
  }, [open, material, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const payload = {
      code: values.code,
      name: values.name,
      unit: values.unit,
      specification: nullIfEmpty(values.specification),
      unitCost: values.unitCost,
      currency: values.currency,
    };
    try {
      if (material) {
        await updateMaterial.mutateAsync({ materialId: material.id, input: payload });
        toast.success(t('updated'));
      } else {
        await createMaterial.mutateAsync(payload);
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
            {isEdit ? t('materials.editTitle') : t('materials.createTitle')}
          </DialogTitle>
          <DialogDescription>{t('materials.formDescription')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="material-code">{t('fields.code')}</Label>
              <Input id="material-code" dir="ltr" {...register('code')} />
              <FieldError>{errors.code ? t('fields.codeHint') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="material-name">{t('fields.name')}</Label>
              <Input id="material-name" {...register('name')} />
            </Field>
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
              <Label htmlFor="material-cost">{t('fields.unitCost')}</Label>
              <Input id="material-cost" dir="ltr" inputMode="decimal" {...register('unitCost')} />
            </Field>
            <Field>
              <Label htmlFor="material-currency">{t('fields.currency')}</Label>
              <Input id="material-currency" dir="ltr" maxLength={3} {...register('currency')} />
            </Field>
          </div>
          <Field>
            <Label htmlFor="material-specification">{t('fields.specification')}</Label>
            <Textarea id="material-specification" rows={2} {...register('specification')} />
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
            <Button type="submit" disabled={createMaterial.isPending || updateMaterial.isPending}>
              {common('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function MaterialsTab({ tenantId, projectId, canManage }: FinanceTabProps) {
  const t = useTranslations('resources');
  const common = useTranslations('common');
  const locale = useLocale();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<MaterialRecord | null>(null);
  const debouncedSearch = useDebouncedValue(search, 300);
  const materials = useMaterials(tenantId, projectId, {
    search: debouncedSearch || undefined,
    page,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t('materials.title')}</h2>
        {canManage ? (
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="size-4" aria-hidden />
            {t('materials.new')}
          </Button>
        ) : null}
      </div>
      <SearchField
        value={search}
        onChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        placeholder={t('searchPlaceholder')}
      />
      <QueryState
        isLoading={materials.isLoading}
        isError={materials.isError}
        error={materials.error}
        isEmpty={(materials.data?.items.length ?? 0) === 0}
        emptyTitle={t('materials.emptyTitle')}
        emptyBody={t('materials.emptyBody')}
        onRetry={() => void materials.refetch()}
        emptyAction={
          canManage ? (
            <Button
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <Boxes className="size-4" aria-hidden />
              {t('materials.new')}
            </Button>
          ) : undefined
        }
      >
        <div className="overflow-x-auto">
          <Table label={t('materials.title')}>
            <TableHeader>
              <TableRow>
                <TableHead>{t('fields.code')}</TableHead>
                <TableHead>{t('fields.name')}</TableHead>
                <TableHead>{t('fields.unit')}</TableHead>
                <TableHead>{t('fields.specification')}</TableHead>
                <TableHead className="text-end">{t('fields.unitCost')}</TableHead>
                {canManage ? <TableHead className="w-16">{common('actions')}</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {(materials.data?.items ?? []).map((material) => (
                <TableRow key={material.id}>
                  <TableCell className="font-mono text-xs" dir="ltr">
                    {material.code}
                  </TableCell>
                  <TableCell className="font-medium">{material.name}</TableCell>
                  <TableCell>{t(`units.${material.unit}`)}</TableCell>
                  <TableCell className="max-w-72 truncate text-sm text-muted-foreground">
                    {material.specification ?? '—'}
                  </TableCell>
                  <TableCell className="text-end tabular-nums" dir="ltr">
                    {formatCurrency(material.unitCost, material.currency, locale)}
                  </TableCell>
                  {canManage ? (
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={common('edit')}
                        onClick={() => {
                          setEditing(material);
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
        <Pagination page={page} total={materials.data?.total ?? 0} onPage={setPage} />
      </QueryState>
      <MaterialDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tenantId={tenantId}
        projectId={projectId}
        material={editing ?? undefined}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Stock                                                               */
/* ------------------------------------------------------------------ */

type StockItemFormInput = z.input<typeof createStockItemSchema>;
type StockItemFormOutput = z.output<typeof createStockItemSchema>;

function StockItemDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  stockItem,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly stockItem?: StockItemRecord;
}) {
  const t = useTranslations('resources');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createStockItem = useCreateStockItem(tenantId, projectId);
  const updateStockItem = useUpdateStockItem(tenantId, projectId);
  const materials = useMaterialDirectory(tenantId, projectId);
  const isEdit = Boolean(stockItem);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<StockItemFormInput, unknown, StockItemFormOutput>({
    resolver: zodResolver(createStockItemSchema),
    defaultValues: {
      materialId: stockItem?.materialId ?? '',
      location: stockItem?.location ?? '',
      quantity: stockItem?.quantity ?? '0',
      minQuantity: stockItem?.minQuantity ?? '0',
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        materialId: stockItem?.materialId ?? '',
        location: stockItem?.location ?? '',
        quantity: stockItem?.quantity ?? '0',
        minQuantity: stockItem?.minQuantity ?? '0',
      });
    }
  }, [open, stockItem, reset]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      if (stockItem) {
        await updateStockItem.mutateAsync({
          stockItemId: stockItem.id,
          input: {
            location: nullIfEmpty(values.location),
            minQuantity: values.minQuantity,
          },
        });
        toast.success(t('updated'));
      } else {
        await createStockItem.mutateAsync({
          materialId: values.materialId,
          location: nullIfEmpty(values.location),
          quantity: values.quantity,
          minQuantity: values.minQuantity,
        });
        toast.success(t('created'));
      }
      onOpenChange(false);
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl" closeLabel={common('close')}>
        <DialogHeader>
          <DialogTitle>{isEdit ? t('stock.editTitle') : t('stock.createTitle')}</DialogTitle>
          <DialogDescription>{t('stock.formDescription')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
          <Field>
            <Label>{t('fields.material')}</Label>
            <Controller
              control={control}
              name="materialId"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange} disabled={isEdit}>
                  <SelectTrigger aria-label={t('fields.material')}>
                    <SelectValue placeholder={t('fields.selectMaterial')} />
                  </SelectTrigger>
                  <SelectContent>
                    {(materials.data?.items ?? []).map((material) => (
                      <SelectItem key={material.id} value={material.id}>
                        {material.code} — {material.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <FieldError>{errors.materialId ? t('fields.required') : null}</FieldError>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="stock-location">{t('fields.location')}</Label>
              <Input id="stock-location" {...register('location')} />
            </Field>
            {!isEdit ? (
              <Field>
                <Label htmlFor="stock-quantity">{t('fields.quantity')}</Label>
                <Input
                  id="stock-quantity"
                  dir="ltr"
                  inputMode="decimal"
                  {...register('quantity')}
                />
              </Field>
            ) : null}
            <Field>
              <Label htmlFor="stock-min">{t('fields.minQuantity')}</Label>
              <Input id="stock-min" dir="ltr" inputMode="decimal" {...register('minQuantity')} />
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
            <Button type="submit" disabled={createStockItem.isPending || updateStockItem.isPending}>
              {common('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type MovementFormInput = z.input<typeof createStockMovementSchema>;
type MovementFormOutput = z.output<typeof createStockMovementSchema>;

function MovementDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  stockItem,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly stockItem: StockItemRecord | null;
}) {
  const t = useTranslations('resources');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createMovement = useCreateStockMovement(tenantId, projectId);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<MovementFormInput, unknown, MovementFormOutput>({
    resolver: zodResolver(createStockMovementSchema),
    defaultValues: {
      type: 'in',
      quantity: '0',
      reference: '',
      occurredAt: new Date().toISOString().slice(0, 10),
      notes: '',
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        type: 'in',
        quantity: '0',
        reference: '',
        occurredAt: new Date().toISOString().slice(0, 10),
        notes: '',
      });
    }
  }, [open, reset]);

  const onSubmit = handleSubmit(async (values) => {
    if (!stockItem) return;
    try {
      await createMovement.mutateAsync({
        stockItemId: stockItem.id,
        input: {
          type: values.type,
          quantity: values.quantity,
          reference: nullIfEmpty(values.reference),
          occurredAt: values.occurredAt,
          notes: nullIfEmpty(values.notes),
        },
      });
      toast.success(t('stock.movementCreated'));
      onOpenChange(false);
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl" closeLabel={common('close')}>
        <DialogHeader>
          <DialogTitle>{t('stock.movementTitle')}</DialogTitle>
          <DialogDescription>
            {stockItem ? `${stockItem.materialCode} — ${stockItem.materialName}` : ''}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label>{t('fields.movementType')}</Label>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <Select value={field.value ?? 'in'} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.movementType')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STOCK_MOVEMENT_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {t(`movementTypes.${type}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label htmlFor="movement-quantity">{t('fields.quantity')}</Label>
              <Input
                id="movement-quantity"
                dir="ltr"
                inputMode="decimal"
                {...register('quantity')}
              />
              <FieldError>{errors.quantity ? t('fields.positive') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="movement-reference">{t('fields.reference')}</Label>
              <Input id="movement-reference" dir="ltr" {...register('reference')} />
            </Field>
            <Field>
              <Label htmlFor="movement-date">{t('fields.occurredAt')}</Label>
              <Input id="movement-date" type="date" dir="ltr" {...register('occurredAt')} />
            </Field>
          </div>
          <Field>
            <Label htmlFor="movement-notes">{t('fields.notes')}</Label>
            <Textarea id="movement-notes" rows={2} {...register('notes')} />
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
            <Button type="submit" disabled={createMovement.isPending}>
              {common('create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MovementsDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  stockItem,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly stockItem: StockItemRecord | null;
}) {
  const t = useTranslations('resources');
  const common = useTranslations('common');
  const locale = useLocale();
  const movements = useStockMovements(tenantId, projectId, stockItem?.id);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] max-w-2xl overflow-y-auto"
        closeLabel={common('close')}
      >
        <DialogHeader>
          <DialogTitle>{t('stock.movementsTitle')}</DialogTitle>
          <DialogDescription>
            {stockItem ? `${stockItem.materialCode} — ${stockItem.materialName}` : ''}
          </DialogDescription>
        </DialogHeader>
        {movements.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : (movements.data?.items.length ?? 0) === 0 ? (
          <p className="text-sm text-muted-foreground">{t('stock.movementsEmpty')}</p>
        ) : (
          <Table label={t('stock.movementsTitle')}>
            <TableHeader>
              <TableRow>
                <TableHead>{t('fields.movementType')}</TableHead>
                <TableHead className="text-end">{t('fields.quantity')}</TableHead>
                <TableHead>{t('fields.reference')}</TableHead>
                <TableHead>{t('fields.occurredAt')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(movements.data?.items ?? []).map((movement) => (
                <TableRow key={movement.id}>
                  <TableCell>{t(`movementTypes.${movement.type}`)}</TableCell>
                  <TableCell className="text-end tabular-nums" dir="ltr">
                    {formatNumber(movement.quantity, locale)}
                  </TableCell>
                  <TableCell dir="ltr">{movement.reference ?? '—'}</TableCell>
                  <TableCell dir="ltr">{formatDate(movement.occurredAt, locale)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {common('close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function StockTab({
  tenantId,
  projectId,
  canManage,
  initialBelowMinimum = false,
}: FinanceTabProps & { readonly initialBelowMinimum?: boolean }) {
  const t = useTranslations('resources');
  const common = useTranslations('common');
  const locale = useLocale();
  const [search, setSearch] = useState('');
  const [belowMinimum, setBelowMinimum] = useState(Boolean(initialBelowMinimum));
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<StockItemRecord | null>(null);
  const [movementItem, setMovementItem] = useState<StockItemRecord | null>(null);
  const [movementsItem, setMovementsItem] = useState<StockItemRecord | null>(null);
  const debouncedSearch = useDebouncedValue(search, 300);
  const stockItems = useStockItems(tenantId, projectId, {
    search: debouncedSearch || undefined,
    belowMinimum: belowMinimum || undefined,
    page,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t('stock.title')}</h2>
        {canManage ? (
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="size-4" aria-hidden />
            {t('stock.new')}
          </Button>
        ) : null}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchField
          value={search}
          onChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
          placeholder={t('searchPlaceholder')}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 rounded border-input accent-primary"
            checked={belowMinimum}
            onChange={(event) => {
              setBelowMinimum(event.target.checked);
              setPage(1);
            }}
          />
          {t('stock.belowMinimumOnly')}
        </label>
      </div>
      <QueryState
        isLoading={stockItems.isLoading}
        isError={stockItems.isError}
        error={stockItems.error}
        isEmpty={(stockItems.data?.items.length ?? 0) === 0}
        emptyTitle={t('stock.emptyTitle')}
        emptyBody={t('stock.emptyBody')}
        onRetry={() => void stockItems.refetch()}
        emptyAction={
          canManage ? (
            <Button
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <Boxes className="size-4" aria-hidden />
              {t('stock.new')}
            </Button>
          ) : undefined
        }
      >
        <div className="overflow-x-auto">
          <Table label={t('stock.title')}>
            <TableHeader>
              <TableRow>
                <TableHead>{t('fields.material')}</TableHead>
                <TableHead>{t('fields.location')}</TableHead>
                <TableHead className="text-end">{t('fields.quantity')}</TableHead>
                <TableHead className="text-end">{t('fields.minQuantity')}</TableHead>
                <TableHead>{t('fields.status')}</TableHead>
                <TableHead className="w-32">{common('actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(stockItems.data?.items ?? []).map((stockItem) => (
                <TableRow key={stockItem.id}>
                  <TableCell>
                    <span className="font-mono text-xs" dir="ltr">
                      {stockItem.materialCode}
                    </span>{' '}
                    <span className="font-medium">{stockItem.materialName}</span>
                  </TableCell>
                  <TableCell>{stockItem.location ?? '—'}</TableCell>
                  <TableCell className="text-end tabular-nums" dir="ltr">
                    {formatNumber(stockItem.quantity, locale)}{' '}
                    {t(`units.${stockItem.materialUnit}`)}
                  </TableCell>
                  <TableCell className="text-end tabular-nums" dir="ltr">
                    {formatNumber(stockItem.minQuantity, locale)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={stockItem.belowMinimum ? 'destructive' : 'success'}>
                      {stockItem.belowMinimum ? t('stock.belowMinimum') : t('stock.sufficient')}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t('stock.movementTitle')}
                        onClick={() => setMovementItem(stockItem)}
                      >
                        <ArrowLeftRight className="size-4" aria-hidden />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t('stock.movementsTitle')}
                        onClick={() => setMovementsItem(stockItem)}
                      >
                        <History className="size-4" aria-hidden />
                      </Button>
                      {canManage ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={common('edit')}
                          onClick={() => {
                            setEditing(stockItem);
                            setDialogOpen(true);
                          }}
                        >
                          <Pencil className="size-4" aria-hidden />
                        </Button>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <Pagination page={page} total={stockItems.data?.total ?? 0} onPage={setPage} />
      </QueryState>
      <StockItemDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tenantId={tenantId}
        projectId={projectId}
        stockItem={editing ?? undefined}
      />
      <MovementDialog
        open={Boolean(movementItem)}
        onOpenChange={(open) => {
          if (!open) setMovementItem(null);
        }}
        tenantId={tenantId}
        projectId={projectId}
        stockItem={movementItem}
      />
      <MovementsDialog
        open={Boolean(movementsItem)}
        onOpenChange={(open) => {
          if (!open) setMovementsItem(null);
        }}
        tenantId={tenantId}
        projectId={projectId}
        stockItem={movementsItem}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Equipment                                                           */
/* ------------------------------------------------------------------ */

type EquipmentFormInput = z.input<typeof createEquipmentSchema>;
type EquipmentFormOutput = z.output<typeof createEquipmentSchema>;

function equipmentDefaults(equipment: EquipmentRecord | undefined): EquipmentFormInput {
  return {
    code: equipment?.code ?? '',
    name: equipment?.name ?? '',
    category: equipment?.category ?? '',
    status: equipment?.status ?? 'available',
    ownership: equipment?.ownership ?? 'owned',
    location: equipment?.location ?? '',
    dailyCost: equipment?.dailyCost ?? '0',
    currency: equipment?.currency ?? 'MAD',
    notes: equipment?.notes ?? '',
  };
}

function EquipmentDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  equipment,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly equipment?: EquipmentRecord;
}) {
  const t = useTranslations('resources');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createEquipment = useCreateEquipment(tenantId, projectId);
  const updateEquipment = useUpdateEquipment(tenantId, projectId);
  const isEdit = Boolean(equipment);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<EquipmentFormInput, unknown, EquipmentFormOutput>({
    resolver: zodResolver(createEquipmentSchema),
    defaultValues: equipmentDefaults(equipment),
  });

  useEffect(() => {
    if (open) reset(equipmentDefaults(equipment));
  }, [open, equipment, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const payload = {
      code: values.code,
      name: values.name,
      category: nullIfEmpty(values.category),
      status: values.status,
      ownership: values.ownership,
      location: nullIfEmpty(values.location),
      dailyCost: values.dailyCost,
      currency: values.currency,
      notes: nullIfEmpty(values.notes),
    };
    try {
      if (equipment) {
        await updateEquipment.mutateAsync({ equipmentId: equipment.id, input: payload });
        toast.success(t('updated'));
      } else {
        await createEquipment.mutateAsync(payload);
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
            {isEdit ? t('equipment.editTitle') : t('equipment.createTitle')}
          </DialogTitle>
          <DialogDescription>{t('equipment.formDescription')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="equipment-code">{t('fields.code')}</Label>
              <Input id="equipment-code" dir="ltr" {...register('code')} />
              <FieldError>{errors.code ? t('fields.codeHint') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="equipment-name">{t('fields.name')}</Label>
              <Input id="equipment-name" {...register('name')} />
            </Field>
            <Field>
              <Label htmlFor="equipment-category">{t('fields.category')}</Label>
              <Input id="equipment-category" {...register('category')} />
            </Field>
            <Field>
              <Label>{t('fields.status')}</Label>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value ?? 'available'} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.status')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {EQUIPMENT_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>
                          {t(`equipmentStatuses.${status}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label>{t('fields.ownership')}</Label>
              <Controller
                control={control}
                name="ownership"
                render={({ field }) => (
                  <Select value={field.value ?? 'owned'} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.ownership')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {EQUIPMENT_OWNERSHIPS.map((ownership) => (
                        <SelectItem key={ownership} value={ownership}>
                          {t(`ownerships.${ownership}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label htmlFor="equipment-location">{t('fields.location')}</Label>
              <Input id="equipment-location" {...register('location')} />
            </Field>
            <Field>
              <Label htmlFor="equipment-cost">{t('fields.dailyCost')}</Label>
              <Input id="equipment-cost" dir="ltr" inputMode="decimal" {...register('dailyCost')} />
            </Field>
            <Field>
              <Label htmlFor="equipment-currency">{t('fields.currency')}</Label>
              <Input id="equipment-currency" dir="ltr" maxLength={3} {...register('currency')} />
            </Field>
          </div>
          <Field>
            <Label htmlFor="equipment-notes">{t('fields.notes')}</Label>
            <Textarea id="equipment-notes" rows={2} {...register('notes')} />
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
            <Button type="submit" disabled={createEquipment.isPending || updateEquipment.isPending}>
              {common('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EquipmentTab({ tenantId, projectId, canManage }: FinanceTabProps) {
  const t = useTranslations('resources');
  const common = useTranslations('common');
  const locale = useLocale();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<EquipmentRecord | null>(null);
  const debouncedSearch = useDebouncedValue(search, 300);
  const equipment = useEquipment(tenantId, projectId, {
    search: debouncedSearch || undefined,
    status: status || undefined,
    page,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t('equipment.title')}</h2>
        {canManage ? (
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="size-4" aria-hidden />
            {t('equipment.new')}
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
          statuses={EQUIPMENT_STATUSES}
          allLabel={t('allStatuses')}
          ariaLabel={t('fields.status')}
          labels={(value) => t(`equipmentStatuses.${value}`)}
        />
      </div>
      <QueryState
        isLoading={equipment.isLoading}
        isError={equipment.isError}
        error={equipment.error}
        isEmpty={(equipment.data?.items.length ?? 0) === 0}
        emptyTitle={t('equipment.emptyTitle')}
        emptyBody={t('equipment.emptyBody')}
        onRetry={() => void equipment.refetch()}
        emptyAction={
          canManage ? (
            <Button
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <Truck className="size-4" aria-hidden />
              {t('equipment.new')}
            </Button>
          ) : undefined
        }
      >
        <div className="overflow-x-auto">
          <Table label={t('equipment.title')}>
            <TableHeader>
              <TableRow>
                <TableHead>{t('fields.code')}</TableHead>
                <TableHead>{t('fields.name')}</TableHead>
                <TableHead>{t('fields.category')}</TableHead>
                <TableHead>{t('fields.status')}</TableHead>
                <TableHead>{t('fields.ownership')}</TableHead>
                <TableHead className="text-end">{t('fields.dailyCost')}</TableHead>
                {canManage ? <TableHead className="w-16">{common('actions')}</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {(equipment.data?.items ?? []).map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-mono text-xs" dir="ltr">
                    {item.code}
                  </TableCell>
                  <TableCell className="font-medium">{item.name}</TableCell>
                  <TableCell>{item.category ?? '—'}</TableCell>
                  <TableCell>
                    <Badge variant={statusTone(item.status)}>
                      {t(`equipmentStatuses.${item.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell>{t(`ownerships.${item.ownership}`)}</TableCell>
                  <TableCell className="text-end tabular-nums" dir="ltr">
                    {formatCurrency(item.dailyCost, item.currency, locale)}
                  </TableCell>
                  {canManage ? (
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={common('edit')}
                        onClick={() => {
                          setEditing(item);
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
        <Pagination page={page} total={equipment.data?.total ?? 0} onPage={setPage} />
      </QueryState>
      <EquipmentDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tenantId={tenantId}
        projectId={projectId}
        equipment={editing ?? undefined}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Workforce                                                           */
/* ------------------------------------------------------------------ */

type WorkforceFormInput = z.input<typeof createWorkforceSchema>;
type WorkforceFormOutput = z.output<typeof createWorkforceSchema>;

function workforceDefaults(workforce: WorkforceRecord | undefined): WorkforceFormInput {
  return {
    stakeholderId: workforce?.stakeholderId ?? null,
    name: workforce?.name ?? '',
    role: workforce?.role ?? '',
    headcount: workforce?.headcount ?? 1,
    startDate: dateInputValue(workforce?.startDate) || new Date().toISOString().slice(0, 10),
    endDate: dateInputValue(workforce?.endDate),
    status: workforce?.status ?? 'planned',
    notes: workforce?.notes ?? '',
  };
}

function WorkforceDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  workforce,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly workforce?: WorkforceRecord;
}) {
  const t = useTranslations('resources');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createWorkforce = useCreateWorkforce(tenantId, projectId);
  const updateWorkforce = useUpdateWorkforce(tenantId, projectId);
  const stakeholders = useStakeholderDirectory(tenantId);
  const isEdit = Boolean(workforce);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<WorkforceFormInput, unknown, WorkforceFormOutput>({
    resolver: zodResolver(createWorkforceSchema),
    defaultValues: workforceDefaults(workforce),
  });

  useEffect(() => {
    if (open) reset(workforceDefaults(workforce));
  }, [open, workforce, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const payload = {
      stakeholderId: values.stakeholderId ?? null,
      name: values.name,
      role: nullIfEmpty(values.role),
      headcount: values.headcount,
      startDate: values.startDate,
      endDate: values.endDate ?? null,
      status: values.status,
      notes: nullIfEmpty(values.notes),
    };
    try {
      if (workforce) {
        await updateWorkforce.mutateAsync({ workforceId: workforce.id, input: payload });
        toast.success(t('updated'));
      } else {
        await createWorkforce.mutateAsync(payload);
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
            {isEdit ? t('workforce.editTitle') : t('workforce.createTitle')}
          </DialogTitle>
          <DialogDescription>{t('workforce.formDescription')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="workforce-name">{t('fields.name')}</Label>
              <Input id="workforce-name" {...register('name')} />
              <FieldError>{errors.name ? t('fields.required') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="workforce-role">{t('fields.role')}</Label>
              <Input id="workforce-role" {...register('role')} />
            </Field>
            <Field>
              <Label>{t('fields.stakeholder')}</Label>
              <Controller
                control={control}
                name="stakeholderId"
                render={({ field }) => (
                  <Select
                    value={field.value ?? 'none'}
                    onValueChange={(next) => field.onChange(next === 'none' ? null : next)}
                  >
                    <SelectTrigger aria-label={t('fields.stakeholder')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t('fields.none')}</SelectItem>
                      {(stakeholders.data?.items ?? []).map((stakeholder) => (
                        <SelectItem key={stakeholder.id} value={stakeholder.id}>
                          {stakeholder.code} — {stakeholder.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label htmlFor="workforce-headcount">{t('fields.headcount')}</Label>
              <Input
                id="workforce-headcount"
                type="number"
                min={1}
                dir="ltr"
                {...register('headcount', { valueAsNumber: true })}
              />
            </Field>
            <Field>
              <Label htmlFor="workforce-start">{t('fields.startDate')}</Label>
              <Input id="workforce-start" type="date" dir="ltr" {...register('startDate')} />
            </Field>
            <Field>
              <Label htmlFor="workforce-end">{t('fields.endDate')}</Label>
              <Input id="workforce-end" type="date" dir="ltr" {...register('endDate')} />
            </Field>
            <Field>
              <Label>{t('fields.status')}</Label>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value ?? 'planned'} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.status')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {WORKFORCE_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>
                          {t(`workforceStatuses.${status}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>
          <Field>
            <Label htmlFor="workforce-notes">{t('fields.notes')}</Label>
            <Textarea id="workforce-notes" rows={2} {...register('notes')} />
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
            <Button type="submit" disabled={createWorkforce.isPending || updateWorkforce.isPending}>
              {common('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function WorkforceTab({ tenantId, projectId, canManage }: FinanceTabProps) {
  const t = useTranslations('resources');
  const common = useTranslations('common');
  const locale = useLocale();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<WorkforceRecord | null>(null);
  const debouncedSearch = useDebouncedValue(search, 300);
  const workforce = useWorkforce(tenantId, projectId, {
    search: debouncedSearch || undefined,
    status: status || undefined,
    page,
  });
  const stakeholders = useStakeholderDirectory(tenantId);
  const stakeholderById = useMemo(
    () => new Map((stakeholders.data?.items ?? []).map((item) => [item.id, item])),
    [stakeholders.data],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t('workforce.title')}</h2>
        {canManage ? (
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="size-4" aria-hidden />
            {t('workforce.new')}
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
          statuses={WORKFORCE_STATUSES}
          allLabel={t('allStatuses')}
          ariaLabel={t('fields.status')}
          labels={(value) => t(`workforceStatuses.${value}`)}
        />
      </div>
      <QueryState
        isLoading={workforce.isLoading}
        isError={workforce.isError}
        error={workforce.error}
        isEmpty={(workforce.data?.items.length ?? 0) === 0}
        emptyTitle={t('workforce.emptyTitle')}
        emptyBody={t('workforce.emptyBody')}
        onRetry={() => void workforce.refetch()}
        emptyAction={
          canManage ? (
            <Button
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <UsersRound className="size-4" aria-hidden />
              {t('workforce.new')}
            </Button>
          ) : undefined
        }
      >
        <div className="overflow-x-auto">
          <Table label={t('workforce.title')}>
            <TableHeader>
              <TableRow>
                <TableHead>{t('fields.name')}</TableHead>
                <TableHead>{t('fields.role')}</TableHead>
                <TableHead>{t('fields.stakeholder')}</TableHead>
                <TableHead className="text-end">{t('fields.headcount')}</TableHead>
                <TableHead>{t('fields.period')}</TableHead>
                <TableHead>{t('fields.status')}</TableHead>
                {canManage ? <TableHead className="w-16">{common('actions')}</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {(workforce.data?.items ?? []).map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-medium">{item.name}</TableCell>
                  <TableCell>{item.role ?? '—'}</TableCell>
                  <TableCell>
                    {item.stakeholderId
                      ? (stakeholderById.get(item.stakeholderId)?.name ?? '—')
                      : '—'}
                  </TableCell>
                  <TableCell className="text-end tabular-nums" dir="ltr">
                    {formatNumber(item.headcount, locale)}
                  </TableCell>
                  <TableCell className="text-xs" dir="ltr">
                    {formatDate(item.startDate, locale)} → {formatDate(item.endDate, locale)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusTone(item.status)}>
                      {t(`workforceStatuses.${item.status}`)}
                    </Badge>
                  </TableCell>
                  {canManage ? (
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={common('edit')}
                        onClick={() => {
                          setEditing(item);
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
        <Pagination page={page} total={workforce.data?.total ?? 0} onPage={setPage} />
      </QueryState>
      <WorkforceDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tenantId={tenantId}
        projectId={projectId}
        workforce={editing ?? undefined}
      />
    </div>
  );
}
