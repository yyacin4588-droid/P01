const BIDI_CONTROL_PATTERN = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;
const LRI = '\u2066';
const PDI = '\u2069';

function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) {
    return null;
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Removes invisible bidi control characters that `Intl` inserts in some
 * locales (notably `ar-MA`) so formatted values remain stable, copyable and
 * searchable while surrounding layout controls direction.
 */
export function stripBidiControls(value: string): string {
  return value.replace(BIDI_CONTROL_PATTERN, '');
}

/**
 * Strips embedded bidi controls and isolates a mixed-direction value as a
 * left-to-right run so dates, amounts and quantities stay readable inside RTL
 * prose.
 */
export function isolateLtr(value: string): string {
  return `${LRI}${stripBidiControls(value)}${PDI}`;
}

export function formatDate(
  value: string | Date | null | undefined,
  locale: string,
  fallback = '—',
): string {
  const date = toDate(value);
  if (!date) {
    return fallback;
  }
  return stripBidiControls(
    new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      calendar: 'gregory',
    }).format(date),
  );
}

export function formatDateTime(
  value: string | Date | null | undefined,
  locale: string,
  fallback = '—',
): string {
  const date = toDate(value);
  if (!date) {
    return fallback;
  }
  return stripBidiControls(
    new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
      calendar: 'gregory',
    }).format(date),
  );
}

export function formatNumber(
  value: number | string | null | undefined,
  locale: string,
  options: Intl.NumberFormatOptions = {},
): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) {
    return '—';
  }
  return stripBidiControls(new Intl.NumberFormat(locale, options).format(numeric));
}

export function formatCurrency(
  amount: string | number | null | undefined,
  currency: string,
  locale: string,
): string {
  if (amount === null || amount === undefined || amount === '') {
    return '—';
  }
  const numeric = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(numeric)) {
    return '—';
  }
  return stripBidiControls(
    new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
      minimumFractionDigits: 0,
    }).format(numeric),
  );
}

export function formatArea(value: string | number | null | undefined, locale: string): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) {
    return '—';
  }
  return stripBidiControls(
    `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(numeric)} m²`,
  );
}

export function formatRelativeTime(
  value: string | Date | null | undefined,
  locale: string,
): string {
  const date = toDate(value);
  if (!date) {
    return '—';
  }
  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const thresholds: readonly [Intl.RelativeTimeFormatUnit, number][] = [
    ['second', 60],
    ['minute', 60],
    ['hour', 24],
    ['day', 7],
    ['week', 4.348],
    ['month', 12],
  ];
  let duration = diffSeconds;
  for (const [unit, size] of thresholds) {
    if (Math.abs(duration) < size) {
      return formatter.format(Math.round(duration), unit);
    }
    duration /= size;
  }
  return formatter.format(Math.round(duration), 'year');
}

export function formatPercent(value: number, locale: string): string {
  if (!Number.isFinite(value)) {
    return '—';
  }
  return stripBidiControls(
    new Intl.NumberFormat(locale, {
      style: 'percent',
      maximumFractionDigits: 0,
    }).format(value),
  );
}
