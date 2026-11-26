import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { AppTransaction, Database } from '../database';
import {
  bimClashes,
  bimElementLinks,
  bimElements,
  bimModels,
  bimPointClouds,
  bimProgressRenders,
  buildings,
  contracts,
  documents,
  documentVersions,
  documentVisas,
  equipment,
  floors,
  lots,
  payments,
  progressStatements,
  projects,
  qualityChecks,
  rooms,
  scheduleActivities,
  snags,
  stakeholders,
  stockItems,
  stockMovements,
  workCertifications,
  workforceAssignments,
} from '../schema';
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
  readonly snagsByCompany: readonly GroupCount[];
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

export interface ArchitectureDashboard {
  readonly projectsInDesign: number;
  readonly plansTotal: number;
  readonly plansInProduction: number;
  readonly plansSubmittedForReview: number;
  readonly plansApproved: number;
  readonly plansRejected: number;
  readonly plansAwaitingRevision: number;
  readonly revisionsCount: number;
  readonly designedArea: number;
  readonly designProgress: number;
  readonly coordinationAlerts: number;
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
  kind: 'lot' | 'building' | 'stakeholder',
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
    if (kind === 'stakeholder') {
      const rows = await tx
        .select({
          id: stakeholders.id,
          name: stakeholders.name,
          count: sql<number>`count(${snags.id})::int`,
        })
        .from(stakeholders)
        .innerJoin(
          snags,
          and(
            eq(snags.tenantId, stakeholders.tenantId),
            eq(snags.projectId, projectId),
            eq(snags.stakeholderId, stakeholders.id),
            isNull(snags.deletedAt),
          ),
        )
        .where(and(eq(stakeholders.tenantId, tenantId), isNull(stakeholders.deletedAt)))
        .groupBy(stakeholders.id, stakeholders.name)
        .orderBy(sql`count(${snags.id}) desc`, stakeholders.name);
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
  const [counts, snagsByLot, snagsByBuilding, snagsByCompany] = await Promise.all([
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
    groupedCounts(db, tenantId, userId, projectId, 'stakeholder'),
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
    snagsByCompany,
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

export async function getArchitectureDashboard(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<ArchitectureDashboard> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);

    const [projectRow] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(projects)
      .where(
        and(
          eq(projects.tenantId, tenantId),
          eq(projects.status, 'design'),
          isNull(projects.deletedAt),
        ),
      );

    const [planRow] = await tx
      .select({
        total: sql<number>`count(*)::int`,
        inProduction: sql<number>`count(*) filter (where ${documents.status} = 'draft')::int`,
        submitted: sql<number>`count(*) filter (where ${documents.status} = 'in_review')::int`,
        approved: sql<number>`count(*) filter (where ${documents.status} = 'approved')::int`,
        awaitingRevision: sql<number>`count(*) filter (where exists (
          select 1 from ${documentVisas}
          where ${documentVisas.tenantId} = documents.tenant_id
            and ${documentVisas.projectId} = documents.project_id
            and ${documentVisas.documentId} = documents.id
            and ${documentVisas.documentVersionId} = documents.current_version_id
            and ${documentVisas.decision} = 'rejected'
            and ${documentVisas.deletedAt} is null
        ))::int`,
        stale: sql<number>`count(*) filter (where ${documents.status} = 'in_review' and ${documents.updatedAt} < now() - interval '14 days')::int`,
      })
      .from(documents)
      .where(
        and(
          eq(documents.tenantId, tenantId),
          eq(documents.projectId, projectId),
          eq(documents.type, 'plan'),
          isNull(documents.deletedAt),
        ),
      );

    const [rejectedRow] = await tx
      .select({ count: sql<number>`count(distinct ${documentVisas.documentId})::int` })
      .from(documentVisas)
      .innerJoin(
        documents,
        and(
          eq(documents.tenantId, documentVisas.tenantId),
          eq(documents.projectId, documentVisas.projectId),
          eq(documents.id, documentVisas.documentId),
        ),
      )
      .where(
        and(
          eq(documentVisas.tenantId, tenantId),
          eq(documentVisas.projectId, projectId),
          eq(documentVisas.decision, 'rejected'),
          isNull(documentVisas.deletedAt),
          eq(documents.type, 'plan'),
          isNull(documents.deletedAt),
        ),
      );

    const [revisionRow] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(documentVersions)
      .innerJoin(
        documents,
        and(
          eq(documents.tenantId, documentVersions.tenantId),
          eq(documents.projectId, documentVersions.projectId),
          eq(documents.id, documentVersions.documentId),
        ),
      )
      .where(
        and(
          eq(documentVersions.tenantId, tenantId),
          eq(documentVersions.projectId, projectId),
          isNull(documentVersions.deletedAt),
          eq(documents.type, 'plan'),
          isNull(documents.deletedAt),
        ),
      );

    const [areaRow] = await tx
      .select({ area: sql<string>`coalesce(sum(${rooms.area}), 0)::text` })
      .from(rooms)
      .innerJoin(
        floors,
        and(
          eq(floors.tenantId, rooms.tenantId),
          eq(floors.projectId, rooms.projectId),
          eq(floors.id, rooms.floorId),
        ),
      )
      .where(
        and(
          eq(rooms.tenantId, tenantId),
          eq(rooms.projectId, projectId),
          isNull(rooms.deletedAt),
          isNull(floors.deletedAt),
          sql`exists (
            select 1 from ${documents}
            where ${documents.tenantId} = rooms.tenant_id
              and ${documents.projectId} = rooms.project_id
              and ${documents.buildingId} = floors.building_id
              and ${documents.type} = 'plan'
              and ${documents.status} = 'approved'
              and ${documents.deletedAt} is null
          )`,
        ),
      );

    const plansTotal = planRow?.total ?? 0;
    const plansApproved = planRow?.approved ?? 0;
    const awaitingRevision = planRow?.awaitingRevision ?? 0;
    const staleReviews = planRow?.stale ?? 0;

    return {
      projectsInDesign: projectRow?.count ?? 0,
      plansTotal,
      plansInProduction: planRow?.inProduction ?? 0,
      plansSubmittedForReview: planRow?.submitted ?? 0,
      plansApproved,
      plansRejected: rejectedRow?.count ?? 0,
      plansAwaitingRevision: awaitingRevision,
      revisionsCount: revisionRow?.count ?? 0,
      designedArea: Number(areaRow?.area ?? '0'),
      designProgress: rate(plansApproved, plansTotal),
      coordinationAlerts: awaitingRevision + staleReviews,
      generatedAt: new Date().toISOString(),
    };
  });
}

const MONEY_SCALE = 10_000n;

function moneyToUnits(value: string | null | undefined): bigint {
  if (!value) {
    return 0n;
  }
  const trimmed = value.trim();
  const negative = trimmed.startsWith('-');
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  const [whole = '0', fraction = ''] = unsigned.split('.');
  const units =
    BigInt(whole || '0') * MONEY_SCALE + BigInt(fraction.padEnd(4, '0').slice(0, 4) || '0');
  return negative ? -units : units;
}

function moneyFromUnits(units: bigint): string {
  const negative = units < 0n;
  const absolute = negative ? -units : units;
  const whole = absolute / MONEY_SCALE;
  const fraction = (absolute % MONEY_SCALE).toString().padStart(4, '0');
  return `${negative ? '-' : ''}${whole}.${fraction}`;
}

const ACTIVITY_DURATION = sql`greatest(1, extract(epoch from (${scheduleActivities.endDate} - ${scheduleActivities.startDate})) / 86400 + 1)`;

const WEIGHTED_PROGRESS = sql<number>`coalesce(sum(${scheduleActivities.progress} * ${ACTIVITY_DURATION}) / nullif(sum(${ACTIVITY_DURATION}), 0), 0)::float`;

export interface ProgressGroupCount {
  readonly id: string;
  readonly name: string;
  readonly progress: number;
  readonly activities: number;
}

export interface FieldDashboard {
  readonly physicalProgress: number;
  readonly activitiesTotal: number;
  readonly activitiesInProgress: number;
  readonly activitiesStopped: number;
  readonly activitiesNotStarted: number;
  readonly activitiesCompleted: number;
  readonly progressByBuilding: readonly ProgressGroupCount[];
  readonly progressByFloor: readonly ProgressGroupCount[];
  readonly progressByRoom: readonly ProgressGroupCount[];
  readonly progressByLot: readonly ProgressGroupCount[];
  readonly zonesRequiringInspection: number;
  readonly generatedAt: string;
}

export interface FinanceDashboard {
  readonly budget: string;
  readonly committedAmount: string;
  readonly executedAmount: string;
  readonly paidAmount: string;
  readonly variance: string;
  readonly forecastExpenses: string;
  readonly financialPosition: string;
  readonly statementsSubmitted: number;
  readonly certificationsVerified: number;
  readonly certificationsPending: number;
  readonly certificationsRejected: number;
  readonly currency: string;
  readonly generatedAt: string;
}

export interface ResourcesDashboard {
  readonly workforcePresent: number;
  readonly workforceExpected: number;
  readonly companiesMobilized: number;
  readonly equipmentTotal: number;
  readonly equipmentAvailable: number;
  readonly equipmentReadiness: number;
  readonly deliveriesIncoming: number;
  readonly deliveriesExpected: number;
  readonly materialsMissing: number;
  readonly teamProductivity: number;
  readonly futureResourceNeeds: number;
  readonly generatedAt: string;
}

export interface CurrencyFinancialPosition {
  readonly currency: string;
  readonly budget: string;
  readonly executed: string;
  readonly position: string;
}

export interface GeneralDashboard {
  readonly projectsTotal: number;
  readonly activeProjects: number;
  readonly suspendedProjects: number;
  readonly completedProjects: number;
  readonly averageProgress: number;
  readonly lateProjects: number;
  readonly stakeholdersCount: number;
  readonly openSnags: number;
  readonly snagClosureRate: number;
  readonly financialByCurrency: readonly CurrencyFinancialPosition[];
  readonly performanceIndex: number;
  readonly generatedAt: string;
}

async function progressGroups(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  kind: 'building' | 'floor' | 'room' | 'lot',
): Promise<readonly ProgressGroupCount[]> {
  const table =
    kind === 'building' ? buildings : kind === 'floor' ? floors : kind === 'room' ? rooms : lots;
  const foreignId =
    kind === 'building'
      ? scheduleActivities.buildingId
      : kind === 'floor'
        ? scheduleActivities.floorId
        : kind === 'room'
          ? scheduleActivities.roomId
          : scheduleActivities.lotId;
  const rows = await tx
    .select({
      id: table.id,
      name: table.name,
      progress: WEIGHTED_PROGRESS,
      activities: sql<number>`count(${scheduleActivities.id})::int`,
    })
    .from(table)
    .leftJoin(
      scheduleActivities,
      and(
        eq(scheduleActivities.tenantId, table.tenantId),
        eq(scheduleActivities.projectId, table.projectId),
        eq(foreignId, table.id),
        isNull(scheduleActivities.deletedAt),
        sql`${scheduleActivities.status} <> 'cancelled'`,
      ),
    )
    .where(
      and(eq(table.tenantId, tenantId), eq(table.projectId, projectId), isNull(table.deletedAt)),
    )
    .groupBy(table.id, table.name, table.sortOrder)
    .orderBy(table.sortOrder, table.name);
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    progress: Math.round(row.progress * 100) / 100,
    activities: row.activities,
  }));
}

