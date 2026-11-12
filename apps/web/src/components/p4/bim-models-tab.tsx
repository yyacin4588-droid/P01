'use client';

import { Download, Plus, Search, Trash2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  Input,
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
import { BIM_MODEL_STATUSES } from '@p01/shared';
import { useErrorMessage } from '@/lib/errors';
import { formatDate, formatNumber } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import { useBimModels, useStructure } from '@/lib/queries';
import { useDeleteBimModel } from '@/lib/mutations';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { useWorkspace } from '@/components/workspace/workspace-context';
import { statusTone } from '@/components/p2/status';
import { BimModelDialog } from './bim-dialogs';
import { openBimDownload } from './bim-shared';

export function BimModelsTab({
  tenantId,
  projectId,
}: {
  readonly tenantId: string;
  readonly projectId: string;
}) {
  const t = useTranslations('bim');
  const common = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const { permissions } = useWorkspace();
  const canManage = hasPermission(permissions, 'bim:manage');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search, 300);
  const [dialogOpen, setDialogOpen] = useState(false);

  const models = useBimModels(tenantId, projectId, {
    search: debouncedSearch || undefined,
    status: status || undefined,
    page,
  });
  const structure = useStructure(tenantId, projectId);
  const deleteModel = useDeleteBimModel(tenantId, projectId);

  const remove = async (modelId: string) => {
    try {
      await deleteModel.mutateAsync(modelId);
      toast.success(t('toasts.deleted'));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const download = async (modelId: string) => {
    try {
      await openBimDownload(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/models/${modelId}/file`,
      );
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  if (models.isLoading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-9 w-full max-w-sm" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (models.isError) {
    return (
      <ErrorState
        title={common('errorTitle')}
        description={common('errorBody')}
        retryLabel={common('retry')}
        onRetry={() => void models.refetch()}
      />
    );
  }

  if (!models.data) {
    return null;
  }

  const items = models.data.items;
  const total = models.data.total;
  const pageSize = models.data.pageSize;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder={common('search')}
              aria-label={common('search')}
              className="w-64 ps-9"
            />
          </div>
          <Select
            value={status || 'all'}
            onValueChange={(value) => {
              setStatus(value === 'all' ? '' : value);
              setPage(1);
            }}
          >
            <SelectTrigger aria-label={t('models.status')} className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{common('all')}</SelectItem>
              {BIM_MODEL_STATUSES.map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`models.statuses.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {canManage ? (
          <Button onClick={() => setDialogOpen(true)}>
            <Plus aria-hidden="true" />
            {t('actions.uploadModel')}
          </Button>
        ) : null}
      </div>

      {items.length === 0 ? (
        <EmptyState
          title={t('models.emptyTitle')}
          description={t('models.emptyBody')}
          icon={<span aria-hidden="true">IFC</span>}
          action={
            canManage ? (
              <Button onClick={() => setDialogOpen(true)}>
                <Plus aria-hidden="true" />
                {t('actions.uploadModel')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('models.name')}</TableHead>
                  <TableHead>{t('models.discipline')}</TableHead>
                  <TableHead>{t('models.status')}</TableHead>
                  <TableHead>{t('models.schema')}</TableHead>
                  <TableHead className="text-end">{t('models.elements')}</TableHead>
                  <TableHead className="text-end">{t('models.storeys')}</TableHead>
                  <TableHead>{t('models.updated')}</TableHead>
                  <TableHead className="text-end">{t('models.actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((model) => (
                  <TableRow key={model.id}>
                    <TableCell>
                      <div className="space-y-0.5">
                        <p className="font-medium">{model.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {model.buildingId
                            ? (structure.data?.structure.buildings.find(
                                (building) => building.id === model.buildingId,
                              )?.name ?? t('models.noBuilding'))
                            : t('models.noBuilding')}
                        </p>
                        {model.status === 'failed' && model.processingError ? (
                          <p className="text-xs text-destructive">
                            {t('models.failedMessage', { message: model.processingError })}
                          </p>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>{t(`models.disciplines.${model.discipline}`)}</TableCell>
                    <TableCell>
                      <Badge variant={statusTone(model.status)}>
                        {t(`models.statuses.${model.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {model.schema ?? '—'}
                    </TableCell>
                    <TableCell className="text-end tabular-nums">
                      {formatNumber(model.elementCount, locale)}
                    </TableCell>
                    <TableCell className="text-end tabular-nums">
                      {formatNumber(model.storeyCount, locale)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDate(model.updatedAt, locale)}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t('actions.download')}
                          onClick={() => void download(model.id)}
                        >
                          <Download className="size-4" aria-hidden="true" />
                        </Button>
                        {canManage ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={t('actions.delete')}
                            onClick={() => void remove(model.id)}
                            disabled={deleteModel.isPending}
                          >
                            <Trash2 className="size-4 text-destructive" aria-hidden="true" />
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {totalPages > 1 ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {formatNumber(total, locale)} · {t('models.title')}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              disabled={page <= 1}
            >
              {common('previous')}
            </Button>
            <span className="text-sm tabular-nums">
              {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
              disabled={page >= totalPages}
            >
              {common('next')}
            </Button>
          </div>
        </div>
      ) : null}

      <BimModelDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tenantId={tenantId}
        projectId={projectId}
        buildings={structure.data?.structure.buildings ?? []}
      />
    </div>
  );
}
