'use client';

import { Building2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { EmptyState, buttonVariants } from '@p01/ui';
import { Link } from '@/i18n/navigation';

export function WorkspaceNotFound({ slug }: { readonly slug: string }) {
  const t = useTranslations('workspace');
  return (
    <main id="main-content" className="mx-auto flex min-h-dvh max-w-xl items-center p-6">
      <div className="w-full space-y-4">
        <EmptyState
          icon={<Building2 className="size-5" aria-hidden="true" />}
          title={t('notFoundTitle')}
          description={t('notFoundBody', { slug })}
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Link href="/onboarding" className={buttonVariants({ size: 'sm' })}>
                {t('createCompany')}
              </Link>
              <Link href="/" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                {t('backHome')}
              </Link>
            </div>
          }
        />
      </div>
    </main>
  );
}