export async function getFieldDashboard(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<FieldDashboard> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const [totals] = await tx
      .select({
        total: sql<number>`count(*)::int`,
        inProgress: sql<number>`count(*) filter (where ${scheduleActivities.status} = 'in_progress')::int`,
        stopped: sql<number>`count(*) filter (where ${scheduleActivities.status} = 'delayed')::int`,
        notStarted: sql<number>`count(*) filter (where ${scheduleActivities.status} = 'not_started')::int`,
        completed: sql<number>`count(*) filter (where ${scheduleActivities.status} = 'completed')::int`,
        progress: WEIGHTED_PROGRESS,
      })
      .from(scheduleActivities)
      .where(
        and(
          eq(scheduleActivities.tenantId, tenantId),
          eq(scheduleActivities.projectId, projectId),
          isNull(scheduleActivities.deletedAt),
          sql`${scheduleActivities.status} <> 'cancelled'`,
        ),
      );
    const [inspection] = await tx
      .select({ count: sql<number>`count(distinct ${snags.zoneId})::int` })
      .from(snags)
      .where(
        and(
          eq(snags.tenantId, tenantId),
          eq(snags.projectId, projectId),
          isNull(snags.deletedAt),
          sql`${snags.zoneId} is not null`,
          sql`${snags.status} <> 'closed'`,
        ),
      );
    const [byBuilding, byFloor, byRoom, byLot] = await Promise.all([
      progressGroups(tx, tenantId, projectId, 'building'),
      progressGroups(tx, tenantId, projectId, 'floor'),
      progressGroups(tx, tenantId, projectId, 'room'),
      progressGroups(tx, tenantId, projectId, 'lot'),
    ]);
    return {
      physicalProgress: Math.round((totals?.progress ?? 0) * 100) / 100,
      activitiesTotal: totals?.total ?? 0,
      activitiesInProgress: totals?.inProgress ?? 0,
      activitiesStopped: totals?.stopped ?? 0,
      activitiesNotStarted: totals?.notStarted ?? 0,
      activitiesCompleted: totals?.completed ?? 0,
      progressByBuilding: byBuilding,
      progressByFloor: byFloor,
      progressByRoom: byRoom,
      progressByLot: byLot,
      zonesRequiringInspection: inspection?.count ?? 0,
      generatedAt: new Date().toISOString(),
    };
  });
}

