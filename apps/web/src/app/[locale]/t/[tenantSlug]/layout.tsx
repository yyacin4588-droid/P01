'use client';

import { useParams } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { ErrorState } from '@p01/ui';
import { useTranslations } from 'next-intl';
import { AppShell } from '@/components/shell/app-shell';
import { WorkspaceNotFound } from '@/components/workspace/workspace-not-found';
import { WorkspaceProvider } from '@/components/workspace/workspace-context';
import { WorkspaceSkeleton } from '@/components/workspace/workspace-skeleton';
import { useRouter } from '@/i18n/navigation';
import { isAuthError } from '@/lib/api';
import { useMe, useTenant } from '@/lib/queries';
import { roleRequiresMfa } from '@p01/shared';

export default function TenantWorkspaceLayout({ children }: { readonly children: ReactNode }) {
  const params = useParams<{ tenantSlug: string }>();
  const tenantSlug = typeof params.tenantSlug === 'string' ? params.tenantSlug : '';
  const me = useMe();
  const router = useRouter();
  const t = useTranslations('common');

  const membership = me.data?.memberships.find((entry) => entry.tenantSlug === tenantSlug);
  const mfaRequired = Boolean(
    membership && roleRequiresMfa(membership.roles) && !me.data?.user.twoFactorEnabled,
  );
  const tenant = useTenant(mfaRequired ? undefined : membership?.tenantId);

  useEffect(() => {
    if (me.isError && isAuthError(me.error)) {
      router.replace('/sign-in');
    }
  }, [me.error, me.isError, router]);

  useEffect(() => {
    const user = me.data?.user;
    if (user && user.emailVerified === false) {
      router.replace(`/verify-email?email=${encodeURIComponent(user.email)}`);
    }
  }, [me.data?.user, router]);

  useEffect(() => {
    if (mfaRequired) {
      router.replace('/account/security');
    }
  }, [mfaRequired, router]);

  if (
    me.isPending ||
    me.data?.user.emailVerified === false ||
    (membership && !mfaRequired && tenant.isPending)
  ) {
    return <WorkspaceSkeleton />;
  }

  if (me.isError) {
    if (isAuthError(me.error)) {
      return <WorkspaceSkeleton />;
    }
    return (
      <main id="main-content" className="mx-auto flex min-h-dvh max-w-lg items-center p-6">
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

  if (!membership) {
    return <WorkspaceNotFound slug={tenantSlug} />;
  }

  if (tenant.isError || !tenant.data) {
    if (mfaRequired) {
      return <WorkspaceSkeleton />;
    }
    return (
      <main id="main-content" className="mx-auto flex min-h-dvh max-w-lg items-center p-6">
        <ErrorState
          title={t('errorTitle')}
          description={t('errorBody')}
          retryLabel={t('retry')}
          onRetry={() => {
            void tenant.refetch();
          }}
        />
      </main>
    );
  }

  return (
    <WorkspaceProvider
      value={{
        tenant: tenant.data.tenant,
        membership,
        memberships: me.data.memberships,
        permissions: membership.permissions,
      }}
    >
      <AppShell>{children}</AppShell>
    </WorkspaceProvider>
  );
}
