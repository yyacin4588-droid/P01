'use client';

import { Check, Laptop, LogOut, Moon, Settings, ShieldCheck, Sun, UserRound } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  Avatar,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@p01/ui';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { localeLabel, routing, type AppLocale } from '@/i18n/routing';
import { authClient } from '@/lib/auth-client';
import { hasPermission } from '@/lib/permissions';
import { useMe } from '@/lib/queries';
import { useMounted, useThemeStore, type ThemePreference } from '@/lib/theme';
import { useWorkspace } from '@/components/workspace/workspace-context';

const themeIcons = {
  light: Sun,
  dark: Moon,
  system: Laptop,
} as const;

export function ProfileMenu() {
  const t = useTranslations('common');
  const securityT = useTranslations('security');
  const adminT = useTranslations('admin');
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const me = useMe();
  const { membership, tenant, permissions } = useWorkspace();
  const mounted = useMounted();
  const preference = useThemeStore((state) => state.preference);
  const setPreference = useThemeStore((state) => state.setPreference);
  const [signingOut, setSigningOut] = useState(false);

  const user = me.data?.user;

  const signOut = async () => {
    setSigningOut(true);
    try {
      await authClient.signOut();
    } finally {
      router.replace('/sign-in');
      router.refresh();
      setSigningOut(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full" aria-label={t('profile')}>
          <Avatar name={user?.name ?? '?'} image={user?.image} size="sm" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="space-y-0.5 py-2">
          <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <UserRound className="size-4 text-muted-foreground" aria-hidden="true" />
            <span className="truncate">{user?.name ?? t('loading')}</span>
          </span>
          <span className="block truncate text-xs font-normal text-muted-foreground">
            {user?.email}
          </span>
          <span className="block truncate text-[11px] font-normal text-muted-foreground">
            {membership.tenantName}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />

        <DropdownMenuLabel>{t('language')}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={locale}
          onValueChange={(value) => {
            if (value !== locale) {
              router.replace(pathname, { locale: value as AppLocale });
            }
          }}
        >
          {routing.locales.map((option) => (
            <DropdownMenuRadioItem key={option} value={option}>
              {localeLabel[option]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>

        <DropdownMenuSeparator />
        <DropdownMenuLabel>{t('theme')}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={mounted ? preference : 'system'}
          onValueChange={(value) => setPreference(value as ThemePreference)}
        >
          {(['light', 'dark', 'system'] as const).map((option) => {
            const Icon = themeIcons[option];
            return (
              <DropdownMenuRadioItem key={option} value={option}>
                <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
                <span className="flex-1">
                  {option === 'light'
                    ? t('themeLight')
                    : option === 'dark'
                      ? t('themeDark')
                      : t('themeSystem')}
                </span>
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>

        <DropdownMenuSeparator />
        <Link
          href="/account/security"
          className="relative flex cursor-default select-none items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground"
        >
          <ShieldCheck aria-hidden="true" className="size-4" />
          <span className="flex-1">{securityT('title')}</span>
          {user?.twoFactorEnabled ? (
            <Check className="size-4 text-success" aria-hidden="true" />
          ) : null}
        </Link>
        {hasPermission(permissions, 'admin:manage') ? (
          <Link
            href={`/t/${tenant.slug}/admin`}
            className="relative flex cursor-default select-none items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground"
          >
            <Settings aria-hidden="true" className="size-4" />
            <span className="flex-1">{adminT('title')}</span>
          </Link>
        ) : null}
        <DropdownMenuSeparator />
        <button
          type="button"
          onClick={() => {
            void signOut();
          }}
          disabled={signingOut}
          className="relative flex w-full cursor-default select-none items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm text-destructive outline-none transition-colors hover:bg-destructive/10 focus:bg-destructive/10 disabled:opacity-60"
        >
          <LogOut aria-hidden="true" className="size-4" />
          <span>{signingOut ? t('signingOut') : t('signOut')}</span>
        </button>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
