import { describe, expect, it } from 'vitest';
import {
  displayValue,
  formatDate,
  formatDateTime,
  formatNumber,
  initials,
  truncate,
} from '../src/lib/format';

describe('format helpers', () => {
  it('formats dates for each locale', () => {
    const value = '2026-03-04T10:30:00.000Z';
    expect(formatDate(value, 'en')).toContain('2026');
    expect(formatDate(value, 'fr')).toContain('2026');
    expect(formatDate(value, 'ar')).toContain('2026');
  });

  it('returns an em dash for empty or invalid dates', () => {
    expect(formatDate(null, 'en')).toBe('—');
    expect(formatDate('', 'en')).toBe('—');
    expect(formatDate('not-a-date', 'en')).toBe('—');
    expect(formatDateTime(undefined, 'fr')).toBe('—');
  });

  it('formats date and time together', () => {
    const formatted = formatDateTime('2026-03-04T10:30:00.000Z', 'en');
    expect(formatted).toContain('2026');
    expect(formatted.length).toBeGreaterThan(10);
  });

  it('formats numbers with the locale separators', () => {
    expect(formatNumber(1234.5, 'en')).toMatch(/1[,.\s]?234/);
  });

  it('renders scalar and complex values', () => {
    expect(displayValue(null)).toBe('—');
    expect(displayValue('')).toBe('—');
    expect(displayValue('ready')).toBe('ready');
    expect(displayValue(12)).toBe('12');
    expect(displayValue([1, 2, 3])).toBe('3');
    expect(displayValue([])).toBe('—');
    expect(displayValue({ a: 1 })).toBe('{"a":1}');
  });

  it('builds initials from the first two words', () => {
    expect(initials('Amina El Fassi')).toBe('AE');
    expect(initials('  ')).toBe('');
  });

  it('truncates long strings with an ellipsis', () => {
    expect(truncate('abcdef', 4)).toBe('abc…');
    expect(truncate('abc', 4)).toBe('abc');
  });
});