export async function getFinanceDashboard(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<FinanceDashboard> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const project = await loadProjectRow(tx, tenantId, projectId);
    const currency = project.currency;
    const [contractRow] = await tx
      .select({ total: sql<string>`coalesce(sum(${contracts.amount}), 0)::text` })
      .from(contracts)
      .where(
        and(
          eq(contracts.tenantId, tenantId),
          eq(contracts.projectId, projectId),
          eq(contracts.currency, currency),
          isNull(contracts.deletedAt),
          sql`${contracts.status} not in ('draft', 'terminated')`,
        ),
      );
    const [certificationRow] = await tx
      .select({
        executed: sql<string>`coalesce(sum(${workCertifications.totalAmount}) filter (where ${workCertifications.status} = 'certified'), 0)::text`,
        verified: sql<number>`count(*) filter (where ${workCertifications.status} in ('verified', 'certified'))::int`,
        pending: sql<number>`count(*) filter (where ${workCertifications.status} in ('draft', 'submitted'))::int`,
        rejected: sql<number>`count(*) filter (where ${workCertifications.status} = 'rejected')::int`,
      })
      .from(workCertifications)
      .where(
        and(
          eq(workCertifications.tenantId, tenantId),
          eq(workCertifications.projectId, projectId),
          eq(workCertifications.currency, currency),
          isNull(workCertifications.deletedAt),
        ),
      );
    const [paymentRow] = await tx
      .select({ paid: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
      .from(payments)
      .where(
        and(
          eq(payments.tenantId, tenantId),
          eq(payments.projectId, projectId),
          eq(payments.currency, currency),
          eq(payments.status, 'completed'),
          isNull(payments.deletedAt),
        ),
      );
    const [statementRow] = await tx
      .select({ submitted: sql<number>`count(*)::int` })
      .from(progressStatements)
      .where(
        and(
          eq(progressStatements.tenantId, tenantId),
          eq(progressStatements.projectId, projectId),
          eq(progressStatements.currency, currency),
          isNull(progressStatements.deletedAt),
          sql`${progressStatements.status} in ('submitted', 'approved', 'paid')`,
        ),
      );
    const budget = moneyToUnits(project.budget ?? '0');
    const committed = moneyToUnits(contractRow?.total ?? '0');
    const executed = moneyToUnits(certificationRow?.executed ?? '0');
    const paid = moneyToUnits(paymentRow?.paid ?? '0');
    const forecast = committed > executed ? committed : executed;
    return {
      budget: moneyFromUnits(budget),
      committedAmount: moneyFromUnits(committed),
      executedAmount: moneyFromUnits(executed),
      paidAmount: moneyFromUnits(paid),
      variance: moneyFromUnits(budget - committed),
      forecastExpenses: moneyFromUnits(forecast),
      financialPosition: moneyFromUnits(budget - executed),
      statementsSubmitted: statementRow?.submitted ?? 0,
      certificationsVerified: certificationRow?.verified ?? 0,
      certificationsPending: certificationRow?.pending ?? 0,
      certificationsRejected: certificationRow?.rejected ?? 0,
      currency,
      generatedAt: new Date().toISOString(),
    };
  });
}

