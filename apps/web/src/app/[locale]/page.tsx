'use client';

import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { ErrorState, Skeleton } from '@p01/ui';
import { useRouter } from '@/i18n/navigation';
import { isAuthError } from '@/lib/api';
import { useMe } from '@/lib/queries';

export default function HomePage() {
  const t = useTranslations('common');
  const me = useMe();
  const router = useRouter();

  useEffect(() => {
    if (me.isPending) {
      return;
    }
    if (me.isError) {
      if (isAuthError(me.error)) {
        router.replace('/sign-in');
      }
      return;
    }
    const first = me.data.memberships[0];
    if (!first) {
      router.replace('/onboarding');
      return;
    }
    router.replace(`/t/${first.tenantSlug}/projects`);
  }, [me.data, me.error, me.isError, me.isPending, router]);

  if (me.isError && !isAuthError(me.error)) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg items-center justify-center p-6">
        <ErrorState
          title={t('errorTitle')}
          description={t('errorBody')}
          retryLabel={t('retry')}
          onRetry={() => {
            void me.refetch();
          }}
        />
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-6 p-8">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-4 w-full max-w-md" />
      <div className="grid gap-4 sm:grid-cols-3">
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
      </div>
      <span className="sr-only">{t('loading')}</span>
    </main>
  );
}
