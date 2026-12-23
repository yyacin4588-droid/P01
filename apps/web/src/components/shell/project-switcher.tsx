'use client';

import { Check, ChevronsUpDown, FolderKanban, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@p01/ui';
import { useRouter } from '@/i18n/navigation';
import { hasPermission } from '@/lib/permissions';
import { useProjectDirectory } from '@/lib/queries';
import { useWorkspace } from '@/components/workspace/workspace-context';

export function ProjectSwitcher({ compact = false }: { readonly compact?: boolean } = {}) {
  const t = useTranslations('topbar');
  const projectsT = useTranslations('projects');
  const router = useRouter();
  const params = useParams<{ projectId?: string }>();
  const currentProjectId = typeof params.projectId === 'string' ? params.projectId : undefined;
  const { tenant, permissions } = useWorkspace();
  const directory = useProjectDirectory(tenant.id);
  const projects = directory.data?.items ?? [];
  const current = projects.find((project) => project.id === currentProjectId);
  const canCreate = hasPermission(permissions, 'project:create');

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={
            compact
              ? 'inline-flex h-11 min-w-0 flex-1 justify-start gap-1.5 px-2 text-xs font-medium'
              : 'hidden max-w-44 gap-1.5 md:inline-flex xl:max-w-56 2xl:max-w-64'
          }
          title={current?.name ?? t('projects')}
          aria-label={`${t('switchProject')}: ${current?.name ?? t('projects')}`}
        >
          <FolderKanban aria-hidden="true" className="shrink-0 text-muted-foreground" />
          <span className={compact ? 'min-w-0 flex-1 truncate' : 'max-w-32 truncate xl:max-w-44'}>
            {current?.name ?? t('projects')}
          </span>
          <ChevronsUpDown aria-hidden="true" className="shrink-0 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuLabel>{t('currentProject')}</DropdownMenuLabel>
        {projects.length === 0 ? (
          <div className="px-2 py-2 text-sm text-muted-foreground">{t('noProjects')}</div>
        ) : (
          projects.map((project) => (
            <DropdownMenuItem
              key={project.id}
              onSelect={() => {
                router.push(`/t/${tenant.slug}/p/${project.id}/dashboard`);
              }}
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate">{project.name}</span>
                <span className="truncate text-xs text-muted-foreground">{project.code}</span>
              </span>
              {project.id === currentProjectId ? (
                <Check aria-hidden="true" className="text-primary" />
              ) : null}
            </DropdownMenuItem>
          ))
        )}
        {canCreate ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => router.push(`/t/${tenant.slug}/projects?new=1`)}>
              <Plus aria-hidden="true" />
              <span>{projectsT('newProject')}</span>
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