export async function getResourcesDashboard(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<ResourcesDashboard> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const [workforce] = await tx
      .select({
        present: sql<number>`coalesce(sum(${workforceAssignments.headcount}) filter (where ${workforceAssignments.status} = 'active' and ${workforceAssignments.startDate} <= current_date and (${workforceAssignments.endDate} is null or ${workforceAssignments.endDate} >= current_date)), 0)::int`,
        expected: sql<number>`coalesce(sum(${workforceAssignments.headcount}) filter (where ${workforceAssignments.status} = 'planned' and ${workforceAssignments.startDate} <= current_date + 7), 0)::int`,
        future: sql<number>`coalesce(sum(${workforceAssignments.headcount}) filter (where ${workforceAssignments.status} = 'planned' and ${workforceAssignments.startDate} > current_date + 7), 0)::int`,
        companies: sql<number>`count(distinct ${workforceAssignments.stakeholderId}) filter (where ${workforceAssignments.stakeholderId} is not null)::int`,
      })
      .from(workforceAssignments)
      .where(
        and(
          eq(workforceAssignments.tenantId, tenantId),
          eq(workforceAssignments.projectId, projectId),
          isNull(workforceAssignments.deletedAt),
        ),
      );
    const [equipmentRow] = await tx
      .select({
        total: sql<number>`count(*)::int`,
        available: sql<number>`count(*) filter (where ${equipment.status} = 'available')::int`,
        ready: sql<number>`count(*) filter (where ${equipment.status} in ('available', 'in_use'))::int`,
      })
      .from(equipment)
      .where(
        and(
          eq(equipment.tenantId, tenantId),
          eq(equipment.projectId, projectId),
          isNull(equipment.deletedAt),
        ),
      );
    const [stockRow] = await tx
      .select({
        missing: sql<number>`count(*) filter (where ${stockItems.quantity} = 0)::int`,
        below: sql<number>`count(*) filter (where ${stockItems.quantity} < ${stockItems.minQuantity})::int`,
      })
      .from(stockItems)
      .where(
        and(
          eq(stockItems.tenantId, tenantId),
          eq(stockItems.projectId, projectId),
          isNull(stockItems.deletedAt),
        ),
      );
    const [movementRow] = await tx
      .select({
        incoming: sql<number>`count(*)::int`,
      })
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.tenantId, tenantId),
          eq(stockMovements.projectId, projectId),
          eq(stockMovements.type, 'in'),
          sql`${stockMovements.occurredAt} >= now() - interval '30 days'`,
        ),
      );
    const [activityRow] = await tx
      .select({
        total: sql<number>`count(*)::int`,
        completed: sql<number>`count(*) filter (where ${scheduleActivities.status} = 'completed')::int`,
        progress: WEIGHTED_PROGRESS,
      })
      .from(scheduleActivities)
      .where(
        and(
          eq(scheduleActivities.tenantId, tenantId),
          eq(scheduleActivities.projectId, projectId),
          isNull(scheduleActivities.deletedAt),
          sql`${scheduleActivities.status} <> 'cancelled'`,
        ),
      );
    const equipmentTotal = equipmentRow?.total ?? 0;
    return {
      workforcePresent: workforce?.present ?? 0,
      workforceExpected: workforce?.expected ?? 0,
      companiesMobilized: workforce?.companies ?? 0,
      equipmentTotal,
      equipmentAvailable: equipmentRow?.available ?? 0,
      equipmentReadiness: rate(equipmentRow?.ready ?? 0, equipmentTotal),
      deliveriesIncoming: movementRow?.incoming ?? 0,
      deliveriesExpected: stockRow?.below ?? 0,
      materialsMissing: stockRow?.missing ?? 0,
      teamProductivity: Math.round((activityRow?.progress ?? 0) * 100) / 100,
      futureResourceNeeds: workforce?.future ?? 0,
      generatedAt: new Date().toISOString(),
    };
  });
}

