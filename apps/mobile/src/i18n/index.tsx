import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { I18nManager } from 'react-native';
import { ar } from './ar';
import { en, type TranslationKey } from './en';
import { fr } from './fr';

export type Locale = 'ar' | 'fr' | 'en';

export const LOCALES: readonly Locale[] = ['ar', 'fr', 'en'];
export const DEFAULT_LOCALE: Locale = 'ar';

const DICTIONARIES: Record<Locale, Record<TranslationKey, string>> = { ar, fr, en };

export type TranslateParams = Readonly<Record<string, string | number>>;

export function isLocale(value: string | null | undefined): value is Locale {
  return value === 'ar' || value === 'fr' || value === 'en';
}

export function translate(locale: Locale, key: TranslationKey, params?: TranslateParams): string {
  const template = DICTIONARIES[locale][key];
  if (!params) {
    return template;
  }
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name];
    return value === undefined ? match : String(value);
  });
}

export function isRtl(locale: Locale): boolean {
  return locale === 'ar';
}

export function localeDirection(locale: Locale): 'rtl' | 'ltr' {
  return isRtl(locale) ? 'rtl' : 'ltr';
}

/**
 * Applies the writing direction to React Native's layout engine and, on the
 * web build, to the document root. Native layout direction changes take effect
 * after the next application start; the web build updates immediately.
 */
export function applyLocaleDirection(locale: Locale): void {
  const shouldBeRtl = isRtl(locale);
  if (I18nManager.isRTL !== shouldBeRtl) {
    I18nManager.allowRTL(shouldBeRtl);
    I18nManager.forceRTL(shouldBeRtl);
  }
  if (typeof document !== 'undefined') {
    document.documentElement.dir = shouldBeRtl ? 'rtl' : 'ltr';
    document.documentElement.lang = locale;
  }
}

export interface I18nContextValue {
  readonly locale: Locale;
  readonly direction: 'rtl' | 'ltr';
  readonly setLocale: (locale: Locale) => void;
  readonly t: (key: TranslationKey, params?: TranslateParams) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export interface I18nProviderProps {
  readonly initialLocale?: Locale;
  readonly onLocaleChange?: (locale: Locale) => void;
  readonly children: ReactNode;
}

export function I18nProvider({
  initialLocale = DEFAULT_LOCALE,
  onLocaleChange,
  children,
}: I18nProviderProps) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  const setLocale = useCallback(
    (next: Locale) => {
      applyLocaleDirection(next);
      setLocaleState(next);
      onLocaleChange?.(next);
    },
    [onLocaleChange],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      direction: localeDirection(locale),
      setLocale,
      t: (key, params) => translate(locale, key, params),
    }),
    [locale, setLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n must be used inside I18nProvider');
  }
  return context;
}

export type { TranslationKey };
export { ar, en, fr };
