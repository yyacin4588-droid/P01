'use client';

import { Building2, Check, ChevronsUpDown, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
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
import { useWorkspace } from '@/components/workspace/workspace-context';

export function WorkspaceSwitcher() {
  const t = useTranslations('topbar');
  const onboarding = useTranslations('onboarding');
  const router = useRouter();
  const { tenant, memberships } = useWorkspace();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="max-w-44 gap-1.5 xl:max-w-56"
          title={tenant.name}
          aria-label={`${t('switchTenant')}: ${tenant.name}`}
        >
          <Building2 aria-hidden="true" className="text-muted-foreground" />
          <span className="hidden max-w-36 truncate xl:inline 2xl:max-w-44">{tenant.name}</span>
          <ChevronsUpDown aria-hidden="true" className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>{t('currentTenant')}</DropdownMenuLabel>
        {memberships.map((membership) => (
          <DropdownMenuItem
            key={membership.tenantId}
            onSelect={() => {
              if (membership.tenantSlug !== tenant.slug) {
                router.push(`/t/${membership.tenantSlug}/projects`);
              }
            }}
          >
            <span className="flex-1 truncate">{membership.tenantName}</span>
            {membership.tenantSlug === tenant.slug ? (
              <Check aria-hidden="true" className="text-primary" />
            ) : null}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => router.push('/onboarding')}>
          <Plus aria-hidden="true" />
          <span>{onboarding('createCompany')}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