export async function getGeneralDashboard(
  db: Database,
  tenantId: string,
  userId: string,
): Promise<GeneralDashboard> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const [projectRow] = await tx
      .select({
        total: sql<number>`count(*)::int`,
        active: sql<number>`count(*) filter (where ${projects.status} = 'execution')::int`,
        suspended: sql<number>`count(*) filter (where ${projects.status} = 'suspended')::int`,
        completed: sql<number>`count(*) filter (where ${projects.status} in ('completed', 'closed'))::int`,
        late: sql<number>`count(*) filter (where ${projects.plannedEndDate} < now() and ${projects.status} not in ('completed', 'closed'))::int`,
      })
      .from(projects)
      .where(and(eq(projects.tenantId, tenantId), isNull(projects.deletedAt)));
    const [activityRow] = await tx
      .select({ progress: WEIGHTED_PROGRESS })
      .from(scheduleActivities)
      .innerJoin(
        projects,
        and(
          eq(projects.tenantId, scheduleActivities.tenantId),
          eq(projects.id, scheduleActivities.projectId),
          isNull(projects.deletedAt),
        ),
      )
      .where(
        and(
          eq(scheduleActivities.tenantId, tenantId),
          isNull(scheduleActivities.deletedAt),
          sql`${scheduleActivities.status} <> 'cancelled'`,
        ),
      );
    const [snagRow] = await tx
      .select({
        total: sql<number>`count(*)::int`,
        open: sql<number>`count(*) filter (where ${snags.status} <> 'closed')::int`,
        closed: sql<number>`count(*) filter (where ${snags.status} = 'closed')::int`,
      })
      .from(snags)
      .where(and(eq(snags.tenantId, tenantId), isNull(snags.deletedAt)));
    const [stakeholderRow] = await tx
      .select({ count: sql<number>`count(distinct ${contracts.stakeholderId})::int` })
      .from(contracts)
      .where(and(eq(contracts.tenantId, tenantId), isNull(contracts.deletedAt)));
    const budgetRows = await tx
      .select({
        currency: projects.currency,
        total: sql<string>`coalesce(sum(${projects.budget}), 0)::text`,
      })
      .from(projects)
      .where(and(eq(projects.tenantId, tenantId), isNull(projects.deletedAt)))
      .groupBy(projects.currency);
    const executedRows = await tx
      .select({
        currency: projects.currency,
        total: sql<string>`coalesce(sum(${workCertifications.totalAmount}), 0)::text`,
      })
      .from(workCertifications)
      .innerJoin(
        projects,
        and(
          eq(projects.tenantId, workCertifications.tenantId),
          eq(projects.id, workCertifications.projectId),
          isNull(projects.deletedAt),
        ),
      )
      .where(
        and(
          eq(workCertifications.tenantId, tenantId),
          eq(workCertifications.status, 'certified'),
          isNull(workCertifications.deletedAt),
        ),
      )
      .groupBy(projects.currency);
    const currencies = new Set<string>([
      ...budgetRows.map((row) => row.currency),
      ...executedRows.map((row) => row.currency),
    ]);
    const executedByCurrency = new Map(executedRows.map((row) => [row.currency, row.total]));
    const financialByCurrency = [...currencies].sort().map((currency) => {
      const budget = moneyToUnits(budgetRows.find((row) => row.currency === currency)?.total);
      const executed = moneyToUnits(executedByCurrency.get(currency));
      return {
        currency,
        budget: moneyFromUnits(budget),
        executed: moneyFromUnits(executed),
        position: moneyFromUnits(budget - executed),
      };
    });

    const projectsTotal = projectRow?.total ?? 0;
    const averageProgress = Math.round((activityRow?.progress ?? 0) * 100) / 100;
    const snagClosureRate = rate(snagRow?.closed ?? 0, snagRow?.total ?? 0);
    const deadlineHealth =
      projectsTotal === 0 ? 100 : rate(projectsTotal - (projectRow?.late ?? 0), projectsTotal);
    let financialHealth = 100;
    let budgetTotal = 0n;
    let executedTotal = 0n;
    for (const entry of financialByCurrency) {
      budgetTotal += moneyToUnits(entry.budget);
      executedTotal += moneyToUnits(entry.executed);
    }
    if (budgetTotal > 0n) {
      const overrun = executedTotal - budgetTotal;
      financialHealth =
        overrun <= 0n ? 100 : Math.max(0, 100 - Number((overrun * 100n) / budgetTotal));
    }
    const performanceIndex = Math.round(
      averageProgress * 0.4 + deadlineHealth * 0.2 + snagClosureRate * 0.2 + financialHealth * 0.2,
    );

    return {
      projectsTotal,
      activeProjects: projectRow?.active ?? 0,
      suspendedProjects: projectRow?.suspended ?? 0,
      completedProjects: projectRow?.completed ?? 0,
      averageProgress,
      lateProjects: projectRow?.late ?? 0,
      stakeholdersCount: stakeholderRow?.count ?? 0,
      openSnags: snagRow?.open ?? 0,
      snagClosureRate,
      financialByCurrency,
      performanceIndex,
      generatedAt: new Date().toISOString(),
    };
  });
}

