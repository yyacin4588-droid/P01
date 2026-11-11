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
import { useMemo, useState } from 'react';
import {
  Card,
  CardContent,
  ErrorState,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@p01/ui';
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

export default function QuantitiesPage() {
  const t = useTranslations('finance');
  const common = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const { tenant, permissions } = useWorkspace();
  const { project } = useProjectContext();
  const [activeTab, setActiveTab] = useState('');
  const canManageFinance = hasPermission(permissions, 'finance:manage');
  const canManageQuantities = hasPermission(permissions, 'quantity:manage');
  const canManageResources = hasPermission(permissions, 'resource:manage');
  const canManagePlanning = hasPermission(permissions, 'project:update');
  const canReadFinance = hasPermission(permissions, 'finance:read');
  const structure = useStructure(tenant.id, project.id);
  const dashboard = useFinanceDashboard(tenant.id, project.id, canReadFinance);

  const tabs = useMemo(
    () =>
      [
        {
          id: 'quantities',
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
          label: t('tabs.certifications'),
          permission: 'finance:read',
          content: (
            <CertificationsTab
              tenantId={tenant.id}
              projectId={project.id}
              currency={project.currency}
              structure={structure.data?.structure}
              canManage={canManageFinance}
            />
          ),
        },
        {
          id: 'statements',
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
          label: t('tabs.stock'),
          permission: 'resource:read',
          content: (
            <StockTab
              tenantId={tenant.id}
              projectId={project.id}
              currency={project.currency}
              structure={structure.data?.structure}
              canManage={canManageResources}
            />
          ),
        },
        {
          id: 'equipment',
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
      ].filter((tab) => hasPermission(permissions, tab.permission)),
    [
      canManageFinance,
      canManagePlanning,
      canManageQuantities,
      canManageResources,
      permissions,
      project.currency,
      project.id,
      structure.data,
      t,
      tenant.id,
    ],
  );

  const current = tabs.some((tab) => tab.id === activeTab) ? activeTab : (tabs[0]?.id ?? '');

  if (tabs.length === 0) {
    return (
      <ErrorState
        title={common('errorTitle')}
        description={t('noAccess')}
        retryLabel={common('retry')}
      />
    );
  }

  const kpis = dashboard.data?.dashboard;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      {canReadFinance ? (
        dashboard.isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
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
        ) : null
      ) : null}

      <Tabs value={current} onValueChange={setActiveTab}>
        <div className="overflow-x-auto">
          <TabsList className="w-max">
            {tabs.map((tab) => (
              <TabsTrigger key={tab.id} value={tab.id}>
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {tabs.map((tab) => (
          <TabsContent key={tab.id} value={tab.id} className="mt-4">
            <Card>
              <CardContent className="p-4">{tab.content}</CardContent>
            </Card>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
