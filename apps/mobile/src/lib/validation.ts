export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function isTotpCode(value: string): boolean {
  return /^\d{6}$/.test(value.trim());
}

/**
 * Parses the date input used by the field forms. It accepts `YYYY-MM-DD` and
 * `DD/MM/YYYY` and returns `null` for an empty or invalid value.
 */
export function parseDateInput(value: string): Date | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (iso) {
    const date = new Date(`${iso[1]}-${iso[2]}-${iso[3]}T00:00:00.000Z`);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const local = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (local) {
    const date = new Date(`${local[3]}-${local[2]}-${local[1]}T00:00:00.000Z`);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

/** Calendar dates sent to date columns must be canonical YYYY-MM-DD values. */
export function isDateOnlyInput(value: string): boolean {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return false;
  }
  const date = new Date(`${trimmed}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === trimmed;
}

export function toIsoOrNull(value: string): string | null {
  const parsed = parseDateInput(value);
  return parsed ? parsed.toISOString() : null;
}

export function toDateInput(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0) {
    return '';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toISOString().slice(0, 10);
}

export function required(value: string): boolean {
  return value.trim().length > 0;
}

export function compactValues(values: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => {
      if (value === null || value === undefined) {
        return false;
      }
      if (typeof value === 'string') {
        return value.trim().length > 0;
      }
      if (Array.isArray(value)) {
        return value.length > 0;
      }
      return true;
    }),
  );
}