export interface TechnicalProgressBucket {
  readonly key: 'civil' | 'electrical' | 'hvac' | 'plumbing' | 'vrd' | 'equipment' | 'other';
  readonly label: string;
  readonly progress: number;
  readonly activities: number;
  readonly lots: number;
}

export interface TechnicalDashboard {
  readonly civilProgress: number;
  readonly electricalProgress: number;
  readonly hvacProgress: number;
  readonly plumbingProgress: number;
  readonly vrdProgress: number;
  readonly equipmentProgress: number;
  readonly technicalClashes: number;
  readonly criticalClashes: number;
  readonly missingTechnicalDocuments: number;
  readonly visasPending: number;
  readonly coordinationAlerts: number;
  readonly delayedTechnicalActivities: number;
  readonly progressByBucket: readonly TechnicalProgressBucket[];
  readonly progressByLot: readonly ProgressGroupCount[];
  readonly generatedAt: string;
}

export interface BimDashboard {
  readonly modelsTotal: number;
  readonly modelsReady: number;
  readonly modelsProcessing: number;
  readonly modelsFailed: number;
  readonly elementsTotal: number;
  readonly elementsLinked: number;
  readonly linkRate: number;
  readonly fourDProgress: number;
  readonly elementsNotExecuted: number;
  readonly upcomingElements: number;
  readonly pointCloudsTotal: number;
  readonly pointCloudsReady: number;
  readonly progressRendersReady: number;
  readonly progressRendersProcessing: number;
  readonly progressRendersFailed: number;
  readonly clashesTotal: number;
  readonly clashesOpen: number;
  readonly clashesWithSnags: number;
  readonly clashResolutionRate: number;
  readonly digitalTwinIndex: number;
  readonly generatedAt: string;
}

type TechnicalBucketKey = TechnicalProgressBucket['key'];

function classifyTechnicalBucket(category: string | null, name: string): TechnicalBucketKey {
  const value = `${category ?? ''} ${name}`.toLowerCase();
  if (/(civil|g[ée]nie|structure|gros.?oeuvre|b[ée]ton|ferraill)/u.test(value)) {
    return 'civil';
  }
  if (/([ée]lectr|cfo|cfa|courant)/u.test(value)) {
    return 'electrical';
  }
  if (/(hvac|clim|chauff|ventil|d[ée]senfum)/u.test(value)) {
    return 'hvac';
  }
  if (/(plomb|sanit|assain|gaz|eau)/u.test(value)) {
    return 'plumbing';
  }
  if (/(vrd|voirie|r[ée]seau|terrass|infrastructure)/u.test(value)) {
    return 'vrd';
  }
  if (/([ée]quip|ascenseur|menuiser|t[ée]l[ée]com|s[ûu]ret[ée])/u.test(value)) {
    return 'equipment';
  }
  return 'other';
}

