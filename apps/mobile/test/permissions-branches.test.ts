import { describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  memberships: [] as Array<{
    tenantId: string;
    permissions: readonly string[];
  }>,
  tenantId: 'tenant-a' as string | null,
}));

vi.mock('react', () => ({
  useMemo: (factory: () => unknown) => factory(),
}));

vi.mock('../src/auth/context', () => ({
  useAuth: () => ({ memberships: h.memberships }),
}));

vi.mock('../src/workspace/context', () => ({
  useWorkspace: () => ({ tenantId: h.tenantId }),
}));

import { usePermissions } from '../src/auth/permissions';

describe('usePermissions branches', () => {
  it('resolves the membership for the active tenant and answers can()', () => {
    h.memberships = [
      { tenantId: 'tenant-b', permissions: ['project:read'] },
      { tenantId: 'tenant-a', permissions: ['snag:create', 'snag:read'] },
    ];
    h.tenantId = 'tenant-a';
    const value = usePermissions();
    expect(value.membership?.tenantId).toBe('tenant-a');
    expect(value.can('snag:create')).toBe(true);
    expect(value.can('finance:read')).toBe(false);
  });

  it('returns a null membership and denies everything without a match', () => {
    h.memberships = [{ tenantId: 'tenant-b', permissions: ['project:read'] }];
    h.tenantId = 'tenant-a';
    const value = usePermissions();
    expect(value.membership).toBeNull();
    expect(value.can('project:read')).toBe(false);
  });

  it('denies everything when no tenant is selected', () => {
    h.memberships = [];
    h.tenantId = null;
    const value = usePermissions();
    expect(value.membership).toBeNull();
    expect(value.can('anything')).toBe(false);
  });
});
