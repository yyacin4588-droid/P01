'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { createLibraryResourceSchema } from '@p01/schemas';
import { LIBRARY_CATEGORIES, LIBRARY_STATUSES } from '@p01/shared';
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
import { useCreateLibraryResource, useUpdateLibraryResource } from '@/lib/mutations';
import type { LibraryResourceRecord } from '@/lib/types';
import { dateInputValue, nullIfEmpty } from '@/components/p2/form-fields';

type LibraryFormInput = z.input<typeof createLibraryResourceSchema>;
type LibraryFormOutput = z.output<typeof createLibraryResourceSchema>;

const LANGUAGES = ['ar', 'fr', 'en'] as const;

function libraryDefaults(resource: LibraryResourceRecord | undefined): LibraryFormInput {
  return {
    title: resource?.title ?? '',
    reference: resource?.reference ?? '',
    category: resource?.category ?? 'guide',
    status: resource?.status ?? 'published',
    issuer: resource?.issuer ?? '',
    version: resource?.version ?? '',
    language: (resource?.language as 'ar' | 'fr' | 'en' | undefined) ?? 'fr',
    tags: [...(resource?.tags ?? [])],
    summary: resource?.summary ?? '',
    externalUrl: resource?.externalUrl ?? null,
    publishedAt: dateInputValue(resource?.publishedAt),
  };
}

export function LibraryResourceFormDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  resource,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly resource?: LibraryResourceRecord;
}) {
  const t = useTranslations('library');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createResource = useCreateLibraryResource(tenantId, projectId);
  const updateResource = useUpdateLibraryResource(tenantId, projectId);
  const isEdit = Boolean(resource);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<LibraryFormInput, unknown, LibraryFormOutput>({
    resolver: zodResolver(createLibraryResourceSchema),
    defaultValues: libraryDefaults(resource),
  });

  useEffect(() => {
    if (open) {
      reset(libraryDefaults(resource));
    }
  }, [open, resource, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const payload = {
      title: values.title,
      reference: nullIfEmpty(values.reference),
      category: values.category,
      status: values.status,
      issuer: nullIfEmpty(values.issuer),
      version: nullIfEmpty(values.version),
      language: values.language,
      tags: values.tags,
      summary: nullIfEmpty(values.summary),
      externalUrl: nullIfEmpty(values.externalUrl),
      publishedAt: values.publishedAt ?? null,
    };
    try {
      if (resource) {
        await updateResource.mutateAsync({ resourceId: resource.id, input: payload });
        toast.success(t('updated'));
      } else {
        await createResource.mutateAsync(payload);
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
            <Field className="sm:col-span-2">
              <Label htmlFor="library-title">{t('fields.title')}</Label>
              <Input id="library-title" {...register('title')} />
              <FieldError>{errors.title ? t('fields.titleHint') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="library-reference">{t('fields.reference')}</Label>
              <Input id="library-reference" dir="ltr" {...register('reference')} />
            </Field>
            <Field>
              <Label htmlFor="library-issuer">{t('fields.issuer')}</Label>
              <Input id="library-issuer" {...register('issuer')} />
            </Field>
            <Field>
              <Label>{t('fields.category')}</Label>
              <Controller
                control={control}
                name="category"
                render={({ field }) => (
                  <Select value={field.value ?? 'guide'} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.category')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LIBRARY_CATEGORIES.map((category) => (
                        <SelectItem key={category} value={category}>
                          {t(`categories.${category}`)}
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
                  <Select value={field.value ?? 'published'} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.status')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LIBRARY_STATUSES.map((status) => (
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
              <Label>{t('fields.language')}</Label>
              <Controller
                control={control}
                name="language"
                render={({ field }) => (
                  <Select value={field.value ?? 'fr'} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.language')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LANGUAGES.map((language) => (
                        <SelectItem key={language} value={language}>
                          {t(`languages.${language}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label htmlFor="library-version">{t('fields.version')}</Label>
              <Input id="library-version" dir="ltr" {...register('version')} />
            </Field>
            <Field>
              <Label htmlFor="library-published">{t('fields.publishedAt')}</Label>
              <Input id="library-published" type="date" {...register('publishedAt')} />
            </Field>
            <Field className="sm:col-span-2">
              <Label htmlFor="library-tags">{t('fields.tags')}</Label>
              <Controller
                control={control}
                name="tags"
                render={({ field }) => (
                  <Input
                    id="library-tags"
                    value={(field.value ?? []).join(', ')}
                    onChange={(event) =>
                      field.onChange(
                        event.target.value
                          .split(',')
                          .map((tag) => tag.trim())
                          .filter(Boolean),
                      )
                    }
                    placeholder={t('fields.tagsHint')}
                  />
                )}
              />
            </Field>
            <Field className="sm:col-span-2">
              <Label htmlFor="library-url">{t('fields.externalUrl')}</Label>
              <Input
                id="library-url"
                dir="ltr"
                inputMode="url"
                placeholder="https://"
                {...register('externalUrl', {
                  setValueAs: (value) => (value === '' ? null : value),
                })}
              />
              <FieldError>{errors.externalUrl ? t('fields.urlHint') : null}</FieldError>
            </Field>
            <Field className="sm:col-span-2">
              <Label htmlFor="library-summary">{t('fields.summary')}</Label>
              <Textarea id="library-summary" rows={4} {...register('summary')} />
            </Field>
          </div>

          <FieldError>{errors.root?.message}</FieldError>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {common('cancel')}
            </Button>
            <Button type="submit" disabled={createResource.isPending || updateResource.isPending}>
              {common('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
