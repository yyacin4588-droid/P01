'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { createProjectSchema, type UpdateProjectInput } from '@p01/schemas';
import { PROJECT_STATUSES } from '@p01/shared';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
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
import { DiscardChangesDialog } from '@/components/forms/discard-changes-dialog';
import {
  clearFormDraft,
  focusFirstInvalidField,
  readFormDraft,
  scopedDraftKey,
  writeFormDraft,
} from '@/lib/forms';
import { useCreateProject, useUpdateProject } from '@/lib/mutations';
import type { Project } from '@/lib/types';

type ProjectFormInput = z.input<typeof createProjectSchema>;
type ProjectFormOutput = z.output<typeof createProjectSchema>;

function dateInputValue(value: string | null): string | undefined {
  return value ? value.slice(0, 10) : undefined;
}

function buildDefaults(project: Project | undefined): ProjectFormInput {
  if (!project) {
    return {
      code: '',
      name: '',
      description: '',
      clientName: '',
      clientContact: '',
      status: 'design',
      plannedStartDate: undefined,
      plannedEndDate: undefined,
      budget: undefined,
      currency: 'MAD',
      siteAddress: '',
      siteLatitude: undefined,
      siteLongitude: undefined,
    };
  }
  return {
    code: project.code,
    name: project.name,
    description: project.description ?? '',
    clientName: project.clientName ?? '',
    clientContact: project.clientContact ?? '',
    status: project.status as (typeof PROJECT_STATUSES)[number],
    plannedStartDate: dateInputValue(project.plannedStartDate),
    plannedEndDate: dateInputValue(project.plannedEndDate),
    budget: project.budget ?? undefined,
    currency: project.currency,
    siteAddress: project.siteAddress ?? '',
    siteLatitude: project.siteLatitude ?? undefined,
    siteLongitude: project.siteLongitude ?? undefined,
  };
}

const emptyToUndefined = (value: string) => (value.trim() === '' ? undefined : value.trim());

