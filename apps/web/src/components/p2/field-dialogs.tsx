'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  createLabTestSchema,
  createObservationSchema,
  createQualityCheckSchema,
  createSiteVisitSchema,
  createSnagSchema,
} from '@p01/schemas';
import {
  LAB_TEST_RESULTS,
  LAB_TEST_TYPES,
  OBSERVATION_SEVERITIES,
  OBSERVATION_STATUSES,
  QUALITY_CHECK_RESULTS,
  QUALITY_CHECK_STATUSES,
  SNAG_PRIORITIES,
  VISIT_STATUSES,
  type SnagStatus,
} from '@p01/shared';
import {
  CheckCircle2,
  CircleDot,
  Download,
  FileUp,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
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
  Textarea,
} from '@p01/ui';
import { apiFetch } from '@/lib/api';
import { useErrorMessage } from '@/lib/errors';
import { formatDate, formatDateTime } from '@/lib/format';
import {
  useCreateLabTest,
  useCreateObservation,
  useCreatePhoto,
  useCreateQualityCheck,
  useCreateSiteVisit,
  useCreateSnag,
  useTransitionSnag,
  useUpdateLabTest,
  useUpdateObservation,
  useUpdateQualityCheck,
  useUpdateSiteVisit,
  useUpdateSnag,
} from '@/lib/mutations';
import {
  useDocuments,
  useProjectMembers,
  useSnagPhotos,
  useStakeholders,
  useStructure,
} from '@/lib/queries';
import { uploadProjectFile } from '@/lib/upload';
import type {
  LabTestRecord,
  ObservationRecord,
  QualityCheckRecord,
  SiteVisitRecord,
  SnagRecord,
} from '@/lib/types';
import {
  dateInputValue,
  HierarchySelects,
  MemberSelect,
  nullIfEmpty,
  StakeholderSelect,
} from './form-fields';
import { statusTone } from './status';

type VisitFormInput = z.input<typeof createSiteVisitSchema>;
type VisitFormOutput = z.output<typeof createSiteVisitSchema>;

function visitDefaults(visit: SiteVisitRecord | undefined): VisitFormInput {
  return {
    reference: visit?.reference ?? '',
    title: visit?.title ?? '',
    purpose: visit?.purpose ?? '',
    visitDate: dateInputValue(visit?.visitDate) || new Date().toISOString().slice(0, 10),
    weather: visit?.weather ?? '',
    notes: visit?.notes ?? '',
    status: visit?.status ?? 'planned',
  };
}

