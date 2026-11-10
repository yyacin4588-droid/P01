'use client';

import { createContext, useContext } from 'react';
import type { Membership, Tenant } from '@/lib/types';

export interface WorkspaceContextValue {
  readonly tenant: Tenant;
  readonly membership: Membership;
  readonly memberships: readonly Membership[];
  readonly permissions: readonly string[];
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({
  value,
  children,
}: {
  readonly value: WorkspaceContextValue;
  readonly children: React.ReactNode;
}) {
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const value = useContext(WorkspaceContext);
  if (!value) {
    throw new Error('useWorkspace must be used inside the tenant workspace layout');
  }
  return value;
}
