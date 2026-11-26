'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { createAcceptanceSchema, createWarrantySchema } from '@p01/schemas';
import {
  ACCEPTANCE_STATUSES,
  ACCEPTANCE_TYPES,
  WARRANTY_STATUSES,
  WARRANTY_TYPES,
} from '@p01/shared';
import { Link2, Unlink } from 'lucide-react';
import { useTranslations } from 'next-intl';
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
  Textarea,
} from '@p01/ui';
import { useErrorMessage } from '@/lib/errors';
import {
  useCreateAcceptance,
  useCreateWarranty,
  useLinkAcceptanceSnag,
  useUnlinkAcceptanceSnag,
  useUpdateAcceptance,
  useUpdateWarranty,
} from '@/lib/mutations';
import {
  useAcceptance,
  useDocuments,
  useEquipmentDirectory,
  useSnagDirectory,
  useStakeholderDirectory,
} from '@/lib/queries';
import type { AcceptanceRecord, ProjectStructure, WarrantyRecord } from '@/lib/types';
import { dateInputValue, HierarchySelects, nullIfEmpty } from '@/components/p2/form-fields';
import { statusTone } from '@/components/p2/status';

type AcceptanceFormInput = z.input<typeof createAcceptanceSchema>;
type AcceptanceFormOutput = z.output<typeof createAcceptanceSchema>;
type WarrantyFormInput = z.input<typeof createWarrantySchema>;
type WarrantyFormOutput = z.output<typeof createWarrantySchema>;

function participantsToText(participants: AcceptanceRecord['participants'] | undefined): string {
  return (participants ?? [])
    .map((participant) =>
      [participant.name, participant.organization, participant.role, participant.email]
        .filter((value) => Boolean(value))
        .join(' | '),
    )
    .join('\n');
}

function parseParticipants(
  text: string,
): { name: string; organization: string | null; role: string | null; email: string | null }[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [name = '', organization = '', role = '', email = ''] = line
        .split('|')
        .map((part) => part.trim());
      return {
        name,
        organization: organization || null,
        role: role || null,
        email: email || null,
      };
    })
    .filter((participant) => participant.name.length > 0);
}

function acceptanceDefaults(acceptance: AcceptanceRecord | undefined): AcceptanceFormInput {
  return {
    reference: acceptance?.reference ?? '',
    title: acceptance?.title ?? '',
    type: acceptance?.type ?? 'provisional',
    status: acceptance?.status ?? 'planned',
    buildingId: acceptance?.buildingId ?? null,
    zoneId: acceptance?.zoneId ?? null,
    lotId: acceptance?.lotId ?? null,
    plannedDate: dateInputValue(acceptance?.plannedDate),
    actualDate: dateInputValue(acceptance?.actualDate),
    participants: [],
    notes: acceptance?.notes ?? '',
    protocolDocumentId: acceptance?.protocolDocumentId ?? null,
  };
}

function warrantyDefaults(warranty: WarrantyRecord | undefined): WarrantyFormInput {
  return {
    reference: warranty?.reference ?? '',
    title: warranty?.title ?? '',
    type: warranty?.type ?? 'perfect_completion',
    status: warranty?.status ?? 'active',
    buildingId: warranty?.buildingId ?? null,
    lotId: warranty?.lotId ?? null,
    equipmentId: warranty?.equipmentId ?? null,
    stakeholderId: warranty?.stakeholderId ?? null,
    startDate: dateInputValue(warranty?.startDate),
    endDate: dateInputValue(warranty?.endDate),
    documentId: warranty?.documentId ?? null,
    notes: warranty?.notes ?? '',
  };
}

