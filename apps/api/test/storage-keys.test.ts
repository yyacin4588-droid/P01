import { describe, expect, it } from 'vitest';
import { buildFileStorageKeys, quarantineKeyForCleanKey } from '../src/storage/storage-keys.js';

const tenantId = '01920000-0000-7000-8000-000000000001';
const projectId = '01920000-0000-7000-8000-000000000002';
const fileId = '01920000-0000-7000-8000-000000000003';

describe('file storage keys', () => {
  it('separates the quarantine upload target from the clean download key', () => {
    const keys = buildFileStorageKeys(tenantId, projectId, fileId, 'plan.pdf');
    expect(keys.cleanKey).toBe(`tenant/${tenantId}/project/${projectId}/files/${fileId}/plan.pdf`);
    expect(keys.quarantineKey).toBe(
      `tenant/${tenantId}/quarantine/${projectId}/files/${fileId}/plan.pdf`,
    );
    expect(quarantineKeyForCleanKey(keys.cleanKey)).toBe(keys.quarantineKey);
  });

  it('maps legacy clean keys without a quarantine prefix', () => {
    const legacy = `tenant/${tenantId}/project/${projectId}/files/${fileId}/legacy.pdf`;
    expect(quarantineKeyForCleanKey(legacy)).toBe(
      `tenant/${tenantId}/quarantine/${projectId}/files/${fileId}/legacy.pdf`,
    );
  });

  it('rejects keys that do not follow the generated layout', () => {
    expect(() => quarantineKeyForCleanKey('random/key.pdf')).toThrow(
      'Unexpected file storage key layout',
    );
    expect(() => quarantineKeyForCleanKey(`tenant/${tenantId}/files/${fileId}/plan.pdf`)).toThrow(
      'Unexpected file storage key layout',
    );
  });
});
