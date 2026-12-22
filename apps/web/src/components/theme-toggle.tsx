'use client';

import { Moon, Sun } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@p01/ui';
import { useMounted, useResolvedTheme, useThemeStore } from '@/lib/theme';

export function ThemeToggle({ className }: { readonly className?: string }) {
  const t = useTranslations('common');
  const mounted = useMounted();
  const theme = useResolvedTheme();
  const setPreference = useThemeStore((state) => state.setPreference);

  return (
    <Button
      variant="ghost"
      size="icon"
      className={className}
      aria-label={t('toggleTheme')}
      title={t('toggleTheme')}
      onClick={() => setPreference(theme === 'dark' ? 'light' : 'dark')}
    >
      {mounted && theme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
    </Button>
  );
}
