'use client';

import { useTranslations } from 'next-intl';
import { ErrorState } from '@p01/ui';

export default function LocaleError({
  reset,
}: {
  readonly error: Error & { digest?: string };
  readonly reset: () => void;
}) {
  const t = useTranslations('errors');
  const common = useTranslations('common');

  return (
    <main id="main-content" className="mx-auto flex min-h-dvh max-w-xl items-center p-6">
      <div className="w-full">
        <ErrorState
          title={t('title')}
          description={t('generic')}
          retryLabel={common('retry')}
          onRetry={reset}
        />
      </div>
    </main>
  );
}
