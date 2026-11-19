import { describe, expect, it } from 'vitest';
import { fontFamilies, fontFamilyForWeight } from '../src/theme/fonts';

describe('fontFamilyForWeight', () => {
  it('maps bold and heavy weights to the bold cut', () => {
    for (const weight of ['bold', '700', '800', '900'] as const) {
      expect(fontFamilyForWeight(weight)).toBe(fontFamilies.bold);
    }
  });

  it('maps medium and semibold weights to their own cuts', () => {
    expect(fontFamilyForWeight('500')).toBe(fontFamilies.medium);
    expect(fontFamilyForWeight('600')).toBe(fontFamilies.semibold);
  });

  it('falls back to the regular cut for normal and unknown weights', () => {
    expect(fontFamilyForWeight(undefined)).toBe(fontFamilies.regular);
    expect(fontFamilyForWeight('normal')).toBe(fontFamilies.regular);
    expect(fontFamilyForWeight('300')).toBe(fontFamilies.regular);
  });

  it('accepts an alternative family set', () => {
    const families = {
      regular: 'Custom-Regular',
      medium: 'Custom-Medium',
      semibold: 'Custom-SemiBold',
      bold: 'Custom-Bold',
    };
    expect(fontFamilyForWeight('700', families)).toBe('Custom-Bold');
    expect(fontFamilyForWeight(undefined, families)).toBe('Custom-Regular');
  });

  it('uses distinct bundled families for every weight', () => {
    expect(new Set(Object.values(fontFamilies)).size).toBe(4);
  });
});