export function AcceptanceFormDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  structure,
  acceptance,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly structure: ProjectStructure | undefined;
  readonly acceptance?: AcceptanceRecord;
}) {
  const t = useTranslations('reception');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createAcceptance = useCreateAcceptance(tenantId, projectId);
  const updateAcceptance = useUpdateAcceptance(tenantId, projectId);
  const linkSnag = useLinkAcceptanceSnag(tenantId, projectId);
  const unlinkSnag = useUnlinkAcceptanceSnag(tenantId, projectId);
  const documents = useDocuments(tenantId, projectId, { page: 1 });
  const snags = useSnagDirectory(tenantId, projectId, open && Boolean(acceptance));
  const detail = useAcceptance(tenantId, projectId, open ? acceptance?.id : undefined);
  const [participantsText, setParticipantsText] = useState(
    participantsToText(acceptance?.participants),
  );
  const [selectedSnagId, setSelectedSnagId] = useState('');

  const isEdit = Boolean(acceptance);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    setError,
    formState: { errors },
  } = useForm<AcceptanceFormInput, unknown, AcceptanceFormOutput>({
    resolver: zodResolver(createAcceptanceSchema),
    defaultValues: acceptanceDefaults(acceptance),
  });

  useEffect(() => {
    if (open) {
      reset(acceptanceDefaults(acceptance));
      setParticipantsText(participantsToText(acceptance?.participants));
      setSelectedSnagId('');
    }
  }, [open, acceptance, reset]);

  const hierarchy = {
    buildingId: watch('buildingId'),
    zoneId: watch('zoneId'),
    lotId: watch('lotId'),
  };
  const linkedSnags = detail.data?.acceptance.snags ?? [];
  const linkedIds = new Set(linkedSnags.map((snag) => snag.snagId));
  const availableSnags = (snags.data?.items ?? []).filter((snag) => !linkedIds.has(snag.id));

  const onSubmit = handleSubmit(async (values) => {
    const payload = {
      reference: values.reference,
      title: values.title,
      type: values.type,
      status: values.status,
      buildingId: values.buildingId ?? null,
      zoneId: values.zoneId ?? null,
      lotId: values.lotId ?? null,
      plannedDate: values.plannedDate ?? null,
      actualDate: values.actualDate ?? null,
      participants: parseParticipants(participantsText),
      notes: nullIfEmpty(values.notes),
      protocolDocumentId: values.protocolDocumentId ?? null,
    };
    try {
      if (acceptance) {
        await updateAcceptance.mutateAsync({ acceptanceId: acceptance.id, input: payload });
        toast.success(t('acceptances.updated'));
      } else {
        await createAcceptance.mutateAsync(payload);
        toast.success(t('acceptances.created'));
      }
      onOpenChange(false);
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  const handleLinkSnag = async () => {
    if (!acceptance || !selectedSnagId) {
      return;
    }
    try {
      await linkSnag.mutateAsync({
        acceptanceId: acceptance.id,
        input: { snagId: selectedSnagId },
      });
      setSelectedSnagId('');
      toast.success(t('acceptances.snagLinked'));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const handleUnlinkSnag = async (snagId: string) => {
    if (!acceptance) {
      return;
    }
    try {
      await unlinkSnag.mutateAsync({ acceptanceId: acceptance.id, snagId });
      toast.success(t('acceptances.snagUnlinked'));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] max-w-3xl overflow-y-auto"
        closeLabel={common('close')}
      >
        <DialogHeader>
          <DialogTitle>
            {isEdit ? t('acceptances.editTitle') : t('acceptances.createTitle')}
          </DialogTitle>
          <DialogDescription>{t('acceptances.formDescription')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="acceptance-reference">{t('fields.reference')}</Label>
              <Input id="acceptance-reference" dir="ltr" {...register('reference')} />
              <FieldError>{errors.reference ? t('fields.referenceHint') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="acceptance-title">{t('fields.title')}</Label>
              <Input id="acceptance-title" {...register('title')} />
              <FieldError>{errors.title ? t('fields.required') : null}</FieldError>
            </Field>
            <Field>
              <Label>{t('fields.type')}</Label>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <Select value={field.value ?? 'provisional'} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.type')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ACCEPTANCE_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {t(`acceptanceTypes.${type}`)}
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
                      {ACCEPTANCE_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>
                          {t(`acceptanceStatuses.${status}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label htmlFor="acceptance-planned">{t('fields.plannedDate')}</Label>
              <Input id="acceptance-planned" type="date" {...register('plannedDate')} />
            </Field>
            <Field>
              <Label htmlFor="acceptance-actual">{t('fields.actualDate')}</Label>
              <Input id="acceptance-actual" type="date" {...register('actualDate')} />
            </Field>
          </div>

          <HierarchySelects
            structure={structure}
            value={hierarchy}
            onChange={(next) => {
              setValue('buildingId', next.buildingId ?? null);
              setValue('zoneId', next.zoneId ?? null);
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
            <Field className="sm:col-span-2">
              <Label htmlFor="acceptance-participants">{t('fields.participants')}</Label>
              <Textarea
                id="acceptance-participants"
                rows={3}
                value={participantsText}
                onChange={(event) => setParticipantsText(event.target.value)}
                placeholder={t('fields.participantsHint')}
              />
            </Field>
            <Field className="sm:col-span-2">
              <Label>{t('fields.protocolDocument')}</Label>
              <Controller
                control={control}
                name="protocolDocumentId"
                render={({ field }) => (
                  <Select
                    value={field.value ?? 'none'}
                    onValueChange={(next) => field.onChange(next === 'none' ? null : next)}
                  >
                    <SelectTrigger aria-label={t('fields.protocolDocument')}>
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
              <Label htmlFor="acceptance-notes">{t('fields.notes')}</Label>
              <Textarea id="acceptance-notes" rows={3} {...register('notes')} />
            </Field>
          </div>

          {isEdit && acceptance ? (
            <div className="space-y-3 rounded-lg border border-border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">{t('acceptances.linkedSnags')}</h3>
                <Badge variant="secondary">{linkedSnags.length}</Badge>
              </div>
              {linkedSnags.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('acceptances.noLinkedSnags')}</p>
              ) : (
                <ul className="space-y-2">
                  {linkedSnags.map((snag) => (
                    <li key={snag.snagId} className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {snag.reference} — {snag.title}
                        </p>
                        <div className="mt-1 flex items-center gap-2">
                          <Badge variant={statusTone(snag.status)}>{snag.status}</Badge>
                          <Badge variant={statusTone(snag.priority)}>{snag.priority}</Badge>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={unlinkSnag.isPending}
                        onClick={() => void handleUnlinkSnag(snag.snagId)}
                      >
                        <Unlink aria-hidden="true" />
                        {t('acceptances.unlinkSnag')}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <Field className="flex-1">
                  <Label>{t('acceptances.selectSnag')}</Label>
                  <Select
                    value={selectedSnagId || 'none'}
                    onValueChange={(value) => setSelectedSnagId(value === 'none' ? '' : value)}
                  >
                    <SelectTrigger aria-label={t('acceptances.selectSnag')}>
                      <SelectValue placeholder={t('acceptances.selectSnag')} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t('fields.none')}</SelectItem>
                      {availableSnags.map((snag) => (
                        <SelectItem key={snag.id} value={snag.id}>
                          {snag.reference} — {snag.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Button
                  type="button"
                  variant="outline"
                  disabled={!selectedSnagId || linkSnag.isPending}
                  onClick={() => void handleLinkSnag()}
                >
                  <Link2 aria-hidden="true" />
                  {t('acceptances.linkSnag')}
                </Button>
              </div>
            </div>
          ) : null}

          <FieldError>{errors.root?.message}</FieldError>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {common('cancel')}
            </Button>
            <Button
              type="submit"
              disabled={createAcceptance.isPending || updateAcceptance.isPending}
            >
              {common('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function WarrantyFormDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  structure,
  warranty,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly structure: ProjectStructure | undefined;
  readonly warranty?: WarrantyRecord;
}) {
  const t = useTranslations('reception');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createWarranty = useCreateWarranty(tenantId, projectId);
  const updateWarranty = useUpdateWarranty(tenantId, projectId);
  const equipment = useEquipmentDirectory(tenantId, projectId, open);
  const stakeholders = useStakeholderDirectory(tenantId);
  const documents = useDocuments(tenantId, projectId, { page: 1 });
  const isEdit = Boolean(warranty);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    setError,
    formState: { errors },
  } = useForm<WarrantyFormInput, unknown, WarrantyFormOutput>({
    resolver: zodResolver(createWarrantySchema),
    defaultValues: warrantyDefaults(warranty),
  });

  useEffect(() => {
    if (open) reset(warrantyDefaults(warranty));
  }, [open, warranty, reset]);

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
      stakeholderId: values.stakeholderId ?? null,
      startDate: values.startDate,
      endDate: values.endDate,
      documentId: values.documentId ?? null,
      notes: nullIfEmpty(values.notes),
    };
    try {
      if (warranty) {
        await updateWarranty.mutateAsync({ warrantyId: warranty.id, input: payload });
        toast.success(t('warranties.updated'));
      } else {
        await createWarranty.mutateAsync(payload);
        toast.success(t('warranties.created'));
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
          <DialogTitle>
            {isEdit ? t('warranties.editTitle') : t('warranties.createTitle')}
          </DialogTitle>
          <DialogDescription>{t('warranties.formDescription')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="warranty-reference">{t('fields.reference')}</Label>
              <Input id="warranty-reference" dir="ltr" {...register('reference')} />
              <FieldError>{errors.reference ? t('fields.referenceHint') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="warranty-title">{t('fields.title')}</Label>
              <Input id="warranty-title" {...register('title')} />
              <FieldError>{errors.title ? t('fields.required') : null}</FieldError>
            </Field>
            <Field>
              <Label>{t('fields.type')}</Label>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <Select
                    value={field.value ?? 'perfect_completion'}
                    onValueChange={field.onChange}
                  >
                    <SelectTrigger aria-label={t('fields.type')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {WARRANTY_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {t(`warrantyTypes.${type}`)}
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
                  <Select value={field.value ?? 'active'} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.status')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {WARRANTY_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>
                          {t(`warrantyStatuses.${status}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label htmlFor="warranty-start">{t('fields.startDate')}</Label>
              <Input id="warranty-start" type="date" {...register('startDate')} />
              <FieldError>{errors.startDate ? t('fields.required') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="warranty-end">{t('fields.endDate')}</Label>
              <Input id="warranty-end" type="date" {...register('endDate')} />
              <FieldError>{errors.endDate ? t('fields.endDateHint') : null}</FieldError>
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
                          {stakeholder.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field className="sm:col-span-2">
              <Label>{t('fields.document')}</Label>
              <Controller
                control={control}
                name="documentId"
                render={({ field }) => (
                  <Select
                    value={field.value ?? 'none'}
                    onValueChange={(next) => field.onChange(next === 'none' ? null : next)}
                  >
                    <SelectTrigger aria-label={t('fields.document')}>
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
              <Label htmlFor="warranty-notes">{t('fields.notes')}</Label>
              <Textarea id="warranty-notes" rows={3} {...register('notes')} />
            </Field>
          </div>

          <FieldError>{errors.root?.message}</FieldError>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {common('cancel')}
            </Button>
            <Button type="submit" disabled={createWarranty.isPending || updateWarranty.isPending}>
              {common('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
