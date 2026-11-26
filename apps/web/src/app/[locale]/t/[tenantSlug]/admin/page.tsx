'use client';

import {
  Activity,
  Archive,
  Database,
  FileJson,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  HardDrive,
  KeyRound,
  RefreshCw,
  ScanLine,
  Server,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@p01/ui';
import { apiDownload } from '@/lib/api';
import { useErrorMessage } from '@/lib/errors';
import { formatDateTime, formatNumber } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import { useAdminSystem, useAuditEntries } from '@/lib/queries';
import type { AdminSystemStatus } from '@/lib/types';
import { KpiCard } from '@/components/p2/kpi';
import { ApiKeysCard } from '@/components/p6/api-keys-card';
import { ConfigForm as WhatsAppConfigForm } from '@/components/p5/whatsapp-tab';
import { useWorkspace } from '@/components/workspace/workspace-context';

function formatBytes(bytes: number, locale: string): string {
  if (bytes <= 0) {
    return new Intl.NumberFormat(locale, { style: 'unit', unit: 'byte' }).format(0);
  }
  const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const;
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exponent;
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: units[exponent],
    maximumFractionDigits: value < 10 ? 2 : 1,
  }).format(value);
}

function formatUptime(
  seconds: number,
  t: (
    key: 'duration.days' | 'duration.hours' | 'duration.minutes',
    values: { count: number },
  ) => string,
): string {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  const parts: string[] = [];
  if (days > 0) {
    parts.push(t('duration.days', { count: days }));
  }
  if (hours > 0) {
    parts.push(t('duration.hours', { count: hours }));
  }
  if (days === 0) {
    parts.push(t('duration.minutes', { count: minutes }));
  }
  return parts.join(' ');
}

function DetailRow({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border/60 py-2 last:border-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-end text-sm font-medium">{children}</dd>
    </div>
  );
}

function SystemCard({ system }: { readonly system: AdminSystemStatus }) {
  const t = useTranslations('admin');
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Server className="size-5 text-muted-foreground" aria-hidden="true" />
          {t('system.title')}
        </CardTitle>
        <CardDescription>{t('system.description')}</CardDescription>
      </CardHeader>
      <CardContent>
        <dl>
          <DetailRow label={t('system.version')}>
            <span dir="ltr">{system.app.version}</span>
          </DetailRow>
          <DetailRow label={t('system.environment')}>
            <Badge variant={system.app.environment === 'production' ? 'success' : 'outline'}>
              {system.app.environment}
            </Badge>
          </DetailRow>
          <DetailRow label={t('system.node')}>
            <span dir="ltr">{system.app.nodeVersion}</span>
          </DetailRow>
          <DetailRow label={t('system.uptime')}>
            {formatUptime(system.app.uptimeSeconds, t)}
          </DetailRow>
          <DetailRow label={t('system.database')}>
            <span className="inline-flex items-center gap-2">
              <Badge variant={system.database.status === 'up' ? 'success' : 'destructive'}>
                {t(`status.${system.database.status}`)}
              </Badge>
              <span className="text-xs text-muted-foreground tabular-nums" dir="ltr">
                {system.database.latencyMs} ms
              </span>
            </span>
          </DetailRow>
          <DetailRow label={t('system.storage')}>
            <span className="inline-flex items-center gap-2">
              <HardDrive className="size-4 text-muted-foreground" aria-hidden="true" />
              {t(`drivers.${system.storage.driver}`)}
            </span>
          </DetailRow>
          <DetailRow label={t('system.scan')}>
            <span className="inline-flex items-center gap-2">
              <ScanLine className="size-4 text-muted-foreground" aria-hidden="true" />
              {t(`scanModes.${system.scan.mode}`)}
            </span>
          </DetailRow>
          <DetailRow label={t('system.ai')}>
            <span className="inline-flex items-center gap-2">
              <Sparkles className="size-4 text-muted-foreground" aria-hidden="true" />
              <span dir="ltr">
                {system.ai.provider} · {system.ai.embeddingProvider} (
                {system.ai.embeddingDimensions})
              </span>
            </span>
          </DetailRow>
          <DetailRow label={t('system.whatsapp')}>
            <span className="inline-flex items-center gap-2">
              <Smartphone className="size-4 text-muted-foreground" aria-hidden="true" />
              {system.whatsapp.configured
                ? (system.whatsapp.displayPhone ?? t('status.configured'))
                : t('status.notConfigured')}
            </span>
          </DetailRow>
        </dl>
      </CardContent>
    </Card>
  );
}

