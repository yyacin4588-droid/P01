import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Database } from '../database';
import { buildings, documents, lots, qualityChecks, snags } from '../schema';
import { loadProjectRow } from './projects';

export interface GroupCount {
  readonly id: string;
  readonly name: string;
  readonly count: number;
}

export interface QualityDashboard {
  readonly checksTotal: number;
  readonly checksCompleted: number;
  readonly checksPending: number;
  readonly checksFailed: number;
  readonly checksPassed: number;
  readonly nonConformitiesOpen: number;
  readonly nonConformitiesClosed: number;
  readonly snagsTotal: number;
  readonly snagsOpen: number;
  readonly snagsRaised: number;
  readonly snagsVerified: number;
  readonly snagsClosed: number;
  readonly snagsOverdue: number;
  readonly snagClosureRate: number;
  readonly snagsByLot: readonly GroupCount[];
  readonly snagsByBuilding: readonly GroupCount[];
  readonly qualityIndex: number;
  readonly generatedAt: string;
}

export interface DocumentDashboard {
  readonly documentsTotal: number;
  readonly plansTotal: number;
  readonly plansApproved: number;
  readonly plansObsolete: number;
  readonly documentsInReview: number;
  readonly documentsMissingVersion: number;
  readonly reportsProduced: number;
  readonly minutesRecorded: number;
  readonly correspondenceIncoming: number;
  readonly correspondenceOutgoing: number;
  readonly byType: readonly GroupCount[];
  readonly byStatus: readonly GroupCount[];
  readonly generatedAt: string;
}

function rate(numerator: number, denominator: number): number {
  if (denominator <= 0) {
    return 0;
  }
  return Math.round((numerator / denominator) * 10_000) / 100;
}

async function groupedCounts(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  kind: 'lot' | 'building',
): Promise<readonly GroupCount[]> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    if (kind === 'lot') {
      const rows = await tx
        .select({
          id: lots.id,
          name: lots.name,
          count: sql<number>`count(${snags.id})::int`,
        })
        .from(lots)
        .leftJoin(
          snags,
          and(
            eq(snags.tenantId, lots.tenantId),
            eq(snags.projectId, lots.projectId),
            eq(snags.lotId, lots.id),
            isNull(snags.deletedAt),
          ),
        )
        .where(
          and(eq(lots.tenantId, tenantId), eq(lots.projectId, projectId), isNull(lots.deletedAt)),
        )
        .groupBy(lots.id, lots.name)
        .orderBy(sql`count(${snags.id}) desc`, lots.name);
      return rows;
    }
    const rows = await tx
      .select({
        id: buildings.id,
        name: buildings.name,
        count: sql<number>`count(${snags.id})::int`,
      })
      .from(buildings)
      .leftJoin(
        snags,
        and(
          eq(snags.tenantId, buildings.tenantId),
          eq(snags.projectId, buildings.projectId),
          eq(snags.buildingId, buildings.id),
          isNull(snags.deletedAt),
        ),
      )
      .where(
        and(
          eq(buildings.tenantId, tenantId),
          eq(buildings.projectId, projectId),
          isNull(buildings.deletedAt),
        ),
      )
      .groupBy(buildings.id, buildings.name)
      .orderBy(sql`count(${snags.id}) desc`, buildings.name);
    return rows;
  });
}

