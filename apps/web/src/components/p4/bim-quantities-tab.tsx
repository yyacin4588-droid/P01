'use client';

import { Boxes, Layers3, Link2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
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
import { formatNumber } from '@/lib/format';
import { useBimModelDirectory, useBimQuantities } from '@/lib/queries';
import { KpiCard } from '@/components/p2/kpi';

export function BimQuantitiesTab({
  tenantId,
  projectId,
}: {
  readonly tenantId: string;
  readonly projectId: string;
}) {
  const t = useTranslations('bim');
  const common = useTranslations('common');
  const locale = useLocale();
  const [modelId, setModelId] = useState('');
  const models = useBimModelDirectory(tenantId, projectId);
  const quantities = useBimQuantities(tenantId, projectId, modelId || undefined);

  const percent = (value: number) =>
    `${formatNumber(value, locale, { maximumFractionDigits: 1 })}%`;

  if (quantities.isLoading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="grid gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (quantities.isError) {
    return (
      <ErrorState
        title={common('errorTitle')}
        description={common('errorBody')}
        retryLabel={common('retry')}
        onRetry={() => void quantities.refetch()}
      />
    );
  }

  if (!quantities.data) {
    return null;
  }

  const summary = quantities.data.summary;
  const linkedRate =
    summary.elementCount > 0 ? (summary.linkedElementCount / summary.elementCount) * 100 : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full max-w-sm space-y-1">
          <p className="text-sm font-medium">{t('quantities.modelFilter')}</p>
          <Select
            value={modelId || 'all'}
            onValueChange={(value) => setModelId(value === 'all' ? '' : value)}
          >
            <SelectTrigger aria-label={t('quantities.modelFilter')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('quantities.allModels')}</SelectItem>
              {(models.data?.items ?? []).map((model) => (
                <SelectItem key={model.id} value={model.id}>
                  {model.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label={t('quantities.models')}
          value={formatNumber(summary.modelCount, locale)}
          icon={Boxes}
          tone="info"
        />
        <KpiCard
          label={t('quantities.totalElements')}
          value={formatNumber(summary.elementCount, locale)}
          icon={Layers3}
          tone="primary"
        />
        <KpiCard
          label={t('quantities.linkedElements')}
          value={`${formatNumber(summary.linkedElementCount, locale)} (${percent(linkedRate)})`}
          icon={Link2}
          tone="success"
        />
      </div>

      {summary.elementCount === 0 ? (
        <EmptyState
          title={t('quantities.emptyTitle')}
          description={t('quantities.emptyBody')}
          icon={<span aria-hidden="true">QTO</span>}
        />
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>{t('quantities.byStorey')}</CardTitle>
              <CardDescription>{t('quantities.description')}</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('viewer.storey')}</TableHead>
                    <TableHead className="text-end">{t('quantities.elements')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {summary.byStorey.map((storey) => (
                    <TableRow key={storey.storeyName}>
                      <TableCell className="font-medium">{storey.storeyName}</TableCell>
                      <TableCell className="text-end tabular-nums">
                        {formatNumber(storey.elementCount, locale)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t('quantities.ifcType')}</CardTitle>
              <CardDescription>{t('quantities.description')}</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('quantities.ifcType')}</TableHead>
                    <TableHead className="text-end">{t('quantities.elements')}</TableHead>
                    <TableHead>{t('quantities.quantities')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {summary.byType.map((row) => (
                    <TableRow key={row.ifcType}>
                      <TableCell className="font-medium">{row.ifcType}</TableCell>
                      <TableCell className="text-end tabular-nums">
                        {formatNumber(row.elementCount, locale)}
                      </TableCell>
                      <TableCell>
                        {Object.keys(row.quantities).length === 0 ? (
                          <span className="text-xs text-muted-foreground">—</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {Object.entries(row.quantities).map(([key, value]) => (
                              <Badge key={key} variant="outline">
                                {key}: {formatNumber(value, locale, { maximumFractionDigits: 3 })}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t('quantities.totals')}</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableBody>
                  {Object.entries(summary.totals).map(([key, value]) => (
                    <TableRow key={key}>
                      <TableCell className="font-medium">{key}</TableCell>
                      <TableCell className="text-end tabular-nums">
                        {formatNumber(value, locale, { maximumFractionDigits: 3 })}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
