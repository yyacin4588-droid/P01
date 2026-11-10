'use client';

import { useTranslations } from 'next-intl';
import { Skeleton } from '@p01/ui';

export function WorkspaceSkeleton() {
  const t = useTranslations('workspace');
  return (
    <div className="min-h-dvh" aria-busy="true">
      <div className="flex min-h-dvh">
        <div className="hidden w-64 shrink-0 border-e border-border p-4 lg:block">
          <Skeleton className="mb-6 h-8 w-32" />
          <div className="space-y-2">
            {Array.from({ length: 10 }).map((_, index) => (
              <Skeleton key={index} className="h-8 w-full" />
            ))}
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-14 items-center gap-3 border-b border-border px-4">
            <Skeleton className="h-4 w-40" />
            <div className="ms-auto flex items-center gap-2">
              <Skeleton className="h-8 w-24" />
              <Skeleton className="h-8 w-24" />
              <Skeleton className="size-8 rounded-full" />
            </div>
          </div>
          <div className="space-y-4 p-6">
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-4 w-96 max-w-full" />
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-28" />
              ))}
            </div>
            <Skeleton className="h-64 w-full" />
          </div>
        </div>
      </div>
      <span className="sr-only">{t('loading')}</span>
    </div>
  );
}
