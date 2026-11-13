'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { createMaintenanceSchema } from '@p01/schemas';
import { MAINTENANCE_STATUSES, MAINTENANCE_TYPES } from '@p01/shared';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import {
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
  Textarea,
} from '@p01/ui';
import { useErrorMessage } from '@/lib/errors';
import { useCreateMaintenance, useUpdateMaintenance } from '@/lib/mutations';
import {
  useDocuments,
  useEquipmentDirectory,
  useProjectMembers,
} from '@/lib/queries';
import type { MaintenanceRecord, ProjectStructure } from '@/lib/types';
import {
  dateInputValue,
  HierarchySelects,
  MemberSelect,
  nullIfEmpty,
} from '@/components/p2/form-fields';

type MaintenanceFormInput = z.input<typeof createMaintenanceSchema>;
type MaintenanceFormOutput = z.output<typeof createMaintenanceSchema>;

function maintenanceDefaults(
  maintenance: MaintenanceRecord | undefined,
  currency: string,
): MaintenanceFormInput {
  return {
    reference: maintenance?.reference ?? '',
    title: maintenance?.title ?? '',
    type: maintenance?.type ?? 'corrective',
    status: maintenance?.status ?? 'planned',
    buildingId: maintenance?.buildingId ?? null,
    lotId: maintenance?.lotId ?? null,
    equipmentId: maintenance?.equipmentId ?? null,
    scheduledDate: dateInputValue(maintenance?.scheduledDate),
    completedDate: dateInputValue(maintenance?.completedDate),
    technician: maintenance?.technician ?? '',
    assignedTo: maintenance?.assignedTo ?? null,
    cost: maintenance?.cost ?? '0',
    currency: maintenance?.currency ?? currency,
    description: maintenance?.description ?? '',
    reportDocumentId: maintenance?.reportDocumentId ?? null,
    notes: maintenance?.notes ?? '',
  };
}

