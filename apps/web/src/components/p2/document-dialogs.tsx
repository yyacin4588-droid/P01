'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { createDocumentSchema } from '@p01/schemas';
import {
  DOCUMENT_CONFIDENTIALITIES,
  DOCUMENT_TYPES,
  VISA_DECISIONS,
  type VisaDecision,
} from '@p01/shared';
import { Download, FileCheck2, FileUp, ShieldCheck } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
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
  Textarea,
} from '@p01/ui';
import { apiFetch } from '@/lib/api';
import { useErrorMessage } from '@/lib/errors';
import { DiscardChangesDialog } from '@/components/forms/discard-changes-dialog';
import {
  clearFormDraft,
  focusFirstInvalidField,
  readFormDraft,
  scopedDraftKey,
  writeFormDraft,
} from '@/lib/forms';
import { formatDate, formatDateTime } from '@/lib/format';
import {
  useArchiveDocument,
  useCreateDocument,
  useCreateDocumentVersion,
  useCreateDocumentVisa,
  useUpdateDocument,
} from '@/lib/mutations';
import { useDocument, useStructure } from '@/lib/queries';
import { uploadProjectFile } from '@/lib/upload';
import type { DocumentRecord, DocumentVersionRecord } from '@/lib/types';
import { statusTone } from './status';

type DocumentFormInput = z.input<typeof createDocumentSchema>;
type DocumentFormOutput = z.output<typeof createDocumentSchema>;

function dateInputValue(value: string | null): string {
  return value ? value.slice(0, 10) : '';
}

