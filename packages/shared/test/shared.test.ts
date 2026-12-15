import { describe, expect, it } from 'vitest';
import {
  ALL_PERMISSION_KEYS,
  DEFAULT_DEPARTMENTS,
  DEFAULT_ROLES,
  DomainError,
  LOCALES,
  MFA_REQUIRED_ROLE_CODES,
  PERMISSIONS,
  ROLE_CODE_PATTERN,
  TENANT_SLUG_PATTERN,
  generateTenantSlug,
  isDomainError,
  newId,
  redactRecord,
  roleRequiresMfa,
  slugify,
} from '../src/index';
import { decryptString, encryptString, isEncryptedPayload } from '../src/encryption';

const encryptionKey = Buffer.alloc(32, 7).toString('base64');

describe('identifiers', () => {
  it('generates distinct UUIDv7 identifiers', () => {
    const first = newId();
    const second = newId();

    expect(first).not.toBe(second);
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('slugs', () => {
  it('normalises accents, case and punctuation', () => {
    expect(slugify('Étude de Génie Civil — Lot 01')).toBe('etude-de-genie-civil-lot-01');
    expect(slugify('  Alpha   Construction  ')).toBe('alpha-construction');
    expect(slugify('---')).toBe('');
  });

  it('falls back to the identifier when the name has no latin characters', () => {
    const slug = generateTenantSlug('البناء', '123e4567-e89b-12d3-a456-426614174000');
    expect(slug).toMatch(/^t-[0-9a-f]{10}$/);
  });

  it('truncates long names to forty characters without a trailing dash', () => {
    const slug = generateTenantSlug(`${'a'.repeat(39)} b`, newId());
    expect(slug).toHaveLength(39);
    expect(slug.endsWith('-')).toBe(false);
  });

  it('enforces the tenant slug pattern', () => {
    expect(TENANT_SLUG_PATTERN.test('alpha-construction')).toBe(true);
    expect(TENANT_SLUG_PATTERN.test('a')).toBe(true);
    expect(TENANT_SLUG_PATTERN.test('-alpha')).toBe(false);
    expect(TENANT_SLUG_PATTERN.test('Alpha')).toBe(false);
    expect(TENANT_SLUG_PATTERN.test('alpha_construction')).toBe(false);
    expect(TENANT_SLUG_PATTERN.test(`${'a'.repeat(41)}`)).toBe(false);
  });
});

describe('redaction', () => {
  it('redacts sensitive keys recursively and serialises dates', () => {
    const redacted = redactRecord({
      name: 'Alpha',
      password: 'secret',
      nested: { apiKey: 'key', token: 'token', safe: 1 },
      list: [{ cookie: 'cookie', label: 'visible' }],
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    expect(redacted).toEqual({
      name: 'Alpha',
      password: '[REDACTED]',
      nested: { apiKey: '[REDACTED]', token: '[REDACTED]', safe: 1 },
      list: [{ cookie: '[REDACTED]', label: 'visible' }],
      createdAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('leaves primitive values untouched', () => {
    expect(redactRecord(null)).toBeNull();
    expect(redactRecord(undefined)).toBeUndefined();
    expect(redactRecord('value')).toBe('value');
    expect(redactRecord(42)).toBe(42);
  });
});

describe('encryption', () => {
  it('round-trips plaintext with a random initialisation vector', () => {
    const first = encryptString('two-factor secret', encryptionKey);
    const second = encryptString('two-factor secret', encryptionKey);

    expect(first).not.toBe(second);
    expect(isEncryptedPayload(first)).toBe(true);
    expect(decryptString(first, encryptionKey)).toBe('two-factor secret');
  });

  it('rejects malformed payloads, tampering and wrong keys', () => {
    const payload = encryptString('value', encryptionKey);
    const parts = payload.split('.');
    const tampered = `${parts[0]}.${parts[1]}.${parts[2]}.${Buffer.from('tampered').toString('base64url')}`;
    const truncatedTag = `${parts[0]}.${parts[1]}.${Buffer.alloc(8).toString('base64url')}.${parts[3]}`;
    const truncatedIv = `${parts[0]}.${Buffer.alloc(8).toString('base64url')}.${parts[2]}.${parts[3]}`;

    expect(() => decryptString('not-encrypted', encryptionKey)).toThrow(/unsupported format/);
    expect(() => decryptString(tampered, encryptionKey)).toThrow();
    expect(() => decryptString(truncatedTag, encryptionKey)).toThrow(/malformed/);
    expect(() => decryptString(truncatedIv, encryptionKey)).toThrow(/malformed/);
    expect(() => decryptString(payload, Buffer.alloc(32, 8).toString('base64'))).toThrow();
  });

  it('requires a 32-byte base64 key', () => {
    expect(() => encryptString('value', Buffer.alloc(16, 1).toString('base64'))).toThrow(
      /exactly 32 bytes/,
    );
  });
});

describe('domain errors', () => {
  it('carries the error code, status and details', () => {
    const error = new DomainError('TENANT_SLUG_TAKEN', 'Slug is taken', 409, { slug: 'alpha' });

    expect(isDomainError(error)).toBe(true);
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('DomainError');
    expect(error.code).toBe('TENANT_SLUG_TAKEN');
    expect(error.statusCode).toBe(409);
    expect(error.details).toEqual({ slug: 'alpha' });
    expect(isDomainError(new Error('other'))).toBe(false);
  });
});

describe('permission catalog', () => {
  it('contains fifty-nine unique resource:action permissions', () => {
    expect(PERMISSIONS).toHaveLength(59);
    expect(new Set(ALL_PERMISSION_KEYS).size).toBe(PERMISSIONS.length);

    for (const permission of PERMISSIONS) {
      expect(permission.key).toMatch(/^[a-z_]+:[a-z_]+$/);
      expect(permission.key.split(':')[0]).toBe(permission.domain);
      expect(permission.description.length).toBeGreaterThan(0);
    }
  });
});

describe('role templates', () => {
  it('defines twelve uniquely coded roles with valid permission references', () => {
    expect(DEFAULT_ROLES).toHaveLength(12);
    expect(new Set(DEFAULT_ROLES.map((role) => role.code)).size).toBe(DEFAULT_ROLES.length);

    const knownKeys = new Set<string>(ALL_PERMISSION_KEYS);
    for (const role of DEFAULT_ROLES) {
      expect(role.code).toMatch(ROLE_CODE_PATTERN);
      if (role.permissions !== 'all') {
        for (const key of role.permissions) {
          expect(knownKeys.has(key)).toBe(true);
        }
      }
    }
  });

  it('requires MFA for privileged roles only', () => {
    expect(MFA_REQUIRED_ROLE_CODES).toEqual([
      'owner',
      'general_director',
      'accountant',
      'it_admin',
    ]);
    expect(roleRequiresMfa(['owner'])).toBe(true);
    expect(roleRequiresMfa(['site_engineer'])).toBe(false);
    expect(roleRequiresMfa([])).toBe(false);
  });
});

describe('platform constants', () => {
  it('defines the three supported locales', () => {
    expect(LOCALES).toEqual(['ar', 'fr', 'en']);
  });

  it('defines the twenty organisational departments in order', () => {
    expect(DEFAULT_DEPARTMENTS).toHaveLength(20);
    expect(new Set(DEFAULT_DEPARTMENTS.map((department) => department.code)).size).toBe(20);
    DEFAULT_DEPARTMENTS.forEach((department, index) => {
      expect(department.sortOrder).toBe(index + 1);
      expect(department.code).toMatch(/^[a-z_]+$/);
    });
  });
});
