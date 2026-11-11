'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { createScheduleActivitySchema, createScheduleDependencySchema } from '@p01/schemas';
import { DEPENDENCY_TYPES, SCHEDULE_ACTIVITY_STATUSES } from '@p01/shared';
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
import {
  useCreateScheduleActivity,
  useCreateScheduleDependency,
  useUpdateScheduleActivity,
} from '@/lib/mutations';
import type { ProjectStructure, ScheduleActivityRecord } from '@/lib/types';
import { dateInputValue, HierarchySelects, nullIfEmpty } from '@/components/p2/form-fields';

type ActivityFormInput = z.input<typeof createScheduleActivitySchema>;
type ActivityFormOutput = z.output<typeof createScheduleActivitySchema>;
type DependencyFormInput = z.input<typeof createScheduleDependencySchema>;
type DependencyFormOutput = z.output<typeof createScheduleDependencySchema>;

function activityDefaults(activity: ScheduleActivityRecord | undefined): ActivityFormInput {
  const today = new Date().toISOString().slice(0, 10);
  return {
    code: activity?.code ?? '',
    name: activity?.name ?? '',
    description: activity?.description ?? '',
    parentId: activity?.parentId ?? null,
    lotId: activity?.lotId ?? null,
    buildingId: activity?.buildingId ?? null,
    floorId: activity?.floorId ?? null,
    roomId: activity?.roomId ?? null,
    startDate: dateInputValue(activity?.startDate) || today,
    endDate: dateInputValue(activity?.endDate) || today,
    progress: activity?.progress ?? '0',
    status: activity?.status ?? 'not_started',
    isMilestone: activity?.isMilestone ?? false,
    sortOrder: activity?.sortOrder ?? 0,
  };
}