function nullIfEmpty(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function buildDefaults(
  document: DocumentRecord | undefined,
  defaultType?: 'report' | 'minutes',
): DocumentFormInput {
  if (!document) {
    return {
      code: '',
      title: '',
      description: '',
      type: defaultType ?? 'other',
      confidentiality: 'internal',
      discipline: '',
      category: '',
      planType: '',
      direction: undefined,
      counterparty: '',
      reference: '',
      correspondenceDate: undefined,
      buildingId: undefined,
      lotId: undefined,
      issuedAt: undefined,
    };
  }
  return {
    code: document.code,
    title: document.title,
    description: document.description ?? '',
    type: document.type,
    confidentiality: document.confidentiality,
    discipline: document.discipline ?? '',
    category: document.category ?? '',
    planType: document.planType ?? '',
    direction: document.direction ?? undefined,
    counterparty: document.counterparty ?? '',
    reference: document.reference ?? '',
    correspondenceDate: dateInputValue(document.correspondenceDate),
    buildingId: document.buildingId ?? undefined,
    lotId: document.lotId ?? undefined,
    issuedAt: dateInputValue(document.issuedAt),
  };
}

export function DocumentFormDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  document,
  defaultType,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly document?: DocumentRecord;
  readonly defaultType?: 'report' | 'minutes';
}) {
  const t = useTranslations('documents');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const structure = useStructure(tenantId, projectId);
  const createDocument = useCreateDocument(tenantId, projectId);
  const updateDocument = useUpdateDocument(tenantId, projectId, document?.id ?? '');
  const isEdit = Boolean(document);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const submittingRef = useRef(false);
  const draftKey = scopedDraftKey([
    'document',
    tenantId,
    projectId,
    document?.id ?? `new-${defaultType ?? 'any'}`,
  ]);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors, isDirty },
  } = useForm<DocumentFormInput, unknown, DocumentFormOutput>({
    resolver: zodResolver(createDocumentSchema),
    defaultValues: buildDefaults(document),
  });

  useEffect(() => {
    if (!open) {
      return;
    }
    const defaults = buildDefaults(document, defaultType);
    const draft = readFormDraft<DocumentFormInput>(draftKey, defaults);
    reset(defaults);
    if (draft) {
      reset({ ...defaults, ...draft }, { keepDefaultValues: true });
    }
  }, [open, document, defaultType, reset, draftKey]);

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

  const type = watch('type');
  const buildings = structure.data?.structure.buildings ?? [];
  const lots = structure.data?.structure.lots ?? [];
  const pending = createDocument.isPending || updateDocument.isPending;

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
    reset(buildDefaults(document, defaultType));
    onOpenChange(false);
  };

  const onSubmit = handleSubmit(
    async (values) => {
      if (submittingRef.current) {
        return;
      }
      submittingRef.current = true;
      const payload = {
        code: values.code,
        title: values.title,
        description: nullIfEmpty(values.description),
        type: values.type,
        confidentiality: values.confidentiality,
        discipline: nullIfEmpty(values.discipline),
        category: nullIfEmpty(values.category),
        planType: values.type === 'plan' ? nullIfEmpty(values.planType) : null,
        direction: values.type === 'correspondence' ? (values.direction ?? null) : null,
        counterparty: values.type === 'correspondence' ? nullIfEmpty(values.counterparty) : null,
        reference: values.type === 'correspondence' ? nullIfEmpty(values.reference) : null,
        correspondenceDate:
          values.type === 'correspondence' ? (values.correspondenceDate ?? null) : null,
        buildingId: values.buildingId ?? null,
        lotId: values.lotId ?? null,
        issuedAt: values.issuedAt ?? null,
      };
      try {
        if (document) {
          await updateDocument.mutateAsync(payload);
          toast.success(t('updated'));
        } else {
          await createDocument.mutateAsync(payload);
          toast.success(t('created'));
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
        <DialogContent className="max-w-3xl" closeLabel={common('close')}>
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
                <Label htmlFor="document-code">{t('fields.code')}</Label>
                <Input
                  id="document-code"
                  dir="ltr"
                  autoComplete="off"
                  aria-invalid={errors.code ? true : undefined}
                  {...register('code')}
                />
                <FieldError>{errors.code ? t('fields.codeHint') : null}</FieldError>
              </Field>
              <Field>
                <Label htmlFor="document-title">{t('fields.title')}</Label>
                <Input
                  id="document-title"
                  aria-invalid={errors.title ? true : undefined}
                  {...register('title')}
                />
                <FieldError>{errors.title ? common('required') : null}</FieldError>
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <Label>{t('fields.type')}</Label>
                <Controller
                  control={control}
                  name="type"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger aria-label={t('fields.type')}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {DOCUMENT_TYPES.map((option) => (
                          <SelectItem key={option} value={option}>
                            {t(`types.${option}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
              <Field>
                <Label>{t('fields.confidentiality')}</Label>
                <Controller
                  control={control}
                  name="confidentiality"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger aria-label={t('fields.confidentiality')}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {DOCUMENT_CONFIDENTIALITIES.map((option) => (
                          <SelectItem key={option} value={option}>
                            {t(`confidentialities.${option}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
            </div>

            {type === 'plan' ? (
              <Field>
                <Label htmlFor="document-plan-type">{t('fields.planType')}</Label>
                <Input
                  id="document-plan-type"
                  placeholder={t('fields.planTypePlaceholder')}
                  {...register('planType')}
                />
              </Field>
            ) : null}

            {type === 'correspondence' ? (
              <div className="grid gap-4 rounded-md border border-border bg-muted/30 p-3 sm:grid-cols-2">
                <Field>
                  <Label>{t('fields.direction')}</Label>
                  <Controller
                    control={control}
                    name="direction"
                    render={({ field }) => (
                      <Select
                        value={field.value ?? 'none'}
                        onValueChange={(value) => field.onChange(value === 'none' ? null : value)}
                      >
                        <SelectTrigger aria-label={t('fields.direction')}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">{t('fields.directionNone')}</SelectItem>
                          <SelectItem value="incoming">{t('directions.incoming')}</SelectItem>
                          <SelectItem value="outgoing">{t('directions.outgoing')}</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                  <FieldError>{errors.direction ? t('fields.directionRequired') : null}</FieldError>
                </Field>
                <Field>
                  <Label htmlFor="document-counterparty">{t('fields.counterparty')}</Label>
                  <Input id="document-counterparty" {...register('counterparty')} />
                </Field>
                <Field>
                  <Label htmlFor="document-reference">{t('fields.reference')}</Label>
                  <Input id="document-reference" dir="ltr" {...register('reference')} />
                </Field>
                <Field>
                  <Label htmlFor="document-correspondence-date">
                    {t('fields.correspondenceDate')}
                  </Label>
                  <Input
                    id="document-correspondence-date"
                    type="date"
                    {...register('correspondenceDate')}
                  />
                </Field>
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <Label htmlFor="document-discipline">{t('fields.discipline')}</Label>
                <Input id="document-discipline" {...register('discipline')} />
              </Field>
              <Field>
                <Label htmlFor="document-category">{t('fields.category')}</Label>
                <Input id="document-category" {...register('category')} />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <Label>{t('fields.building')}</Label>
                <Controller
                  control={control}
                  name="buildingId"
                  render={({ field }) => (
                    <Select
                      value={field.value ?? 'none'}
                      onValueChange={(value) => field.onChange(value === 'none' ? null : value)}
                    >
                      <SelectTrigger aria-label={t('fields.building')}>
                        <SelectValue placeholder={t('fields.none')} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">{t('fields.none')}</SelectItem>
                        {buildings.map((building) => (
                          <SelectItem key={building.id} value={building.id}>
                            {building.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
              <Field>
                <Label>{t('fields.lot')}</Label>
                <Controller
                  control={control}
                  name="lotId"
                  render={({ field }) => (
                    <Select
                      value={field.value ?? 'none'}
                      onValueChange={(value) => field.onChange(value === 'none' ? null : value)}
                    >
                      <SelectTrigger aria-label={t('fields.lot')}>
                        <SelectValue placeholder={t('fields.none')} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">{t('fields.none')}</SelectItem>
                        {lots.map((lot) => (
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
              <Label htmlFor="document-description">{t('fields.description')}</Label>
              <Textarea id="document-description" rows={3} {...register('description')} />
            </Field>

            <Field>
              <Label htmlFor="document-issued-at">{t('fields.issuedAt')}</Label>
              <Input id="document-issued-at" type="date" {...register('issuedAt')} />
            </Field>

            <FieldError>{errors.root?.message}</FieldError>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => handleDialogOpenChange(false)}>
                {common('cancel')}
              </Button>
              <Button type="submit" disabled={pending}>
                {isEdit ? common('save') : common('create')}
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

function DetailSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true">
      <Skeleton className="h-6 w-64" />
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-32 w-full" />
    </div>
  );
}

export function DocumentDetailDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  documentId,
  canUpload,
  canVisa,
  onArchive,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly documentId: string | null;
  readonly canUpload: boolean;
  readonly canVisa: boolean;
  readonly onArchive: (document: DocumentRecord) => void;
}) {
  const t = useTranslations('documents');
  const common = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const detail = useDocument(tenantId, projectId, open ? (documentId ?? undefined) : undefined);
  const structure = useStructure(tenantId, projectId);
  const createVersion = useCreateDocumentVersion(tenantId, projectId, documentId ?? '');
  const createVisa = useCreateDocumentVisa(tenantId, projectId, documentId ?? '');

  const [versionFile, setVersionFile] = useState<File | null>(null);
  const [revision, setRevision] = useState('A');
  const [versionNotes, setVersionNotes] = useState('');
  const [versionError, setVersionError] = useState<string | null>(null);
  const [visaDecision, setVisaDecision] = useState<VisaDecision>('approved');
  const [visaComment, setVisaComment] = useState('');
  const [visaError, setVisaError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (open) {
      setVersionFile(null);
      setRevision('A');
      setVersionNotes('');
      setVersionError(null);
      setVisaDecision('approved');
      setVisaComment('');
      setVisaError(null);
    }
  }, [open, documentId]);

  const document = detail.data?.document;
  const buildings = structure.data?.structure.buildings ?? [];
  const lots = structure.data?.structure.lots ?? [];
  const buildingName = document?.buildingId
    ? (buildings.find((building) => building.id === document.buildingId)?.name ?? '—')
    : '—';
  const lotName = document?.lotId
    ? (() => {
        const lot = lots.find((item) => item.id === document.lotId);
        return lot ? `${lot.code} — ${lot.name}` : '—';
      })()
    : '—';
  const currentVersion = document?.versions.find(
    (version) => version.id === document.currentVersionId,
  );
  const currentVisa = document?.visas.find(
    (visa) => visa.documentVersionId === document.currentVersionId,
  );

  const submitVersion = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!versionFile) {
      setVersionError(t('chooseFile'));
      return;
    }
    if (!revision.trim()) {
      setVersionError(t('revisionRequired'));
      return;
    }
    setVersionError(null);
    try {
      const file = await uploadProjectFile(tenantId, projectId, versionFile);
      await createVersion.mutateAsync({
        fileId: file.id,
        revision: revision.trim(),
        notes: nullIfEmpty(versionNotes),
      });
      toast.success(t('versionAdded'));
      setVersionFile(null);
      setRevision('A');
      setVersionNotes('');
    } catch (error) {
      setVersionError(errorMessage(error));
    }
  };

  const submitVisa = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!document?.currentVersionId) {
      setVisaError(t('noVersionForVisa'));
      return;
    }
    setVisaError(null);
    try {
      await createVisa.mutateAsync({
        documentVersionId: document.currentVersionId,
        decision: visaDecision,
        comment: nullIfEmpty(visaComment),
      });
      toast.success(t('visaRecorded'));
      setVisaComment('');
    } catch (error) {
      setVisaError(errorMessage(error));
    }
  };

  const downloadVersion = async (version: DocumentVersionRecord) => {
    setDownloading(true);
    try {
      const { download } = await apiFetch<{ download: { url: string } }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/files/${version.fileId}/download`,
      );
      const anchor = window.document.createElement('a');
      anchor.href = download.url;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.click();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] max-w-4xl overflow-y-auto"
        closeLabel={common('close')}
      >
        <DialogHeader>
          <DialogTitle>{document?.title ?? t('detailTitle')}</DialogTitle>
          <DialogDescription>
            {document
              ? `${document.code} — ${t(`types.${document.type}`)}`
              : t('detailDescription')}
          </DialogDescription>
        </DialogHeader>

        {detail.isPending ? <DetailSkeleton /> : null}

        {detail.isError ? (
          <ErrorState
            title={common('errorTitle')}
            description={common('errorBody')}
            retryLabel={common('retry')}
            onRetry={() => {
              void detail.refetch();
            }}
          />
        ) : null}

        {document ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={statusTone(document.status)}>
                {t(`statuses.${document.status}`)}
              </Badge>
              <Badge variant={statusTone(document.confidentiality)}>
                {t(`confidentialities.${document.confidentiality}`)}
              </Badge>
              {document.currentVersionId ? null : (
                <Badge variant="warning">{t('missingVersion')}</Badge>
              )}
            </div>

            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">{t('fields.discipline')}</dt>
                <dd>{document.discipline ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t('fields.category')}</dt>
                <dd>{document.category ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t('fields.building')}</dt>
                <dd>{buildingName}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t('fields.lot')}</dt>
                <dd>{lotName}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t('fields.issuedAt')}</dt>
                <dd>{formatDate(document.issuedAt, locale)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t('fields.updatedAt')}</dt>
                <dd>{formatDateTime(document.updatedAt, locale)}</dd>
              </div>
            </dl>

            {document.description ? (
              <p className="rounded-md border border-border bg-muted/30 p-3 text-sm">
                {document.description}
              </p>
            ) : null}

            <section aria-labelledby="versions-heading" className="space-y-2">
              <h3 id="versions-heading" className="text-sm font-semibold">
                {t('versionsTitle')}
              </h3>
              {document.versions.length === 0 ? (
                <p className="rounded-md border border-dashed border-border px-3 py-4 text-sm text-muted-foreground">
                  {t('noVersions')}
                </p>
              ) : (
                <ul className="divide-y divide-border rounded-md border border-border">
                  {document.versions.map((version) => (
                    <li key={version.id} className="flex flex-wrap items-center gap-2 p-3">
                      <Badge variant={version.isCurrent ? 'success' : 'outline'}>
                        {version.revision}
                      </Badge>
                      <span className="text-sm">{formatDateTime(version.createdAt, locale)}</span>
                      {version.notes ? (
                        <span className="text-sm text-muted-foreground">{version.notes}</span>
                      ) : null}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="ms-auto"
                        disabled={downloading}
                        onClick={() => {
                          void downloadVersion(version);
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
                    void submitVersion(event);
                  }}
                  className="space-y-3 rounded-md border border-border bg-muted/20 p-3"
                >
                  <p className="text-sm font-medium">{t('uploadVersionTitle')}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field>
                      <Label htmlFor="document-version-file">{t('file')}</Label>
                      <Input
                        id="document-version-file"
                        type="file"
                        onChange={(event) => setVersionFile(event.target.files?.[0] ?? null)}
                      />
                    </Field>
                    <Field>
                      <Label htmlFor="document-version-revision">{t('fields.revision')}</Label>
                      <Input
                        id="document-version-revision"
                        dir="ltr"
                        value={revision}
                        onChange={(event) => setRevision(event.target.value)}
                      />
                    </Field>
                  </div>
                  <Field>
                    <Label htmlFor="document-version-notes">{t('fields.notes')}</Label>
                    <Textarea
                      id="document-version-notes"
                      rows={2}
                      value={versionNotes}
                      onChange={(event) => setVersionNotes(event.target.value)}
                    />
                  </Field>
                  <FieldError>{versionError}</FieldError>
                  <Button type="submit" size="sm" disabled={createVersion.isPending}>
                    <FileUp aria-hidden="true" />
                    {t('uploadVersion')}
                  </Button>
                </form>
              ) : null}
            </section>

            <section aria-labelledby="visas-heading" className="space-y-2">
              <h3 id="visas-heading" className="text-sm font-semibold">
                {t('visasTitle')}
              </h3>
              {document.visas.length === 0 ? (
                <p className="rounded-md border border-dashed border-border px-3 py-4 text-sm text-muted-foreground">
                  {t('noVisas')}
                </p>
              ) : (
                <ul className="divide-y divide-border rounded-md border border-border">
                  {document.visas.map((visa) => (
                    <li key={visa.id} className="space-y-1 p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={statusTone(visa.decision)}>
                          {t(`visaDecisions.${visa.decision}`)}
                        </Badge>
                        <span className="text-sm">{formatDateTime(visa.decidedAt, locale)}</span>
                        {visa.fileChecksumSha256 ? (
                          <span
                            className="font-mono text-xs text-muted-foreground"
                            title={visa.fileChecksumSha256}
                          >
                            {visa.fileChecksumSha256.slice(0, 12)}…
                          </span>
                        ) : null}
                      </div>
                      {visa.comment ? (
                        <p className="text-sm text-muted-foreground">{visa.comment}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}

              {canVisa && document.currentVersionId && !currentVisa ? (
                <form
                  onSubmit={(event) => {
                    void submitVisa(event);
                  }}
                  className="space-y-3 rounded-md border border-border bg-muted/20 p-3"
                >
                  <p className="flex items-center gap-2 text-sm font-medium">
                    <ShieldCheck className="size-4" aria-hidden="true" />
                    {t('recordVisaTitle')}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field>
                      <Label>{t('fields.decision')}</Label>
                      <Select
                        value={visaDecision}
                        onValueChange={(value) => setVisaDecision(value as VisaDecision)}
                      >
                        <SelectTrigger aria-label={t('fields.decision')}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {VISA_DECISIONS.map((decision) => (
                            <SelectItem key={decision} value={decision}>
                              {t(`visaDecisions.${decision}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field>
                      <Label htmlFor="document-visa-comment">{t('fields.comment')}</Label>
                      <Textarea
                        id="document-visa-comment"
                        rows={2}
                        value={visaComment}
                        onChange={(event) => setVisaComment(event.target.value)}
                      />
                    </Field>
                  </div>
                  <FieldError>{visaError}</FieldError>
                  <Button type="submit" size="sm" disabled={createVisa.isPending}>
                    <FileCheck2 aria-hidden="true" />
                    {t('recordVisa')}
                  </Button>
                </form>
              ) : null}

              {canVisa && currentVisa ? (
                <p className="rounded-md border border-border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
                  {t('visaAlreadyRecorded')}
                </p>
              ) : null}
            </section>

            <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
              {currentVersion ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={downloading}
                  onClick={() => {
                    void downloadVersion(currentVersion);
                  }}
                >
                  <Download aria-hidden="true" />
                  {t('downloadCurrent')}
                </Button>
              ) : null}
              {canUpload && document.status !== 'archived' ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => onArchive(document)}
                >
                  {t('archive')}
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function ArchiveDocumentDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  document,
  onArchived,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly document: DocumentRecord | null;
  readonly onArchived?: () => void;
}) {
  const t = useTranslations('documents');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const archiveDocument = useArchiveDocument(tenantId, projectId);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason('');
      setError(null);
    }
  }, [open]);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!document) {
      return;
    }
    setError(null);
    try {
      await archiveDocument.mutateAsync({
        documentId: document.id,
        input: { reason: nullIfEmpty(reason) },
      });
      toast.success(t('archived'));
      onOpenChange(false);
      onArchived?.();
    } catch (archiveError) {
      setError(errorMessage(archiveError));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={common('close')}>
        <DialogHeader>
          <DialogTitle>{t('archiveTitle')}</DialogTitle>
          <DialogDescription>{t('archiveDescription')}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            void submit(event);
          }}
          className="space-y-4"
        >
          <Field>
            <Label htmlFor="document-archive-reason">{t('fields.archiveReason')}</Label>
            <Textarea
              id="document-archive-reason"
              rows={3}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          <FieldError>{error}</FieldError>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {common('cancel')}
            </Button>
            <Button type="submit" variant="destructive" disabled={archiveDocument.isPending}>
              {t('archiveConfirm')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