export function MaintenanceFormDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  currency,
  structure,
  maintenance,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly currency: string;
  readonly structure: ProjectStructure | undefined;
  readonly maintenance?: MaintenanceRecord;
}) {
  const t = useTranslations('operations');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createMaintenance = useCreateMaintenance(tenantId, projectId);
  const updateMaintenance = useUpdateMaintenance(tenantId, projectId);
  const equipment = useEquipmentDirectory(tenantId, projectId, open);
  const members = useProjectMembers(tenantId, projectId);
  const documents = useDocuments(tenantId, projectId, { page: 1 });
  const isEdit = Boolean(maintenance);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    setError,
    formState: { errors },
  } = useForm<MaintenanceFormInput, unknown, MaintenanceFormOutput>({
    resolver: zodResolver(createMaintenanceSchema),
    defaultValues: maintenanceDefaults(maintenance, currency),
  });

  useEffect(() => {
    if (open) {
      reset(maintenanceDefaults(maintenance, currency));
    }
  }, [open, maintenance, currency, reset]);

  const hierarchy = {
    buildingId: watch('buildingId'),
    lotId: watch('lotId'),
  };

  const onSubmit = handleSubmit(async (values) => {
    const payload = {
      reference: values.reference,
      title: values.title,
      type: values.type,
      status: values.status,
      buildingId: values.buildingId ?? null,
      lotId: values.lotId ?? null,
      equipmentId: values.equipmentId ?? null,
      scheduledDate: values.scheduledDate ?? null,
      completedDate: values.completedDate ?? null,
      technician: nullIfEmpty(values.technician),
      assignedTo: values.assignedTo ?? null,
      cost: values.cost,
      currency: values.currency,
      description: nullIfEmpty(values.description),
      reportDocumentId: values.reportDocumentId ?? null,
      notes: nullIfEmpty(values.notes),
    };
    try {
      if (maintenance) {
        await updateMaintenance.mutateAsync({ maintenanceId: maintenance.id, input: payload });
        toast.success(t('maintenance.updated'));
      } else {
        await createMaintenance.mutateAsync(payload);
        toast.success(t('maintenance.created'));
      }
      onOpenChange(false);
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto" closeLabel={common('close')}>
        <DialogHeader>
          <DialogTitle>
            {isEdit ? t('maintenance.editTitle') : t('maintenance.createTitle')}
          </DialogTitle>
          <DialogDescription>{t('maintenance.formDescription')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="maintenance-reference">{t('fields.reference')}</Label>
              <Input id="maintenance-reference" dir="ltr" {...register('reference')} />
              <FieldError>{errors.reference ? t('fields.referenceHint') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="maintenance-title">{t('fields.title')}</Label>
              <Input id="maintenance-title" {...register('title')} />
              <FieldError>{errors.title ? t('fields.required') : null}</FieldError>
            </Field>
            <Field>
              <Label>{t('fields.type')}</Label>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <Select value={field.value ?? 'corrective'} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.type')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MAINTENANCE_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {t(`maintenanceTypes.${type}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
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
                      {MAINTENANCE_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>
                          {t(`maintenanceStatuses.${status}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label htmlFor="maintenance-scheduled">{t('fields.scheduledDate')}</Label>
              <Input id="maintenance-scheduled" type="date" {...register('scheduledDate')} />
            </Field>
            <Field>
              <Label htmlFor="maintenance-completed">{t('fields.completedDate')}</Label>
              <Input id="maintenance-completed" type="date" {...register('completedDate')} />
            </Field>
          </div>

          <HierarchySelects
            structure={structure}
            value={hierarchy}
            onChange={(next) => {
              setValue('buildingId', next.buildingId ?? null);
              setValue('lotId', next.lotId ?? null);
            }}
            labels={{
              building: t('fields.building'),
              floor: t('fields.floor'),
              zone: t('fields.zone'),
              room: t('fields.room'),
              lot: t('fields.lot'),
              none: t('fields.none'),
            }}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label>{t('fields.equipment')}</Label>
              <Controller
                control={control}
                name="equipmentId"
                render={({ field }) => (
                  <Select
                    value={field.value ?? 'none'}
                    onValueChange={(next) => field.onChange(next === 'none' ? null : next)}
                  >
                    <SelectTrigger aria-label={t('fields.equipment')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t('fields.none')}</SelectItem>
                      {(equipment.data?.items ?? []).map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.code} — {item.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <MemberSelect
              label={t('fields.assignedTo')}
              value={watch('assignedTo')}
              onChange={(value) => setValue('assignedTo', value)}
              members={members.data?.items ?? []}
              noneLabel={t('fields.none')}
            />
            <Field>
              <Label htmlFor="maintenance-technician">{t('fields.technician')}</Label>
              <Input id="maintenance-technician" {...register('technician')} />
            </Field>
            <Field>
              <Label htmlFor="maintenance-cost">{t('fields.cost')}</Label>
              <Input id="maintenance-cost" inputMode="decimal" dir="ltr" {...register('cost')} />
              <FieldError>{errors.cost ? t('fields.costHint') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="maintenance-currency">{t('fields.currency')}</Label>
              <Input
                id="maintenance-currency"
                dir="ltr"
                maxLength={3}
                {...register('currency')}
              />
            </Field>
            <Field>
              <Label>{t('fields.reportDocument')}</Label>
              <Controller
                control={control}
                name="reportDocumentId"
                render={({ field }) => (
                  <Select
                    value={field.value ?? 'none'}
                    onValueChange={(next) => field.onChange(next === 'none' ? null : next)}
                  >
                    <SelectTrigger aria-label={t('fields.reportDocument')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t('fields.none')}</SelectItem>
                      {(documents.data?.items ?? []).map((document) => (
                        <SelectItem key={document.id} value={document.id}>
                          {document.code} — {document.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field className="sm:col-span-2">
              <Label htmlFor="maintenance-description">{t('fields.description')}</Label>
              <Textarea id="maintenance-description" rows={3} {...register('description')} />
            </Field>
            <Field className="sm:col-span-2">
              <Label htmlFor="maintenance-notes">{t('fields.notes')}</Label>
              <Textarea id="maintenance-notes" rows={3} {...register('notes')} />
            </Field>
          </div>

          <FieldError>{errors.root?.message}</FieldError>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {common('cancel')}
            </Button>
            <Button
              type="submit"
              disabled={createMaintenance.isPending || updateMaintenance.isPending}
            >
              {common('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
