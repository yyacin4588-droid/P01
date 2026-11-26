'use client';

import { Database, FileSearch, Loader2, RefreshCw, UploadCloud } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  Field,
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
} from '@p01/ui';
import { statusTone } from '@/components/p2/status';
import { useErrorMessage } from '@/lib/errors';
import { formatDateTime, formatNumber } from '@/lib/format';
import { useDocument, useDocuments, useAiIngestionJobs } from '@/lib/queries';
import { useIngestDocument } from '@/lib/mutations';

export function AssistantDocumentsTab({
  tenantId,
  projectId,
  canIngest,
}: {
  readonly tenantId: string;
  readonly projectId: string;
  readonly canIngest: boolean;
}) {
  const t = useTranslations('assistant');
  const common = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();

  const [search, setSearch] = useState('');
  const [documentId, setDocumentId] = useState('');
  const [versionId, setVersionId] = useState('');

  const documents = useDocuments(tenantId, projectId, {
    page: 1,
    ...(search.trim() ? { search: search.trim() } : {}),
  });
  const detail = useDocument(tenantId, projectId, documentId || undefined);
  const jobs = useAiIngestionJobs(tenantId, projectId);
  const ingest = useIngestDocument(tenantId, projectId);

  const documentItems = documents.data?.items ?? [];
  const versions = detail.data?.document.versions ?? [];
  const selectedDocument = documentItems.find((item) => item.id === documentId);
  const selectedVersion = versions.find((version) => version.id === versionId);

  useEffect(() => {
    if (!documentId) {
      setVersionId('');
      return;
    }
    if (versions.length === 0) {
      return;
    }
    if (versionId && versions.some((version) => version.id === versionId)) {
      return;
    }
    const current = detail.data?.document.currentVersionId;
    setVersionId(
      current && versions.some((version) => version.id === current) ? current : versions[0]!.id,
    );
  }, [documentId, detail.data, versions, versionId]);

  async function onIngest() {
    if (!documentId || !versionId) {
      return;
    }
    try {
      const result = await ingest.mutateAsync({ documentId, versionId });
      if (result.job.status === 'ready') {
        toast.success(t('documents.ingested', { count: result.job.chunkCount }));
      } else {
        toast.error(result.job.errorMessage ?? t('documents.ingestFailed'));
      }
      await jobs.refetch();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="space-y-4 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">{t('documents.title')}</h2>
              <p className="text-sm text-muted-foreground">{t('documents.description')}</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void jobs.refetch()}
              disabled={jobs.isFetching}
            >
              <RefreshCw aria-hidden className={jobs.isFetching ? 'animate-spin' : undefined} />
              {t('actions.refresh')}
            </Button>
          </div>

          {canIngest ? (
            <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
              <Field>
                <Label htmlFor="assistant-document-search">{t('documents.searchLabel')}</Label>
                <Input
                  id="assistant-document-search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={t('documents.searchPlaceholder')}
                  autoComplete="off"
                />
                <Select
                  value={documentId}
                  onValueChange={(value) => {
                    setDocumentId(value);
                    setVersionId('');
                  }}
                >
                  <SelectTrigger aria-label={t('documents.documentLabel')}>
                    <SelectValue placeholder={t('documents.documentPlaceholder')} />
                  </SelectTrigger>
                  <SelectContent>
                    {documentItems.length === 0 ? (
                      <SelectItem value="__none" disabled>
                        {t('documents.noDocuments')}
                      </SelectItem>
                    ) : (
                      documentItems.map((document) => (
                        <SelectItem key={document.id} value={document.id}>
                          {document.code} — {document.title}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <Label>{t('documents.versionLabel')}</Label>
                <Select
                  value={versionId}
                  onValueChange={setVersionId}
                  disabled={!documentId || versions.length === 0}
                >
                  <SelectTrigger aria-label={t('documents.versionLabel')}>
                    <SelectValue placeholder={t('documents.versionPlaceholder')} />
                  </SelectTrigger>
                  <SelectContent>
                    {versions.length === 0 ? (
                      <SelectItem value="__none" disabled>
                        {t('documents.noVersions')}
                      </SelectItem>
                    ) : (
                      versions.map((version) => (
                        <SelectItem key={version.id} value={version.id}>
                          {t('documents.revision', { revision: version.revision })} ·{' '}
                          {formatDateTime(version.createdAt, locale)}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
                {selectedDocument ? (
                  <p className="text-xs text-muted-foreground">{selectedDocument.title}</p>
                ) : null}
              </Field>

              <Button
                onClick={() => void onIngest()}
                disabled={ingest.isPending || !documentId || !versionId}
              >
                {ingest.isPending ? (
                  <Loader2 className="animate-spin" aria-hidden />
                ) : (
                  <UploadCloud aria-hidden />
                )}
                {ingest.isPending ? t('documents.ingesting') : t('actions.ingest')}
              </Button>
            </div>
          ) : (
            <p className="rounded-md border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
              {t('documents.readOnlyHint')}
            </p>
          )}

          <p className="text-xs text-muted-foreground">{t('documents.supportedHint')}</p>
          {selectedVersion ? (
            <p className="text-xs text-muted-foreground">
              {t('documents.selectedHint', {
                revision: selectedVersion.revision,
                document: selectedDocument?.title ?? '',
              })}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 p-4">
          <div>
            <h3 className="text-sm font-semibold">{t('documents.jobsTitle')}</h3>
            <p className="text-xs text-muted-foreground">{t('documents.jobsHint')}</p>
          </div>

          {jobs.isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-10 w-full" />
              ))}
            </div>
          ) : jobs.isError ? (
            <ErrorState
              title={common('errorTitle')}
              description={errorMessage(jobs.error)}
              retryLabel={common('retry')}
              onRetry={() => void jobs.refetch()}
            />
          ) : (jobs.data?.jobs.length ?? 0) === 0 ? (
            <EmptyState
              title={t('documents.emptyTitle')}
              description={t('documents.emptyBody')}
              icon={<Database className="size-5" aria-hidden />}
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('documents.table.document')}</TableHead>
                    <TableHead>{t('documents.table.revision')}</TableHead>
                    <TableHead>{t('documents.table.status')}</TableHead>
                    <TableHead className="text-end">{t('documents.table.chunks')}</TableHead>
                    <TableHead className="text-end">{t('documents.table.characters')}</TableHead>
                    <TableHead>{t('documents.table.updatedAt')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {jobs.data?.jobs.map((job) => (
                    <TableRow key={job.id}>
                      <TableCell className="max-w-64">
                        <span className="flex items-center gap-1.5">
                          <FileSearch
                            className="size-4 shrink-0 text-muted-foreground"
                            aria-hidden
                          />
                          <span className="truncate">
                            {job.documentTitle ?? job.documentId.slice(0, 8)}
                          </span>
                        </span>
                        {job.errorMessage ? (
                          <span className="mt-0.5 block text-xs text-destructive">
                            {job.errorMessage}
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {job.revision ?? t('documents.unknownRevision')}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusTone(job.status)}>
                          {t(`statuses.ingestion.${job.status}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-end tabular-nums">
                        {formatNumber(job.chunkCount, locale)}
                      </TableCell>
                      <TableCell className="text-end tabular-nums">
                        {formatNumber(job.characterCount, locale)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {formatDateTime(job.updatedAt, locale)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
