'use client';

import {
  Banknote,
  CircleDollarSign,
  FileCheck2,
  Landmark,
  Receipt,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, type ReactNode } from 'react';
import {
  Button,
  Card,
  CardContent,
  ErrorState,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@p01/ui';
import { usePathname, useRouter } from '@/i18n/navigation';
import { formatCurrency } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import { useFinanceDashboard, useStructure } from '@/lib/queries';
import { useProjectContext } from '@/components/projects/project-context';
import { useWorkspace } from '@/components/workspace/workspace-context';
import { KpiCard } from '@/components/p2/kpi';
import { useErrorMessage } from '@/lib/errors';
import { CertificationsTab, QuantitiesTab, StatementsTab } from '@/components/p3/finance-tabs';
import {
  InvoicesTab,
  PaymentsTab,
  PenaltiesTab,
  RetentionsTab,
} from '@/components/p3/finance-tabs-2';
import { ContractsTab } from '@/components/p3/contracts-tab';
import { EquipmentTab, MaterialsTab, StockTab, WorkforceTab } from '@/components/p3/resource-tabs';

type GroupId = 'quantities' | 'finance' | 'resources';

const GROUP_ORDER: readonly GroupId[] = ['quantities', 'finance', 'resources'];

interface FinanceView {
  readonly id: string;
  readonly group: GroupId;
  readonly label: string;
  readonly permission: string;
  readonly content: ReactNode;
}

interface FinanceGroup {
  readonly id: GroupId;
  readonly label: string;
  readonly hint: string;
  readonly views: readonly FinanceView[];
}

function destinationHref(pathname: string, groupId: string, viewId: string): string {
  const params = new URLSearchParams({ section: groupId, view: viewId });
  return `${pathname}?${params.toString()}`;
}

function QuantitiesSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-96 max-w-full" />
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-11 w-36" />
        <Skeleton className="h-11 w-24" />
        <Skeleton className="h-11 w-24" />
      </div>
      <Skeleton className="h-11 w-72 max-w-full" />
      <Skeleton className="h-72 w-full" />
    </div>
  );
}