function BackupCard({ backup }: { readonly backup: AdminSystemStatus['backup'] }) {
  const t = useTranslations('admin');
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="size-5 text-muted-foreground" aria-hidden="true" />
          {t('backup.title')}
        </CardTitle>
        <CardDescription>{t('backup.description')}</CardDescription>
      </CardHeader>
      <CardContent>
        <dl>
          <DetailRow label={t('backup.provider')}>{backup.provider}</DetailRow>
          <DetailRow label={t('backup.pointInTimeRecovery')}>
            <Badge variant={backup.pointInTimeRecovery ? 'success' : 'outline'}>
              {backup.pointInTimeRecovery ? t('status.enabled') : t('status.disabled')}
            </Badge>
          </DetailRow>
          <DetailRow label={t('backup.rpo')}>
            {t('backup.minutes', { count: backup.rpoMinutes })}
          </DetailRow>
          <DetailRow label={t('backup.rto')}>
            {t('backup.hours', { count: backup.rtoHours })}
          </DetailRow>
          <DetailRow label={t('backup.retention')}>
            {t('backup.years', { count: backup.retentionYears })}
          </DetailRow>
          <DetailRow label={t('backup.encryption')}>
            <Badge variant={backup.encryptedRepository ? 'success' : 'outline'}>
              {backup.encryptedRepository ? t('status.enabled') : t('status.disabled')}
            </Badge>
          </DetailRow>
          <DetailRow label={t('backup.auditObjectLock')}>
            <Badge variant={backup.auditObjectLock ? 'success' : 'outline'}>
              {backup.auditObjectLock ? t('status.enabled') : t('status.disabled')}
            </Badge>
          </DetailRow>
        </dl>
      </CardContent>
    </Card>
  );
}

