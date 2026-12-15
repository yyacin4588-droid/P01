import { and, asc, eq, gt, isNull, or, sql } from 'drizzle-orm';
import type { Database } from '../database';
import { auditLog, projects } from '../schema';
import { loadProjectRow } from './projects';

export type DashboardSection =
  'general' | 'field' | 'finance' | 'resources' | 'quality' | 'documents';

export type DashboardStreamScope = 'tenant' | 'project';

export interface DashboardChange {
  readonly id: string;
  readonly projectId: string | null;
  readonly resourceType: string;
  readonly createdAt: Date;
}

export interface DashboardChangeCursor {
  readonly createdAt: Date;
  readonly id: string;
}

export interface ListDashboardChangesOptions {
  readonly scope: DashboardStreamScope;
  readonly projectId?: string | null;
  readonly cursor: DashboardChangeCursor;
  readonly limit?: number;
}

const PROJECT_SECTIONS: readonly Exclude<DashboardSection, 'general'>[] = [
  'field',
  'finance',
  'resources',
  'quality',
  'documents',
];

const SECTION_RESOURCE_TYPES: Readonly<
  Record<Exclude<DashboardSection, 'general'>, ReadonlySet<string>>
> = {
  field: new Set([
    'schedule_activity',
    'schedule_dependency',
    'snag',
    'site_visit',
    'observation',
    'quality_check',
    'daily_report',
    'photo',
    'video',
  ]),
  finance: new Set([
    'quantity',
    'certification',
    'statement',
    'invoice',
    'payment',
    'contract',
    'penalty',
    'retention',
  ]),
  resources: new Set(['material', 'stock_item', 'stock_movement', 'equipment', 'workforce']),
  quality: new Set(['quality_check', 'snag', 'stakeholder', 'lot', 'building']),
  documents: new Set(['document', 'room']),
};

const GENERAL_RESOURCE_TYPES: ReadonlySet<string> = new Set([
  'project',
  'schedule_activity',
  'snag',
  'contract',
  'certification',
  'statement',
  'payment',
]);

/**
 * Maps the audited resource types touched by a dashboard poll to the KPI
 * sections that must be refreshed. A project change affects every project
 * section because it can alter the currency and lifecycle used by all of them.
 */
export function resolveDashboardSections(
  scope: DashboardStreamScope,
  resourceTypes: readonly string[],
): readonly DashboardSection[] {
  if (scope === 'tenant') {
    return resourceTypes.some((type) => GENERAL_RESOURCE_TYPES.has(type)) ? ['general'] : [];
  }

  const sections = new Set<DashboardSection>();
  for (const resourceType of resourceTypes) {
    if (resourceType === 'project') {
      for (const section of PROJECT_SECTIONS) {
        sections.add(section);
      }
      continue;
    }
    for (const section of PROJECT_SECTIONS) {
      if (SECTION_RESOURCE_TYPES[section].has(resourceType)) {
        sections.add(section);
      }
    }
  }
  return PROJECT_SECTIONS.filter((section) => sections.has(section));
}

// Clients carry cursors as JavaScript Dates (millisecond precision) while
// timestamptz stores microseconds, so comparisons must truncate to
// milliseconds or the boundary row is returned again on the next page.
function cursorCondition(cursor: DashboardChangeCursor) {
  const createdAtMs = sql`date_trunc('milliseconds', ${auditLog.createdAt})`;
  return or(
    gt(createdAtMs, cursor.createdAt),
    and(eq(createdAtMs, cursor.createdAt), gt(auditLog.id, cursor.id)),
  );
}

/**
 * Fails before an SSE response starts when the caller cannot access the
 * project, so an out-of-scope stream receives a normal 404 instead of an open
 * connection that errors on its first poll.
 */
export async function assertDashboardProjectAccess(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<void> {
  await db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
  });
}

/**
 * Returns the audit entries that can change a dashboard after the supplied
 * cursor. The audit trail is the single change feed shared by every domain,
 * so dashboards do not need per-table polling. Project-scoped reads first load
 * the project through RLS, which keeps change signals inside the caller's
 * project scope even though `audit_log` itself is only tenant-scoped.
 */
export async function listDashboardChanges(
  db: Database,
  tenantId: string,
  userId: string,
  options: ListDashboardChangesOptions,
): Promise<readonly DashboardChange[]> {
  const limit = Math.min(Math.max(options.limit ?? 200, 1), 500);

  return db.withTenant(tenantId, userId, async (tx) => {
    const conditions = [eq(auditLog.tenantId, tenantId), cursorCondition(options.cursor)];

    if (options.scope === 'project') {
      if (!options.projectId) {
        throw new Error('A projectId is required for a project dashboard stream');
      }
      await loadProjectRow(tx, tenantId, options.projectId);
      conditions.push(eq(auditLog.projectId, options.projectId));
    } else {
      const accessibleProject = tx
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.id, auditLog.projectId), eq(projects.tenantId, auditLog.tenantId)));
      const visibility = or(isNull(auditLog.projectId), sql`exists (${accessibleProject})`);
      if (visibility) {
        conditions.push(visibility);
      }
    }

    const rows = await tx
      .select({
        id: auditLog.id,
        projectId: auditLog.projectId,
        resourceType: auditLog.resourceType,
        createdAt: auditLog.createdAt,
      })
      .from(auditLog)
      .where(and(...conditions))
      .orderBy(asc(sql`date_trunc('milliseconds', ${auditLog.createdAt})`), asc(auditLog.id))
      .limit(limit);

    return rows;
  });
}