function QuantitiesPageContent() {
  const t = useTranslations('finance');
  const common = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const statusParam = searchParams.get('status') ?? undefined;
  const belowMinimumParam = searchParams.get('belowMinimum') === '1';
  const { tenant, permissions } = useWorkspace();
  const { project } = useProjectContext();
  const canManageFinance = hasPermission(permissions, 'finance:manage');
  const canManageQuantities = hasPermission(permissions, 'quantity:manage');
  const canManageResources = hasPermission(permissions, 'resource:manage');
  const canManagePlanning = hasPermission(permissions, 'project:update');
  const canReadFinance = hasPermission(permissions, 'finance:read');
  const structure = useStructure(tenant.id, project.id);

  const allViews = useMemo<readonly FinanceView[]>(
    () => [
      {
        id: 'quantities',
        group: 'quantities',
        label: t('tabs.quantities'),
        permission: 'quantity:read',
        content: (
          <QuantitiesTab
            tenantId={tenant.id}
            projectId={project.id}
            currency={project.currency}
            structure={structure.data?.structure}
            canManage={canManageQuantities}
          />
        ),
      },
      {
        id: 'certifications',
        group: 'finance',
        label: t('tabs.certifications'),
        permission: 'finance:read',
        content: (
          <CertificationsTab
            tenantId={tenant.id}
            projectId={project.id}
            currency={project.currency}
            structure={structure.data?.structure}
            canManage={canManageFinance}
            initialStatus={statusParam}
          />
        ),
      },
      {
        id: 'statements',
        group: 'finance',
        label: t('tabs.statements'),
        permission: 'finance:read',
        content: (
          <StatementsTab
            tenantId={tenant.id}
            projectId={project.id}
            currency={project.currency}
            structure={structure.data?.structure}
            canManage={canManageFinance}
          />
        ),
      },
      {
        id: 'invoices',
        group: 'finance',
        label: t('tabs.invoices'),
        permission: 'finance:read',
        content: (
          <InvoicesTab
            tenantId={tenant.id}
            projectId={project.id}
            currency={project.currency}
            structure={structure.data?.structure}
            canManage={canManageFinance}
          />
        ),
      },
      {
        id: 'payments',
        group: 'finance',
        label: t('tabs.payments'),
        permission: 'finance:read',
        content: (
          <PaymentsTab
            tenantId={tenant.id}
            projectId={project.id}
            currency={project.currency}
            structure={structure.data?.structure}
            canManage={canManageFinance}
          />
        ),
      },
      {
        id: 'retentions',
        group: 'finance',
        label: t('tabs.retentions'),
        permission: 'finance:read',
        content: (
          <RetentionsTab
            tenantId={tenant.id}
            projectId={project.id}
            currency={project.currency}
            structure={structure.data?.structure}
            canManage={canManageFinance}
          />
        ),
      },
      {
        id: 'penalties',
        group: 'finance',
        label: t('tabs.penalties'),
        permission: 'finance:read',
        content: (
          <PenaltiesTab
            tenantId={tenant.id}
            projectId={project.id}
            currency={project.currency}
            structure={structure.data?.structure}
            canManage={canManageFinance}
          />
        ),
      },
      {
        id: 'contracts',
        group: 'quantities',
        label: t('tabs.contracts'),
        permission: 'project:read',
        content: (
          <ContractsTab
            tenantId={tenant.id}
            projectId={project.id}
            currency={project.currency}
            structure={structure.data?.structure}
            canManage={canManagePlanning}
          />
        ),
      },
      {
        id: 'materials',
        group: 'resources',
        label: t('tabs.materials'),
        permission: 'resource:read',
        content: (
          <MaterialsTab
            tenantId={tenant.id}
            projectId={project.id}
            currency={project.currency}
            structure={structure.data?.structure}
            canManage={canManageResources}
          />
        ),
      },
      {
        id: 'stock',
        group: 'resources',
        label: t('tabs.stock'),
        permission: 'resource:read',
        content: (
          <StockTab
            tenantId={tenant.id}
            projectId={project.id}
            currency={project.currency}
            structure={structure.data?.structure}
            canManage={canManageResources}
            initialBelowMinimum={belowMinimumParam}
          />
        ),
      },
      {
        id: 'equipment',
        group: 'resources',
        label: t('tabs.equipment'),
        permission: 'resource:read',
        content: (
          <EquipmentTab
            tenantId={tenant.id}
            projectId={project.id}
            currency={project.currency}
            structure={structure.data?.structure}
            canManage={canManageResources}
          />
        ),
      },
      {
        id: 'workforce',
        group: 'resources',
        label: t('tabs.workforce'),
        permission: 'resource:read',
        content: (
          <WorkforceTab
            tenantId={tenant.id}
            projectId={project.id}
            currency={project.currency}
            structure={structure.data?.structure}
            canManage={canManageResources}
          />
        ),
      },
    ],
    [
      canManageFinance,
      canManagePlanning,
      canManageQuantities,
      canManageResources,
      project.currency,
      project.id,
      statusParam,
      belowMinimumParam,
      structure.data,
      t,
      tenant.id,
    ],
  );

  const permittedViews = useMemo(
    () => allViews.filter((view) => hasPermission(permissions, view.permission)),
    [allViews, permissions],
  );

  const groups = useMemo<readonly FinanceGroup[]>(
    () =>
      GROUP_ORDER.map((id) => ({
        id,
        label: t(`groups.${id}`),
        hint: t(`groupHints.${id}`),
        views: permittedViews.filter((view) => view.group === id),
      })).filter((group) => group.views.length > 0),
    [permittedViews, t],
  );

  const viewParam = searchParams.get('view') || null;
  const sectionParam = searchParams.get('section') || null;
  const defaultView = permittedViews[0] ?? null;
  let unavailable = false;
  let activeView: FinanceView | null = null;
  let activeGroupId: GroupId | null = null;

  if (permittedViews.length > 0) {
    if (viewParam) {
      const matched = allViews.find((view) => view.id === viewParam);
      if (
        !matched ||
        !hasPermission(permissions, matched.permission) ||
        (sectionParam !== null && sectionParam !== matched.group)
      ) {
        unavailable = true;
      } else {
        activeView = matched;
        activeGroupId = matched.group;
      }
    } else if (sectionParam) {
      const group = groups.find((item) => item.id === sectionParam);
      if (!group) {
        unavailable = true;
      } else {
        activeView = group.views[0] ?? null;
        activeGroupId = group.id;
      }
    } else {
      activeView = defaultView;
      activeGroupId = defaultView?.group ?? null;
    }
  }

  const activeGroup = activeGroupId
    ? (groups.find((group) => group.id === activeGroupId) ?? null)
    : null;

  const dashboard = useFinanceDashboard(
    tenant.id,
    project.id,
    canReadFinance && !unavailable && activeGroupId === 'finance',
  );

  useEffect(() => {
    if (unavailable || !activeView || !activeGroupId) {
      return;
    }
    if (viewParam === activeView.id && sectionParam === activeGroupId) {
      return;
    }
    router.replace(destinationHref(pathname, activeGroupId, activeView.id), { scroll: false });
  }, [activeGroupId, activeView, pathname, router, sectionParam, unavailable, viewParam]);

  if (permittedViews.length === 0) {
    return (
      <ErrorState
        title={common('errorTitle')}
        description={t('noAccess')}
        retryLabel={common('retry')}
      />
    );
  }

  const selectView = (viewId: string) => {
    const target = permittedViews.find((view) => view.id === viewId);
    if (!target || target.id === activeView?.id) {
      return;
    }
    router.push(destinationHref(pathname, target.group, target.id), { scroll: false });
  };

  const selectGroup = (groupId: GroupId) => {
    const group = groups.find((item) => item.id === groupId);
    const first = group?.views[0];
    if (!first || groupId === activeGroupId) {
      return;
    }
    router.push(destinationHref(pathname, first.group, first.id), { scroll: false });
  };

  const kpis = dashboard.data?.dashboard;

  return (
    <div className="space-y-4 max-lg:[&_button]:min-h-11 max-lg:[&_button]:min-w-11 max-lg:[&_[role=combobox]]:min-h-11 max-lg:[&_input]:min-h-11">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      {unavailable || !activeView || !activeGroup ? (
        <Card className="p-5">
          <div role="alert" className="space-y-2">
            <h2 className="text-base font-semibold">{t('unavailable.title')}</h2>
            <p className="max-w-xl text-sm text-muted-foreground">{t('unavailable.body')}</p>
            {defaultView ? (
              <Button
                className="mt-2 h-11 lg:h-9"
                onClick={() =>
                  router.push(destinationHref(pathname, defaultView.group, defaultView.id), {
                    scroll: false,
                  })
                }
              >
                {t('unavailable.back')}
              </Button>
            ) : null}
          </div>
        </Card>
      ) : (
        <>
          <nav aria-label={t('groupsLabel')} className="flex flex-wrap gap-2">
            {groups.map((group) => {
              const active = group.id === activeGroupId;
              return (
                <button
                  key={group.id}
                  type="button"
                  aria-current={active ? 'true' : undefined}
                  onClick={() => selectGroup(group.id)}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background lg:min-h-9 ${
                    active
                      ? 'border-primary bg-primary/10 text-foreground'
                      : 'border-border bg-card text-muted-foreground hover:bg-muted/50 hover:text-foreground'
                  }`}
                >
                  {group.label}
                  <span
                    className="rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground"
                    aria-hidden="true"
                  >
                    {group.views.length}
                  </span>
                </button>
              );
            })}
          </nav>
          <p className="text-sm text-muted-foreground">{activeGroup.hint}</p>

          {activeGroupId === 'finance' && canReadFinance ? (
            <section aria-labelledby="finance-summary-heading" className="space-y-3">
              <h2 id="finance-summary-heading" className="text-base font-semibold">
                {t('summaryTitle')}
              </h2>
              {dashboard.isLoading ? (
                <div aria-busy="true" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {Array.from({ length: 8 }).map((_, index) => (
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
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <KpiCard
                    label={t('kpi.budget')}
                    value={formatCurrency(kpis.budget, kpis.currency, locale)}
                    icon={Landmark}
                    tone="primary"
                  />
                  <KpiCard
                    label={t('kpi.committed')}
                    value={formatCurrency(kpis.committedAmount, kpis.currency, locale)}
                    icon={FileCheck2}
                    tone="info"
                  />
                  <KpiCard
                    label={t('kpi.executed')}
                    value={formatCurrency(kpis.executedAmount, kpis.currency, locale)}
                    icon={TrendingUp}
                    tone="success"
                  />
                  <KpiCard
                    label={t('kpi.paid')}
                    value={formatCurrency(kpis.paidAmount, kpis.currency, locale)}
                    icon={Banknote}
                    tone="success"
                  />
                  <KpiCard
                    label={t('kpi.variance')}
                    value={formatCurrency(kpis.variance, kpis.currency, locale)}
                    icon={TrendingDown}
                    tone={Number(kpis.variance) < 0 ? 'destructive' : 'muted'}
                  />
                  <KpiCard
                    label={t('kpi.forecast')}
                    value={formatCurrency(kpis.forecastExpenses, kpis.currency, locale)}
                    icon={CircleDollarSign}
                    tone="warning"
                  />
                  <KpiCard
                    label={t('kpi.position')}
                    value={formatCurrency(kpis.financialPosition, kpis.currency, locale)}
                    icon={Wallet}
                    tone={Number(kpis.financialPosition) < 0 ? 'destructive' : 'success'}
                  />
                  <KpiCard
                    label={t('kpi.pendingCertifications')}
                    value={kpis.certificationsPending}
                    hint={t('kpi.verifiedHint', { count: kpis.certificationsVerified })}
                    icon={Receipt}
                    tone="info"
                  />
                </div>
              ) : null}
            </section>
          ) : null}

          <Tabs value={activeView.id} onValueChange={selectView}>
            <div className="overflow-x-auto pb-1">
              <TabsList aria-label={t('viewsLabel')} className="h-auto w-max">
                {activeGroup.views.map((view) => (
                  <TabsTrigger key={view.id} value={view.id} className="min-h-11 px-3 lg:min-h-9">
                    {view.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
            {activeGroup.views.map((view) => (
              <TabsContent key={view.id} value={view.id} className="mt-4">
                <Card>
                  <CardContent className="p-4">{view.content}</CardContent>
                </Card>
              </TabsContent>
            ))}
          </Tabs>
        </>
      )}
    </div>
  );
}

export default function QuantitiesPage() {
  return (
    <Suspense fallback={<QuantitiesSkeleton />}>
      <QuantitiesPageContent />
    </Suspense>
  );
}
