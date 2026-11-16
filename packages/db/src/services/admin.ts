import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Database } from '../database';
import {
  apiKeys,
  auditLog,
  documents,
  files,
  memberships,
  projects,
} from '../schema';

export interface TenantAdminSummary {
  readonly members: number;
  readonly activeMembers: number;
  readonly projects: number;
  readonly documents: number;
  readonly files: number;
  readonly storageBytes: number;
  readonly auditEntries: number;
  readonly apiKeys: number;
  readonly activeApiKeys: number;
}

/**
 * Tenant-scoped operational counters for the administration screen. All reads
 * run inside the tenant transaction so RLS applies exactly as for any other
 * business query.
 */
export async function getTenantAdminSummary(
  db: Database,
  tenantId: string,
  userId: string,
): Promise<TenantAdminSummary> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const [membershipCounts] = await tx
      .select({
        members: sql<number>`count(*)::int`,
        activeMembers: sql<number>`(count(*) filter (where ${memberships.status} = 'active'))::int`,
      })
      .from(memberships)
      .where(and(eq(memberships.tenantId, tenantId), isNull(memberships.deletedAt)));

    const [projectCounts] = await tx
      .select({
        projects: sql<number>`count(*)::int`,
      })
      .from(projects)
      .where(and(eq(projects.tenantId, tenantId), isNull(projects.deletedAt)));

    const [documentCounts] = await tx
      .select({
        documents: sql<number>`count(*)::int`,
      })
      .from(documents)
      .where(and(eq(documents.tenantId, tenantId), isNull(documents.deletedAt)));

    const [fileCounts] = await tx
      .select({
        files: sql<number>`count(*)::int`,
        storageBytes: sql<number>`coalesce(sum(${files.sizeBytes}), 0)::bigint`,
      })
      .from(files)
      .where(and(eq(files.tenantId, tenantId), isNull(files.deletedAt)));

    const [auditCounts] = await tx
      .select({
        auditEntries: sql<number>`count(*)::int`,
      })
      .from(auditLog)
      .where(eq(auditLog.tenantId, tenantId));

    const [apiKeyCounts] = await tx
      .select({
        apiKeys: sql<number>`count(*)::int`,
        activeApiKeys: sql<number>`(count(*) filter (where ${apiKeys.revokedAt} is null))::int`,
      })
      .from(apiKeys)
      .where(and(eq(apiKeys.tenantId, tenantId), isNull(apiKeys.deletedAt)));

    return {
      members: membershipCounts?.members ?? 0,
      activeMembers: membershipCounts?.activeMembers ?? 0,
      projects: projectCounts?.projects ?? 0,
      documents: documentCounts?.documents ?? 0,
      files: fileCounts?.files ?? 0,
      storageBytes: Number(fileCounts?.storageBytes ?? 0),
      auditEntries: auditCounts?.auditEntries ?? 0,
      apiKeys: apiKeyCounts?.apiKeys ?? 0,
      activeApiKeys: apiKeyCounts?.activeApiKeys ?? 0,
    };
  });
}
