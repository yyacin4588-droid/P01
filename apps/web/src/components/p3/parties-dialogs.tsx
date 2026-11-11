'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { createContractSchema, createStakeholderSchema } from '@p01/schemas';
import { CONTRACT_STATUSES, CONTRACT_TYPES, STAKEHOLDER_TYPES } from '@p01/shared';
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
  useCreateContract,
  useCreateStakeholder,
  useUpdateContract,
  useUpdateStakeholder,
} from '@/lib/mutations';
import type { ContractRecord, StakeholderRecord } from '@/lib/types';
import { dateInputValue, nullIfEmpty } from '@/components/p2/form-fields';

type StakeholderFormInput = z.input<typeof createStakeholderSchema>;
type StakeholderFormOutput = z.output<typeof createStakeholderSchema>;
type ContractFormInput = z.input<typeof createContractSchema>;
type ContractFormOutput = z.output<typeof createContractSchema>;

function stakeholderDefaults(stakeholder: StakeholderRecord | undefined): StakeholderFormInput {
  return {
    code: stakeholder?.code ?? '',
    name: stakeholder?.name ?? '',
    type: stakeholder?.type ?? 'contractor',
    legalId: stakeholder?.legalId ?? '',
    contactName: stakeholder?.contactName ?? '',
    email: stakeholder?.email ?? '',
    phone: stakeholder?.phone ?? '',
    address: stakeholder?.address ?? '',
    notes: stakeholder?.notes ?? '',
    isActive: stakeholder?.isActive ?? true,
  };
}

