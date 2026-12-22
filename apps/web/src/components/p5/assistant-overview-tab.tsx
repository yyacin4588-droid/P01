'use client';

import {
  BellRing,
  CalendarClock,
  FileWarning,
  HeartPulse,
  ImageOff,
  ListChecks,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TimerOff,
  Wallet,
} from 'lucide-react';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
} from '@p01/ui';
import { KpiCard } from '@/components/p2/kpi';
import { statusTone } from '@/components/p2/status';
import { useErrorMessage } from '@/lib/errors';
import { formatDate, formatNumber } from '@/lib/format';
import { useAiDashboard, useAiRecommendations } from '@/lib/queries';
import { useGenerateAiRecommendations, useUpdateAiRecommendation } from '@/lib/mutations';
import type { AiRecommendationRecord } from '@/lib/types';

type StatusFilter = 'new' | 'acknowledged' | 'all';

export function AssistantOverviewTab({
  tenantId,
  projectId,
  canManage,
}: {
  readonly tenantId: string;
  readonly projectId: string;
  readonly canManage: boolean;
}) {
  const t = useTranslations('assistant');
  const common = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('new');

  const dashboard = useAiDashboard(tenantId, projectId);
  const recommendations = useAiRecommendations(
    tenantId,
    projectId,
    statusFilter === 'all' ? {} : { status: statusFilter },
  );
  const generate = useGenerateAiRecommendations(tenantId, projectId);
  const update = useUpdateAiRecommendation(tenantId, projectId);

  const kpis = dashboard.data?.dashboard;

  async function onGenerate() {
    try {
      const result = await generate.mutateAsync();
      toast.success(t('overview.generated', { count: result.generated }));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  async function onUpdate(recommendation: AiRecommendationRecord, status: string) {
    try {
      await update.mutateAsync({
        recommendationId: recommendation.id,
        input: { status: status as AiRecommendationRecord['status'] },
      });
      toast.success(t('overview.statusUpdated'));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">{t('overview.title')}</h2>
          <p className="text-sm text-muted-foreground">{t('overview.description')}</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void dashboard.refetch()}>
          <RefreshCw aria-hidden />
          {t('actions.refresh')}
        </Button>
      </div>

      {dashboard.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {Array.from({ length: 10 }).map((_, index) => (
            <Skeleton key={index} className="h-24 w-full" />
          ))}
        </div>
      ) : dashboard.isError ? (
        <ErrorState
          title={common('errorTitle')}
          description={errorMessage(dashboard.error)}
          retryLabel={common('retry')}
          onRetry={() => void dashboard.refetch()}
        />
      ) : kpis ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <KpiCard
            label={t('kpi.health')}
            value={formatNumber(kpis.projectHealthIndex, locale)}
            hint={t('kpi.healthHint')}
            icon={HeartPulse}
            tone={
              kpis.projectHealthIndex >= 70
                ? 'success'
                : kpis.projectHealthIndex >= 40
                  ? 'warning'
                  : 'destructive'
            }
          />
          <KpiCard
            label={t('kpi.alerts')}
            value={formatNumber(kpis.automatedAlerts, locale)}
            icon={BellRing}
            tone="destructive"
          />
          <KpiCard
            label={t('kpi.delays')}
            value={formatNumber(kpis.predictedDelays, locale)}
            icon={TimerOff}
            tone="warning"
          />
          <KpiCard
            label={t('kpi.anomalies')}
            value={formatNumber(kpis.photoAnomalies, locale)}
            icon={ImageOff}
            tone="info"
          />
          <KpiCard
            label={t('kpi.conflicts')}
            value={formatNumber(kpis.documentaryConflicts, locale)}
            icon={FileWarning}
            tone="warning"
          />
          <KpiCard
            label={t('kpi.technicalRisks')}
            value={formatNumber(kpis.technicalRisks, locale)}
            icon={ShieldAlert}
            tone="destructive"
          />
          <KpiCard
            label={t('kpi.financialRisks')}
            value={formatNumber(kpis.financialRisks, locale)}
            icon={Wallet}
            tone="warning"
          />
          <KpiCard
            label={t('kpi.planningRisks')}
            value={formatNumber(kpis.planningRisks, locale)}
            icon={CalendarClock}
            tone="info"
          />
          <KpiCard
            label={t('kpi.openRecommendations')}
            value={formatNumber(kpis.recommendationsOpen, locale)}
            icon={ListChecks}
            tone="primary"
          />
          <KpiCard
            label={t('kpi.priorityActions')}
            value={formatNumber(kpis.priorityActions, locale)}
            icon={Sparkles}
            tone="destructive"
          />
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <Card>
          <CardContent className="space-y-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">{t('overview.recommendationsTitle')}</h3>
                <p className="text-xs text-muted-foreground">{t('overview.recommendationsHint')}</p>
              </div>
              <div className="flex items-center gap-2">
                <Select
                  value={statusFilter}
                  onValueChange={(value) => setStatusFilter(value as StatusFilter)}
                >
                  <SelectTrigger className="w-40" aria-label={t('overview.filterStatus')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="new">{t('statuses.recommendation.new')}</SelectItem>
                    <SelectItem value="acknowledged">
                      {t('statuses.recommendation.acknowledged')}
                    </SelectItem>
                    <SelectItem value="all">{t('overview.allStatuses')}</SelectItem>
                  </SelectContent>
                </Select>
                {canManage ? (
                  <Button size="sm" onClick={() => void onGenerate()} disabled={generate.isPending}>
                    {generate.isPending ? (
                      <Loader2 className="animate-spin" aria-hidden />
                    ) : (
                      <Sparkles aria-hidden />
                    )}
                    {generate.isPending ? t('actions.generating') : t('actions.generate')}
                  </Button>
                ) : null}
              </div>
            </div>

            {recommendations.isLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }).map((_, index) => (
                  <Skeleton key={index} className="h-24 w-full" />
                ))}
              </div>
            ) : recommendations.isError ? (
              <ErrorState
                title={common('errorTitle')}
                description={errorMessage(recommendations.error)}
                retryLabel={common('retry')}
                onRetry={() => void recommendations.refetch()}
              />
            ) : (recommendations.data?.recommendations.length ?? 0) === 0 ? (
              <EmptyState
                title={t('overview.emptyTitle')}
                description={t('overview.emptyBody')}
                icon={<Sparkles className="size-5" aria-hidden />}
                action={
                  canManage ? (
                    <Button
                      size="sm"
                      onClick={() => void onGenerate()}
                      disabled={generate.isPending}
                    >
                      <Sparkles aria-hidden />
                      {t('actions.generate')}
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="space-y-3">
                {recommendations.data?.recommendations.map((recommendation) => (
                  <div
                    key={recommendation.id}
                    className="rounded-lg border border-border p-3 transition-colors hover:bg-muted/40"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={statusTone(recommendation.severity)}>
                        {t(`statuses.severity.${recommendation.severity}`)}
                      </Badge>
                      <Badge variant="outline">{t(`statuses.type.${recommendation.type}`)}</Badge>
                      <Badge variant={statusTone(recommendation.status)}>
                        {t(`statuses.recommendation.${recommendation.status}`)}
                      </Badge>
                      <span dir="auto" className="text-xs text-muted-foreground">
                        {recommendation.source}
                      </span>
                      {recommendation.dueDate ? (
                        <span className="text-xs text-muted-foreground">
                          {t('overview.due', {
                            date: formatDate(recommendation.dueDate, locale),
                          })}
                        </span>
                      ) : null}
                    </div>
                    <p dir="auto" className="mt-2 text-start text-sm font-medium">
                      {recommendation.title}
                    </p>
                    <p dir="auto" className="mt-1 text-start text-sm text-muted-foreground">
                      {recommendation.body}
                    </p>
                    {canManage && recommendation.status !== 'actioned' ? (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {recommendation.status === 'new' ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void onUpdate(recommendation, 'acknowledged')}
                            disabled={update.isPending}
                          >
                            {t('actions.acknowledge')}
                          </Button>
                        ) : null}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void onUpdate(recommendation, 'dismissed')}
                          disabled={update.isPending}
                        >
                          {t('actions.dismiss')}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void onUpdate(recommendation, 'actioned')}
                          disabled={update.isPending}
                        >
                          {t('actions.action')}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-3 p-4">
            <h3 className="text-sm font-semibold">{t('overview.distributionTitle')}</h3>
            {kpis ? (
              <>
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">{t('overview.bySeverity')}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {kpis.bySeverity.length === 0 ? (
                      <span className="text-xs text-muted-foreground">{t('overview.none')}</span>
                    ) : (
                      kpis.bySeverity.map((bucket) => (
                        <Badge key={bucket.severity} variant={statusTone(bucket.severity)}>
                          {t(`statuses.severity.${bucket.severity}`)}: {bucket.count}
                        </Badge>
                      ))
                    )}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">{t('overview.byType')}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {kpis.byType.length === 0 ? (
                      <span className="text-xs text-muted-foreground">{t('overview.none')}</span>
                    ) : (
                      kpis.byType.map((bucket) => (
                        <Badge key={bucket.type} variant="outline">
                          {t(`statuses.type.${bucket.type}`)}: {bucket.count}
                        </Badge>
                      ))
                    )}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{t('kpi.health')}</span>
                    <span className="tabular-nums">{kpis.projectHealthIndex}/100</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${Math.min(100, Math.max(0, kpis.projectHealthIndex))}%` }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">{t('kpi.healthHint')}</p>
                </div>
              </>
            ) : (
              <Skeleton className="h-32 w-full" />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
