'use client';

import { FolderKanban } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { EmptyState, ErrorState, Skeleton } from '@p01/ui';
import { Link } from '@/i18n/navigation';
import { ApiError } from '@/lib/api';
import { useProject } from '@/lib/queries';
import { ProjectProvider } from '@/components/projects/project-context';
import { useWorkspace } from '@/components/workspace/workspace-context';

export default function ProjectLayout({ children }: { readonly children: ReactNode }) {
  const t = useTranslations('projects');
  const common = useTranslations('common');
  const params = useParams<{ tenantSlug: string; projectId: string }>();
  const projectId = typeof params.projectId === 'string' ? params.projectId : '';
  const { tenant } = useWorkspace();
  const project = useProject(tenant.id, projectId);

  if (project.isPending) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
        <span className="sr-only">{common('loading')}</span>
      </div>
    );
  }

  if (project.isError || !project.data) {
    const notFound =
      project.error instanceof ApiError &&
      (project.error.status === 404 || project.error.code === 'PROJECT_NOT_FOUND');
    return (
      <div className="mx-auto max-w-xl py-8">
        {notFound ? (
          <EmptyState
            icon={<FolderKanban className="size-5" aria-hidden="true" />}
            title={t('notFound')}
            description={common('notFoundBody')}
            action={
              <Link
                href={`/t/${tenant.slug}/projects`}
                className="text-sm font-medium text-primary hover:underline"
              >
                {t('backToList')}
              </Link>
            }
          />
        ) : (
          <ErrorState
            title={common('errorTitle')}
            description={common('errorBody')}
            retryLabel={common('retry')}
            onRetry={() => {
              void project.refetch();
            }}
          />
        )}
      </div>
    );
  }

  return <ProjectProvider project={project.data.project}>{children}</ProjectProvider>;
}
