import type { MessageEvent } from '@nestjs/common';
import {
  listDashboardChanges,
  resolveDashboardSections,
  type DashboardChangeCursor,
  type DashboardStreamScope,
} from '@p01/db';
import { Observable } from 'rxjs';
import type { DatabaseService } from '../core/database.service.js';

const STREAM_POLL_INTERVAL_MS = 5_000;
const STREAM_HEARTBEAT_INTERVAL_MS = 15_000;
const INITIAL_LOOKBACK_MS = 1_000;
const EMPTY_CURSOR_ID = '00000000-0000-0000-0000-000000000000';

export interface DashboardStreamOptions {
  readonly tenantId: string;
  readonly userId: string;
  readonly scope: DashboardStreamScope;
  readonly projectId?: string;
}

/**
 * Builds the SSE feed shared by the tenant-level (G01) and project-level
 * (G04/G07/G08) dashboards. It watches the audit trail instead of re-running
 * every aggregate on a timer: a poll that finds new audited changes emits one
 * `dashboard` frame listing the sections to refresh, and the browser refetches
 * only those queries through TanStack Query.
 */
export function dashboardStream(
  db: DatabaseService,
  options: DashboardStreamOptions,
): Observable<MessageEvent> {
  return new Observable<MessageEvent>((subscriber) => {
    let cursor: DashboardChangeCursor = {
      createdAt: new Date(Date.now() - INITIAL_LOOKBACK_MS),
      id: EMPTY_CURSOR_ID,
    };
    let active = true;
    let polling = false;

    const poll = async (): Promise<void> => {
      if (!active || polling) {
        return;
      }
      polling = true;
      try {
        const changes = await listDashboardChanges(db, options.tenantId, options.userId, {
          scope: options.scope,
          projectId: options.projectId,
          cursor,
        });
        if (!active || changes.length === 0) {
          return;
        }
        const last = changes[changes.length - 1];
        if (!last) {
          return;
        }
        cursor = { createdAt: last.createdAt, id: last.id };
        const sections = resolveDashboardSections(
          options.scope,
          changes.map((change) => change.resourceType),
        );
        if (sections.length === 0) {
          return;
        }
        subscriber.next({
          type: 'dashboard',
          data: {
            scope: options.scope,
            sections,
            revision: last.id,
            at: new Date().toISOString(),
          },
        });
      } catch (error) {
        if (active) {
          subscriber.error(error);
        }
      } finally {
        polling = false;
      }
    };

    void poll();
    const pollTimer = setInterval(() => {
      void poll();
    }, STREAM_POLL_INTERVAL_MS);
    const heartbeatTimer = setInterval(() => {
      if (active) {
        subscriber.next({
          type: 'heartbeat',
          data: { at: new Date().toISOString() },
        });
      }
    }, STREAM_HEARTBEAT_INTERVAL_MS);

    return () => {
      active = false;
      clearInterval(pollTimer);
      clearInterval(heartbeatTimer);
    };
  });
}
