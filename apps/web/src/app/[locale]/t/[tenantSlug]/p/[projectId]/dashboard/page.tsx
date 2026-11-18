'use client';

import {
  ArrowRight,
  Briefcase,
  Building2,
  CalendarDays,
  DoorOpen,
  Gauge,
  Layers,
  ListTree,
  MapPin,
  TrendingUp,
  Truck,
  Users,
  UsersRound,
  Wallet,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import {
  Avatar,
  Badge,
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
import { formatCurrency, formatDate, formatNumber } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import { projectStatusVariant } from '@/lib/project-status';
import {
  useFieldDashboard,
  useFinanceDashboard,
  useProjectMembers,
  useResourcesDashboard,
  useStructure,
} from '@/lib/queries';
import { useProjectContext } from '@/components/projects/project-context';
import { useWorkspace } from '@/components/workspace/workspace-context';

export default function ProjectDashboardPage() {
  const t = useTranslations('dashboard');
  const projectsT = useTranslations('projects');
  const common = useTranslations('common');
  const locale = useLocale();
  const { tenant, permissions } = useWorkspace();
  const { project } = useProjectContext();
  const structure = useStructure(tenant.id, project.id);
  const members = useProjectMembers(tenant.id, project.id);
  const canField = hasPermission(permissions, 'schedule:read');
  const canFinance = hasPermission(permissions, 'finance:read');
  const canResources = hasPermission(permissions, 'resource:read');
  const fieldDashboard = useFieldDashboard(tenant.id, project.id, canField);
  const financeDashboard = useFinanceDashboard(tenant.id, project.id, canFinance);
  const resourcesDashboard = useResourcesDashboard(tenant.id, project.id, canResources);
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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Briefcase className="size-4" aria-hidden="true" />
              {t('status')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-semibold">{projectsT(`statuses.${project.status}`)}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t('updatedAt', { date: formatDate(project.updatedAt, locale) })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Wallet className="size-4" aria-hidden="true" />
              {t('budget')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-semibold tabular-nums" dir="ltr">
              {formatCurrency(project.budget, project.currency, locale)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{project.currency}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <CalendarDays className="size-4" aria-hidden="true" />
              {t('plannedDates')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm font-semibold">
              {project.plannedStartDate || project.plannedEndDate
                ? projectsT('dateRange', {
                    start: formatDate(project.plannedStartDate, locale),
                    end: formatDate(project.plannedEndDate, locale),
                  })
                : projectsT('noDates')}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t('createdAt', { date: formatDate(project.createdAt, locale) })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Users className="size-4" aria-hidden="true" />
              {t('members')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-semibold tabular-nums">{team.length}</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {team.slice(0, 5).map((member) => (
                <Avatar key={member.id} name={member.name} size="sm" />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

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
              {fieldDashboard.isLoading ? (
                <Skeleton className="h-24 w-full" />
              ) : fieldDashboard.isError ? (
                <p className="text-sm text-muted-foreground">{t('g04.unavailable')}</p>
              ) : fieldDashboard.data ? (
                <>
                  <p className="text-2xl font-semibold tabular-nums">
                    {formatNumber(fieldDashboard.data.dashboard.physicalProgress, locale, {
                      maximumFractionDigits: 1,
                    })}
                    %
                  </p>
                  <p className="text-xs text-muted-foreground">{t('g04.physicalProgress')}</p>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <dt className="text-muted-foreground">{t('g04.inProgress')}</dt>
                      <dd className="font-medium tabular-nums">
                        {fieldDashboard.data.dashboard.activitiesInProgress}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t('g04.stopped')}</dt>
                      <dd className="font-medium tabular-nums">
                        {fieldDashboard.data.dashboard.activitiesStopped}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t('g04.completed')}</dt>
                      <dd className="font-medium tabular-nums">
                        {fieldDashboard.data.dashboard.activitiesCompleted}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{t('g04.notStarted')}</dt>
                      <dd className="font-medium tabular-nums">
                        {fieldDashboard.data.dashboard.activitiesNotStarted}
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
                href={`${base}/quantities`}
                className="text-xs font-medium text-primary hover:underline"
              >
                {t('g07.open')}
              </Link>
            </CardHeader>
            <CardContent>
              {financeDashboard.isLoading ? (
                <Skeleton className="h-24 w-full" />
              ) : financeDashboard.isError ? (
                <p className="text-sm text-muted-foreground">{t('g07.unavailable')}</p>
              ) : financeDashboard.data ? (
                <dl className="space-y-2 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">{t('g07.budget')}</dt>
                    <dd className="font-medium tabular-nums" dir="ltr">
                      {formatCurrency(
                        financeDashboard.data.dashboard.budget,
                        financeDashboard.data.dashboard.currency,
                        locale,
                      )}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">{t('g07.executed')}</dt>
                    <dd className="font-medium tabular-nums" dir="ltr">
                      {formatCurrency(
                        financeDashboard.data.dashboard.executedAmount,
                        financeDashboard.data.dashboard.currency,
                        locale,
                      )}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">{t('g07.paid')}</dt>
                    <dd className="font-medium tabular-nums" dir="ltr">
                      {formatCurrency(
                        financeDashboard.data.dashboard.paidAmount,
                        financeDashboard.data.dashboard.currency,
                        locale,
                      )}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
                    <dt className="text-muted-foreground">{t('g07.position')}</dt>
                    <dd
                      className={
                        Number(financeDashboard.data.dashboard.financialPosition) < 0
                          ? 'font-semibold text-destructive tabular-nums'
                          : 'font-semibold text-success tabular-nums'
                      }
                      dir="ltr"
                    >
                      {formatCurrency(
                        financeDashboard.data.dashboard.financialPosition,
                        financeDashboard.data.dashboard.currency,
                        locale,
                      )}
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
                href={`${base}/quantities`}
                className="text-xs font-medium text-primary hover:underline"
              >
                {t('g08.open')}
              </Link>
            </CardHeader>
            <CardContent>
              {resourcesDashboard.isLoading ? (
                <Skeleton className="h-24 w-full" />
              ) : resourcesDashboard.isError ? (
                <p className="text-sm text-muted-foreground">{t('g08.unavailable')}</p>
              ) : resourcesDashboard.data ? (
                <dl className="space-y-2 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="flex items-center gap-1.5 text-muted-foreground">
                      <UsersRound className="size-3.5" aria-hidden="true" />
                      {t('g08.present')}
                    </dt>
                    <dd className="font-medium tabular-nums">
                      {resourcesDashboard.data.dashboard.workforcePresent}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">{t('g08.readiness')}</dt>
                    <dd className="font-medium tabular-nums">
                      {formatNumber(resourcesDashboard.data.dashboard.equipmentReadiness, locale, {
                        maximumFractionDigits: 1,
                      })}
                      %
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">{t('g08.materialsMissing')}</dt>
                    <dd className="font-medium tabular-nums">
                      {resourcesDashboard.data.dashboard.materialsMissing}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">{t('g08.deliveriesExpected')}</dt>
                    <dd className="font-medium tabular-nums">
                      {resourcesDashboard.data.dashboard.deliveriesExpected}
                    </dd>
                  </div>
                </dl>
              ) : null}
            </CardContent>
          </Card>
        ) : null}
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
            <span className="text-2xl font-semibold tabular-nums text-primary">{progress}%</span>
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
                  <dd className="mt-1 text-xl font-semibold tabular-nums">{item.value}</dd>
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
    </div>
  );
}
