import { describe, expect, it } from 'vitest';
import {
  compactValues,
  isEmail,
  isTotpCode,
  parseDateInput,
  required,
  toDateInput,
  toIsoOrNull,
} from '../src/lib/validation';

describe('validation helpers', () => {
  it('validates email addresses', () => {
    expect(isEmail('engineer@p01.test')).toBe(true);
    expect(isEmail('not-an-email')).toBe(false);
    expect(isEmail('')).toBe(false);
  });

  it('accepts only six digit TOTP codes', () => {
    expect(isTotpCode('123456')).toBe(true);
    expect(isTotpCode('12345')).toBe(false);
    expect(isTotpCode('12345a')).toBe(false);
  });

  it('parses ISO and day-first dates', () => {
    const iso = parseDateInput('2026-03-04');
    expect(iso?.toISOString()).toBe('2026-03-04T00:00:00.000Z');
    const local = parseDateInput('04/03/2026');
    expect(local?.toISOString()).toBe('2026-03-04T00:00:00.000Z');
  });

  it('rejects empty and malformed dates', () => {
    expect(parseDateInput('')).toBeNull();
    expect(parseDateInput('2026-13-40')).toBeNull();
    expect(parseDateInput('04-03-2026')).toBeNull();
  });

  it('converts date inputs to ISO strings', () => {
    expect(toIsoOrNull('2026-03-04')).toBe('2026-03-04T00:00:00.000Z');
    expect(toIsoOrNull('')).toBeNull();
    expect(toIsoOrNull('nope')).toBeNull();
  });

  it('formats stored timestamps for date inputs', () => {
    expect(toDateInput('2026-03-04T15:20:00.000Z')).toBe('2026-03-04');
    expect(toDateInput(null)).toBe('');
    expect(toDateInput('nope')).toBe('');
  });

  it('checks required text', () => {
    expect(required(' value ')).toBe(true);
    expect(required('   ')).toBe(false);
  });

  it('drops empty values from payloads', () => {
    expect(
      compactValues({
        title: 'Snag',
        description: '',
        count: 0,
        flag: false,
        tags: [],
        missing: null,
        absent: undefined,
      }),
    ).toEqual({ title: 'Snag', count: 0, flag: false });
  });
});
