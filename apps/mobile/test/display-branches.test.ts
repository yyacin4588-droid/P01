import { describe, expect, it } from 'vitest';
import { displayFieldValue, formatRoles, formatSyncState } from '../src/lib/display';
import { ENTITY_CONFIGS } from '../src/lib/entities';
import { displayValue, formatDate, formatNumber } from '../src/lib/format';
import { ar } from '../src/i18n/ar';
import { en } from '../src/i18n/en';
import { fr } from '../src/i18n/fr';

const t = (key: string): string => key;
const snags = { config: ENTITY_CONFIGS.snags, t, locale: 'fr' as const };
const quality = { config: ENTITY_CONFIGS.quality, t, locale: 'en' as const };

describe('displayFieldValue empty and scalar branches', () => {
  it('renders the placeholder for nullish and empty values', () => {
    expect(displayFieldValue('title', null, snags)).toBe('—');
    expect(displayFieldValue('title', undefined, snags)).toBe('—');
    expect(displayFieldValue('title', '', snags)).toBe('—');
  });

  it('renders booleans, objects and plain scalars', () => {
    expect(displayFieldValue('flag', true, snags)).toBe('common.yes');
    expect(displayFieldValue('flag', false, snags)).toBe('common.no');
    expect(displayFieldValue('meta', { a: 1 }, snags)).toBe('{"a":1}');
    expect(displayFieldValue('headcount', 12, snags)).toBe('12');
    expect(displayFieldValue('title', 'Cracked slab', snags)).toBe('Cracked slab');
  });

  it('formats date-only and date-time keys with the right formatter', () => {
    expect(displayFieldValue('dueDate', '2026-03-04T00:00:00.000Z', snags)).toBe(
      formatDate('2026-03-04T00:00:00.000Z', 'fr'),
    );
    const asDatetime = displayFieldValue('createdAt', '2026-03-04T10:30:00.000Z', snags);
    expect(asDatetime).not.toBe('2026-03-04T10:30:00.000Z');
    expect(asDatetime.length).toBeGreaterThan(4);
  });
});

describe('displayFieldValue array branches', () => {
  it('joins strings and named objects, annotating checklist results', () => {
    expect(displayFieldValue('attendees', ['Amina', 'Youssef'], snags)).toBe('Amina, Youssef');
    expect(
      displayFieldValue(
        'checklist',
        [
          { label: 'Ferraillage', result: 'pass' },
          { name: 'Coffrage', result: 'fail' },
          { label: 'Électricité', result: 'na' },
          { label: 'Plomberie', result: 'pending' },
          { label: 'Peinture' },
        ],
        quality,
      ),
    ).toBe(
      'Ferraillage · quality.item.pass, Coffrage · quality.item.fail, Électricité · quality.item.na, Plomberie, Peinture',
    );
  });

  it('drops unnamed entries and falls back to the placeholder', () => {
    expect(displayFieldValue('items', [{ result: 'pass' }, 42, null, { name: '' }], snags)).toBe(
      '—',
    );
    expect(displayFieldValue('items', [], snags)).toBe('—');
  });
});

describe('displayFieldValue translated option branches', () => {
  it('translates status and result from the entity config', () => {
    expect(displayFieldValue('status', 'open', snags)).toBe('snags.status.open');
    expect(displayFieldValue('result', 'pass', quality)).toBe('quality.result.pass');
    expect(displayFieldValue('status', 'unknown-status', snags)).toBe('unknown-status');
    expect(displayFieldValue('result', 'unknown-result', quality)).toBe('unknown-result');
  });

  it('translates severity, priority, type, category, language and role', () => {
    expect(displayFieldValue('severity', 'high', snags)).toBe('observations.severity.high');
    expect(displayFieldValue('severity', 'bogus', snags)).toBe('bogus');
    expect(displayFieldValue('priority', 'critical', snags)).toBe('snags.priority.critical');
    expect(displayFieldValue('priority', 'bogus', snags)).toBe('bogus');
    expect(displayFieldValue('type', 'technical', snags)).toBe('meetings.type.technical');
    expect(displayFieldValue('type', 'bogus', snags)).toBe('bogus');
    expect(displayFieldValue('category', 'dtr', snags)).toBe('library.category.dtr');
    expect(displayFieldValue('category', 'bogus', snags)).toBe('bogus');
    expect(displayFieldValue('language', 'ar', snags)).toBe('library.language.ar');
    expect(displayFieldValue('language', 'de', snags)).toBe('de');
    expect(displayFieldValue('role', 'proof', snags)).toBe('capture.role.proof');
    expect(displayFieldValue('role', 'bogus', snags)).toBe('bogus');
  });

  it('uses the reference resolver when it can name the value', () => {
    const withResolver = {
      ...snags,
      resolveReference: (key: string, id: string) => (id === 'lot-1' ? `Lot · ${key}` : null),
    };
    expect(displayFieldValue('lotId', 'lot-1', withResolver)).toBe('Lot · lotId');
    expect(displayFieldValue('lotId', 'lot-2', withResolver)).toBe('lot-2');
    expect(displayFieldValue('lotId', 'lot-1', snags)).toBe('lot-1');
  });
});

describe('sync state and format helpers', () => {
  it('maps every sync state to its label', () => {
    expect(formatSyncState('pending', t)).toBe('common.pending');
    expect(formatSyncState('rejected', t)).toBe('common.rejected');
    expect(formatSyncState('synced', t)).toBe('common.synced');
  });

  it('translates known role codes and falls back to custom role codes', () => {
    expect(formatRoles([], t)).toBe('common.none');
    expect(formatRoles(['owner', 'custom_role'], t)).toBe('roles.owner, custom_role');
  });

  it('formats objects, arrays and invalid dates in displayValue/formatDate', () => {
    expect(displayValue({ a: 1 })).toBe('{"a":1}');
    expect(displayValue(['x', 'y'])).toBe('2');
    expect(displayValue([])).toBe('—');
    expect(formatDate('not-a-date', 'en')).toBe('—');
    expect(formatNumber(1234.5, 'fr')).toContain('1');
  });
});

describe('translation dictionaries', () => {
  it('expose the same keys in all three shipped locales', () => {
    const enKeys = Object.keys(en).sort();
    expect(Object.keys(ar).sort()).toEqual(enKeys);
    expect(Object.keys(fr).sort()).toEqual(enKeys);
    expect(enKeys.length).toBeGreaterThan(100);
  });
});