export async function getTechnicalDashboard(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<TechnicalDashboard> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);

    const lotRows = await tx
      .select({
        id: lots.id,
        name: lots.name,
        category: lots.category,
        progress: WEIGHTED_PROGRESS,
        activities: sql<number>`count(${scheduleActivities.id})::int`,
      })
      .from(lots)
      .leftJoin(
        scheduleActivities,
        and(
          eq(scheduleActivities.tenantId, lots.tenantId),
          eq(scheduleActivities.projectId, lots.projectId),
          eq(scheduleActivities.lotId, lots.id),
          isNull(scheduleActivities.deletedAt),
          sql`${scheduleActivities.status} <> 'cancelled'`,
        ),
      )
      .where(
        and(eq(lots.tenantId, tenantId), eq(lots.projectId, projectId), isNull(lots.deletedAt)),
      )
      .groupBy(lots.id, lots.name, lots.category, lots.sortOrder)
      .orderBy(lots.sortOrder, lots.name);

    const buckets = new Map<
      TechnicalBucketKey,
      { progress: number; activities: number; lots: number; weighted: number }
    >();
    const technicalLotIds: string[] = [];
    for (const row of lotRows) {
      const key = classifyTechnicalBucket(row.category, row.name);
      if (key !== 'other') {
        technicalLotIds.push(row.id);
      }
      const current = buckets.get(key) ?? { progress: 0, activities: 0, lots: 0, weighted: 0 };
      current.activities += row.activities;
      current.lots += 1;
      current.weighted += row.progress * row.activities;
      buckets.set(key, current);
    }
    const bucketLabels: Record<TechnicalBucketKey, string> = {
      civil: 'Civil engineering',
      electrical: 'Electrical',
      hvac: 'HVAC',
      plumbing: 'Plumbing',
      vrd: 'VRD',
      equipment: 'Equipment',
      other: 'Other',
    };
    const progressByBucket: TechnicalProgressBucket[] = (
      Object.keys(bucketLabels) as TechnicalBucketKey[]
    ).map((key) => {
      const entry = buckets.get(key);
      return {
        key,
        label: bucketLabels[key],
        progress:
          entry && entry.activities > 0
            ? Math.round((entry.weighted / entry.activities) * 100) / 100
            : 0,
        activities: entry?.activities ?? 0,
        lots: entry?.lots ?? 0,
      };
    });

    const [documentRow] = await tx
      .select({
        missing: sql<number>`count(*) filter (where ${documents.currentVersionId} is null)::int`,
        inReview: sql<number>`count(*) filter (where ${documents.status} = 'in_review')::int`,
      })
      .from(documents)
      .where(
        and(
          eq(documents.tenantId, tenantId),
          eq(documents.projectId, projectId),
          isNull(documents.deletedAt),
          sql`${documents.type} in ('plan', 'technical_sheet', 'calculation_note', 'notice')`,
        ),
      );

    const [clashRow] = await tx
      .select({
        open: sql<number>`count(*) filter (where ${bimClashes.status} in ('open', 'reviewed'))::int`,
        critical: sql<number>`count(*) filter (where ${bimClashes.status} in ('open', 'reviewed') and ${bimClashes.severity} in ('high', 'critical'))::int`,
      })
      .from(bimClashes)
      .where(
        and(
          eq(bimClashes.tenantId, tenantId),
          eq(bimClashes.projectId, projectId),
          isNull(bimClashes.deletedAt),
        ),
      );

    let delayedTechnicalActivities = 0;
    if (technicalLotIds.length > 0) {
      const [delayedRow] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(scheduleActivities)
        .where(
          and(
            eq(scheduleActivities.tenantId, tenantId),
            eq(scheduleActivities.projectId, projectId),
            isNull(scheduleActivities.deletedAt),
            eq(scheduleActivities.status, 'delayed'),
            inArray(scheduleActivities.lotId, technicalLotIds),
          ),
        );
      delayedTechnicalActivities = delayedRow?.count ?? 0;
    }

    const bucketProgress = (key: TechnicalBucketKey): number =>
      progressByBucket.find((bucket) => bucket.key === key)?.progress ?? 0;

    return {
      civilProgress: bucketProgress('civil'),
      electricalProgress: bucketProgress('electrical'),
      hvacProgress: bucketProgress('hvac'),
      plumbingProgress: bucketProgress('plumbing'),
      vrdProgress: bucketProgress('vrd'),
      equipmentProgress: bucketProgress('equipment'),
      technicalClashes: clashRow?.open ?? 0,
      criticalClashes: clashRow?.critical ?? 0,
      missingTechnicalDocuments: documentRow?.missing ?? 0,
      visasPending: documentRow?.inReview ?? 0,
      coordinationAlerts: (clashRow?.critical ?? 0) + delayedTechnicalActivities,
      delayedTechnicalActivities,
      progressByBucket,
      progressByLot: lotRows.map((row) => ({
        id: row.id,
        name: row.name,
        progress: Math.round(row.progress * 100) / 100,
        activities: row.activities,
      })),
      generatedAt: new Date().toISOString(),
    };
  });
}