export function ProjectFormDialog({
  open,
  onOpenChange,
  tenantId,
  project,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly project?: Project;
}) {
  const t = useTranslations('projects');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createProject = useCreateProject(tenantId);
  const updateProject = useUpdateProject(tenantId, project?.id ?? '');
  const isEdit = Boolean(project);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const submittingRef = useRef(false);
  const draftKey = scopedDraftKey(['project', tenantId, project?.id ?? 'new']);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors, isDirty },
  } = useForm<ProjectFormInput, unknown, ProjectFormOutput>({
    resolver: zodResolver(createProjectSchema),
    defaultValues: buildDefaults(project),
  });

  useEffect(() => {
    if (!open) {
      return;
    }
    const defaults = buildDefaults(project);
    const draft = readFormDraft<ProjectFormInput>(draftKey, defaults);
    reset(defaults);
    if (draft) {
      reset({ ...defaults, ...draft }, { keepDefaultValues: true });
    }
  }, [open, project, reset, draftKey]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const subscription = watch((values, info) => {
      if (info.type === 'change') {
        writeFormDraft(draftKey, values);
      }
    });
    return () => subscription.unsubscribe();
  }, [open, watch, draftKey]);

  const pending = createProject.isPending || updateProject.isPending;

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      onOpenChange(true);
      return;
    }
    if (pending) {
      return;
    }
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    clearFormDraft(draftKey);
    onOpenChange(false);
  };

  const discardChanges = () => {
    setConfirmDiscardOpen(false);
    clearFormDraft(draftKey);
    reset(buildDefaults(project));
    onOpenChange(false);
  };

  const onSubmit = handleSubmit(
    async (values) => {
      if (submittingRef.current) {
        return;
      }
      submittingRef.current = true;
      try {
        if (project) {
          const payload: UpdateProjectInput = {
            ...values,
            description: values.description === '' ? null : values.description,
            clientName: values.clientName === '' ? null : values.clientName,
            clientContact: values.clientContact === '' ? null : values.clientContact,
            siteAddress: values.siteAddress === '' ? null : values.siteAddress,
          };
          await updateProject.mutateAsync(payload);
          toast.success(t('updatedToast'));
        } else {
          await createProject.mutateAsync(values);
          toast.success(t('createdToast'));
        }
        clearFormDraft(draftKey);
        onOpenChange(false);
      } catch (error) {
        setError('root', { message: errorMessage(error) });
      } finally {
        submittingRef.current = false;
      }
    },
    (invalidErrors) => {
      focusFirstInvalidField(
        formRef.current,
        Object.keys(invalidErrors).filter((key) => key !== 'root'),
      );
    },
  );

  return (
    <>
      <Dialog open={open} onOpenChange={handleDialogOpenChange}>
        <DialogContent className="max-w-2xl" closeLabel={common('close')}>
          <DialogHeader>
            <DialogTitle>{isEdit ? t('editTitle') : t('createTitle')}</DialogTitle>
            <DialogDescription>
              {isEdit ? t('editDescription') : t('createDescription')}
            </DialogDescription>
          </DialogHeader>

          <form
            ref={formRef}
            onSubmit={(event) => {
              void onSubmit(event);
            }}
            className="space-y-4"
            noValidate
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <Label htmlFor="project-code">{t('fields.code')}</Label>
                <Input
                  id="project-code"
                  dir="ltr"
                  autoComplete="off"
                  aria-invalid={errors.code ? true : undefined}
                  aria-describedby="project-code-hint"
                  {...register('code')}
                />
                <p id="project-code-hint" className="text-xs text-muted-foreground">
                  {t('fields.codeHint')}
                </p>
                <FieldError>{errors.code ? t('fields.codeHint') : null}</FieldError>
              </Field>

              <Field>
                <Label htmlFor="project-name">{t('fields.name')}</Label>
                <Input
                  id="project-name"
                  placeholder={t('fields.namePlaceholder')}
                  aria-invalid={errors.name ? true : undefined}
                  {...register('name')}
                />
                <FieldError>{errors.name ? common('required') : null}</FieldError>
              </Field>
            </div>

            <Field>
              <Label htmlFor="project-description">{t('fields.description')}</Label>
              <Textarea id="project-description" rows={3} {...register('description')} />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <Label htmlFor="project-client">{t('fields.clientName')}</Label>
                <Input id="project-client" {...register('clientName')} />
              </Field>
              <Field>
                <Label htmlFor="project-client-contact">{t('fields.clientContact')}</Label>
                <Input id="project-client-contact" {...register('clientContact')} />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <Field>
                <Label htmlFor="project-status">{t('fields.status')}</Label>
                <Controller
                  control={control}
                  name="status"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="project-status" onBlur={field.onBlur}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PROJECT_STATUSES.map((status) => (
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
                <Label htmlFor="project-start">{t('fields.startDate')}</Label>
                <Input
                  id="project-start"
                  type="date"
                  dir="ltr"
                  aria-invalid={errors.plannedStartDate ? true : undefined}
                  {...register('plannedStartDate', { setValueAs: emptyToUndefined })}
                />
                <FieldError>{errors.plannedStartDate ? common('required') : null}</FieldError>
              </Field>

              <Field>
                <Label htmlFor="project-end">{t('fields.endDate')}</Label>
                <Input
                  id="project-end"
                  type="date"
                  dir="ltr"
                  aria-invalid={errors.plannedEndDate ? true : undefined}
                  {...register('plannedEndDate', { setValueAs: emptyToUndefined })}
                />
                <FieldError>{errors.plannedEndDate ? common('required') : null}</FieldError>
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <Field className="sm:col-span-2">
                <Label htmlFor="project-budget">{t('fields.budget')}</Label>
                <Input
                  id="project-budget"
                  dir="ltr"
                  inputMode="decimal"
                  placeholder="0.0000"
                  aria-describedby="project-budget-hint"
                  {...register('budget', { setValueAs: emptyToUndefined })}
                />
                <p id="project-budget-hint" className="text-xs text-muted-foreground">
                  {t('fields.budgetHint')}
                </p>
                <FieldError>{errors.budget ? t('fields.budgetHint') : null}</FieldError>
              </Field>
              <Field>
                <Label htmlFor="project-currency">{t('fields.currency')}</Label>
                <Input
                  id="project-currency"
                  dir="ltr"
                  maxLength={3}
                  className="uppercase"
                  {...register('currency', {
                    setValueAs: (value: string) => value.trim().toUpperCase(),
                  })}
                />
                <FieldError>{errors.currency ? t('fields.currency') : null}</FieldError>
              </Field>
            </div>

            <Field>
              <Label htmlFor="project-site-address">{t('fields.siteAddress')}</Label>
              <Input id="project-site-address" {...register('siteAddress')} />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <Label htmlFor="project-latitude">{t('fields.latitude')}</Label>
                <Input
                  id="project-latitude"
                  dir="ltr"
                  inputMode="decimal"
                  {...register('siteLatitude', { setValueAs: emptyToUndefined })}
                />
                <FieldError>{errors.siteLatitude ? t('fields.latitude') : null}</FieldError>
              </Field>
              <Field>
                <Label htmlFor="project-longitude">{t('fields.longitude')}</Label>
                <Input
                  id="project-longitude"
                  dir="ltr"
                  inputMode="decimal"
                  {...register('siteLongitude', { setValueAs: emptyToUndefined })}
                />
                <FieldError>{errors.siteLongitude ? t('fields.longitude') : null}</FieldError>
              </Field>
            </div>

            {errors.root?.message ? (
              <p
                role="alert"
                className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {errors.root.message}
              </p>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleDialogOpenChange(false)}
                disabled={pending}
              >
                {common('cancel')}
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? common('loading') : isEdit ? common('save') : common('create')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <DiscardChangesDialog
        open={confirmDiscardOpen}
        onOpenChange={setConfirmDiscardOpen}
        onDiscard={discardChanges}
      />
    </>
  );
}
