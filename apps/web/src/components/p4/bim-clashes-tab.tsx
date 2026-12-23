'use client';

import { CircleAlert, Plus, TriangleAlert } from 'lucide-react';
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
import { BIM_CLASH_SEVERITIES, BIM_CLASH_STATUSES, type BimClashStatus } from '@p01/shared';
import { useErrorMessage } from '@/lib/errors';
import { formatNumber } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import { useBimClashes, useBimModelDirectory, useProjectMembers } from '@/lib/queries';
import { useUpdateBimClash } from '@/lib/mutations';
import { useWorkspace } from '@/components/workspace/workspace-context';
import { statusTone } from '@/components/p2/status';
import { BimClashDetectDialog, BimSnagDialog } from './bim-dialogs';

export function BimClashesTab({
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
  const [status, setStatus] = useState('');
  const [severity, setSeverity] = useState('');
  const [page, setPage] = useState(1);
  const [detectOpen, setDetectOpen] = useState(false);
  const [snagClashId, setSnagClashId] = useState<string | null>(null);

  const clashes = useBimClashes(tenantId, projectId, {
    status: status || undefined,
    severity: severity || undefined,
    page,
  });
  const models = useBimModelDirectory(tenantId, projectId);
  const members = useProjectMembers(tenantId, projectId);
  const updateClash = useUpdateBimClash(tenantId, projectId);

  const changeStatus = async (clashId: string, next: BimClashStatus) => {
    try {
      await updateClash.mutateAsync({ clashId, input: { status: next } });
      toast.success(t('toasts.updated'));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  if (clashes.isLoading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (clashes.isError) {
    return (
      <ErrorState
        title={common('errorTitle')}
        description={common('errorBody')}
        retryLabel={common('retry')}
        onRetry={() => void clashes.refetch()}
      />
    );
  }

  if (!clashes.data) {
    return null;
  }

  const items = clashes.data.items;
  const totalPages = Math.max(1, Math.ceil(clashes.data.total / clashes.data.pageSize));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-44 space-y-1">
            <Label>{t('clashes.status')}</Label>
            <Select
              value={status || 'all'}
              onValueChange={(value) => {
                setStatus(value === 'all' ? '' : value);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label={t('clashes.status')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{common('all')}</SelectItem>
                {BIM_CLASH_STATUSES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {t(`clashes.statuses.${value}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-44 space-y-1">
            <Label>{t('clashes.severity')}</Label>
            <Select
              value={severity || 'all'}
              onValueChange={(value) => {
                setSeverity(value === 'all' ? '' : value);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label={t('clashes.severity')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{common('all')}</SelectItem>
                {BIM_CLASH_SEVERITIES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {t(`clashes.severities.${value}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        {canManage ? (
          <Button onClick={() => setDetectOpen(true)}>
            <Plus aria-hidden="true" />
            {t('actions.detectClashes')}
          </Button>
        ) : null}
      </div>

      {items.length === 0 ? (
        <EmptyState
          title={t('clashes.emptyTitle')}
          description={t('clashes.emptyBody')}
          icon={<CircleAlert className="size-5" aria-hidden="true" />}
          action={
            canManage ? (
              <Button onClick={() => setDetectOpen(true)}>
                <Plus aria-hidden="true" />
                {t('actions.detectClashes')}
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
                  <TableHead>{t('clashes.elementA')}</TableHead>
                  <TableHead>{t('clashes.elementB')}</TableHead>
                  <TableHead className="text-end">{t('clashes.overlap')}</TableHead>
                  <TableHead>{t('clashes.severity')}</TableHead>
                  <TableHead>{t('clashes.status')}</TableHead>
                  <TableHead>{t('clashes.snag')}</TableHead>
                  <TableHead className="text-end">{t('clashes.actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((clash) => (
                  <TableRow key={clash.id}>
                    <TableCell>
                      <div className="space-y-0.5">
                        <p className="font-medium">
                          {clash.elementAName ?? clash.elementAType ?? '—'}
                        </p>
                        <p className="text-xs text-muted-foreground">{clash.elementAType ?? '—'}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-0.5">
                        <p className="font-medium">
                          {clash.elementBName ?? clash.elementBType ?? '—'}
                        </p>
                        <p className="text-xs text-muted-foreground">{clash.elementBType ?? '—'}</p>
                      </div>
                    </TableCell>
                    <TableCell className="text-end tabular-nums">
                      {formatNumber(clash.overlapVolume, locale, { maximumFractionDigits: 3 })}
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusTone(clash.severity)}>
                        {t(`clashes.severities.${clash.severity}`)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {canManage ? (
                        <Select
                          value={clash.status}
                          onValueChange={(value) =>
                            void changeStatus(clash.id, value as BimClashStatus)
                          }
                        >
                          <SelectTrigger
                            aria-label={t('clashes.updateStatus')}
                            className="h-8 w-36"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {BIM_CLASH_STATUSES.map((value) => (
                              <SelectItem key={value} value={value}>
                                {t(`clashes.statuses.${value}`)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <Badge variant={statusTone(clash.status)}>
                          {t(`clashes.statuses.${clash.status}`)}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {clash.snagId ? (
                        <Badge variant="success">{t('clashes.snagCreated')}</Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">{t('clashes.noSnag')}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end">
                        {canManage && !clash.snagId ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSnagClashId(clash.id)}
                          >
                            <TriangleAlert aria-hidden="true" />
                            {t('actions.createSnag')}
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
        <div className="flex items-center justify-end gap-2">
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
      ) : null}

      <BimClashDetectDialog
        open={detectOpen}
        onOpenChange={setDetectOpen}
        tenantId={tenantId}
        projectId={projectId}
        models={models.data?.items ?? []}
      />
      <BimSnagDialog
        open={snagClashId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSnagClashId(null);
          }
        }}
        tenantId={tenantId}
        projectId={projectId}
        clashId={snagClashId}
        members={members.data?.items ?? []}
      />
    </div>
  );
}
