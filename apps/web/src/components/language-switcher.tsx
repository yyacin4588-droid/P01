'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Check, Languages } from 'lucide-react';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@p01/ui';
import { usePathname, useRouter } from '@/i18n/navigation';
import { localeLabel, routing, type AppLocale } from '@/i18n/routing';

export function LanguageSwitcher({ compact = false }: { readonly compact?: boolean }) {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations('common');

  const changeLocale = (nextLocale: AppLocale) => {
    if (nextLocale === locale) {
      return;
    }
    router.replace(pathname, { locale: nextLocale });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size={compact ? 'icon' : 'sm'} aria-label={t('language')}>
          <Languages aria-hidden="true" />
          {compact ? null : <span>{localeLabel[locale as AppLocale] ?? locale}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{t('language')}</DropdownMenuLabel>
        {routing.locales.map((option) => (
          <DropdownMenuItem key={option} onSelect={() => changeLocale(option)}>
            <span className="flex-1">{localeLabel[option]}</span>
            {option === locale ? <Check aria-hidden="true" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
