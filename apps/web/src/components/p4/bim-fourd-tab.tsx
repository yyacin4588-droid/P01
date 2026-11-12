'use client';

import { Download, Plus } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@p01/ui';
import { useErrorMessage } from '@/lib/errors';
import { formatDate, formatNumber } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import { useBimProgressRenders, useBimTimeline } from '@/lib/queries';
import { useWorkspace } from '@/components/workspace/workspace-context';
import { statusTone } from '@/components/p2/status';
import { BimRenderDialog } from './bim-dialogs';
import { addDays, openBimDownload, todayIso } from './bim-shared';

export function BimFourDTab({
  tenantId,
  projectId,
}: {
  readonly tenantId: string;
  readonly projectId: string;
}) {
  const t = useTranslations('bim');
  const planning = useTranslations('planning');
  const common = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const { permissions } = useWorkspace();
  const canManage = hasPermission(permissions, 'bim:manage');
  const timeline = useBimTimeline(tenantId, projectId);
  const renders = useBimProgressRenders(tenantId, projectId);
  const [dialogOpen, setDialogOpen] = useState(false);

  const links = useMemo(() => {
    const rows: {
      elementId: string;
      elementName: string;
      ifcType: string;
      storeyName: string | null;
      activityId: string;
      activityCode: string;
      activityName: string;
      startDate: string;
      endDate: string;
      progress: string;
      status: string;
    }[] = [];
    for (const element of timeline.data?.elements ?? []) {
      for (const activity of element.activities) {
        rows.push({
          elementId: element.id,
          elementName: element.name ?? element.ifcType,
          ifcType: element.ifcType,
          storeyName: element.storeyName,
          activityId: activity.id,
          activityCode: activity.code,
          activityName: activity.name,
          startDate: activity.startDate,
          endDate: activity.endDate,
          progress: activity.progress,
          status: activity.status,
        });
      }
    }
    return rows;
  }, [timeline.data]);

  const unlinked = useMemo(
    () => (timeline.data?.elements ?? []).filter((element) => element.status === 'unlinked'),
    [timeline.data],
  );

  const download = async (renderId: string) => {
    try {
      await openBimDownload(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/progress-renders/${renderId}/download`,
      );
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  if (timeline.isLoading || renders.isLoading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (timeline.isError || renders.isError) {
    return (
      <ErrorState
        title={common('errorTitle')}
        description={common('errorBody')}
        retryLabel={common('retry')}
        onRetry={() => {
          void timeline.refetch();
          void renders.refetch();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{t('fourD.linksTitle')}</p>
            <p className="text-2xl font-semibold tabular-nums">{links.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{t('viewer.unlinked')}</p>
            <p className="text-2xl font-semibold tabular-nums">{unlinked.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">{t('fourD.renderTitle')}</p>
            <p className="text-2xl font-semibold tabular-nums">
              {renders.data?.renders.length ?? 0}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t('fourD.linksTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {links.length === 0 ? (
            <EmptyState
              className="border-0 bg-transparent"
              title={t('fourD.linksEmpty')}
              description={t('fourD.linksEmptyBody')}
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('fourD.element')}</TableHead>
                  <TableHead>{t('fourD.activity')}</TableHead>
                  <TableHead>{t('fourD.dates')}</TableHead>
                  <TableHead className="text-end">{t('fourD.progress')}</TableHead>
                  <TableHead>{t('models.status')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {links.map((row) => (
                  <TableRow key={`${row.elementId}-${row.activityId}`}>
                    <TableCell>
                      <div className="space-y-0.5">
                        <p className="font-medium">{row.elementName}</p>
                        <p className="text-xs text-muted-foreground">
                          {row.ifcType} · {row.storeyName ?? '—'}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="font-medium">{row.activityCode}</span>{' '}
                      <span className="text-muted-foreground">{row.activityName}</span>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDate(row.startDate, locale)} → {formatDate(row.endDate, locale)}
                    </TableCell>
                    <TableCell className="text-end tabular-nums">
                      {formatNumber(row.progress, locale, { maximumFractionDigits: 1 })}%
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusTone(row.status)}>
                        {planning(`statuses.${row.status}`)}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{t('fourD.renderTitle')}</h2>
            <p className="text-sm text-muted-foreground">{t('fourD.renderDescription')}</p>
          </div>
          {canManage ? (
            <Button onClick={() => setDialogOpen(true)}>
              <Plus aria-hidden="true" />
              {t('actions.generateRender')}
            </Button>
          ) : null}
        </div>
        {(renders.data?.renders.length ?? 0) === 0 ? (
          <EmptyState
            title={t('fourD.renderEmpty')}
            description={t('fourD.renderEmptyBody')}
            icon={<span aria-hidden="true">GIF</span>}
          />
        ) : (
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('models.name')}</TableHead>
                    <TableHead>{t('fourD.dates')}</TableHead>
                    <TableHead className="text-end">{t('fields.frameCount')}</TableHead>
                    <TableHead>{t('models.status')}</TableHead>
                    <TableHead>{t('fourD.created')}</TableHead>
                    <TableHead className="text-end">{t('models.actions')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(renders.data?.renders ?? []).map((render) => (
                    <TableRow key={render.id}>
                      <TableCell>
                        <div className="space-y-0.5">
                          <p className="font-medium">{render.name}</p>
                          {render.status === 'failed' && render.errorMessage ? (
                            <p className="text-xs text-destructive">{render.errorMessage}</p>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDate(render.startDate, locale)} →{' '}
                        {formatDate(render.endDate, locale)}
                      </TableCell>
                      <TableCell className="text-end tabular-nums">{render.frameCount}</TableCell>
                      <TableCell>
                        <Badge variant={statusTone(render.status)}>
                          {t(`fourD.statuses.${render.status}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDate(render.createdAt, locale)}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={t('actions.download')}
                            onClick={() => void download(render.id)}
                            disabled={render.status !== 'ready'}
                          >
                            <Download className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </div>

      <BimRenderDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tenantId={tenantId}
        projectId={projectId}
        defaultStartDate={timeline.data?.elements[0]?.startDate ?? todayIso()}
        defaultEndDate={timeline.data?.elements[0]?.endDate ?? addDays(todayIso(), 30)}
      />
    </div>
  );
}
