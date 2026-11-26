'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { API_URL } from './config';
import { queryKeys } from './query-keys';

export type DashboardSection =
  | 'general'
  | 'field'
  | 'finance'
  | 'resources'
  | 'quality'
  | 'documents';

interface DashboardStreamPayload {
  readonly scope: 'tenant' | 'project';
  readonly sections: readonly DashboardSection[];
  readonly revision: string;
  readonly at: string;
}

/**
 * Subscribes to the dashboard change feed and invalidates the KPI queries the
 * API marked as changed. TanStack Query refetches only the queries currently
 * mounted, so an idle tab never pays for dashboard aggregates.
 */
export function useDashboardStream(options: {
  readonly tenantId: string | undefined;
  readonly projectId?: string;
  readonly enabled?: boolean;
}): void {
  const { tenantId, projectId, enabled = true } = options;
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!tenantId || !enabled) {
      return;
    }

    const path = projectId
      ? `/api/v1/tenants/${tenantId}/projects/${projectId}/dashboard/stream`
      : `/api/v1/tenants/${tenantId}/dashboard/stream`;

    let source: EventSource;
    try {
      source = new EventSource(`${API_URL}${path}`, { withCredentials: true });
    } catch {
      return;
    }

    const handleDashboard = (event: Event) => {
      const message = event as MessageEvent<string>;
      let payload: DashboardStreamPayload;
      try {
        payload = JSON.parse(message.data) as DashboardStreamPayload;
      } catch {
        return;
      }
      if (!Array.isArray(payload.sections) || payload.sections.length === 0) {
        return;
      }

      if (payload.sections.includes('general')) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.generalDashboard(tenantId),
        });
      }

      if (projectId) {
        if (payload.sections.includes('field')) {
          void queryClient.invalidateQueries({
            queryKey: queryKeys.fieldDashboard(tenantId, projectId),
          });
        }
        if (payload.sections.includes('finance')) {
          void queryClient.invalidateQueries({
            queryKey: queryKeys.financeDashboard(tenantId, projectId),
          });
        }
        if (payload.sections.includes('resources')) {
          void queryClient.invalidateQueries({
            queryKey: queryKeys.resourcesDashboard(tenantId, projectId),
          });
        }
        if (payload.sections.includes('quality')) {
          void queryClient.invalidateQueries({
            queryKey: queryKeys.qualityDashboard(tenantId, projectId),
          });
        }
        if (payload.sections.includes('documents')) {
          void queryClient.invalidateQueries({
            queryKey: queryKeys.documentDashboard(tenantId, projectId),
          });
          void queryClient.invalidateQueries({
            queryKey: queryKeys.architectureDashboard(tenantId, projectId),
          });
        }
      }
    };

    source.addEventListener('dashboard', handleDashboard);

    return () => {
      source.removeEventListener('dashboard', handleDashboard);
      source.close();
    };
  }, [enabled, projectId, queryClient, tenantId]);
}
