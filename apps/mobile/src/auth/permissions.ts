import { useMemo } from 'react';
import type { Membership } from '../api/types';
import { useAuth } from './context';
import { useWorkspace } from '../workspace/context';

export interface PermissionsValue {
  readonly membership: Membership | null;
  readonly can: (permission: string) => boolean;
}

export function usePermissions(): PermissionsValue {
  const { memberships } = useAuth();
  const { tenantId } = useWorkspace();
  return useMemo(() => {
    const membership = memberships.find((item) => item.tenantId === tenantId) ?? null;
    const granted = new Set(membership?.permissions ?? []);
    return {
      membership,
      can: (permission: string) => granted.has(permission),
    };
  }, [memberships, tenantId]);
}