export async function getBimDashboard(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<BimDashboard> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);

    const [modelRow] = await tx
      .select({
        total: sql<number>`count(*)::int`,
        ready: sql<number>`count(*) filter (where ${bimModels.status} = 'ready')::int`,
        processing: sql<number>`count(*) filter (where ${bimModels.status} in ('uploaded', 'processing'))::int`,
        failed: sql<number>`count(*) filter (where ${bimModels.status} = 'failed')::int`,
      })
      .from(bimModels)
      .where(
        and(
          eq(bimModels.tenantId, tenantId),
          eq(bimModels.projectId, projectId),
          isNull(bimModels.deletedAt),
        ),
      );

    const [elementRow] = await tx
      .select({ total: sql<number>`count(*)::int` })
      .from(bimElements)
      .where(
        and(
          eq(bimElements.tenantId, tenantId),
          eq(bimElements.projectId, projectId),
          isNull(bimElements.deletedAt),
        ),
      );

    const [linkRow] = await tx
      .select({
        linked: sql<number>`count(distinct ${bimElementLinks.elementId})::int`,
        progress: sql<number>`coalesce(avg(${scheduleActivities.progress}), 0)::float`,
      })
      .from(bimElementLinks)
      .innerJoin(
        scheduleActivities,
        and(
          eq(scheduleActivities.tenantId, bimElementLinks.tenantId),
          eq(scheduleActivities.projectId, bimElementLinks.projectId),
          eq(scheduleActivities.id, bimElementLinks.activityId),
          isNull(scheduleActivities.deletedAt),
        ),
      )
      .where(
        and(
          eq(bimElementLinks.tenantId, tenantId),
          eq(bimElementLinks.projectId, projectId),
          isNull(bimElementLinks.deletedAt),
        ),
      );

    const [completedRow] = await tx
      .select({
        completed: sql<number>`count(distinct ${bimElementLinks.elementId})::int`,
      })
      .from(bimElementLinks)
      .innerJoin(
        scheduleActivities,
        and(
          eq(scheduleActivities.tenantId, bimElementLinks.tenantId),
          eq(scheduleActivities.projectId, bimElementLinks.projectId),
          eq(scheduleActivities.id, bimElementLinks.activityId),
          isNull(scheduleActivities.deletedAt),
        ),
      )
      .where(
        and(
          eq(bimElementLinks.tenantId, tenantId),
          eq(bimElementLinks.projectId, projectId),
          isNull(bimElementLinks.deletedAt),
          sql`${scheduleActivities.progress} >= 100`,
        ),
      );

    const [upcomingRow] = await tx
      .select({
        upcoming: sql<number>`count(distinct ${bimElementLinks.elementId})::int`,
      })
      .from(bimElementLinks)
      .innerJoin(
        scheduleActivities,
        and(
          eq(scheduleActivities.tenantId, bimElementLinks.tenantId),
          eq(scheduleActivities.projectId, bimElementLinks.projectId),
          eq(scheduleActivities.id, bimElementLinks.activityId),
          isNull(scheduleActivities.deletedAt),
        ),
      )
      .where(
        and(
          eq(bimElementLinks.tenantId, tenantId),
          eq(bimElementLinks.projectId, projectId),
          isNull(bimElementLinks.deletedAt),
          eq(scheduleActivities.status, 'not_started'),
          sql`${scheduleActivities.startDate} between now() and now() + interval '30 days'`,
        ),
      );

    const [clashRow] = await tx
      .select({
        total: sql<number>`count(*)::int`,
        open: sql<number>`count(*) filter (where ${bimClashes.status} in ('open', 'reviewed'))::int`,
        withSnags: sql<number>`count(*) filter (where ${bimClashes.snagId} is not null)::int`,
        resolved: sql<number>`count(*) filter (where ${bimClashes.status} in ('resolved', 'ignored'))::int`,
      })
      .from(bimClashes)
      .where(
        and(
          eq(bimClashes.tenantId, tenantId),
          eq(bimClashes.projectId, projectId),
          isNull(bimClashes.deletedAt),
        ),
      );

    const [pointCloudRow] = await tx
      .select({
        total: sql<number>`count(*)::int`,
        ready: sql<number>`count(*) filter (where ${bimPointClouds.status} = 'ready')::int`,
      })
      .from(bimPointClouds)
      .where(
        and(
          eq(bimPointClouds.tenantId, tenantId),
          eq(bimPointClouds.projectId, projectId),
          isNull(bimPointClouds.deletedAt),
        ),
      );

    const [renderRow] = await tx
      .select({
        ready: sql<number>`count(*) filter (where ${bimProgressRenders.status} = 'ready')::int`,
        processing: sql<number>`count(*) filter (where ${bimProgressRenders.status} = 'processing')::int`,
        failed: sql<number>`count(*) filter (where ${bimProgressRenders.status} = 'failed')::int`,
      })
      .from(bimProgressRenders)
      .where(
        and(
          eq(bimProgressRenders.tenantId, tenantId),
          eq(bimProgressRenders.projectId, projectId),
          isNull(bimProgressRenders.deletedAt),
        ),
      );

    const elementsTotal = elementRow?.total ?? 0;
    const elementsLinked = linkRow?.linked ?? 0;
    const linkRate = rate(elementsLinked, elementsTotal);
    const clashesTotal = clashRow?.total ?? 0;
    const clashResolutionRate = rate(clashRow?.resolved ?? 0, clashesTotal);
    const modelReadiness = rate(modelRow?.ready ?? 0, modelRow?.total ?? 0);
    const fourDProgress = Math.round((linkRow?.progress ?? 0) * 100) / 100;
    const digitalTwinIndex = Math.round(
      linkRate * 0.4 + clashResolutionRate * 0.2 + modelReadiness * 0.2 + fourDProgress * 0.2,
    );

    return {
      modelsTotal: modelRow?.total ?? 0,
      modelsReady: modelRow?.ready ?? 0,
      modelsProcessing: modelRow?.processing ?? 0,
      modelsFailed: modelRow?.failed ?? 0,
      elementsTotal,
      elementsLinked,
      linkRate,
      fourDProgress,
      elementsNotExecuted: Math.max(0, elementsTotal - (completedRow?.completed ?? 0)),
      upcomingElements: upcomingRow?.upcoming ?? 0,
      pointCloudsTotal: pointCloudRow?.total ?? 0,
      pointCloudsReady: pointCloudRow?.ready ?? 0,
      progressRendersReady: renderRow?.ready ?? 0,
      progressRendersProcessing: renderRow?.processing ?? 0,
      progressRendersFailed: renderRow?.failed ?? 0,
      clashesTotal,
      clashesOpen: clashRow?.open ?? 0,
      clashesWithSnags: clashRow?.withSnags ?? 0,
      clashResolutionRate,
      digitalTwinIndex,
      generatedAt: new Date().toISOString(),
    };
  });
}