export async function getQualityDashboard(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<QualityDashboard> {
  const [counts, snagsByLot, snagsByBuilding] = await Promise.all([
    db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);

      const [checkRow] = await tx
        .select({
          total: sql<number>`count(*)::int`,
          completed: sql<number>`count(*) filter (where ${qualityChecks.status} = 'completed')::int`,
          pending: sql<number>`count(*) filter (where ${qualityChecks.status} = 'planned')::int`,
          failed: sql<number>`count(*) filter (where ${qualityChecks.result} = 'fail')::int`,
          passed: sql<number>`count(*) filter (where ${qualityChecks.result} = 'pass')::int`,
          nonConformitiesOpen: sql<number>`count(*) filter (where ${qualityChecks.result} = 'fail' and ${qualityChecks.closedAt} is null)::int`,
          nonConformitiesClosed: sql<number>`count(*) filter (where ${qualityChecks.result} = 'fail' and ${qualityChecks.closedAt} is not null)::int`,
        })
        .from(qualityChecks)
        .where(
          and(
            eq(qualityChecks.tenantId, tenantId),
            eq(qualityChecks.projectId, projectId),
            isNull(qualityChecks.deletedAt),
          ),
        );

      const [snagRow] = await tx
        .select({
          total: sql<number>`count(*)::int`,
          open: sql<number>`count(*) filter (where ${snags.status} = 'open')::int`,
          raised: sql<number>`count(*) filter (where ${snags.status} = 'raised')::int`,
          verified: sql<number>`count(*) filter (where ${snags.status} = 'verified')::int`,
          closed: sql<number>`count(*) filter (where ${snags.status} = 'closed')::int`,
          overdue: sql<number>`count(*) filter (where ${snags.dueDate} < now() and ${snags.status} not in ('closed', 'verified'))::int`,
        })
        .from(snags)
        .where(
          and(
            eq(snags.tenantId, tenantId),
            eq(snags.projectId, projectId),
            isNull(snags.deletedAt),
          ),
        );

      return {
        checks: checkRow ?? {
          total: 0,
          completed: 0,
          pending: 0,
          failed: 0,
          passed: 0,
          nonConformitiesOpen: 0,
          nonConformitiesClosed: 0,
        },
        snags: snagRow ?? { total: 0, open: 0, raised: 0, verified: 0, closed: 0, overdue: 0 },
      };
    }),
    groupedCounts(db, tenantId, userId, projectId, 'lot'),
    groupedCounts(db, tenantId, userId, projectId, 'building'),
  ]);

  const snagClosureRate = rate(counts.snags.closed, counts.snags.total);
  const checkPassRate = rate(counts.checks.passed, counts.checks.completed);
  const qualityIndex = Math.round(snagClosureRate * 0.5 + checkPassRate * 0.5);

  return {
    checksTotal: counts.checks.total,
    checksCompleted: counts.checks.completed,
    checksPending: counts.checks.pending,
    checksFailed: counts.checks.failed,
    checksPassed: counts.checks.passed,
    nonConformitiesOpen: counts.checks.nonConformitiesOpen,
    nonConformitiesClosed: counts.checks.nonConformitiesClosed,
    snagsTotal: counts.snags.total,
    snagsOpen: counts.snags.open,
    snagsRaised: counts.snags.raised,
    snagsVerified: counts.snags.verified,
    snagsClosed: counts.snags.closed,
    snagsOverdue: counts.snags.overdue,
    snagClosureRate,
    snagsByLot,
    snagsByBuilding,
    qualityIndex,
    generatedAt: new Date().toISOString(),
  };
}

export async function getDocumentDashboard(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<DocumentDashboard> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);

    const [totals] = await tx
      .select({
        total: sql<number>`count(*)::int`,
        plansTotal: sql<number>`count(*) filter (where ${documents.type} = 'plan')::int`,
        plansApproved: sql<number>`count(*) filter (where ${documents.type} = 'plan' and ${documents.status} = 'approved')::int`,
        plansObsolete: sql<number>`count(*) filter (where ${documents.type} = 'plan' and ${documents.status} = 'superseded')::int`,
        inReview: sql<number>`count(*) filter (where ${documents.status} = 'in_review')::int`,
        missingVersion: sql<number>`count(*) filter (where ${documents.currentVersionId} is null)::int`,
        reportsProduced: sql<number>`count(*) filter (where ${documents.type} = 'report')::int`,
        minutesRecorded: sql<number>`count(*) filter (where ${documents.type} = 'minutes')::int`,
        incoming: sql<number>`count(*) filter (where ${documents.type} = 'correspondence' and ${documents.direction} = 'incoming')::int`,
        outgoing: sql<number>`count(*) filter (where ${documents.type} = 'correspondence' and ${documents.direction} = 'outgoing')::int`,
      })
      .from(documents)
      .where(
        and(
          eq(documents.tenantId, tenantId),
          eq(documents.projectId, projectId),
          isNull(documents.deletedAt),
        ),
      );

    const byType = await tx
      .select({
        id: sql<string>`${documents.type}::text`,
        name: sql<string>`${documents.type}::text`,
        count: sql<number>`count(*)::int`,
      })
      .from(documents)
      .where(
        and(
          eq(documents.tenantId, tenantId),
          eq(documents.projectId, projectId),
          isNull(documents.deletedAt),
        ),
      )
      .groupBy(documents.type)
      .orderBy(sql`count(*) desc`);

    const byStatus = await tx
      .select({
        id: sql<string>`${documents.status}::text`,
        name: sql<string>`${documents.status}::text`,
        count: sql<number>`count(*)::int`,
      })
      .from(documents)
      .where(
        and(
          eq(documents.tenantId, tenantId),
          eq(documents.projectId, projectId),
          isNull(documents.deletedAt),
        ),
      )
      .groupBy(documents.status)
      .orderBy(sql`count(*) desc`);

    return {
      documentsTotal: totals?.total ?? 0,
      plansTotal: totals?.plansTotal ?? 0,
      plansApproved: totals?.plansApproved ?? 0,
      plansObsolete: totals?.plansObsolete ?? 0,
      documentsInReview: totals?.inReview ?? 0,
      documentsMissingVersion: totals?.missingVersion ?? 0,
      reportsProduced: totals?.reportsProduced ?? 0,
      minutesRecorded: totals?.minutesRecorded ?? 0,
      correspondenceIncoming: totals?.incoming ?? 0,
      correspondenceOutgoing: totals?.outgoing ?? 0,
      byType,
      byStatus,
      generatedAt: new Date().toISOString(),
    };
  });
}