export default function AdminPage() {
  const t = useTranslations('admin');
  const common = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const { tenant, permissions } = useWorkspace();
  const canAdmin = hasPermission(permissions, 'admin:manage');
  const canAudit = hasPermission(permissions, 'audit:read');
  const canIntegrate = hasPermission(permissions, 'tenant:update');
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState<'jsonl' | 'csv' | null>(null);
  const system = useAdminSystem(tenant.id, canAdmin);
  const audit = useAuditEntries(tenant.id, page, canAdmin && canAudit);

  if (!canAdmin) {
    return (
      <ErrorState
        title={common('errorTitle')}
        description={t('noAccess')}
        retryLabel={common('retry')}
      />
    );
  }

  const data = system.data?.system;
  const totalPages = Math.max(1, Math.ceil((audit.data?.total ?? 0) / 20));

  const exportAudit = async (format: 'jsonl' | 'csv') => {
    setExporting(format);
    try {
      const { blob, filename } = await apiDownload(
        `/api/v1/tenants/${tenant.id}/admin/audit-export?format=${format}`,
      );
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success(t('audit.exported'));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
          <p className="max-w-3xl text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            void system.refetch();
            if (canAudit) {
              void audit.refetch();
            }
          }}
          disabled={system.isFetching}
        >
          <RefreshCw aria-hidden="true" />
          {system.isFetching ? t('refreshing') : t('refresh')}
        </Button>
      </div>

      {system.isLoading ? (
        <Skeleton className="h-28 w-full" />
      ) : system.isError || !data ? (
        <ErrorState
          title={common('errorTitle')}
          description={errorMessage(system.error)}
          retryLabel={common('retry')}
          onRetry={() => void system.refetch()}
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label={t('counts.members')}
              value={formatNumber(data.counts.members, locale)}
              icon={Users}
              tone="primary"
            />
            <KpiCard
              label={t('counts.projects')}
              value={formatNumber(data.counts.projects, locale)}
              icon={FolderKanban}
              tone="info"
            />
            <KpiCard
              label={t('counts.documents')}
              value={formatNumber(data.counts.documents, locale)}
              icon={FileText}
              tone="muted"
            />
            <KpiCard
              label={t('counts.files')}
              value={formatNumber(data.counts.files, locale)}
              icon={Archive}
              tone="muted"
            />
            <KpiCard
              label={t('counts.storage')}
              value={formatBytes(data.counts.storageBytes, locale)}
              icon={HardDrive}
              tone="muted"
            />
            <KpiCard
              label={t('counts.auditEntries')}
              value={formatNumber(data.counts.auditEntries, locale)}
              icon={Activity}
              tone="info"
            />
            <KpiCard
              label={t('counts.apiKeys')}
              value={formatNumber(data.counts.apiKeys, locale)}
              icon={KeyRound}
              tone="muted"
            />
            <KpiCard
              label={t('counts.activeApiKeys')}
              value={formatNumber(data.counts.activeApiKeys, locale)}
              icon={KeyRound}
              tone="success"
            />
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <SystemCard system={data} />
            <div className="space-y-5">
              <BackupCard backup={data.backup} />
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Database className="size-5 text-muted-foreground" aria-hidden="true" />
                    {t('data.title')}
                  </CardTitle>
                  <CardDescription>{t('data.description')}</CardDescription>
                </CardHeader>
                <CardContent>
                  <dl>
                    <DetailRow label={t('data.activeMembers')}>
                      {formatNumber(data.counts.activeMembers, locale)}
                    </DetailRow>
                    <DetailRow label={t('data.generatedAt')}>
                      {formatDateTime(data.generatedAt, locale)}
                    </DetailRow>
                    <DetailRow label={t('data.tenant')}>
                      <span dir="ltr" className="font-mono text-xs">
                        {tenant.id}
                      </span>
                    </DetailRow>
                  </dl>
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      )}

      {canIntegrate ? (
        <section aria-labelledby="admin-integrations" className="space-y-3">
          <div>
            <h2 id="admin-integrations" className="text-lg font-semibold tracking-tight">
              {t('integrations.title')}
            </h2>
            <p className="text-sm text-muted-foreground">{t('integrations.description')}</p>
          </div>
          <WhatsAppConfigForm tenantId={tenant.id} />
        </section>
      ) : null}

      <ApiKeysCard />

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <Activity className="size-5 text-muted-foreground" aria-hidden="true" />
              {t('audit.title')}
            </CardTitle>
            <CardDescription>{t('audit.description')}</CardDescription>
          </div>
          {canAudit ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={exporting !== null}
                onClick={() => void exportAudit('jsonl')}
              >
                <FileJson aria-hidden="true" />
                {t('audit.exportJsonl')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={exporting !== null}
                onClick={() => void exportAudit('csv')}
              >
                <FileSpreadsheet aria-hidden="true" />
                {t('audit.exportCsv')}
              </Button>
            </div>
          ) : null}
        </CardHeader>
        <CardContent>
          {!canAudit ? (
            <p className="text-sm text-muted-foreground">{t('audit.noAccess')}</p>
          ) : audit.isLoading ? (
            <Skeleton className="h-52 w-full" />
          ) : audit.isError ? (
            <ErrorState
              title={common('errorTitle')}
              description={errorMessage(audit.error)}
              retryLabel={common('retry')}
              onRetry={() => void audit.refetch()}
            />
          ) : (audit.data?.items.length ?? 0) === 0 ? (
            <p className="text-sm text-muted-foreground">{t('audit.empty')}</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('audit.fields.createdAt')}</TableHead>
                      <TableHead>{t('audit.fields.action')}</TableHead>
                      <TableHead>{t('audit.fields.resource')}</TableHead>
                      <TableHead>{t('audit.fields.actor')}</TableHead>
                      <TableHead>{t('audit.fields.ip')}</TableHead>
                      <TableHead>{t('audit.fields.hash')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(audit.data?.items ?? []).map((entry) => (
                      <TableRow key={entry.id}>
                        <TableCell className="whitespace-nowrap text-xs">
                          {formatDateTime(entry.createdAt, locale)}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" dir="ltr">
                            {entry.action}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          <span className="block" dir="ltr">
                            {entry.resourceType}
                          </span>
                          <span
                            className="block max-w-40 truncate font-mono text-[11px] text-muted-foreground"
                            dir="ltr"
                            title={entry.resourceId}
                          >
                            {entry.resourceId}
                          </span>
                        </TableCell>
                        <TableCell>
                          {entry.actorUserId ? (
                            <span
                              className="block max-w-36 truncate font-mono text-[11px]"
                              dir="ltr"
                              title={entry.actorUserId}
                            >
                              {entry.actorUserId}
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              {t('audit.systemActor')}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs" dir="ltr">
                          {entry.ip ?? '—'}
                        </TableCell>
                        <TableCell>
                          <span
                            className="block max-w-24 truncate font-mono text-[11px] text-muted-foreground"
                            dir="ltr"
                            title={entry.hash}
                          >
                            {entry.hash.slice(0, 12)}…
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  {common('totalItems', { count: audit.data?.total ?? 0 })}
                </p>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                  >
                    {common('previous')}
                  </Button>
                  <span className="px-2 text-xs tabular-nums" dir="ltr">
                    {page} / {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                  >
                    {common('next')}
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
