'use client';

import { Download, Eye, Plus, Trash2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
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
import { apiFetch } from '@/lib/api';
import { useErrorMessage } from '@/lib/errors';
import { formatDate, formatNumber } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import { useBimPointClouds } from '@/lib/queries';
import { useDeleteBimPointCloud } from '@/lib/mutations';
import { useWorkspace } from '@/components/workspace/workspace-context';
import { statusTone } from '@/components/p2/status';
import { BimPointCloudDialog } from './bim-dialogs';
import { PointCloudViewer } from './point-cloud-viewer';

export function BimPointCloudsTab({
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
  const pointClouds = useBimPointClouds(tenantId, projectId);
  const deletePointCloud = useDeleteBimPointCloud(tenantId, projectId);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState('');

  const preview = async (pointCloudId: string, name: string) => {
    try {
      const result = await apiFetch<{ download: { url: string } }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/point-clouds/${pointCloudId}/file`,
      );
      setPreviewName(name);
      setPreviewUrl(result.download.url);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const download = async (pointCloudId: string) => {
    try {
      const result = await apiFetch<{ download: { url: string } }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/point-clouds/${pointCloudId}/file`,
      );
      window.open(result.download.url, '_blank', 'noopener');
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const remove = async (pointCloudId: string) => {
    try {
      await deletePointCloud.mutateAsync(pointCloudId);
      if (previewUrl) {
        setPreviewUrl(null);
      }
      toast.success(t('toasts.deleted'));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  if (pointClouds.isLoading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (pointClouds.isError) {
    return (
      <ErrorState
        title={common('errorTitle')}
        description={common('errorBody')}
        retryLabel={common('retry')}
        onRetry={() => void pointClouds.refetch()}
      />
    );
  }

  if (!pointClouds.data) {
    return null;
  }

  const items = pointClouds.data.pointClouds;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end">
        {canManage ? (
          <Button onClick={() => setDialogOpen(true)}>
            <Plus aria-hidden="true" />
            {t('actions.uploadPointCloud')}
          </Button>
        ) : null}
      </div>

      {items.length === 0 ? (
        <EmptyState
          title={t('pointClouds.emptyTitle')}
          description={t('pointClouds.emptyBody')}
          icon={<span aria-hidden="true">XYZ</span>}
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('pointClouds.name')}</TableHead>
                  <TableHead>{t('pointClouds.format')}</TableHead>
                  <TableHead className="text-end">{t('pointClouds.points')}</TableHead>
                  <TableHead>{t('pointClouds.status')}</TableHead>
                  <TableHead>{t('pointClouds.updated')}</TableHead>
                  <TableHead className="text-end">{t('pointClouds.actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((cloud) => (
                  <TableRow key={cloud.id}>
                    <TableCell>
                      <div className="space-y-0.5">
                        <p className="font-medium">{cloud.name}</p>
                        {cloud.status === 'failed' && cloud.errorMessage ? (
                          <p className="text-xs text-destructive">{cloud.errorMessage}</p>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="uppercase">{cloud.format}</TableCell>
                    <TableCell className="text-end tabular-nums">
                      {formatNumber(cloud.pointCount, locale)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusTone(cloud.status)}>
                        {t(`pointClouds.statuses.${cloud.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDate(cloud.updatedAt, locale)}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t('actions.loadPreview')}
                          onClick={() => void preview(cloud.id, cloud.name)}
                        >
                          <Eye className="size-4" aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t('actions.download')}
                          onClick={() => void download(cloud.id)}
                        >
                          <Download className="size-4" aria-hidden="true" />
                        </Button>
                        {canManage ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={t('actions.delete')}
                            onClick={() => void remove(cloud.id)}
                            disabled={deletePointCloud.isPending}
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

      {previewUrl ? (
        <Card>
          <CardHeader>
            <CardTitle>
              {t('pointClouds.viewerTitle')} — {previewName}
            </CardTitle>
            <CardDescription>{t('pointClouds.previewHint')}</CardDescription>
          </CardHeader>
          <CardContent>
            <PointCloudViewer fileUrl={previewUrl} />
          </CardContent>
        </Card>
      ) : null}

      <BimPointCloudDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tenantId={tenantId}
        projectId={projectId}
      />
    </div>
  );
}
