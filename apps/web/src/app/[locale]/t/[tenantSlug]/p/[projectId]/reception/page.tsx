'use client';

import {
  BadgeCheck,
  Building2,
  CalendarClock,
  FileSignature,
  FileText,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { Card, CardContent, ErrorState, Tabs, TabsContent, TabsList, TabsTrigger } from '@p01/ui';
import { formatNumber } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import {
  useAcceptances,
  useBuildingPassport,
  useMaintenance,
  useStructure,
  useWarranties,
} from '@/lib/queries';
import { useProjectContext } from '@/components/projects/project-context';
import { useWorkspace } from '@/components/workspace/workspace-context';
import { AnalyticsPanel } from '@/components/p2/analytics-panel';
import { KpiCard } from '@/components/p2/kpi';
import { AcceptancesTab, BuildingPassportTab, WarrantiesTab } from '@/components/p6/reception-tabs';
import { ArchiveActions } from '@/components/p6/archive-actions';

export default function ReceptionPage() {
  const t = useTranslations('reception');
  const common = useTranslations('common');
  const locale = useLocale();
  const { tenant, permissions } = useWorkspace();
  const { project } = useProjectContext();
  const [activeTab, setActiveTab] = useState('');
  const canRead = hasPermission(permissions, 'reception:read');
  const canManage = hasPermission(permissions, 'reception:manage');
  const structure = useStructure(tenant.id, project.id);
  const passport = useBuildingPassport(tenant.id, project.id, canRead);
  const acceptances = useAcceptances(tenant.id, project.id, { page: 1 }, canRead);
  const passed = useAcceptances(tenant.id, project.id, { status: 'passed', page: 1 }, canRead);
  const withReservations = useAcceptances(
    tenant.id,
    project.id,
    { status: 'with_reservations', page: 1 },
    canRead,
  );
  const activeWarranties = useWarranties(
    tenant.id,
    project.id,
    { status: 'active', page: 1 },
    canRead,
  );
  const plannedMaintenance = useMaintenance(
    tenant.id,
    project.id,
    { status: 'planned', page: 1 },
    canRead,
  );

  const tabs = useMemo(
    () => [
      {
        id: 'acceptances',
        label: t('tabs.acceptances'),
        content: (
          <AcceptancesTab
            tenantId={tenant.id}
            projectId={project.id}
            structure={structure.data?.structure}
            canManage={canManage}
          />
        ),
      },
      {
        id: 'warranties',
        label: t('tabs.warranties'),
        content: (
          <WarrantiesTab
            tenantId={tenant.id}
            projectId={project.id}
            structure={structure.data?.structure}
            canManage={canManage}
          />
        ),
      },
      {
        id: 'passport',
        label: t('tabs.passport'),
        content: <BuildingPassportTab tenantId={tenant.id} projectId={project.id} />,
      },
    ],
    [canManage, project.id, structure.data, t, tenant.id],
  );

  if (!canRead) {
    return (
      <ErrorState
        title={common('errorTitle')}
        description={t('noAccess')}
        retryLabel={common('retry')}
      />
    );
  }

  const current = tabs.some((tab) => tab.id === activeTab) ? activeTab : (tabs[0]?.id ?? '');
  const kpi = passport.data?.passport;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
          <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>
        <ArchiveActions tenantId={tenant.id} projectId={project.id} />
      </div>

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

      <AnalyticsPanel id="g-reception-analytics">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label={t('kpi.acceptances')}
            value={formatNumber(acceptances.data?.total, locale)}
            icon={FileSignature}
            tone="primary"
            loading={acceptances.isLoading}
          />
          <KpiCard
            label={t('kpi.passed')}
            value={formatNumber(passed.data?.total, locale)}
            icon={BadgeCheck}
            tone="success"
            loading={passed.isLoading}
          />
          <KpiCard
            label={t('kpi.withReservations')}
            value={formatNumber(withReservations.data?.total, locale)}
            icon={TriangleAlert}
            tone="warning"
            loading={withReservations.isLoading}
          />
          <KpiCard
            label={t('kpi.openSnags')}
            value={formatNumber(kpi?.quality.openSnags, locale)}
            icon={TriangleAlert}
            tone="destructive"
            loading={passport.isLoading}
          />
          <KpiCard
            label={t('kpi.activeWarranties')}
            value={formatNumber(activeWarranties.data?.total, locale)}
            icon={ShieldCheck}
            tone="info"
            loading={activeWarranties.isLoading}
          />
          <KpiCard
            label={t('kpi.plannedMaintenance')}
            value={formatNumber(plannedMaintenance.data?.total, locale)}
            icon={CalendarClock}
            tone="info"
            loading={plannedMaintenance.isLoading}
          />
          <KpiCard
            label={t('kpi.equipment')}
            value={formatNumber(kpi?.equipment.length, locale)}
            icon={Building2}
            tone="muted"
            loading={passport.isLoading}
          />
          <KpiCard
            label={t('kpi.documents')}
            value={formatNumber(kpi?.documents.total, locale)}
            icon={FileText}
            tone="muted"
            loading={passport.isLoading}
          />
        </div>
      </AnalyticsPanel>
    </div>
  );
}