export function VisitFormDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  visit,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly visit?: SiteVisitRecord;
}) {
  const t = useTranslations('visits');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createVisit = useCreateSiteVisit(tenantId, projectId);
  const updateVisit = useUpdateSiteVisit(tenantId, projectId);
  const isEdit = Boolean(visit);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<VisitFormInput, unknown, VisitFormOutput>({
    resolver: zodResolver(createSiteVisitSchema),
    defaultValues: visitDefaults(visit),
  });

  useEffect(() => {
    if (open) {
      reset(visitDefaults(visit));
    }
  }, [open, visit, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const payload = {
      reference: values.reference,
      title: values.title,
      purpose: nullIfEmpty(values.purpose),
      visitDate: values.visitDate,
      weather: nullIfEmpty(values.weather),
      notes: nullIfEmpty(values.notes),
      status: values.status,
    };
    try {
      if (visit) {
        await updateVisit.mutateAsync({ visitId: visit.id, input: payload });
        toast.success(t('updated'));
      } else {
        await createVisit.mutateAsync(payload);
        toast.success(t('created'));
      }
      onOpenChange(false);
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl" closeLabel={common('close')}>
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
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="visit-reference">{t('fields.reference')}</Label>
              <Input id="visit-reference" dir="ltr" autoComplete="off" {...register('reference')} />
              <FieldError>{errors.reference ? t('fields.referenceHint') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="visit-title">{t('fields.title')}</Label>
              <Input id="visit-title" {...register('title')} />
              <FieldError>{errors.title ? common('required') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="visit-date">{t('fields.visitDate')}</Label>
              <Input id="visit-date" type="date" {...register('visitDate')} />
              <FieldError>{errors.visitDate ? common('required') : null}</FieldError>
            </Field>
            <Field>
              <Label>{t('fields.status')}</Label>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.status')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {VISIT_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>
                          {t(`statuses.${status}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>

          <Field>
            <Label htmlFor="visit-purpose">{t('fields.purpose')}</Label>
            <Textarea id="visit-purpose" rows={2} {...register('purpose')} />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="visit-weather">{t('fields.weather')}</Label>
              <Input id="visit-weather" {...register('weather')} />
            </Field>
          </div>

          <Field>
            <Label htmlFor="visit-notes">{t('fields.notes')}</Label>
            <Textarea id="visit-notes" rows={3} {...register('notes')} />
          </Field>

          <FieldError>{errors.root?.message}</FieldError>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {common('cancel')}
            </Button>
            <Button type="submit" disabled={createVisit.isPending || updateVisit.isPending}>
              {isEdit ? common('save') : common('create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const observationFormSchema = createObservationSchema.extend({
  status: z.enum(OBSERVATION_STATUSES).optional(),
});

type ObservationFormInput = z.input<typeof observationFormSchema>;
type ObservationFormOutput = z.output<typeof observationFormSchema>;

function observationDefaults(observation: ObservationRecord | undefined): ObservationFormInput {
  return {
    reference: observation?.reference ?? '',
    title: observation?.title ?? '',
    description: observation?.description ?? '',
    severity: observation?.severity ?? 'medium',
    status: observation?.status ?? 'open',
    visitId: observation?.visitId ?? null,
    assignedTo: observation?.assignedTo ?? null,
    dueDate: dateInputValue(observation?.dueDate),
    buildingId: observation?.buildingId ?? null,
    floorId: observation?.floorId ?? null,
    zoneId: observation?.zoneId ?? null,
    roomId: observation?.roomId ?? null,
    lotId: observation?.lotId ?? null,
  };
}

export function ObservationFormDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  observation,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly observation?: ObservationRecord;
}) {
  const t = useTranslations('observations');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const structure = useStructure(tenantId, projectId);
  const members = useProjectMembers(tenantId, projectId);
  const createObservation = useCreateObservation(tenantId, projectId);
  const updateObservation = useUpdateObservation(tenantId, projectId);
  const isEdit = Boolean(observation);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ObservationFormInput, unknown, ObservationFormOutput>({
    resolver: zodResolver(observationFormSchema),
    defaultValues: observationDefaults(observation),
  });

  useEffect(() => {
    if (open) {
      reset(observationDefaults(observation));
    }
  }, [open, observation, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const payload = {
      reference: values.reference,
      title: values.title,
      description: nullIfEmpty(values.description),
      severity: values.severity,
      visitId: values.visitId ?? null,
      assignedTo: values.assignedTo ?? null,
      dueDate: values.dueDate || null,
      buildingId: values.buildingId ?? null,
      floorId: values.floorId ?? null,
      zoneId: values.zoneId ?? null,
      roomId: values.roomId ?? null,
      lotId: values.lotId ?? null,
    };
    try {
      if (observation) {
        await updateObservation.mutateAsync({
          observationId: observation.id,
          input: { ...payload, status: values.status },
        });
        toast.success(t('updated'));
      } else {
        await createObservation.mutateAsync(payload);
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
        className="max-h-[90vh] max-w-3xl overflow-y-auto"
        closeLabel={common('close')}
      >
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
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="observation-reference">{t('fields.reference')}</Label>
              <Input
                id="observation-reference"
                dir="ltr"
                autoComplete="off"
                {...register('reference')}
              />
              <FieldError>{errors.reference ? t('fields.referenceHint') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="observation-title">{t('fields.title')}</Label>
              <Input id="observation-title" {...register('title')} />
              <FieldError>{errors.title ? common('required') : null}</FieldError>
            </Field>
            <Field>
              <Label>{t('fields.severity')}</Label>
              <Controller
                control={control}
                name="severity"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.severity')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {OBSERVATION_SEVERITIES.map((severity) => (
                        <SelectItem key={severity} value={severity}>
                          {t(`severities.${severity}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            {isEdit ? (
              <Field>
                <Label>{t('fields.status')}</Label>
                <Controller
                  control={control}
                  name="status"
                  render={({ field }) => (
                    <Select value={field.value ?? 'open'} onValueChange={field.onChange}>
                      <SelectTrigger aria-label={t('fields.status')}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {OBSERVATION_STATUSES.map((status) => (
                          <SelectItem key={status} value={status}>
                            {t(`statuses.${status}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
            ) : (
              <Field>
                <Label htmlFor="observation-due-date">{t('fields.dueDate')}</Label>
                <Input id="observation-due-date" type="date" {...register('dueDate')} />
              </Field>
            )}
          </div>

          {isEdit ? (
            <Field>
              <Label htmlFor="observation-due-date">{t('fields.dueDate')}</Label>
              <Input id="observation-due-date" type="date" {...register('dueDate')} />
            </Field>
          ) : null}

          <MemberSelect
            label={t('fields.assignedTo')}
            value={watch('assignedTo')}
            onChange={(value) => setValue('assignedTo', value)}
            members={members.data?.items ?? []}
            noneLabel={t('fields.unassigned')}
          />

          <HierarchySelects
            structure={structure.data?.structure}
            value={{
              buildingId: watch('buildingId'),
              floorId: watch('floorId'),
              zoneId: watch('zoneId'),
              roomId: watch('roomId'),
              lotId: watch('lotId'),
            }}
            onChange={(next) => {
              setValue('buildingId', next.buildingId ?? null);
              setValue('floorId', next.floorId ?? null);
              setValue('zoneId', next.zoneId ?? null);
              setValue('roomId', next.roomId ?? null);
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

          <Field>
            <Label htmlFor="observation-description">{t('fields.description')}</Label>
            <Textarea id="observation-description" rows={3} {...register('description')} />
          </Field>

          <FieldError>{errors.root?.message}</FieldError>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {common('cancel')}
            </Button>
            <Button
              type="submit"
              disabled={createObservation.isPending || updateObservation.isPending}
            >
              {isEdit ? common('save') : common('create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type SnagFormInput = z.input<typeof createSnagSchema>;
type SnagFormOutput = z.output<typeof createSnagSchema>;

function snagDefaults(snag: SnagRecord | undefined): SnagFormInput {
  return {
    reference: snag?.reference ?? '',
    title: snag?.title ?? '',
    description: snag?.description ?? '',
    priority: snag?.priority ?? 'medium',
    observationId: snag?.observationId ?? null,
    assignedTo: snag?.assignedTo ?? null,
    stakeholderId: snag?.stakeholderId ?? null,
    dueDate: dateInputValue(snag?.dueDate),
    buildingId: snag?.buildingId ?? null,
    floorId: snag?.floorId ?? null,
    zoneId: snag?.zoneId ?? null,
    roomId: snag?.roomId ?? null,
    lotId: snag?.lotId ?? null,
  };
}

export function SnagFormDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  snag,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly snag?: SnagRecord;
}) {
  const t = useTranslations('snags');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const structure = useStructure(tenantId, projectId);
  const members = useProjectMembers(tenantId, projectId);
  const stakeholders = useStakeholders(open ? tenantId : undefined, {
    active: true,
    pageSize: 100,
  });
  const createSnag = useCreateSnag(tenantId, projectId);
  const updateSnag = useUpdateSnag(tenantId, projectId);
  const isEdit = Boolean(snag);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<SnagFormInput, unknown, SnagFormOutput>({
    resolver: zodResolver(createSnagSchema),
    defaultValues: snagDefaults(snag),
  });

  useEffect(() => {
    if (open) {
      reset(snagDefaults(snag));
    }
  }, [open, snag, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const payload = {
      reference: values.reference,
      title: values.title,
      description: nullIfEmpty(values.description),
      priority: values.priority,
      observationId: values.observationId ?? null,
      assignedTo: values.assignedTo ?? null,
      stakeholderId: values.stakeholderId ?? null,
      dueDate: values.dueDate || null,
      buildingId: values.buildingId ?? null,
      floorId: values.floorId ?? null,
      zoneId: values.zoneId ?? null,
      roomId: values.roomId ?? null,
      lotId: values.lotId ?? null,
    };
    try {
      if (snag) {
        await updateSnag.mutateAsync({ snagId: snag.id, input: payload });
        toast.success(t('updated'));
      } else {
        await createSnag.mutateAsync(payload);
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
        className="max-h-[90vh] max-w-3xl overflow-y-auto"
        closeLabel={common('close')}
      >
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
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="snag-reference">{t('fields.reference')}</Label>
              <Input id="snag-reference" dir="ltr" autoComplete="off" {...register('reference')} />
              <FieldError>{errors.reference ? t('fields.referenceHint') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="snag-title">{t('fields.title')}</Label>
              <Input id="snag-title" {...register('title')} />
              <FieldError>{errors.title ? common('required') : null}</FieldError>
            </Field>
            <Field>
              <Label>{t('fields.priority')}</Label>
              <Controller
                control={control}
                name="priority"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.priority')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SNAG_PRIORITIES.map((priority) => (
                        <SelectItem key={priority} value={priority}>
                          {t(`priorities.${priority}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label htmlFor="snag-due-date">{t('fields.dueDate')}</Label>
              <Input id="snag-due-date" type="date" {...register('dueDate')} />
            </Field>
          </div>

          <MemberSelect
            label={t('fields.assignedTo')}
            value={watch('assignedTo')}
            onChange={(value) => setValue('assignedTo', value)}
            members={members.data?.items ?? []}
            noneLabel={t('fields.unassigned')}
          />

          <StakeholderSelect
            label={t('fields.company')}
            value={watch('stakeholderId')}
            onChange={(value) => setValue('stakeholderId', value)}
            stakeholders={stakeholders.data?.items ?? []}
            noneLabel={t('fields.companyNone')}
          />

          <HierarchySelects
            structure={structure.data?.structure}
            value={{
              buildingId: watch('buildingId'),
              floorId: watch('floorId'),
              zoneId: watch('zoneId'),
              roomId: watch('roomId'),
              lotId: watch('lotId'),
            }}
            onChange={(next) => {
              setValue('buildingId', next.buildingId ?? null);
              setValue('floorId', next.floorId ?? null);
              setValue('zoneId', next.zoneId ?? null);
              setValue('roomId', next.roomId ?? null);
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

          <Field>
            <Label htmlFor="snag-description">{t('fields.description')}</Label>
            <Textarea id="snag-description" rows={3} {...register('description')} />
          </Field>

          <FieldError>{errors.root?.message}</FieldError>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {common('cancel')}
            </Button>
            <Button type="submit" disabled={createSnag.isPending || updateSnag.isPending}>
              {isEdit ? common('save') : common('create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface ChecklistRow {
  readonly key: string;
  readonly label: string;
  readonly result: 'pass' | 'fail' | 'na' | '';
  readonly comment: string;
}

let checklistKeySeed = 0;

function nextChecklistKey(): string {
  checklistKeySeed += 1;
  return `checklist-${checklistKeySeed}`;
}

function checklistRows(check: QualityCheckRecord | undefined): ChecklistRow[] {
  if (!check || check.checklist.length === 0) {
    return [{ key: nextChecklistKey(), label: '', result: '', comment: '' }];
  }
  return check.checklist.map((item) => {
    const record = item as { label?: unknown; result?: unknown; comment?: unknown };
    return {
      key: nextChecklistKey(),
      label: typeof record.label === 'string' ? record.label : '',
      result:
        record.result === 'pass' || record.result === 'fail' || record.result === 'na'
          ? record.result
          : '',
      comment: typeof record.comment === 'string' ? record.comment : '',
    };
  });
}

type QualityFormInput = z.input<typeof createQualityCheckSchema>;
type QualityFormOutput = z.output<typeof createQualityCheckSchema>;

function qualityDefaults(check: QualityCheckRecord | undefined): QualityFormInput {
  return {
    reference: check?.reference ?? '',
    title: check?.title ?? '',
    result: check?.result ?? 'pending',
    status: check?.status ?? 'planned',
    checkedAt: dateInputValue(check?.checkedAt),
    inspectorId: check?.inspectorId ?? null,
    notes: check?.notes ?? '',
    buildingId: check?.buildingId ?? null,
    floorId: check?.floorId ?? null,
    zoneId: check?.zoneId ?? null,
    roomId: check?.roomId ?? null,
    lotId: check?.lotId ?? null,
  };
}

export function QualityCheckFormDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  qualityCheck,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly qualityCheck?: QualityCheckRecord;
}) {
  const t = useTranslations('quality');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const structure = useStructure(tenantId, projectId);
  const members = useProjectMembers(tenantId, projectId);
  const createCheck = useCreateQualityCheck(tenantId, projectId);
  const updateCheck = useUpdateQualityCheck(tenantId, projectId);
  const isEdit = Boolean(qualityCheck);
  const [rows, setRows] = useState<ChecklistRow[]>(() => checklistRows(qualityCheck));

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<QualityFormInput, unknown, QualityFormOutput>({
    resolver: zodResolver(createQualityCheckSchema),
    defaultValues: qualityDefaults(qualityCheck),
  });

  useEffect(() => {
    if (open) {
      reset(qualityDefaults(qualityCheck));
      setRows(checklistRows(qualityCheck));
    }
  }, [open, qualityCheck, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const checklist = rows
      .filter((row) => row.label.trim().length > 0)
      .map((row) => ({
        label: row.label.trim(),
        result: row.result || undefined,
        comment: nullIfEmpty(row.comment),
      }));
    const payload = {
      reference: values.reference,
      title: values.title,
      checklist,
      result: values.result,
      status: values.status,
      checkedAt: values.checkedAt || null,
      inspectorId: values.inspectorId ?? null,
      notes: nullIfEmpty(values.notes),
      buildingId: values.buildingId ?? null,
      floorId: values.floorId ?? null,
      zoneId: values.zoneId ?? null,
      roomId: values.roomId ?? null,
      lotId: values.lotId ?? null,
    };
    try {
      if (qualityCheck) {
        await updateCheck.mutateAsync({ qualityCheckId: qualityCheck.id, input: payload });
        toast.success(t('updated'));
      } else {
        await createCheck.mutateAsync(payload);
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
        className="max-h-[90vh] max-w-3xl overflow-y-auto"
        closeLabel={common('close')}
      >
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
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="quality-reference">{t('fields.reference')}</Label>
              <Input
                id="quality-reference"
                dir="ltr"
                autoComplete="off"
                {...register('reference')}
              />
              <FieldError>{errors.reference ? t('fields.referenceHint') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="quality-title">{t('fields.title')}</Label>
              <Input id="quality-title" {...register('title')} />
              <FieldError>{errors.title ? common('required') : null}</FieldError>
            </Field>
            <Field>
              <Label>{t('fields.result')}</Label>
              <Controller
                control={control}
                name="result"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.result')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {QUALITY_CHECK_RESULTS.map((result) => (
                        <SelectItem key={result} value={result}>
                          {t(`results.${result}`)}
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
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.status')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {QUALITY_CHECK_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>
                          {t(`statuses.${status}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label htmlFor="quality-checked-at">{t('fields.checkedAt')}</Label>
              <Input id="quality-checked-at" type="date" {...register('checkedAt')} />
            </Field>
            <MemberSelect
              label={t('fields.inspector')}
              value={watch('inspectorId')}
              onChange={(value) => setValue('inspectorId', value)}
              members={members.data?.items ?? []}
              noneLabel={t('fields.none')}
            />
          </div>

          <HierarchySelects
            structure={structure.data?.structure}
            value={{
              buildingId: watch('buildingId'),
              floorId: watch('floorId'),
              zoneId: watch('zoneId'),
              roomId: watch('roomId'),
              lotId: watch('lotId'),
            }}
            onChange={(next) => {
              setValue('buildingId', next.buildingId ?? null);
              setValue('floorId', next.floorId ?? null);
              setValue('zoneId', next.zoneId ?? null);
              setValue('roomId', next.roomId ?? null);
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

          <section aria-labelledby="checklist-heading" className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 id="checklist-heading" className="text-sm font-semibold">
                {t('checklistTitle')}
              </h3>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setRows((current) => [
                    ...current,
                    { key: nextChecklistKey(), label: '', result: '', comment: '' },
                  ])
                }
              >
                <Plus aria-hidden="true" />
                {t('addChecklistItem')}
              </Button>
            </div>
            <div className="space-y-2">
              {rows.map((row) => (
                <div
                  key={row.key}
                  className="grid gap-2 rounded-md border border-border p-2 sm:grid-cols-[1fr_10rem_1fr_auto]"
                >
                  <Input
                    value={row.label}
                    aria-label={t('fields.checklistLabel')}
                    placeholder={t('fields.checklistLabel')}
                    onChange={(event) =>
                      setRows((current) =>
                        current.map((item) =>
                          item.key === row.key ? { ...item, label: event.target.value } : item,
                        ),
                      )
                    }
                  />
                  <Select
                    value={row.result || 'none'}
                    onValueChange={(value) =>
                      setRows((current) =>
                        current.map((item) =>
                          item.key === row.key
                            ? {
                                ...item,
                                result: value === 'none' ? '' : (value as 'pass' | 'fail' | 'na'),
                              }
                            : item,
                        ),
                      )
                    }
                  >
                    <SelectTrigger aria-label={t('fields.checklistResult')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t('fields.checklistResultNone')}</SelectItem>
                      <SelectItem value="pass">{t('checklistResults.pass')}</SelectItem>
                      <SelectItem value="fail">{t('checklistResults.fail')}</SelectItem>
                      <SelectItem value="na">{t('checklistResults.na')}</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input
                    value={row.comment}
                    aria-label={t('fields.checklistComment')}
                    placeholder={t('fields.checklistComment')}
                    onChange={(event) =>
                      setRows((current) =>
                        current.map((item) =>
                          item.key === row.key ? { ...item, comment: event.target.value } : item,
                        ),
                      )
                    }
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={t('removeChecklistItem')}
                    onClick={() =>
                      setRows((current) =>
                        current.length > 1
                          ? current.filter((item) => item.key !== row.key)
                          : current,
                      )
                    }
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              ))}
            </div>
          </section>

          <Field>
            <Label htmlFor="quality-notes">{t('fields.notes')}</Label>
            <Textarea id="quality-notes" rows={3} {...register('notes')} />
          </Field>

          <FieldError>{errors.root?.message}</FieldError>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {common('cancel')}
            </Button>
            <Button type="submit" disabled={createCheck.isPending || updateCheck.isPending}>
              {isEdit ? common('save') : common('create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type LabTestFormInput = z.input<typeof createLabTestSchema>;
type LabTestFormOutput = z.output<typeof createLabTestSchema>;

interface MeasurementRow {
  readonly key: string;
  readonly label: string;
  readonly value: string;
  readonly unit: string;
  readonly requirement: string;
  readonly compliant: '' | 'true' | 'false';
}

let measurementKeySeed = 0;

function nextMeasurementKey(): string {
  measurementKeySeed += 1;
  return `measurement-${measurementKeySeed}`;
}

function measurementRows(labTest: LabTestRecord | undefined): MeasurementRow[] {
  if (!labTest || labTest.measurements.length === 0) {
    return [
      {
        key: nextMeasurementKey(),
        label: '',
        value: '',
        unit: '',
        requirement: '',
        compliant: '',
      },
    ];
  }
  return labTest.measurements.map((item) => {
    const record = item as {
      label?: unknown;
      value?: unknown;
      unit?: unknown;
      requirement?: unknown;
      compliant?: unknown;
    };
    return {
      key: nextMeasurementKey(),
      label: typeof record.label === 'string' ? record.label : '',
      value:
        typeof record.value === 'string' || typeof record.value === 'number'
          ? String(record.value)
          : '',
      unit: typeof record.unit === 'string' ? record.unit : '',
      requirement: typeof record.requirement === 'string' ? record.requirement : '',
      compliant: record.compliant === true ? 'true' : record.compliant === false ? 'false' : '',
    };
  });
}

function labTestDefaults(labTest: LabTestRecord | undefined): LabTestFormInput {
  return {
    reference: labTest?.reference ?? '',
    title: labTest?.title ?? '',
    testType: labTest?.testType ?? 'concrete',
    sampleReference: labTest?.sampleReference ?? '',
    sampledAt: dateInputValue(labTest?.sampledAt),
    testedAt: dateInputValue(labTest?.testedAt),
    laboratoryId: labTest?.laboratoryId ?? null,
    result: labTest?.result ?? 'pending',
    certificateDocumentId: labTest?.certificateDocumentId ?? null,
    notes: labTest?.notes ?? '',
    buildingId: labTest?.buildingId ?? null,
    floorId: labTest?.floorId ?? null,
    zoneId: labTest?.zoneId ?? null,
    roomId: labTest?.roomId ?? null,
    lotId: labTest?.lotId ?? null,
  };
}

export function LabTestFormDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  labTest,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly labTest?: LabTestRecord;
}) {
  const t = useTranslations('labTests');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const structure = useStructure(tenantId, projectId);
  const stakeholders = useStakeholders(tenantId, { active: true, pageSize: 100 });
  const documents = useDocuments(tenantId, projectId, { pageSize: 100 });
  const createLabTest = useCreateLabTest(tenantId, projectId);
  const updateLabTest = useUpdateLabTest(tenantId, projectId);
  const isEdit = Boolean(labTest);
  const [rows, setRows] = useState<MeasurementRow[]>(() => measurementRows(labTest));

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<LabTestFormInput, unknown, LabTestFormOutput>({
    resolver: zodResolver(createLabTestSchema),
    defaultValues: labTestDefaults(labTest),
  });

  useEffect(() => {
    if (open) {
      reset(labTestDefaults(labTest));
      setRows(measurementRows(labTest));
    }
  }, [open, labTest, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const measurements = rows
      .filter((row) => row.label.trim().length > 0 && row.value.trim().length > 0)
      .map((row) => ({
        label: row.label.trim(),
        value: row.value.trim(),
        unit: nullIfEmpty(row.unit),
        requirement: nullIfEmpty(row.requirement),
        compliant: row.compliant === '' ? undefined : row.compliant === 'true',
      }));
    const payload = {
      reference: values.reference,
      title: values.title,
      testType: values.testType,
      sampleReference: nullIfEmpty(values.sampleReference),
      sampledAt: values.sampledAt || null,
      testedAt: values.testedAt || null,
      laboratoryId: values.laboratoryId ?? null,
      result: values.result,
      measurements,
      certificateDocumentId: values.certificateDocumentId ?? null,
      notes: nullIfEmpty(values.notes),
      buildingId: values.buildingId ?? null,
      floorId: values.floorId ?? null,
      zoneId: values.zoneId ?? null,
      roomId: values.roomId ?? null,
      lotId: values.lotId ?? null,
    };
    try {
      if (labTest) {
        await updateLabTest.mutateAsync({ labTestId: labTest.id, input: payload });
        toast.success(t('updated'));
      } else {
        await createLabTest.mutateAsync(payload);
        toast.success(t('created'));
      }
      onOpenChange(false);
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  const laboratories = (stakeholders.data?.items ?? []).filter(
    (stakeholder) => stakeholder.type === 'laboratory',
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] max-w-3xl overflow-y-auto"
        closeLabel={common('close')}
      >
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
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="lab-test-reference">{t('fields.reference')}</Label>
              <Input
                id="lab-test-reference"
                dir="ltr"
                autoComplete="off"
                {...register('reference')}
              />
              <FieldError>{errors.reference ? t('fields.referenceHint') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="lab-test-title">{t('fields.title')}</Label>
              <Input id="lab-test-title" {...register('title')} />
              <FieldError>{errors.title ? common('required') : null}</FieldError>
            </Field>
            <Field>
              <Label>{t('fields.testType')}</Label>
              <Controller
                control={control}
                name="testType"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.testType')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LAB_TEST_TYPES.map((testType) => (
                        <SelectItem key={testType} value={testType}>
                          {t(`types.${testType}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label>{t('fields.result')}</Label>
              <Controller
                control={control}
                name="result"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.result')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LAB_TEST_RESULTS.map((result) => (
                        <SelectItem key={result} value={result}>
                          {t(`results.${result}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label htmlFor="lab-test-sample">{t('fields.sampleReference')}</Label>
              <Input
                id="lab-test-sample"
                dir="ltr"
                autoComplete="off"
                {...register('sampleReference')}
              />
            </Field>
            <Field>
              <Label htmlFor="lab-test-sampled-at">{t('fields.sampledAt')}</Label>
              <Input id="lab-test-sampled-at" type="date" {...register('sampledAt')} />
            </Field>
            <Field>
              <Label htmlFor="lab-test-tested-at">{t('fields.testedAt')}</Label>
              <Input id="lab-test-tested-at" type="date" {...register('testedAt')} />
              <FieldError>{errors.testedAt ? t('dateOrder') : null}</FieldError>
            </Field>
            <StakeholderSelect
              label={t('fields.laboratory')}
              value={watch('laboratoryId')}
              onChange={(value) => setValue('laboratoryId', value)}
              stakeholders={laboratories}
              noneLabel={t('fields.none')}
            />
            <Field className="sm:col-span-2">
              <Label>{t('fields.certificate')}</Label>
              <Controller
                control={control}
                name="certificateDocumentId"
                render={({ field }) => (
                  <Select
                    value={field.value ?? 'none'}
                    onValueChange={(next) => field.onChange(next === 'none' ? null : next)}
                  >
                    <SelectTrigger aria-label={t('fields.certificate')}>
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
          </div>

          <HierarchySelects
            structure={structure.data?.structure}
            value={{
              buildingId: watch('buildingId'),
              floorId: watch('floorId'),
              zoneId: watch('zoneId'),
              roomId: watch('roomId'),
              lotId: watch('lotId'),
            }}
            onChange={(next) => {
              setValue('buildingId', next.buildingId ?? null);
              setValue('floorId', next.floorId ?? null);
              setValue('zoneId', next.zoneId ?? null);
              setValue('roomId', next.roomId ?? null);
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

          <section aria-labelledby="measurements-heading" className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 id="measurements-heading" className="text-sm font-semibold">
                {t('measurementsTitle')}
              </h3>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setRows((current) => [
                    ...current,
                    {
                      key: nextMeasurementKey(),
                      label: '',
                      value: '',
                      unit: '',
                      requirement: '',
                      compliant: '',
                    },
                  ])
                }
              >
                <Plus aria-hidden="true" />
                {t('addMeasurement')}
              </Button>
            </div>
            <div className="space-y-2">
              {rows.map((row) => (
                <div
                  key={row.key}
                  className="grid gap-2 rounded-md border border-border p-2 sm:grid-cols-[1fr_7rem_5rem_1fr_9rem_auto]"
                >
                  <Input
                    value={row.label}
                    aria-label={t('measurementLabel')}
                    placeholder={t('measurementLabel')}
                    onChange={(event) =>
                      setRows((current) =>
                        current.map((item) =>
                          item.key === row.key ? { ...item, label: event.target.value } : item,
                        ),
                      )
                    }
                  />
                  <Input
                    value={row.value}
                    aria-label={t('measurementValue')}
                    placeholder={t('measurementValue')}
                    onChange={(event) =>
                      setRows((current) =>
                        current.map((item) =>
                          item.key === row.key ? { ...item, value: event.target.value } : item,
                        ),
                      )
                    }
                  />
                  <Input
                    value={row.unit}
                    aria-label={t('measurementUnit')}
                    placeholder={t('measurementUnit')}
                    onChange={(event) =>
                      setRows((current) =>
                        current.map((item) =>
                          item.key === row.key ? { ...item, unit: event.target.value } : item,
                        ),
                      )
                    }
                  />
                  <Input
                    value={row.requirement}
                    aria-label={t('measurementRequirement')}
                    placeholder={t('measurementRequirement')}
                    onChange={(event) =>
                      setRows((current) =>
                        current.map((item) =>
                          item.key === row.key
                            ? { ...item, requirement: event.target.value }
                            : item,
                        ),
                      )
                    }
                  />
                  <Select
                    value={row.compliant || 'unknown'}
                    onValueChange={(value) =>
                      setRows((current) =>
                        current.map((item) =>
                          item.key === row.key
                            ? {
                                ...item,
                                compliant: value === 'unknown' ? '' : (value as 'true' | 'false'),
                              }
                            : item,
                        ),
                      )
                    }
                  >
                    <SelectTrigger aria-label={t('measurementCompliant')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unknown">{t('compliantUnknown')}</SelectItem>
                      <SelectItem value="true">{t('compliantYes')}</SelectItem>
                      <SelectItem value="false">{t('compliantNo')}</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={t('removeMeasurement')}
                    onClick={() =>
                      setRows((current) =>
                        current.length > 1
                          ? current.filter((item) => item.key !== row.key)
                          : current,
                      )
                    }
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              ))}
            </div>
          </section>

          <Field>
            <Label htmlFor="lab-test-notes">{t('fields.notes')}</Label>
            <Textarea id="lab-test-notes" rows={3} {...register('notes')} />
          </Field>

          <FieldError>{errors.root?.message}</FieldError>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {common('cancel')}
            </Button>
            <Button type="submit" disabled={createLabTest.isPending || updateLabTest.isPending}>
              {isEdit ? common('save') : common('create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const TRANSITIONS: Readonly<Record<SnagStatus, readonly SnagStatus[]>> = {
  open: ['raised', 'closed'],
  raised: ['verified', 'closed'],
  verified: ['closed'],
  closed: ['open'],
};

export function SnagDetailDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  snag,
  canClose,
  canUpload,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly snag: SnagRecord | null;
  readonly canClose: boolean;
  readonly canUpload: boolean;
}) {
  const t = useTranslations('snags');
  const common = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const photos = useSnagPhotos(tenantId, projectId, open ? (snag?.id ?? undefined) : undefined);
  const transitionSnag = useTransitionSnag(tenantId, projectId);
  const createPhoto = useCreatePhoto(tenantId, projectId);
  const [note, setNote] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofCaption, setProofCaption] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (open) {
      setNote('');
      setProofFile(null);
      setProofCaption('');
      setError(null);
    }
  }, [open, snag?.id]);

  if (!snag) {
    return null;
  }

  const proofPhotos = (photos.data?.items ?? []).filter((photo) => photo.role === 'proof');
  const hasProof = proofPhotos.length > 0;
  const transitions = TRANSITIONS[snag.status];

  const runTransition = async (status: SnagStatus) => {
    setError(null);
    try {
      await transitionSnag.mutateAsync({
        snagId: snag.id,
        status,
        note: nullIfEmpty(note) ?? undefined,
      });
      toast.success(t(`transitioned.${status}`));
      setNote('');
    } catch (transitionError) {
      setError(errorMessage(transitionError));
    }
  };

  const uploadProof = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!proofFile) {
      setError(t('chooseProofFile'));
      return;
    }
    setError(null);
    try {
      const file = await uploadProjectFile(tenantId, projectId, proofFile);
      await createPhoto.mutateAsync({
        fileId: file.id,
        snagId: snag.id,
        role: 'proof',
        caption: nullIfEmpty(proofCaption),
      });
      toast.success(t('proofUploaded'));
      setProofFile(null);
      setProofCaption('');
    } catch (uploadError) {
      setError(errorMessage(uploadError));
    }
  };

  const downloadPhoto = async (fileId: string) => {
    setDownloading(true);
    try {
      const { download } = await apiFetch<{ download: { url: string } }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/files/${fileId}/download`,
      );
      const anchor = window.document.createElement('a');
      anchor.href = download.url;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.click();
    } catch (downloadError) {
      toast.error(errorMessage(downloadError));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] max-w-3xl overflow-y-auto"
        closeLabel={common('close')}
      >
        <DialogHeader>
          <DialogTitle>{snag.title}</DialogTitle>
          <DialogDescription>
            {snag.reference} — {t(`priorities.${snag.priority}`)}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={statusTone(snag.status)}>{t(`statuses.${snag.status}`)}</Badge>
            {snag.dueDate ? (
              <Badge variant="outline">
                {t('dueOn', { date: formatDate(snag.dueDate, locale) })}
              </Badge>
            ) : null}
            {snag.status !== 'closed' && snag.dueDate && new Date(snag.dueDate) < new Date() ? (
              <Badge variant="destructive">{t('overdue')}</Badge>
            ) : null}
          </div>

          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">{t('fields.updatedAt')}</dt>
              <dd>{formatDateTime(snag.updatedAt, locale)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t('fields.raisedAt')}</dt>
              <dd>{formatDateTime(snag.raisedAt, locale)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t('fields.verifiedAt')}</dt>
              <dd>{formatDateTime(snag.verifiedAt, locale)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t('fields.closedAt')}</dt>
              <dd>{formatDateTime(snag.closedAt, locale)}</dd>
            </div>
          </dl>

          {snag.description ? (
            <p className="rounded-md border border-border bg-muted/30 p-3 text-sm">
              {snag.description}
            </p>
          ) : null}

          <section aria-labelledby="proof-heading" className="space-y-2">
            <h3 id="proof-heading" className="text-sm font-semibold">
              {t('proofTitle')}
            </h3>
            {photos.isPending ? <Skeleton className="h-16 w-full" /> : null}
            {!photos.isPending && proofPhotos.length === 0 ? (
              <p className="rounded-md border border-dashed border-border px-3 py-4 text-sm text-muted-foreground">
                {t('noProof')}
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-md border border-border">
                {proofPhotos.map((photo) => (
                  <li key={photo.id} className="flex flex-wrap items-center gap-2 p-3">
                    <ShieldCheck className="size-4 text-success" aria-hidden="true" />
                    <span className="text-sm">{photo.caption ?? t('proof')}</span>
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(photo.createdAt, locale)}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="ms-auto"
                      disabled={downloading}
                      onClick={() => {
                        void downloadPhoto(photo.fileId);
                      }}
                    >
                      <Download aria-hidden="true" />
                      {t('download')}
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            {canUpload ? (
              <form
                onSubmit={(event) => {
                  void uploadProof(event);
                }}
                className="space-y-3 rounded-md border border-border bg-muted/20 p-3"
              >
                <p className="text-sm font-medium">{t('uploadProofTitle')}</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field>
                    <Label htmlFor="snag-proof-file">{t('proofFile')}</Label>
                    <Input
                      id="snag-proof-file"
                      type="file"
                      accept="image/*"
                      onChange={(event) => setProofFile(event.target.files?.[0] ?? null)}
                    />
                  </Field>
                  <Field>
                    <Label htmlFor="snag-proof-caption">{t('proofCaption')}</Label>
                    <Input
                      id="snag-proof-caption"
                      value={proofCaption}
                      onChange={(event) => setProofCaption(event.target.value)}
                    />
                  </Field>
                </div>
                <Button type="submit" size="sm" disabled={createPhoto.isPending}>
                  <FileUp aria-hidden="true" />
                  {t('uploadProof')}
                </Button>
              </form>
            ) : null}
          </section>

          {canClose ? (
            <section aria-labelledby="transitions-heading" className="space-y-2">
              <h3 id="transitions-heading" className="text-sm font-semibold">
                {t('transitionsTitle')}
              </h3>
              <Field>
                <Label htmlFor="snag-transition-note">{t('fields.transitionNote')}</Label>
                <Textarea
                  id="snag-transition-note"
                  rows={2}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
              </Field>
              <div className="flex flex-wrap gap-2">
                {transitions.map((status) => {
                  const disabled = transitionSnag.isPending || (status === 'closed' && !hasProof);
                  return (
                    <Button
                      key={status}
                      type="button"
                      size="sm"
                      variant={status === 'closed' ? 'destructive' : 'outline'}
                      disabled={disabled}
                      onClick={() => {
                        void runTransition(status);
                      }}
                    >
                      {status === 'closed' ? (
                        <CheckCircle2 aria-hidden="true" />
                      ) : status === 'open' ? (
                        <RotateCcw aria-hidden="true" />
                      ) : (
                        <CircleDot aria-hidden="true" />
                      )}
                      {t(`actions.${status}`)}
                    </Button>
                  );
                })}
              </div>
              {!hasProof && transitions.includes('closed') ? (
                <p className="text-xs text-muted-foreground">{t('proofRequiredToClose')}</p>
              ) : null}
            </section>
          ) : null}

          <FieldError>{error}</FieldError>
        </div>
      </DialogContent>
    </Dialog>
  );
}
