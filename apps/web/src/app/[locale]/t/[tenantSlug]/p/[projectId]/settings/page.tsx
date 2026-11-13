'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Archive, Pencil, Settings } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@p01/ui';
import { useRouter } from '@/i18n/navigation';
import { useErrorMessage } from '@/lib/errors';
import { formatCurrency, formatDate } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import { projectStatusVariant } from '@/lib/project-status';
import { useArchiveProject } from '@/lib/mutations';
import { queryKeys } from '@/lib/query-keys';
import { useProjectContext } from '@/components/projects/project-context';
import { ProjectFormDialog } from '@/components/projects/project-form-dialog';
import { ApiKeysCard } from '@/components/p6/api-keys-card';
import { useWorkspace } from '@/components/workspace/workspace-context';

export default function ProjectSettingsPage() {
  const t = useTranslations('settings');
  const projectsT = useTranslations('projects');
  const common = useTranslations('common');
  const locale = useLocale();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { tenant, permissions } = useWorkspace();
  const { project } = useProjectContext();
  const canUpdate = hasPermission(permissions, 'project:update');
  const canDelete = hasPermission(permissions, 'project:delete');
  const archiveProject = useArchiveProject(tenant.id);
  const errorMessage = useErrorMessage();
  const [editOpen, setEditOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);

  const rows: readonly { label: string; value: string }[] = [
    { label: t('name'), value: project.name },
    { label: t('code'), value: project.code },
    { label: t('status'), value: projectsT(`statuses.${project.status}`) },
    { label: t('client'), value: project.clientName ?? t('notSet') },
    { label: t('clientContact'), value: project.clientContact ?? t('notSet') },
    {
      label: t('budget'),
      value: formatCurrency(project.budget, project.currency, locale),
    },
    {
      label: t('plannedStart'),
      value: project.plannedStartDate ? formatDate(project.plannedStartDate, locale) : t('notSet'),
    },
    {
      label: t('plannedEnd'),
      value: project.plannedEndDate ? formatDate(project.plannedEndDate, locale) : t('notSet'),
    },
    { label: t('siteAddress'), value: project.siteAddress ?? t('notSet') },
    {
      label: t('coordinates'),
      value:
        project.siteLatitude && project.siteLongitude
          ? `${project.siteLatitude}, ${project.siteLongitude}`
          : t('notSet'),
    },
    { label: t('createdAt'), value: formatDate(project.createdAt, locale) },
    { label: t('updatedAt'), value: formatDate(project.updatedAt, locale) },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Settings className="size-6 text-muted-foreground" aria-hidden="true" />
            {t('title')}
          </h1>
          <p className="max-w-3xl text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>
        {canUpdate ? (
          <Button variant="outline" onClick={() => setEditOpen(true)}>
            <Pencil aria-hidden="true" />
            {common('edit')}
          </Button>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t('general')}</CardTitle>
          <CardDescription>{t('generalDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {rows.map((row) => (
              <div key={row.label} className="min-w-0">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {row.label}
                </dt>
                <dd className="mt-0.5 break-words text-sm">{row.value}</dd>
              </div>
            ))}
            <div className="min-w-0 sm:col-span-2">
              <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('description')}
              </dt>
              <dd className="mt-0.5 whitespace-pre-line text-sm">
                {project.description || t('notSet')}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('statusTitle')}</CardTitle>
          <CardDescription>{t('statusDescription')}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Badge variant={projectStatusVariant(project.status)}>
            {projectsT(`statuses.${project.status}`)}
          </Badge>
          {canUpdate ? (
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
              {t('changeStatus')}
            </Button>
          ) : null}
        </CardContent>
      </Card>

      <ApiKeysCard />

      {canDelete ? (
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle className="text-destructive">{t('dangerZone')}</CardTitle>
            <CardDescription>{t('dangerDescription')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="destructive" onClick={() => setArchiveOpen(true)}>
              <Archive aria-hidden="true" />
              {t('archiveProject')}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <ProjectFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        tenantId={tenant.id}
        project={project}
      />

      <Dialog open={archiveOpen} onOpenChange={setArchiveOpen}>
        <DialogContent closeLabel={common('close')}>
          <DialogHeader>
            <DialogTitle>{t('archiveTitle')}</DialogTitle>
            <DialogDescription>{t('archiveBody', { name: project.name })}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setArchiveOpen(false)}>
              {common('cancel')}
            </Button>
            <Button
              variant="destructive"
              disabled={archiveProject.isPending}
              onClick={() => {
                archiveProject.mutate(project.id, {
                  onSuccess: () => {
                    toast.success(t('archived'));
                    setArchiveOpen(false);
                    void queryClient.invalidateQueries({
                      queryKey: queryKeys.projectDirectory(tenant.id),
                    });
                    router.replace(`/t/${tenant.slug}/projects`);
                  },
                  onError: (error) => {
                    toast.error(errorMessage(error));
                  },
                });
              }}
            >
              {t('archiveConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