export function StakeholderFormDialog({
  open,
  onOpenChange,
  tenantId,
  stakeholder,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly stakeholder?: StakeholderRecord;
}) {
  const t = useTranslations('parties');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createStakeholder = useCreateStakeholder(tenantId);
  const updateStakeholder = useUpdateStakeholder(tenantId);
  const isEdit = Boolean(stakeholder);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<StakeholderFormInput, unknown, StakeholderFormOutput>({
    resolver: zodResolver(createStakeholderSchema),
    defaultValues: stakeholderDefaults(stakeholder),
  });

  useEffect(() => {
    if (open) reset(stakeholderDefaults(stakeholder));
  }, [open, stakeholder, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const payload = {
      code: values.code,
      name: values.name,
      type: values.type,
      legalId: nullIfEmpty(values.legalId),
      contactName: nullIfEmpty(values.contactName),
      email: nullIfEmpty(values.email),
      phone: nullIfEmpty(values.phone),
      address: nullIfEmpty(values.address),
      notes: nullIfEmpty(values.notes),
      isActive: values.isActive,
    };
    try {
      if (stakeholder) {
        await updateStakeholder.mutateAsync({ stakeholderId: stakeholder.id, input: payload });
        toast.success(t('updated'));
      } else {
        await createStakeholder.mutateAsync(payload);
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
          <DialogTitle>{isEdit ? t('editTitle') : t('createTitle')}</DialogTitle>
          <DialogDescription>{t('formDescription')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="stakeholder-code">{t('fields.code')}</Label>
              <Input id="stakeholder-code" dir="ltr" autoComplete="off" {...register('code')} />
              <FieldError>{errors.code ? t('fields.codeHint') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="stakeholder-name">{t('fields.name')}</Label>
              <Input id="stakeholder-name" {...register('name')} />
              <FieldError>{errors.name ? t('fields.required') : null}</FieldError>
            </Field>
            <Field>
              <Label>{t('fields.type')}</Label>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <Select value={field.value ?? 'contractor'} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.type')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STAKEHOLDER_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {t(`types.${type}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label htmlFor="stakeholder-legal">{t('fields.legalId')}</Label>
              <Input id="stakeholder-legal" dir="ltr" {...register('legalId')} />
            </Field>
            <Field>
              <Label htmlFor="stakeholder-contact">{t('fields.contactName')}</Label>
              <Input id="stakeholder-contact" {...register('contactName')} />
            </Field>
            <Field>
              <Label htmlFor="stakeholder-email">{t('fields.email')}</Label>
              <Input id="stakeholder-email" type="email" dir="ltr" {...register('email')} />
            </Field>
            <Field>
              <Label htmlFor="stakeholder-phone">{t('fields.phone')}</Label>
              <Input id="stakeholder-phone" dir="ltr" {...register('phone')} />
            </Field>
            <Field>
              <Label htmlFor="stakeholder-address">{t('fields.address')}</Label>
              <Input id="stakeholder-address" {...register('address')} />
            </Field>
          </div>
          <Field>
            <Label htmlFor="stakeholder-notes">{t('fields.notes')}</Label>
            <Textarea id="stakeholder-notes" rows={2} {...register('notes')} />
          </Field>
          <div className="flex items-center gap-2">
            <input
              id="stakeholder-active"
              type="checkbox"
              className="size-4 rounded border-input accent-primary"
              {...register('isActive')}
            />
            <Label htmlFor="stakeholder-active">{t('fields.active')}</Label>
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
            <Button
              type="submit"
              disabled={createStakeholder.isPending || updateStakeholder.isPending}
            >
              {common('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function contractDefaults(contract: ContractRecord | undefined): ContractFormInput {
  return {
    stakeholderId: contract?.stakeholderId ?? '',
    reference: contract?.reference ?? '',
    title: contract?.title ?? '',
    type: contract?.type ?? 'works',
    amount: contract?.amount ?? '0',
    currency: contract?.currency ?? 'MAD',
    startDate: dateInputValue(contract?.startDate) || new Date().toISOString().slice(0, 10),
    endDate: dateInputValue(contract?.endDate),
    signedAt: dateInputValue(contract?.signedAt),
    status: contract?.status ?? 'draft',
    notes: contract?.notes ?? '',
  };
}

export function ContractFormDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  contract,
  stakeholders,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly contract?: ContractRecord;
  readonly stakeholders: readonly StakeholderRecord[];
}) {
  const t = useTranslations('parties');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createContract = useCreateContract(tenantId, projectId);
  const updateContract = useUpdateContract(tenantId, projectId);
  const isEdit = Boolean(contract);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<ContractFormInput, unknown, ContractFormOutput>({
    resolver: zodResolver(createContractSchema),
    defaultValues: contractDefaults(contract),
  });

  useEffect(() => {
    if (open) reset(contractDefaults(contract));
  }, [open, contract, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const payload = {
      stakeholderId: values.stakeholderId,
      reference: values.reference,
      title: values.title,
      type: values.type,
      amount: values.amount,
      currency: values.currency,
      startDate: values.startDate,
      endDate: values.endDate ?? null,
      signedAt: values.signedAt ?? null,
      status: values.status,
      notes: nullIfEmpty(values.notes),
    };
    try {
      if (contract) {
        await updateContract.mutateAsync({ contractId: contract.id, input: payload });
        toast.success(t('contractUpdated'));
      } else {
        await createContract.mutateAsync(payload);
        toast.success(t('contractCreated'));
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
          <DialogTitle>{isEdit ? t('contractEditTitle') : t('contractCreateTitle')}</DialogTitle>
          <DialogDescription>{t('contractFormDescription')}</DialogDescription>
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
                      {stakeholders.map((stakeholder) => (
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
              <Label htmlFor="contract-reference">{t('fields.reference')}</Label>
              <Input id="contract-reference" dir="ltr" {...register('reference')} />
              <FieldError>{errors.reference ? t('fields.codeHint') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="contract-title">{t('fields.title')}</Label>
              <Input id="contract-title" {...register('title')} />
            </Field>
            <Field>
              <Label>{t('fields.contractType')}</Label>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <Select value={field.value ?? 'works'} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.contractType')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CONTRACT_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {t(`contractTypes.${type}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label htmlFor="contract-amount">{t('fields.amount')}</Label>
              <Input id="contract-amount" dir="ltr" inputMode="decimal" {...register('amount')} />
            </Field>
            <Field>
              <Label htmlFor="contract-currency">{t('fields.currency')}</Label>
              <Input id="contract-currency" dir="ltr" maxLength={3} {...register('currency')} />
            </Field>
            <Field>
              <Label htmlFor="contract-start">{t('fields.startDate')}</Label>
              <Input id="contract-start" type="date" dir="ltr" {...register('startDate')} />
            </Field>
            <Field>
              <Label htmlFor="contract-end">{t('fields.endDate')}</Label>
              <Input id="contract-end" type="date" dir="ltr" {...register('endDate')} />
            </Field>
            <Field>
              <Label htmlFor="contract-signed">{t('fields.signedAt')}</Label>
              <Input id="contract-signed" type="date" dir="ltr" {...register('signedAt')} />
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
                      {CONTRACT_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>
                          {t(`contractStatuses.${status}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>
          <Field>
            <Label htmlFor="contract-notes">{t('fields.notes')}</Label>
            <Textarea id="contract-notes" rows={2} {...register('notes')} />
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
            <Button type="submit" disabled={createContract.isPending || updateContract.isPending}>
              {common('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
