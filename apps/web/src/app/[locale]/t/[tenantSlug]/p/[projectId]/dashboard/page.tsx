'use client';

import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock3,
  DoorOpen,
  Gauge,
  Layers,
  ListTree,
  MapPin,
  Receipt,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  Truck,
  Users,
  UsersRound,
  Wallet,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Progress,
  Skeleton,
  buttonVariants,
} from '@p01/ui';
import { Link } from '@/i18n/navigation';
import { useDashboardStream } from '@/lib/dashboard-stream';
import { formatCurrency, formatDate, formatDateTime, formatNumber } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import { projectStatusVariant } from '@/lib/project-status';
import {
  useFieldDashboard,
  useFinanceDashboard,
  useProjectMembers,
  useQualityDashboard,
  useResourcesDashboard,
  useStructure,
} from '@/lib/queries';
import { useProjectContext } from '@/components/projects/project-context';
import { useWorkspace } from '@/components/workspace/workspace-context';
import { AnalyticsPanel } from '@/components/p2/analytics-panel';
import type { KpiTone } from '@/components/p2/kpi';
import { ProgressBars, type ProgressBarItem } from '@/components/p2/progress-bars';

type RoleFocus = 'finance' | 'field' | 'quality' | 'resources' | 'general';

interface PriorityKpi {
  readonly key: string;
  readonly label: string;
  readonly value: string | number;
  readonly hint?: string;
  readonly icon: typeof Gauge;
  readonly tone: KpiTone;
  readonly href: string;
  readonly loading: boolean;
  readonly error: boolean;
  readonly stale: boolean;
  readonly retry: () => void;
}

interface ExceptionItem {
  readonly id: string;
  readonly label: string;
  readonly count: number;
  readonly href: string;
  readonly urgent: boolean;
}

function percent(part: string | number | undefined, total: string | number | undefined) {
  if (part === undefined || total === undefined) {
    return null;
  }
  const totalNumber = Number(total);
  const partNumber = Number(part);
  if (!Number.isFinite(totalNumber) || totalNumber <= 0 || !Number.isFinite(partNumber)) {
    return null;
  }
  return (partNumber / totalNumber) * 100;
}

function KpiLink({ href, children }: { readonly href: string; readonly children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-9 items-center gap-1 rounded-sm text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {children}
    </Link>
  );
}

function PriorityKpiCard({
  kpi,
  labels,
}: {
  readonly kpi: PriorityKpi;
  readonly labels: {
    readonly open: string;
    readonly retry: string;
    readonly refreshError: string;
    readonly stale: string;
  };
}) {
  const Icon = kpi.icon;
  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start gap-3">
          <span
            className={`flex size-10 shrink-0 items-center justify-center rounded-md ${
              kpi.tone === 'primary'
                ? 'bg-primary/10 text-primary'
                : kpi.tone === 'success'
                  ? 'bg-success/12 text-success'
                  : kpi.tone === 'warning'
                    ? 'bg-warning/15 text-warning-foreground dark:text-warning'
                    : kpi.tone === 'destructive'
                      ? 'bg-destructive/12 text-destructive'
                      : kpi.tone === 'info'
                        ? 'bg-info/12 text-info'
                        : 'bg-muted text-muted-foreground'
            }`}
          >
            <Icon className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-xs text-muted-foreground">{kpi.label}</p>
            {kpi.loading ? (
              <Skeleton className="h-7 w-20" />
            ) : kpi.error ? (
              <div className="space-y-1.5">
                <p className="text-sm font-medium text-destructive">{labels.refreshError}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-9"
                  onClick={kpi.retry}
                >
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                  {labels.retry}
                </Button>
              </div>
            ) : (
              <p className="text-2xl font-semibold tabular-nums" dir="auto">
                {kpi.value}
              </p>
            )}
            {kpi.hint && !kpi.loading && !kpi.error ? (
              <p className="text-xs text-muted-foreground">{kpi.hint}</p>
            ) : null}
            {kpi.stale ? (
              <p className="text-xs text-warning-foreground dark:text-warning">{labels.stale}</p>
            ) : null}
          </div>
        </div>
        <KpiLink href={kpi.href}>
          {labels.open}
          <ArrowRight className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
        </KpiLink>
      </CardContent>
    </Card>
  );
}

