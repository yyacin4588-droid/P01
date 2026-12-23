import { routing, type AppLocale } from '@/i18n/routing';

export function safeNextPath(value: string | null | undefined, fallback = '/'): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) {
    return fallback;
  }
  return value;
}

export function splitLocalePath(value: string): { href: string; locale?: AppLocale } {
  const match = /^\/([^/?#]+)(?=[/?#]|$)/.exec(value);
  const candidate = match?.[1];
  if (!candidate || !(routing.locales as readonly string[]).includes(candidate)) {
    return { href: value };
  }
  const rest = value.slice(match[0].length);
  return {
    href: rest.startsWith('/') ? rest : `/${rest}`,
    locale: candidate as AppLocale,
  };
}
