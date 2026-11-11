import { and, eq, isNull, sql } from 'drizzle-orm';
import type { AppTransaction, Database } from '../database';
import {
  buildings,
  contracts,
  documents,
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