export function ActivityFormDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  activity,
  activities,
  structure,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly activity?: ScheduleActivityRecord;
  readonly activities: readonly ScheduleActivityRecord[];
  readonly structure: ProjectStructure | undefined;
}) {
  const t = useTranslations('planning');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createActivity = useCreateScheduleActivity(tenantId, projectId);
  const updateActivity = useUpdateScheduleActivity(tenantId, projectId);
  const isEdit = Boolean(activity);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    setError,
    formState: { errors },
  } = useForm<ActivityFormInput, unknown, ActivityFormOutput>({
    resolver: zodResolver(createScheduleActivitySchema),
    defaultValues: activityDefaults(activity),
  });

  useEffect(() => {
    if (open) {
      reset(activityDefaults(activity));
    }
  }, [open, activity, reset]);

  const hierarchy = {
    buildingId: watch('buildingId') ?? null,
    floorId: watch('floorId') ?? null,
    zoneId: null,
    roomId: watch('roomId') ?? null,
    lotId: watch('lotId') ?? null,
  };

  const onSubmit = handleSubmit(async (values) => {
    const payload = {
      code: values.code,
      name: values.name,
      description: nullIfEmpty(values.description),
      parentId: values.parentId ?? null,
      lotId: values.lotId ?? null,
      buildingId: values.buildingId ?? null,
      floorId: values.floorId ?? null,
      roomId: values.roomId ?? null,
      startDate: values.startDate,
      endDate: values.endDate,
      progress: values.progress,
      status: values.status,
      isMilestone: values.isMilestone,
      sortOrder: values.sortOrder,
    };
    try {
      if (activity) {
        await updateActivity.mutateAsync({ activityId: activity.id, input: payload });
        toast.success(t('updated'));
      } else {
        await createActivity.mutateAsync(payload);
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
              <Label htmlFor="activity-code">{t('fields.code')}</Label>
              <Input id="activity-code" dir="ltr" autoComplete="off" {...register('code')} />
              <FieldError>{errors.code ? t('fields.codeHint') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="activity-name">{t('fields.name')}</Label>
              <Input id="activity-name" {...register('name')} />
              <FieldError>{errors.name ? t('fields.required') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="activity-start">{t('fields.startDate')}</Label>
              <Input id="activity-start" type="date" dir="ltr" {...register('startDate')} />
            </Field>
            <Field>
              <Label htmlFor="activity-end">{t('fields.endDate')}</Label>
              <Input id="activity-end" type="date" dir="ltr" {...register('endDate')} />
              <FieldError>{errors.endDate ? t('fields.dateOrder') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="activity-progress">{t('fields.progress')}</Label>
              <Input
                id="activity-progress"
                type="number"
                min={0}
                max={100}
                step="0.01"
                dir="ltr"
                {...register('progress')}
              />
            </Field>
            <Field>
              <Label>{t('fields.status')}</Label>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value ?? 'not_started'} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.status')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SCHEDULE_ACTIVITY_STATUSES.map((status) => (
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
              <Label>{t('fields.parent')}</Label>
              <Controller
                control={control}
                name="parentId"
                render={({ field }) => (
                  <Select
                    value={field.value ?? 'none'}
                    onValueChange={(next) => field.onChange(next === 'none' ? null : next)}
                  >
                    <SelectTrigger aria-label={t('fields.parent')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t('fields.none')}</SelectItem>
                      {activities
                        .filter((candidate) => candidate.id !== activity?.id)
                        .map((candidate) => (
                          <SelectItem key={candidate.id} value={candidate.id}>
                            {candidate.code} — {candidate.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label htmlFor="activity-order">{t('fields.sortOrder')}</Label>
              <Input
                id="activity-order"
                type="number"
                min={0}
                dir="ltr"
                {...register('sortOrder', { valueAsNumber: true })}
              />
            </Field>
          </div>

          <HierarchySelects
            structure={structure}
            value={hierarchy}
            onChange={(next) => {
              setValue('buildingId', next.buildingId ?? null);
              setValue('floorId', next.floorId ?? null);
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

          <div className="flex items-center gap-2">
            <input
              id="activity-milestone"
              type="checkbox"
              className="size-4 rounded border-input accent-primary"
              {...register('isMilestone')}
            />
            <Label htmlFor="activity-milestone">{t('fields.milestone')}</Label>
          </div>

          <Field>
            <Label htmlFor="activity-description">{t('fields.description')}</Label>
            <Textarea id="activity-description" rows={3} {...register('description')} />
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
            <Button type="submit" disabled={createActivity.isPending || updateActivity.isPending}>
              {common('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function dependencyDefaults(): DependencyFormInput {
  return { predecessorId: '', successorId: '', type: 'FS', lagDays: 0 };
}

export function DependencyFormDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  activities,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly activities: readonly ScheduleActivityRecord[];
}) {
  const t = useTranslations('planning');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createDependency = useCreateScheduleDependency(tenantId, projectId);

  const {
    control,
    handleSubmit,
    reset,
    register,
    setError,
    formState: { errors },
  } = useForm<DependencyFormInput, unknown, DependencyFormOutput>({
    resolver: zodResolver(createScheduleDependencySchema),
    defaultValues: dependencyDefaults(),
  });

  useEffect(() => {
    if (open) {
      reset(dependencyDefaults());
    }
  }, [open, reset]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      await createDependency.mutateAsync({
        predecessorId: values.predecessorId,
        successorId: values.successorId,
        type: values.type,
        lagDays: values.lagDays,
      });
      toast.success(t('dependencyCreated'));
      onOpenChange(false);
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl" closeLabel={common('close')}>
        <DialogHeader>
          <DialogTitle>{t('dependencyTitle')}</DialogTitle>
          <DialogDescription>{t('dependencyDescription')}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            void onSubmit(event);
          }}
          className="space-y-4"
          noValidate
        >
          <Field>
            <Label>{t('fields.predecessor')}</Label>
            <Controller
              control={control}
              name="predecessorId"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger aria-label={t('fields.predecessor')}>
                    <SelectValue placeholder={t('fields.selectActivity')} />
                  </SelectTrigger>
                  <SelectContent>
                    {activities.map((activity) => (
                      <SelectItem key={activity.id} value={activity.id}>
                        {activity.code} — {activity.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <FieldError>{errors.predecessorId ? t('fields.required') : null}</FieldError>
          </Field>
          <Field>
            <Label>{t('fields.successor')}</Label>
            <Controller
              control={control}
              name="successorId"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger aria-label={t('fields.successor')}>
                    <SelectValue placeholder={t('fields.selectActivity')} />
                  </SelectTrigger>
                  <SelectContent>
                    {activities.map((activity) => (
                      <SelectItem key={activity.id} value={activity.id}>
                        {activity.code} — {activity.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <FieldError>{errors.successorId ? t('fields.required') : null}</FieldError>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label>{t('fields.dependencyType')}</Label>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <Select value={field.value ?? 'FS'} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.dependencyType')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DEPENDENCY_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {t(`dependencyTypes.${type}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label htmlFor="dependency-lag">{t('fields.lagDays')}</Label>
              <Input
                id="dependency-lag"
                type="number"
                dir="ltr"
                {...register('lagDays', { valueAsNumber: true })}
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
            <Button type="submit" disabled={createDependency.isPending}>
              {common('create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