export default function ProjectDashboardPage() {
  const t = useTranslations('dashboard');
  const projectsT = useTranslations('projects');
  const common = useTranslations('common');
  const locale = useLocale();
  const { tenant, membership, permissions } = useWorkspace();
  const { project } = useProjectContext();
  const structure = useStructure(tenant.id, project.id);
  const members = useProjectMembers(tenant.id, project.id);
  const canField = hasPermission(permissions, 'schedule:read');
  const canFinance = hasPermission(permissions, 'finance:read');
  const canResources = hasPermission(permissions, 'resource:read');
  const canQuality = hasPermission(permissions, 'quality_check:read');
  const fieldDashboard = useFieldDashboard(tenant.id, project.id, canField);
  const financeDashboard = useFinanceDashboard(tenant.id, project.id, canFinance);
  const resourcesDashboard = useResourcesDashboard(tenant.id, project.id, canResources);
  const qualityDashboard = useQualityDashboard(tenant.id, project.id, canQuality);
  useDashboardStream({ tenantId: tenant.id, projectId: project.id });

  const base = `/t/${tenant.slug}/p/${project.id}`;

  if (structure.isPending || members.isPending) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-full max-w-lg" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-28" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-64 lg:col-span-2" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  if (structure.isError || members.isError) {
    return (
      <ErrorState
        title={common('errorTitle')}
        description={common('errorBody')}
        retryLabel={common('retry')}
        onRetry={() => {
          void structure.refetch();
          void members.refetch();
        }}
      />
    );
  }

  const data = structure.data.structure;
  const floors = data.buildings.flatMap((building) => building.floors);
  const zones = floors.flatMap((floor) => floor.zones);
  const rooms = floors.flatMap((floor) => floor.rooms);
  const checklist = [
    data.buildings.length > 0,
    floors.length > 0,
    zones.length > 0,
    rooms.length > 0,
    data.lots.length > 0,
  ];
  const completed = checklist.filter(Boolean).length;
  const progress = Math.round((completed / checklist.length) * 100);
  const team = members.data.items;
  const hasStructure = data.buildings.length > 0 || data.lots.length > 0;

  const field = fieldDashboard.data?.dashboard;
  const finance = financeDashboard.data?.dashboard;
  const quality = qualityDashboard.data?.dashboard;
  const resources = resourcesDashboard.data?.dashboard;

  const fieldState = {
    loading: canField && fieldDashboard.isPending && !field,
    error: canField && fieldDashboard.isError && !field,
    stale: canField && fieldDashboard.isError && Boolean(field),
    retry: () => {
      void fieldDashboard.refetch();
    },
  };
  const financeState = {
    loading: canFinance && financeDashboard.isPending && !finance,
    error: canFinance && financeDashboard.isError && !finance,
    stale: canFinance && financeDashboard.isError && Boolean(finance),
    retry: () => {
      void financeDashboard.refetch();
    },
  };
  const qualityState = {
    loading: canQuality && qualityDashboard.isPending && !quality,
    error: canQuality && qualityDashboard.isError && !quality,
    stale: canQuality && qualityDashboard.isError && Boolean(quality),
    retry: () => {
      void qualityDashboard.refetch();
    },
  };
  const resourcesState = {
    loading: canResources && resourcesDashboard.isPending && !resources,
    error: canResources && resourcesDashboard.isError && !resources,
    stale: canResources && resourcesDashboard.isError && Boolean(resources),
    retry: () => {
      void resourcesDashboard.refetch();
    },
  };

  const roleCodes = membership.roles;
  const hasRole = (codes: readonly string[]) => codes.some((code) => roleCodes.includes(code));
  let focus: RoleFocus = 'general';
  if (hasRole(['accountant', 'procurement_manager']) && canFinance) {
    focus = 'finance';
  } else if (hasRole(['site_engineer', 'technical_controller']) && canField) {
    focus = 'field';
  } else if (hasRole(['quality_manager']) && canQuality) {
    focus = 'quality';
  } else if (hasRole(['resource_manager']) && canResources) {
    focus = 'resources';
  } else if (hasRole(['owner', 'general_director', 'project_manager'])) {
    focus = 'general';
  } else if (canField) {
    focus = 'field';
  } else if (canFinance) {
    focus = 'finance';
  } else if (canQuality) {
    focus = 'quality';
  } else if (canResources) {
    focus = 'resources';
  }

  const noData = t('priority.noData');
  const budgetUsedRatio = finance ? percent(finance.executedAmount, finance.budget) : null;
  const paidRatio = finance ? percent(finance.paidAmount, finance.budget) : null;
  const workforceRatio = resources
    ? percent(resources.workforcePresent, resources.workforceExpected)
    : null;
  const pendingLabel = t('priority.kpi.pendingCerts');
  const progressKpi: PriorityKpi = {
    key: 'progress',
    label: t('priority.kpi.progress'),
    value: field
      ? `${formatNumber(field.physicalProgress, locale, { maximumFractionDigits: 1 })}%`
      : noData,
    hint: field
      ? t('priority.kpi.progressHint', {
          inProgress: formatNumber(field.activitiesInProgress, locale),
          stopped: formatNumber(field.activitiesStopped, locale),
        })
      : undefined,
    icon: Gauge,
    tone: 'primary',
    href: `${base}/planning`,
    ...fieldState,
  };
  const budgetKpi: PriorityKpi = {
    key: 'budgetUsed',
    label: t('priority.kpi.budgetUsed'),
    value:
      budgetUsedRatio === null
        ? noData
        : `${formatNumber(budgetUsedRatio, locale, { maximumFractionDigits: 1 })}%`,
    hint:
      finance && budgetUsedRatio !== null
        ? t('priority.kpi.budgetUsedHint', {
            executed: formatCurrency(finance.executedAmount, finance.currency, locale),
            budget: formatCurrency(finance.budget, finance.currency, locale),
          })
        : undefined,
    icon: TrendingUp,
    tone: budgetUsedRatio !== null && budgetUsedRatio > 100 ? 'destructive' : 'success',
    href: `${base}/quantities?section=finance&view=certifications`,
    ...financeState,
  };
  const paidKpi: PriorityKpi = {
    key: 'paidRatio',
    label: t('priority.kpi.paidRatio'),
    value:
      paidRatio === null
        ? noData
        : `${formatNumber(paidRatio, locale, { maximumFractionDigits: 1 })}%`,
    hint: finance
      ? t('priority.kpi.paidHint', {
          paid: formatCurrency(finance.paidAmount, finance.currency, locale),
        })
      : undefined,
    icon: Wallet,
    tone: 'info',
    href: `${base}/quantities?section=finance&view=payments`,
    ...financeState,
  };
  const pendingCertsKpi: PriorityKpi = {
    key: 'pendingCerts',
    label: pendingLabel,
    value: finance ? formatNumber(finance.certificationsPending, locale) : noData,
    hint: finance
      ? t('priority.kpi.verifiedHint', {
          count: formatNumber(finance.certificationsVerified, locale),
        })
      : undefined,
    icon: Receipt,
    tone: finance && finance.certificationsPending > 0 ? 'warning' : 'muted',
    href: `${base}/quantities?section=finance&view=certifications&status=pending`,
    ...financeState,
  };
  const positionKpi: PriorityKpi = {
    key: 'position',
    label: t('priority.kpi.position'),
    value: finance ? formatCurrency(finance.financialPosition, finance.currency, locale) : noData,
    icon: Wallet,
    tone: finance && Number(finance.financialPosition) < 0 ? 'destructive' : 'success',
    href: `${base}/quantities?section=finance`,
    ...financeState,
  };
  const overdueSnagsKpi: PriorityKpi = {
    key: 'overdueSnags',
    label: t('priority.kpi.overdueSnags'),
    value: quality ? formatNumber(quality.snagsOverdue, locale) : noData,
    hint: quality
      ? t('priority.kpi.openSnagsHint', {
          overdue: formatNumber(quality.snagsOverdue, locale),
          open: formatNumber(quality.snagsOpen, locale),
        })
      : undefined,
    icon: ShieldAlert,
    tone: quality && quality.snagsOverdue > 0 ? 'destructive' : quality ? 'success' : 'muted',
    href: `${base}/observations?tab=snags&overdue=1`,
    ...qualityState,
  };
  const openSnagsKpi: PriorityKpi = {
    key: 'openSnags',
    label: t('priority.kpi.openSnags'),
    value: quality ? formatNumber(quality.snagsOpen, locale) : noData,
    hint: quality
      ? t('priority.kpi.qualityIndexHint', {
          value: formatNumber(quality.qualityIndex, locale),
        })
      : undefined,
    icon: ShieldAlert,
    tone: quality && quality.snagsOpen > 0 ? 'warning' : quality ? 'success' : 'muted',
    href: `${base}/observations?tab=snags`,
    ...qualityState,
  };
  const failedChecksKpi: PriorityKpi = {
    key: 'failedChecks',
    label: t('priority.kpi.failedChecks'),
    value: quality ? formatNumber(quality.nonConformitiesOpen, locale) : noData,
    hint: quality
      ? t('priority.kpi.checksPendingHint', {
          count: formatNumber(quality.checksPending, locale),
        })
      : undefined,
    icon: BadgeCheck,
    tone: quality && quality.nonConformitiesOpen > 0 ? 'warning' : quality ? 'success' : 'muted',
    href: `${base}/quality?result=fail`,
    ...qualityState,
  };
  const readinessKpi: PriorityKpi = {
    key: 'readiness',
    label: t('priority.kpi.equipmentReadiness'),
    value: resources
      ? `${formatNumber(resources.equipmentReadiness, locale, { maximumFractionDigits: 1 })}%`
      : noData,
    hint: resources
      ? t('priority.kpi.equipmentHint', {
          available: formatNumber(resources.equipmentAvailable, locale),
          total: formatNumber(resources.equipmentTotal, locale),
        })
      : undefined,
    icon: Truck,
    tone: 'info',
    href: `${base}/quantities?section=resources&view=equipment`,
    ...resourcesState,
  };
  const workforceKpi: PriorityKpi = {
    key: 'workforce',
    label: t('priority.kpi.workforcePresent'),
    value:
      workforceRatio === null
        ? noData
        : `${formatNumber(workforceRatio, locale, { maximumFractionDigits: 1 })}%`,
    hint: resources
      ? t('priority.kpi.workforceHint', {
          present: formatNumber(resources.workforcePresent, locale),
          expected: formatNumber(resources.workforceExpected, locale),
        })
      : undefined,
    icon: UsersRound,
    tone: 'primary',
    href: `${base}/quantities?section=resources&view=workforce`,
    ...resourcesState,
  };
  const materialsKpi: PriorityKpi = {
    key: 'materialsMissing',
    label: t('priority.kpi.materialsMissing'),
    value: resources ? formatNumber(resources.materialsMissing, locale) : noData,
    icon: Truck,
    tone: resources && resources.materialsMissing > 0 ? 'warning' : 'muted',
    href: `${base}/quantities?section=resources&view=stock&belowMinimum=1`,
    ...resourcesState,
  };
  const structureKpi: PriorityKpi = {
    key: 'structure',
    label: t('priority.kpi.structureCompletion'),
    value: `${formatNumber(progress, locale)}%`,
    hint: t('priority.kpi.structureHint', { done: completed, total: checklist.length }),
    icon: ListTree,
    tone: 'primary',
    href: `${base}/structure`,
    loading: false,
    error: false,
    stale: false,
    retry: () => undefined,
  };
  const membersKpi: PriorityKpi = {
    key: 'members',
    label: t('priority.kpi.members'),
    value: formatNumber(team.length, locale),
    hint: t('priority.kpi.membersHint'),
    icon: Users,
    tone: 'muted',
    href: `${base}/members`,
    loading: false,
    error: false,
    stale: false,
    retry: () => undefined,
  };

  const priorityKpis: readonly PriorityKpi[] = (() => {
    const list: PriorityKpi[] = [];
    if (focus === 'finance') {
      list.push(budgetKpi, paidKpi, pendingCertsKpi, positionKpi);
      if (canQuality) {
        list.push(overdueSnagsKpi);
      }
      return list.slice(0, 5);
    }
    if (focus === 'field') {
      list.push(progressKpi);
      if (canQuality) {
        list.push(overdueSnagsKpi);
      }
      if (canFinance) {
        list.push(pendingCertsKpi);
      }
      list.push(canResources ? readinessKpi : structureKpi);
      return list.slice(0, 5);
    }
    if (focus === 'quality') {
      list.push(openSnagsKpi, overdueSnagsKpi, failedChecksKpi);
      list.push(canField ? progressKpi : structureKpi);
      return list.slice(0, 5);
    }
    if (focus === 'resources') {
      list.push(readinessKpi, workforceKpi, materialsKpi);
      list.push(canField ? progressKpi : structureKpi);
      return list.slice(0, 5);
    }
    if (canField) {
      list.push(progressKpi);
    } else if (canFinance) {
      list.push(budgetKpi);
    }
    if (canFinance) {
      list.push(budgetKpi, pendingCertsKpi);
    }
    if (canQuality) {
      list.push(overdueSnagsKpi);
    }
    if (canResources) {
      list.push(readinessKpi);
    }
    list.push(structureKpi, membersKpi);
    const seen = new Set<string>();
    return list
      .filter((kpi) => {
        if (seen.has(kpi.key)) {
          return false;
        }
        seen.add(kpi.key);
        return true;
      })
      .slice(0, 5);
  })();

  const exceptions: ExceptionItem[] = [];
  if (quality) {
    if (quality.snagsOverdue > 0) {
      exceptions.push({
        id: 'overdueSnags',
        label: t('exceptions.overdueSnags', { count: formatNumber(quality.snagsOverdue, locale) }),
        count: quality.snagsOverdue,
        href: `${base}/observations?tab=snags&overdue=1`,
        urgent: true,
      });
    }
    if (quality.nonConformitiesOpen > 0) {
      exceptions.push({
        id: 'failedChecks',
        label: t('exceptions.failedChecks', {
          count: formatNumber(quality.nonConformitiesOpen, locale),
        }),
        count: quality.nonConformitiesOpen,
        href: `${base}/quality?result=fail`,
        urgent: false,
      });
    }
  }
  if (finance && finance.certificationsPending > 0) {
    exceptions.push({
      id: 'pendingCerts',
      label: t('exceptions.pendingCerts', {
        count: formatNumber(finance.certificationsPending, locale),
      }),
      count: finance.certificationsPending,
      href: `${base}/quantities?section=finance&view=certifications&status=pending`,
      urgent: false,
    });
  }
  if (field && field.activitiesStopped > 0) {
    exceptions.push({
      id: 'stoppedActivities',
      label: t('exceptions.stoppedActivities', {
        count: formatNumber(field.activitiesStopped, locale),
      }),
      count: field.activitiesStopped,
      href: `${base}/planning?status=stopped`,
      urgent: true,
    });
  }
  if (resources && resources.materialsMissing > 0) {
    exceptions.push({
      id: 'materialsMissing',
      label: t('exceptions.materialsMissing', {
        count: formatNumber(resources.materialsMissing, locale),
      }),
      count: resources.materialsMissing,
      href: `${base}/quantities?section=resources&view=stock&belowMinimum=1`,
      urgent: false,
    });
  }
  const anySourceError =
    fieldState.error ||
    financeState.error ||
    qualityState.error ||
    resourcesState.error ||
    fieldState.stale ||
    financeState.stale ||
    qualityState.stale ||
    resourcesState.stale;

  const chartSource:
    | {
        readonly kind: 'bars';
        readonly title: string;
        readonly question: string;
        readonly summary: string;
        readonly items: readonly ProgressBarItem[];
        readonly updatedAt?: string;
      }
    | {
        readonly kind: 'empty';
        readonly title: string;
        readonly question: string;
        readonly summary: string;
        readonly updatedAt?: string;
      } = (() => {
    if (canField) {
      if (field) {
        const lotItems: ProgressBarItem[] = field.progressByLot.map((lot) => ({
          id: lot.id,
          label: lot.name,
          value: lot.progress,
          hint: t('chart.activitiesCount', { count: formatNumber(lot.activities, locale) }),
        }));
        if (lotItems.length > 0) {
          return {
            kind: 'bars',
            title: t('chart.title'),
            question: t('chart.questionField'),
            summary: t('chart.summaryField', {
              value: formatNumber(field.physicalProgress, locale, { maximumFractionDigits: 1 }),
              count: formatNumber(lotItems.length, locale),
            }),
            items: lotItems,
            updatedAt: t('priority.updatedAt', { time: formatDateTime(field.generatedAt, locale) }),
          };
        }
        if (field.activitiesTotal > 0) {
          return {
            kind: 'bars',
            title: t('chart.title'),
            question: t('chart.questionProject'),
            summary: t('chart.summaryProject', {
              value: formatNumber(field.physicalProgress, locale, { maximumFractionDigits: 1 }),
            }),
            items: [
              {
                id: 'project',
                label: t('chart.projectTotal'),
                value: field.physicalProgress,
                hint: t('chart.activitiesCount', {
                  count: formatNumber(field.activitiesTotal, locale),
                }),
              },
            ],
            updatedAt: t('priority.updatedAt', { time: formatDateTime(field.generatedAt, locale) }),
          };
        }
        return {
          kind: 'empty',
          title: t('chart.title'),
          question: t('chart.questionField'),
          summary: t('chart.noActivities'),
          updatedAt: t('priority.updatedAt', { time: formatDateTime(field.generatedAt, locale) }),
        };
      }
      if (fieldState.loading) {
        return {
          kind: 'empty',
          title: t('chart.title'),
          question: t('chart.questionField'),
          summary: t('chart.empty'),
        };
      }
      return {
        kind: 'empty',
        title: t('chart.title'),
        question: t('chart.questionField'),
        summary: t('chart.unavailable'),
      };
    }
    if (canFinance) {
      if (finance) {
        const executed = percent(finance.executedAmount, finance.budget);
        const paid = percent(finance.paidAmount, finance.budget);
        if (executed !== null && paid !== null) {
          return {
            kind: 'bars',
            title: t('chart.title'),
            question: t('chart.questionBudget'),
            summary: t('chart.summaryBudget', {
              value: formatNumber(executed, locale, { maximumFractionDigits: 1 }),
              executed: formatCurrency(finance.executedAmount, finance.currency, locale),
              budget: formatCurrency(finance.budget, finance.currency, locale),
            }),
            items: [
              { id: 'executed', label: t('chart.executed'), value: executed },
              { id: 'paid', label: t('chart.paid'), value: paid },
            ],
            updatedAt: t('priority.updatedAt', {
              time: formatDateTime(finance.generatedAt, locale),
            }),
          };
        }
        return {
          kind: 'empty',
          title: t('chart.title'),
          question: t('chart.questionBudget'),
          summary: t('chart.empty'),
          updatedAt: t('priority.updatedAt', { time: formatDateTime(finance.generatedAt, locale) }),
        };
      }
      return {
        kind: 'empty',
        title: t('chart.title'),
        question: t('chart.questionBudget'),
        summary: financeState.loading ? t('chart.empty') : t('chart.unavailable'),
      };
    }
    if (canResources && resources) {
      return {
        kind: 'bars',
        title: t('chart.title'),
        question: t('chart.questionResources'),
        summary: t('chart.summaryResources', {
          value: formatNumber(resources.equipmentReadiness, locale, { maximumFractionDigits: 1 }),
          present: formatNumber(resources.workforcePresent, locale),
          expected: formatNumber(resources.workforceExpected, locale),
        }),
        items: [
          {
            id: 'readiness',
            label: t('priority.kpi.equipmentReadiness'),
            value: resources.equipmentReadiness,
          },
          {
            id: 'workforce',
            label: t('priority.kpi.workforcePresent'),
            value: workforceRatio ?? 0,
          },
        ],
        updatedAt: t('priority.updatedAt', { time: formatDateTime(resources.generatedAt, locale) }),
      };
    }
    return {
      kind: 'bars',
      title: t('chart.title'),
      question: t('chart.questionStructure'),
      summary: t('chart.summaryStructure', {
        value: formatNumber(progress, locale),
        done: completed,
        total: checklist.length,
      }),
      items: [{ id: 'structure', label: t('chart.projectTotal'), value: progress }],
    };
  })();

  const indicatorGroups = [
    { key: 'g01', href: `/t/${tenant.slug}/projects` },
    { key: 'g02', href: `${base}/documents` },
    { key: 'g03', href: `${base}/bim` },
    { key: 'g04', href: `${base}/planning` },
    { key: 'g05', href: `${base}/quality` },
    { key: 'g06', href: `${base}/reports` },
    { key: 'g07', href: `${base}/quantities?section=finance` },
    { key: 'g08', href: `${base}/quantities?section=resources` },
    { key: 'g09', href: `${base}/assistant` },
    { key: 'g10', href: `${base}/bim` },
  ] as const;

  const latestGeneratedAt = [
    field?.generatedAt,
    finance?.generatedAt,
    quality?.generatedAt,
    resources?.generatedAt,
  ]
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{project.name}</h1>
            <Badge variant={projectStatusVariant(project.status)}>
              {projectsT(`statuses.${project.status}`)}
            </Badge>
            <span className="font-mono text-xs text-muted-foreground" dir="ltr">
              {project.code}
            </span>
          </div>
          <p className="max-w-3xl text-sm text-muted-foreground">
            {project.description || t('noDescription')}
          </p>
          <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <div className="flex gap-1">
              <dt>{t('budget')}:</dt>
              <dd className="font-medium text-foreground" dir="ltr">
                {formatCurrency(project.budget, project.currency, locale)}
              </dd>
            </div>
            <div className="flex gap-1">
              <dt>{t('plannedDates')}:</dt>
              <dd className="font-medium text-foreground">
                {project.plannedStartDate || project.plannedEndDate
                  ? projectsT('dateRange', {
                      start: formatDate(project.plannedStartDate, locale),
                      end: formatDate(project.plannedEndDate, locale),
                    })
                  : projectsT('noDates')}
              </dd>
            </div>
            <div className="flex gap-1">
              <dt>{t('members')}:</dt>
              <dd className="font-medium text-foreground tabular-nums">
                {formatNumber(team.length, locale)}
              </dd>
            </div>
          </dl>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`${base}/structure`}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            <ListTree aria-hidden="true" />
            {t('openStructure')}
          </Link>
          <Link
            href={`${base}/members`}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            <Users aria-hidden="true" />
            {t('openMembers')}
          </Link>
        </div>
      </div>

      <section aria-labelledby="priority-kpis-title" className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="priority-kpis-title" className="text-base font-semibold">
            {t('priority.title')}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t('priority.period')}
            {latestGeneratedAt
              ? ` · ${t('priority.updatedAt', { time: formatDateTime(latestGeneratedAt, locale) })}`
              : null}
          </p>
        </div>
        {anySourceError ? (
          <p className="text-xs text-warning-foreground dark:text-warning" role="status">
            {t('staleWarning')}
          </p>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {priorityKpis.map((kpi) => (
            <PriorityKpiCard
              key={kpi.key}
              kpi={kpi}
              labels={{
                open: t('priority.open'),
                retry: t('priority.retry'),
                refreshError: t('priority.refreshError'),
                stale: t('priority.stale'),
              }}
            />
          ))}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
            <div className="space-y-1">
              <CardTitle className="text-base">{t('exceptions.title')}</CardTitle>
              <p className="text-xs text-muted-foreground">{t('exceptions.subtitle')}</p>
            </div>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-warning/15 text-warning-foreground dark:text-warning">
              <Clock3 className="size-4" aria-hidden="true" />
            </span>
          </CardHeader>
          <CardContent className="space-y-3">
            {exceptions.length === 0 ? (
              <div className="flex items-start gap-2 rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
                <span>{t('exceptions.empty')}</span>
              </div>
            ) : (
              <ul className="space-y-2">
                {exceptions.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start justify-between gap-2 rounded-md border border-border p-3"
                  >
                    <div className="flex min-w-0 items-start gap-2">
                      <span
                        className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full ${
                          item.urgent
                            ? 'bg-destructive/12 text-destructive'
                            : 'bg-warning/15 text-warning-foreground dark:text-warning'
                        }`}
                      >
                        <ShieldAlert className="size-3.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-medium leading-snug">{item.label}</p>
                        <Badge variant={item.urgent ? 'destructive' : 'outline'}>
                          {item.urgent
                            ? t('exceptions.priorityHigh')
                            : t('exceptions.priorityNormal')}
                        </Badge>
                      </div>
                    </div>
                    <Link
                      href={item.href}
                      className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-sm text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {t('exceptions.open')}
                      <ArrowRight className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {anySourceError ? (
              <p className="text-xs text-muted-foreground" role="status">
                {t('exceptions.unavailable')}
              </p>
            ) : null}
          </CardContent>
        </Card>

        <div className="lg:col-span-2">
          {chartSource.kind === 'bars' ? (
            <ProgressBars
              title={chartSource.title}
              question={chartSource.question}
              summary={chartSource.summary}
              items={chartSource.items}
              unitLabel={t('chart.unitPercent')}
              periodLabel={t('chart.periodCurrent')}
              updatedAtLabel={chartSource.updatedAt}
              emptyLabel={t('chart.empty')}
              columnLabel={t('chart.columnLabel')}
              valueLabel={t('chart.columnValue')}
            />
          ) : (
            <ProgressBars
              title={chartSource.title}
              question={chartSource.question}
              summary={chartSource.summary}
              items={[]}
              unitLabel={t('chart.unitPercent')}
              periodLabel={t('chart.periodCurrent')}
              updatedAtLabel={chartSource.updatedAt}
              emptyLabel={chartSource.summary}
              columnLabel={t('chart.columnLabel')}
              valueLabel={t('chart.columnValue')}
            />
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle>{t('structure')}</CardTitle>
              <p className="text-sm text-muted-foreground">
                {t('structureProgressValue', { done: completed, total: checklist.length })}
              </p>
            </div>
            <span className="text-2xl font-semibold tabular-nums text-primary">
              {formatNumber(progress, locale)}%
            </span>
          </CardHeader>
          <CardContent className="space-y-5">
            <Progress value={progress} label={t('structureProgress')} />

            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                { label: t('buildings'), value: data.buildings.length, icon: Building2 },
                { label: t('floors'), value: floors.length, icon: Layers },
                { label: t('zones'), value: zones.length, icon: MapPin },
                { label: t('rooms'), value: rooms.length, icon: DoorOpen },
                { label: t('lots'), value: data.lots.length, icon: Briefcase },
              ].map((item) => (
                <div key={item.label} className="rounded-md border border-border bg-muted/30 p-2.5">
                  <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <item.icon className="size-3.5" aria-hidden="true" />
                    {item.label}
                  </dt>
                  <dd className="mt-1 text-xl font-semibold tabular-nums">
                    {formatNumber(item.value, locale)}
                  </dd>
                </div>
              ))}
            </dl>

            {hasStructure ? (
              <ul className="divide-y divide-border rounded-md border border-border">
                {data.buildings.map((building) => {
                  const buildingFloors = building.floors.length;
                  const buildingRooms = building.floors.reduce(
                    (total, floor) => total + floor.rooms.length,
                    0,
                  );
                  return (
                    <li key={building.id} className="flex items-center gap-3 px-3 py-2.5">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                        <Building2 className="size-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{building.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {building.code} · {buildingFloors} {t('floors')} · {buildingRooms}{' '}
                          {t('rooms')}
                        </span>
                      </span>
                    </li>
                  );
                })}
                {data.lots.length > 0 ? (
                  <li className="flex flex-wrap gap-1.5 px-3 py-2.5">
                    {data.lots.map((lot) => (
                      <Badge key={lot.id} variant="outline">
                        {lot.code} · {lot.name}
                      </Badge>
                    ))}
                  </li>
                ) : null}
              </ul>
            ) : (
              <EmptyState
                icon={<ListTree className="size-5" aria-hidden="true" />}
                title={t('emptyStructureTitle')}
                description={t('emptyStructureBody')}
                action={
                  <Link href={`${base}/structure`} className={buttonVariants({ size: 'sm' })}>
                    {t('openStructure')}
                    <ArrowRight className="rtl:-scale-x-100" aria-hidden="true" />
                  </Link>
                }
              />
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MapPin className="size-4 text-muted-foreground" aria-hidden="true" />
                {t('site')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {project.siteAddress ? (
                <p>{project.siteAddress}</p>
              ) : (
                <p className="text-muted-foreground">{t('siteNotSet')}</p>
              )}
              {project.siteLatitude && project.siteLongitude ? (
                <p className="font-mono text-xs text-muted-foreground" dir="ltr">
                  {project.siteLatitude}, {project.siteLongitude}
                </p>
              ) : null}
              <div className="pt-1">
                <Link
                  href={`${base}/settings`}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  {t('openSettings')}
                </Link>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle>{t('team')}</CardTitle>
              <Link
                href={`${base}/members`}
                className="text-xs font-medium text-primary hover:underline"
              >
                {t('openMembers')}
              </Link>
            </CardHeader>
            <CardContent>
              {team.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('emptyTeam')}</p>
              ) : (
                <ul className="space-y-2.5">
                  {team.slice(0, 6).map((member) => (
                    <li key={member.id} className="flex items-center gap-2.5">
                      <Avatar name={member.name} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{member.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {member.email}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <AnalyticsPanel
        id="all-indicators"
        title={t('allIndicators.title')}
        description={t('allIndicators.subtitle')}
      >
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
          {indicatorGroups.map((group) => (
            <li key={group.key}>
              <Link
                href={group.href}
                className="flex min-h-16 flex-col justify-between gap-1 rounded-md border border-border p-3 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="text-sm font-medium">{t(`allIndicators.${group.key}`)}</span>
                <span className="flex items-center justify-between gap-1 text-xs text-muted-foreground">
                  {t('allIndicators.indicators', { count: 10 })}
                  <ArrowRight className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ul>

        <div className="grid gap-4 lg:grid-cols-3">
          {canField ? (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Gauge className="size-4 text-muted-foreground" aria-hidden="true" />
                  {t('g04.title')}
                </CardTitle>
                <Link
                  href={`${base}/planning`}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  {t('g04.open')}
                </Link>
              </CardHeader>
              <CardContent>
                {fieldState.loading ? (
                  <Skeleton className="h-24 w-full" />
                ) : fieldState.error ? (
                  <p className="text-sm text-muted-foreground">{t('g04.unavailable')}</p>
                ) : field ? (
                  <>
                    <p className="text-2xl font-semibold tabular-nums">
                      {formatNumber(field.physicalProgress, locale, { maximumFractionDigits: 1 })}%
                    </p>
                    <p className="text-xs text-muted-foreground">{t('g04.physicalProgress')}</p>
                    <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <dt className="text-muted-foreground">{t('g04.inProgress')}</dt>
                        <dd className="font-medium tabular-nums">
                          {formatNumber(field.activitiesInProgress, locale)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">{t('g04.stopped')}</dt>
                        <dd className="font-medium tabular-nums">
                          {formatNumber(field.activitiesStopped, locale)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">{t('g04.completed')}</dt>
                        <dd className="font-medium tabular-nums">
                          {formatNumber(field.activitiesCompleted, locale)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">{t('g04.notStarted')}</dt>
                        <dd className="font-medium tabular-nums">
                          {formatNumber(field.activitiesNotStarted, locale)}
                        </dd>
                      </div>
                    </dl>
                  </>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          {canFinance ? (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <TrendingUp className="size-4 text-muted-foreground" aria-hidden="true" />
                  {t('g07.title')}
                </CardTitle>
                <Link
                  href={`${base}/quantities?section=finance`}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  {t('g07.open')}
                </Link>
              </CardHeader>
              <CardContent>
                {financeState.loading ? (
                  <Skeleton className="h-24 w-full" />
                ) : financeState.error ? (
                  <p className="text-sm text-muted-foreground">{t('g07.unavailable')}</p>
                ) : finance ? (
                  <dl className="space-y-2 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">{t('g07.budget')}</dt>
                      <dd className="font-medium tabular-nums" dir="ltr">
                        {formatCurrency(finance.budget, finance.currency, locale)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">{t('g07.executed')}</dt>
                      <dd className="font-medium tabular-nums" dir="ltr">
                        {formatCurrency(finance.executedAmount, finance.currency, locale)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">{t('g07.paid')}</dt>
                      <dd className="font-medium tabular-nums" dir="ltr">
                        {formatCurrency(finance.paidAmount, finance.currency, locale)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
                      <dt className="text-muted-foreground">{t('g07.position')}</dt>
                      <dd
                        className={
                          Number(finance.financialPosition) < 0
                            ? 'font-semibold text-destructive tabular-nums'
                            : 'font-semibold text-success tabular-nums'
                        }
                        dir="ltr"
                      >
                        {formatCurrency(finance.financialPosition, finance.currency, locale)}
                      </dd>
                    </div>
                  </dl>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          {canResources ? (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Truck className="size-4 text-muted-foreground" aria-hidden="true" />
                  {t('g08.title')}
                </CardTitle>
                <Link
                  href={`${base}/quantities?section=resources`}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  {t('g08.open')}
                </Link>
              </CardHeader>
              <CardContent>
                {resourcesState.loading ? (
                  <Skeleton className="h-24 w-full" />
                ) : resourcesState.error ? (
                  <p className="text-sm text-muted-foreground">{t('g08.unavailable')}</p>
                ) : resources ? (
                  <dl className="space-y-2 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="flex items-center gap-1.5 text-muted-foreground">
                        <UsersRound className="size-3.5" aria-hidden="true" />
                        {t('g08.present')}
                      </dt>
                      <dd className="font-medium tabular-nums">
                        {formatNumber(resources.workforcePresent, locale)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">{t('g08.readiness')}</dt>
                      <dd className="font-medium tabular-nums">
                        {formatNumber(resources.equipmentReadiness, locale, {
                          maximumFractionDigits: 1,
                        })}
                        %
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">{t('g08.materialsMissing')}</dt>
                      <dd className="font-medium tabular-nums">
                        {formatNumber(resources.materialsMissing, locale)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-muted-foreground">{t('g08.deliveriesExpected')}</dt>
                      <dd className="font-medium tabular-nums">
                        {formatNumber(resources.deliveriesExpected, locale)}
                      </dd>
                    </div>
                  </dl>
                ) : null}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </AnalyticsPanel>
    </div>
  );
}
