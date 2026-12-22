'use client';

import {
  Boxes,
  CircleAlert,
  CircleCheckBig,
  GitBranch,
  Layers3,
  Link2,
  Network,
  ScanLine,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ErrorState,
  Progress,
  Skeleton,
} from '@p01/ui';
import { formatNumber, isolateLtr } from '@/lib/format';
import { useBimDashboard, useTechnicalDashboard } from '@/lib/queries';
import { KpiCard } from '@/components/p2/kpi';

export type BimTabKey =
  | 'overview'
  | 'models'
  | 'viewer'
  | 'fourD'
  | 'comparison'
  | 'clashes'
  | 'pointClouds'
  | 'quantities';

export function BimOverviewTab({
  tenantId,
  projectId,
  onNavigate,
}: {
  readonly tenantId: string;
  readonly projectId: string;
  readonly onNavigate: (tab: BimTabKey) => void;
}) {
  const t = useTranslations('bim');
  const locale = useLocale();
  const bim = useBimDashboard(tenantId, projectId);
  const technical = useTechnicalDashboard(tenantId, projectId);

  const percent = (value: number) =>
    isolateLtr(`${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value)}%`);

  if (bim.isLoading || technical.isLoading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <Skeleton key={index} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (bim.isError || technical.isError || !bim.data || !technical.data) {
    return (
      <ErrorState
        title={t('overview.title')}
        description={t('errors.processingFailed')}
        retryLabel={t('actions.refresh')}
        onRetry={() => {
          void bim.refetch();
          void technical.refetch();
        }}
      />
    );
  }

  const dashboard = bim.data.dashboard;
  const g03 = technical.data.dashboard;

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">{t('overview.g10Title')}</h2>
          <p className="text-sm text-muted-foreground">{t('overview.g10Hint')}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label={t('kpi.digitalTwinIndex')}
            value={percent(dashboard.digitalTwinIndex)}
            icon={Network}
            tone="primary"
          />
          <KpiCard
            label={t('kpi.modelsReady')}
            value={`${dashboard.modelsReady} / ${dashboard.modelsTotal}`}
            hint={
              dashboard.modelsProcessing > 0 ? t('actions.processing') : t('models.statuses.ready')
            }
            icon={Boxes}
            tone="info"
          />
          <KpiCard
            label={t('kpi.elementsLinked')}
            value={`${dashboard.elementsLinked} / ${dashboard.elementsTotal}`}
            hint={t('kpi.linkRate') + `: ${percent(dashboard.linkRate)}`}
            icon={Link2}
            tone="success"
          />
          <KpiCard
            label={t('kpi.fourDProgress')}
            value={percent(dashboard.fourDProgress)}
            icon={GitBranch}
            tone="primary"
          />
          <KpiCard
            label={t('kpi.clashesOpen')}
            value={dashboard.clashesOpen}
            icon={CircleAlert}
            tone={dashboard.clashesOpen > 0 ? 'warning' : 'success'}
          />
          <KpiCard
            label={t('kpi.pointClouds')}
            value={`${dashboard.pointCloudsReady} / ${dashboard.pointCloudsTotal}`}
            icon={ScanLine}
            tone="muted"
          />
          <KpiCard
            label={t('fourD.renderTitle')}
            value={dashboard.progressRendersReady}
            hint={`${dashboard.progressRendersProcessing} · ${dashboard.progressRendersFailed}`}
            icon={CircleCheckBig}
            tone="muted"
          />
          <KpiCard
            label={t('overview.quickTitle')}
            value={dashboard.elementsNotExecuted}
            hint={t('overview.quantitiesHint')}
            icon={Layers3}
            tone="muted"
          />
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">{t('overview.g03Title')}</h2>
          <p className="text-sm text-muted-foreground">{t('overview.g03Hint')}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label={t('kpi.technicalClashes')}
            value={g03.technicalClashes}
            icon={CircleAlert}
            tone={g03.technicalClashes > 0 ? 'warning' : 'success'}
          />
          <KpiCard
            label={t('kpi.criticalClashes')}
            value={g03.criticalClashes}
            icon={CircleAlert}
            tone={g03.criticalClashes > 0 ? 'destructive' : 'success'}
          />
          <KpiCard
            label={t('kpi.visasPending')}
            value={g03.visasPending}
            icon={CircleCheckBig}
            tone="info"
          />
          <KpiCard
            label={t('kpi.coordinationAlerts')}
            value={g03.coordinationAlerts}
            icon={Network}
            tone={g03.coordinationAlerts > 0 ? 'warning' : 'success'}
          />
        </div>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">{t('overview.bucketsTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {g03.progressByBucket.map((bucket) => (
              <div key={bucket.key} className="space-y-1">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-medium">{t(`kpi.buckets.${bucket.key}`)}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {percent(bucket.progress)} · {formatNumber(bucket.activities, locale)}
                  </span>
                </div>
                <Progress value={bucket.progress} label={t(`kpi.buckets.${bucket.key}`)} />
              </div>
            ))}
          </CardContent>
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t('overview.quickTitle')}</h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {(
            [
              ['models', Boxes, t('overview.modelsHint')],
              ['viewer', Layers3, t('overview.viewerHint')],
              ['clashes', CircleAlert, t('overview.clashesHint')],
              ['pointClouds', ScanLine, t('overview.pointCloudsHint')],
            ] as const
          ).map(([tab, Icon, hint]) => (
            <Card key={tab}>
              <CardContent className="flex flex-col gap-3 p-4">
                <span className="flex size-10 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <div className="space-y-1">
                  <p className="text-sm font-semibold">{t(`tabs.${tab}`)}</p>
                  <p className="text-xs text-muted-foreground">{hint}</p>
                </div>
                <Button variant="outline" size="sm" onClick={() => onNavigate(tab)}>
                  {t('actions.openViewer')}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
