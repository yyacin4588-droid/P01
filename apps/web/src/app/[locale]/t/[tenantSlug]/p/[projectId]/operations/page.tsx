'use client';

import { MAINTENANCE_STATUSES, MAINTENANCE_TYPES } from '@p01/shared';
import {
  CalendarClock,
  CheckCircle2,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Badge,
  Button,
  Card,
  CardContent,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  ErrorState,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@p01/ui';
import { formatCurrency, formatDate, formatNumber } from '@/lib/format';
import { useErrorMessage } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import { useDeleteMaintenance } from '@/lib/mutations';
import { useMaintenance, useStructure } from '@/lib/queries';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { MaintenanceRecord } from '@/lib/types';
import { useProjectContext } from '@/components/projects/project-context';
import { useWorkspace } from '@/components/workspace/workspace-context';
import { AnalyticsPanel } from '@/components/p2/analytics-panel';
import { KpiCard } from '@/components/p2/kpi';
import { MobileRecordCard, MobileRecordList } from '@/components/p2/record-list';
import { statusTone } from '@/components/p2/status';
import { EquipmentTab } from '@/components/p3/resource-tabs';
import { Pagination, QueryState, SearchField, StatusFilter } from '@/components/p3/finance-tabs';
import { ConfirmDeleteDialog } from '@/components/p6/confirm-delete-dialog';
import { MaintenanceFormDialog } from '@/components/p6/operations-dialogs';

function MaintenanceTab({
  tenantId,
  projectId,
  currency,
  canManage,
}: {
  readonly tenantId: string;
  readonly projectId: string;
  readonly currency: string;
  readonly canManage: boolean;
}) {
  const t = useTranslations('operations');
  const common = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<MaintenanceRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MaintenanceRecord | null>(null);
  const debouncedSearch = useDebouncedValue(search, 300);
  const structure = useStructure(tenantId, projectId);
  const maintenance = useMaintenance(tenantId, projectId, {
    search: debouncedSearch || undefined,
    status: status || undefined,
    type: type || undefined,
    page,
  });
  const deleteMaintenance = useDeleteMaintenance(tenantId, projectId);

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (intervention: MaintenanceRecord) => {
    setEditing(intervention);
    setDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    try {
      await deleteMaintenance.mutateAsync(deleteTarget.id);
      toast.success(t('maintenance.deleted'));
      setDeleteTarget(null);
      if ((maintenance.data?.items.length ?? 0) === 1 && page > 1) {
        setPage(page - 1);
      }
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t('maintenance.title')}</h2>
        {canManage ? (
          <Button size="sm" onClick={openCreate}>
            <Plus aria-hidden="true" />
            {t('maintenance.new')}
          </Button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          value={search}
          onChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
          placeholder={t('maintenance.searchPlaceholder')}
        />
        <StatusFilter
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          statuses={MAINTENANCE_STATUSES}
          allLabel={t('allStatuses')}
          ariaLabel={t('fields.status')}
          labels={(value) => t(`maintenanceStatuses.${value}`)}
        />
        <Select
          value={type || 'all'}
          onValueChange={(value) => {
            setType(value === 'all' ? '' : value);
            setPage(1);
          }}
        >
          <SelectTrigger className="sm:w-44" aria-label={t('fields.type')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('allTypes')}</SelectItem>
            {MAINTENANCE_TYPES.map((value) => (
              <SelectItem key={value} value={value}>
                {t(`maintenanceTypes.${value}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <QueryState
        isLoading={maintenance.isLoading}
        isError={maintenance.isError}
        error={maintenance.error}
        isEmpty={(maintenance.data?.items.length ?? 0) === 0}
        emptyTitle={t('maintenance.emptyTitle')}
        emptyBody={t('maintenance.emptyBody')}
        emptyAction={
          canManage ? (
            <Button size="sm" onClick={openCreate}>
              <Plus aria-hidden="true" />
              {t('maintenance.new')}
            </Button>
          ) : undefined
        }
        onRetry={() => void maintenance.refetch()}
      >
        <div className="hidden overflow-x-auto md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('fields.reference')}</TableHead>
                <TableHead>{t('fields.title')}</TableHead>
                <TableHead>{t('fields.type')}</TableHead>
                <TableHead>{t('fields.status')}</TableHead>
                <TableHead>{t('fields.scheduledDate')}</TableHead>
                <TableHead>{t('fields.technician')}</TableHead>
                <TableHead>{t('fields.cost')}</TableHead>
                <TableHead className="text-end">{common('actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(maintenance.data?.items ?? []).map((intervention) => (
                <TableRow key={intervention.id}>
                  <TableCell className="font-mono text-xs" dir="ltr">
                    {intervention.reference}
                  </TableCell>
                  <TableCell className="max-w-64 truncate font-medium">
                    {intervention.title}
                  </TableCell>
                  <TableCell>{t(`maintenanceTypes.${intervention.type}`)}</TableCell>
                  <TableCell>
                    <Badge variant={statusTone(intervention.status)}>
                      {t(`maintenanceStatuses.${intervention.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell>{formatDate(intervention.scheduledDate, locale)}</TableCell>
                  <TableCell className="max-w-40 truncate">
                    {intervention.technician ?? '—'}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {formatCurrency(intervention.cost, intervention.currency, locale)}
                  </TableCell>
                  <TableCell className="text-end">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm" aria-label={common('actions')}>
                          <MoreHorizontal aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => openEdit(intervention)}>
                          <Pencil aria-hidden="true" />
                          {common('edit')}
                        </DropdownMenuItem>
                        {canManage ? (
                          <DropdownMenuItem
                            className="text-destructive"
                            onSelect={() => setDeleteTarget(intervention)}
                          >
                            <Trash2 aria-hidden="true" />
                            {common('delete')}
                          </DropdownMenuItem>
                        ) : null}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <MobileRecordList label={t('maintenance.title')}>
          {(maintenance.data?.items ?? []).map((intervention) => (
            <MobileRecordCard
              key={intervention.id}
              reference={intervention.reference}
              status={
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant={statusTone(intervention.status)}>
                    {t(`maintenanceStatuses.${intervention.status}`)}
                  </Badge>
                  <Badge variant="outline">
                    {t(`maintenanceTypes.${intervention.type}`)}
                  </Badge>
                </div>
              }
              actions={
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label={common('actions')}>
                      <MoreHorizontal aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => openEdit(intervention)}>
                      <Pencil aria-hidden="true" />
                      {common('edit')}
                    </DropdownMenuItem>
                    {canManage ? (
                      <DropdownMenuItem
                        className="text-destructive"
                        onSelect={() => setDeleteTarget(intervention)}
                      >
                        <Trash2 aria-hidden="true" />
                        {common('delete')}
                      </DropdownMenuItem>
                    ) : null}
                  </DropdownMenuContent>
                </DropdownMenu>
              }
              title={intervention.title}
              meta={[
                {
                  label: t('fields.scheduledDate'),
                  value: formatDate(intervention.scheduledDate, locale),
                },
                { label: t('fields.technician'), value: intervention.technician ?? '—' },
                {
                  label: t('fields.cost'),
                  value: formatCurrency(intervention.cost, intervention.currency, locale),
                },
              ]}
            />
          ))}
        </MobileRecordList>
        <Pagination page={page} total={maintenance.data?.total ?? 0} onPage={setPage} />
      </QueryState>

      <MaintenanceFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tenantId={tenantId}
        projectId={projectId}
        currency={currency}
        structure={structure.data?.structure}
        maintenance={editing ?? undefined}
      />

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title={t('maintenance.deleteTitle')}
        description={t('maintenance.deleteBody', {
          reference: deleteTarget?.reference ?? '',
        })}
        pending={deleteMaintenance.isPending}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}

export default function OperationsPage() {
  const t = useTranslations('operations');
  const common = useTranslations('common');
  const locale = useLocale();
  const { tenant, permissions } = useWorkspace();
  const { project } = useProjectContext();
  const [activeTab, setActiveTab] = useState('');
  const canReadMaintenance = hasPermission(permissions, 'maintenance:read');
  const canManageMaintenance = hasPermission(permissions, 'maintenance:manage');
  const canManageResources = hasPermission(permissions, 'resource:manage');
  const structure = useStructure(tenant.id, project.id);
  const all = useMaintenance(tenant.id, project.id, { page: 1 }, canReadMaintenance);
  const planned = useMaintenance(
    tenant.id,
    project.id,
    { status: 'planned', page: 1 },
    canReadMaintenance,
  );
  const inProgress = useMaintenance(
    tenant.id,
    project.id,
    { status: 'in_progress', page: 1 },
    canReadMaintenance,
  );
  const completed = useMaintenance(
    tenant.id,
    project.id,
    { status: 'completed', page: 1 },
    canReadMaintenance,
  );

  const tabs = useMemo(
    () =>
      [
        {
          id: 'maintenance',
          label: t('tabs.maintenance'),
          permission: 'maintenance:read',
          content: (
            <MaintenanceTab
              tenantId={tenant.id}
              projectId={project.id}
              currency={project.currency}
              canManage={canManageMaintenance}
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
      ].filter((tab) => hasPermission(permissions, tab.permission)),
    [
      canManageMaintenance,
      canManageResources,
      permissions,
      project.currency,
      project.id,
      structure.data,
      t,
      tenant.id,
    ],
  );

  if (tabs.length === 0) {
    return (
      <ErrorState
        title={common('errorTitle')}
        description={t('noAccess')}
        retryLabel={common('retry')}
      />
    );
  }

  const current = tabs.some((tab) => tab.id === activeTab) ? activeTab : (tabs[0]?.id ?? '');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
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

      {canReadMaintenance ? (
        <AnalyticsPanel id="g-operations-analytics">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label={t('kpi.total')}
              value={formatNumber(all.data?.total, locale)}
              icon={Wrench}
              tone="primary"
              loading={all.isLoading}
            />
            <KpiCard
              label={t('kpi.planned')}
              value={formatNumber(planned.data?.total, locale)}
              icon={CalendarClock}
              tone="info"
              loading={planned.isLoading}
            />
            <KpiCard
              label={t('kpi.inProgress')}
              value={formatNumber(inProgress.data?.total, locale)}
              icon={Wrench}
              tone="warning"
              loading={inProgress.isLoading}
            />
            <KpiCard
              label={t('kpi.completed')}
              value={formatNumber(completed.data?.total, locale)}
              icon={CheckCircle2}
              tone="success"
              loading={completed.isLoading}
            />
          </div>
        </AnalyticsPanel>
      ) : null}
    </div>
  );
}
