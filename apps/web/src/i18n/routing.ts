import { defineRouting } from 'next-intl/routing';

export const routing = defineRouting({
  locales: ['ar', 'fr', 'en'],
  defaultLocale: 'ar',
  localePrefix: 'always',
});

export type AppLocale = (typeof routing.locales)[number];

export const localeDirection: Record<AppLocale, 'rtl' | 'ltr'> = {
  ar: 'rtl',
  fr: 'ltr',
  en: 'ltr',
};

export const localeLabel: Record<AppLocale, string> = {
  ar: 'العربية',
  fr: 'Français',
  en: 'English',
};
