import { DomainError, newId } from '@p01/shared';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { users } from '../src/schema';
import {
  getFieldDashboard,
  getFinanceDashboard,
  getGeneralDashboard,
  getResourcesDashboard,
} from '../src/services/dashboard';
import {
  createCertification,
  createInvoice,
  createPayment,
  createQuantity,
  createStatement,
  listCertifications,
  listPayments,
  listQuantities,
  listRetentions,
  releaseRetention,
  transitionCertification,
  transitionStatement,
} from '../src/services/finance';
import {
  createContract,
  createStakeholder,
  listContracts,
  listStakeholders,
} from '../src/services/parties';
import {
  createScheduleActivity,
  createScheduleDependency,
  getCriticalPath,
} from '../src/services/planning';
import { createProject } from '../src/services/projects';
import {
  createEquipment,
  createMaterial,
  createStockItem,
  createStockMovement,
  createWorkforce,
  listStockItems,
} from '../src/services/resources';
import { createTenant, type TenantRecord } from '../src/services/tenants';

const appDatabaseUrl = process.env.DATABASE_URL;
const authDatabaseUrl = process.env.AUTH_DATABASE_URL;
if (!appDatabaseUrl || !authDatabaseUrl) {
  throw new Error('DATABASE_URL and AUTH_DATABASE_URL must be configured for tests');
}

const db = new Database({ appDatabaseUrl, authDatabaseUrl, maxConnections: 4 });
const runId = newId().replace(/-/g, '').slice(0, 12);

async function createUser(label: string): Promise<string> {
  const [created] = await db.auth
    .insert(users)
    .values({
      name: `P3 ${label}`,
      email: `p3-${label}-${runId}@p01.test`,
      emailVerified: true,
    })
    .returning({ id: users.id });
  if (!created) {
    throw new Error(`Failed to create test user ${label}`);
  }
  return created.id;
}

async function expectDomainError(
  action: Promise<unknown>,
  code: string,
  statusCode: number,
): Promise<void> {
  let failure: unknown;
  try {
    await action;
  } catch (error) {
    failure = error;
  }
  expect(failure).toBeInstanceOf(DomainError);
  expect((failure as DomainError).code).toBe(code);
  expect((failure as DomainError).statusCode).toBe(statusCode);
}

const start = (day: number): Date => new Date(Date.UTC(2026, 0, day));
const end = (day: number): Date => new Date(Date.UTC(2026, 0, day));

let ownerA: string;
let ownerB: string;
let tenantA: TenantRecord;
let tenantB: TenantRecord;
let projectAId: string;
let activityA: string;
let activityB: string;
let activityC: string;
let quantityId: string;
let certificationId: string;
let statementId: string;
let retentionId: string;
let invoiceId: string;
let stakeholderId: string;
let stockItemId: string;

beforeAll(async () => {
  ownerA = await createUser('owner-a');
  ownerB = await createUser('owner-b');

  tenantA = await createTenant(db, {
    userId: ownerA,
    name: `P3 Alpha ${runId}`,
    slug: `p3-alpha-${runId}`,
    defaultLocale: 'fr',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });
  tenantB = await createTenant(db, {
    userId: ownerB,
    name: `P3 Beta ${runId}`,
    slug: `p3-beta-${runId}`,
    defaultLocale: 'fr',
    currency: 'EUR',
    timezone: 'Europe/Paris',
  });

  const projectA = await createProject(db, tenantA.id, ownerA, {
    code: `P3-A-${runId}`,
    name: 'P3 Alpha project',
    status: 'execution',
    budget: '1000000.0000',
    currency: 'MAD',
  });
  projectAId = projectA.id;

  const projectB = await createProject(db, tenantB.id, ownerB, {
    code: `P3-B-${runId}`,
    name: 'P3 Beta project',
    status: 'execution',
    budget: '500000.0000',
    currency: 'EUR',
  });
  expect(projectB.id).toBeTruthy();
});

afterAll(async () => {
  await db.close();
});

describe('P3 planning', () => {
  it('computes durations, floats and the critical path', async () => {
    activityA = (
      await createScheduleActivity(db, tenantA.id, ownerA, projectAId, {
        code: 'A1',
        name: 'Foundations',
        startDate: start(5),
        endDate: end(9),
        progress: '100.0000',
        status: 'completed',
      })
    ).id;
    activityB = (
      await createScheduleActivity(db, tenantA.id, ownerA, projectAId, {
        code: 'A2',
        name: 'Structure',
        startDate: start(12),
        endDate: end(14),
        progress: '50.0000',
        status: 'in_progress',
      })
    ).id;
    activityC = (
      await createScheduleActivity(db, tenantA.id, ownerA, projectAId, {
        code: 'A3',
        name: 'Landscaping',
        startDate: start(12),
        endDate: end(13),
        progress: '0.0000',
        status: 'not_started',
      })
    ).id;

    await createScheduleDependency(db, tenantA.id, ownerA, projectAId, {
      predecessorId: activityA,
      successorId: activityB,
      type: 'FS',
      lagDays: 0,
    });

    const cpm = await getCriticalPath(db, tenantA.id, ownerA, projectAId);
    expect(cpm.projectDurationDays).toBe(8);
    expect(cpm.criticalPath).toEqual([activityA, activityB]);

    const byId = new Map(cpm.activities.map((activity) => [activity.id, activity]));
    expect(byId.get(activityA)?.durationDays).toBe(5);
    expect(byId.get(activityB)?.durationDays).toBe(3);
    expect(byId.get(activityB)?.earlyStart).toBe(5);
    expect(byId.get(activityC)?.totalFloat).toBe(6);
    expect(byId.get(activityC)?.isCritical).toBe(false);
  });

  it('rejects dependency cycles', async () => {
    await expectDomainError(
      createScheduleDependency(db, tenantA.id, ownerA, projectAId, {
        predecessorId: activityB,
        successorId: activityA,
        type: 'FS',
        lagDays: 0,
      }),
      'DEPENDENCY_CYCLE',
      409,
    );
  });
});

describe('P3 finance', () => {
  it('computes exact NUMERIC amounts across certification, statement, retention, invoice and payment', async () => {
    const quantity = await createQuantity(db, tenantA.id, ownerA, projectAId, {
      code: 'Q-01',
      description: 'Reinforced concrete',
      unit: 'm3',
      contractQuantity: '100.0000',
      unitPrice: '123.4567',
      currency: 'MAD',
    });
    quantityId = quantity.id;

    const certification = await createCertification(db, tenantA.id, ownerA, projectAId, {
      reference: 'CERT-01',
      title: 'First certification',
      periodStart: start(1),
      periodEnd: start(31),
      lines: [{ quantityId, quantity: '10.5000' }],
    });
    certificationId = certification.id;
    expect(certification.status).toBe('draft');
    expect(certification.totalAmount).toBe('1296.2954');
    expect(certification.lines[0]?.amount).toBe('1296.2954');

    await expectDomainError(
      createStatement(db, tenantA.id, ownerA, projectAId, {
        reference: 'ST-00',
        periodStart: start(1),
        periodEnd: start(31),
        retentionRate: '5',
        discountAmount: '0',
        certificationIds: [certificationId],
      }),
      'STATEMENT_CERTIFICATION_NOT_ELIGIBLE',
      409,
    );

    await transitionCertification(db, tenantA.id, ownerA, projectAId, certificationId, 'submitted');
    await transitionCertification(db, tenantA.id, ownerA, projectAId, certificationId, 'verified');
    const certified = await transitionCertification(
      db,
      tenantA.id,
      ownerA,
      projectAId,
      certificationId,
      'certified',
    );
    expect(certified.status).toBe('certified');
    expect(certified.verifiedAt).not.toBeNull();

    const quantities = await listQuantities(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 10,
    });
    expect(quantities.items.find((row) => row.id === quantityId)?.executedQuantity).toBe('10.5000');

    const statement = await createStatement(db, tenantA.id, ownerA, projectAId, {
      reference: 'ST-01',
      periodStart: start(1),
      periodEnd: start(31),
      retentionRate: '5',
      discountAmount: '0',
      certificationIds: [certificationId],
    });
    statementId = statement.id;
    expect(statement.status).toBe('draft');
    expect(statement.totalWork).toBe('1296.2954');
    expect(statement.retentionAmount).toBe('64.8148');
    expect(statement.netAmount).toBe('1231.4806');
    expect(statement.currency).toBe('MAD');

    const retentions = await listRetentions(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 10,
    });
    expect(retentions.items).toHaveLength(1);
    retentionId = retentions.items[0]?.id as string;
    expect(retentions.items[0]?.amount).toBe('64.8148');
    expect(retentions.items[0]?.status).toBe('held');

    const released = await releaseRetention(db, tenantA.id, ownerA, projectAId, retentionId);
    expect(released.status).toBe('released');
    expect(released.releasedAt).not.toBeNull();

    await expectDomainError(
      createInvoice(db, tenantA.id, ownerA, projectAId, {
        stakeholderId: newId(),
        reference: 'INV-BAD',
        title: 'Unknown stakeholder',
        invoiceDate: start(31),
        amount: '10.0000',
        currency: 'MAD',
      }),
      'STAKEHOLDER_NOT_FOUND',
      404,
    );

    const stakeholder = await createStakeholder(db, tenantA.id, ownerA, {
      code: `STK-${runId}`,
      name: 'Alpha contractor',
      type: 'contractor',
    });
    stakeholderId = stakeholder.id;

    const contract = await createContract(db, tenantA.id, ownerA, projectAId, {
      stakeholderId,
      reference: 'CT-01',
      title: 'Works contract',
      type: 'works',
      amount: '1000000.0000',
      currency: 'MAD',
      startDate: start(1),
      status: 'active',
    });
    expect(contract.amount).toBe('1000000.0000');

    const invoice = await createInvoice(db, tenantA.id, ownerA, projectAId, {
      stakeholderId,
      statementId,
      reference: 'INV-01',
      title: 'Statement 01 invoice',
      invoiceDate: start(31),
      amount: '1231.4806',
      currency: 'MAD',
    });
    invoiceId = invoice.id;
    expect(invoice.status).toBe('received');

    const firstPayment = await createPayment(db, tenantA.id, ownerA, projectAId, {
      invoiceId,
      reference: 'PAY-01',
      paymentDate: start(31),
      amount: '1000.0000',
      currency: 'MAD',
      method: 'bank_transfer',
    });
    expect(firstPayment.status).toBe('completed');

    await expectDomainError(
      createPayment(db, tenantA.id, ownerA, projectAId, {
        invoiceId,
        reference: 'PAY-OVER',
        paymentDate: start(31),
        amount: '300.0000',
        currency: 'MAD',
        method: 'bank_transfer',
      }),
      'PAYMENT_EXCEEDS_INVOICE',
      409,
    );

    await createPayment(db, tenantA.id, ownerA, projectAId, {
      invoiceId,
      reference: 'PAY-02',
      paymentDate: start(31),
      amount: '231.4806',
      currency: 'MAD',
      method: 'cheque',
    });

    const payments = await listPayments(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 10,
    });
    expect(payments.items).toHaveLength(2);

    const invoices = await db.withTenant(tenantA.id, ownerA, async (tx) => {
      const result = await tx.execute(sql`
        select status from invoices where tenant_id = ${tenantA.id} and id = ${invoiceId}
      `);
      return result.rows as { status: string }[];
    });
    expect(invoices[0]?.status).toBe('paid');

    await transitionStatement(db, tenantA.id, ownerA, projectAId, statementId, 'submitted');
    const approved = await transitionStatement(
      db,
      tenantA.id,
      ownerA,
      projectAId,
      statementId,
      'approved',
    );
    expect(approved.approvedAt).not.toBeNull();
    const paid = await transitionStatement(db, tenantA.id, ownerA, projectAId, statementId, 'paid');
    expect(paid.status).toBe('paid');
  });

  it('lists certifications, statements and contracts with tenant isolation', async () => {
    const certifications = await listCertifications(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 10,
    });
    expect(certifications.total).toBe(1);

    const contracts = await listContracts(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 10,
    });
    expect(contracts.total).toBe(1);
    expect(contracts.items[0]?.stakeholderId).toBe(stakeholderId);

    const stakeholders = await listStakeholders(db, tenantA.id, ownerA, {
      page: 1,
      pageSize: 10,
    });
    expect(stakeholders.items.some((row) => row.id === stakeholderId)).toBe(true);
  });
});

describe('P3 resources', () => {
  it('applies stock movement semantics and guards negative stock', async () => {
    const material = await createMaterial(db, tenantA.id, ownerA, projectAId, {
      code: 'MAT-01',
      name: 'Cement',
      unit: 'bag',
      unitCost: '75.5000',
      currency: 'MAD',
    });

    const stock = await createStockItem(db, tenantA.id, ownerA, projectAId, {
      materialId: material.id,
      quantity: '10.0000',
      minQuantity: '5.0000',
      location: 'Warehouse A',
    });
    stockItemId = stock.id;
    expect(stock.quantity).toBe('10.0000');

    await createStockMovement(db, tenantA.id, ownerA, projectAId, stockItemId, {
      type: 'in',
      quantity: '5.0000',
      occurredAt: start(10),
    });
    await createStockMovement(db, tenantA.id, ownerA, projectAId, stockItemId, {
      type: 'out',
      quantity: '3.0000',
      occurredAt: start(11),
    });
    await createStockMovement(db, tenantA.id, ownerA, projectAId, stockItemId, {
      type: 'waste',
      quantity: '2.0000',
      occurredAt: start(12),
    });
    await createStockMovement(db, tenantA.id, ownerA, projectAId, stockItemId, {
      type: 'adjustment',
      quantity: '7.0000',
      occurredAt: start(13),
    });

    const items = await listStockItems(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 10,
    });
    expect(items.items.find((row) => row.id === stockItemId)?.quantity).toBe('7.0000');

    await expectDomainError(
      createStockMovement(db, tenantA.id, ownerA, projectAId, stockItemId, {
        type: 'out',
        quantity: '8.0000',
        occurredAt: start(14),
      }),
      'STOCK_INSUFFICIENT',
      409,
    );

    const missingMaterial = await createMaterial(db, tenantA.id, ownerA, projectAId, {
      code: 'MAT-02',
      name: 'Rebar',
      unit: 't',
      unitCost: '8000.0000',
      currency: 'MAD',
    });
    await createStockItem(db, tenantA.id, ownerA, projectAId, {
      materialId: missingMaterial.id,
      quantity: '0.0000',
      minQuantity: '2.0000',
    });
  });

  it('feeds equipment and workforce into the resources dashboard', async () => {
    await createEquipment(db, tenantA.id, ownerA, projectAId, {
      code: 'EQ-01',
      name: 'Tower crane',
      status: 'available',
      ownership: 'owned',
      dailyCost: '1500.0000',
      currency: 'MAD',
    });
    await createEquipment(db, tenantA.id, ownerA, projectAId, {
      code: 'EQ-02',
      name: 'Concrete pump',
      status: 'in_use',
      ownership: 'rented',
      dailyCost: '900.0000',
      currency: 'MAD',
    });
    await createWorkforce(db, tenantA.id, ownerA, projectAId, {
      stakeholderId,
      name: 'Site team',
      role: 'Masons',
      headcount: 4,
      startDate: start(1),
      status: 'active',
    });
    await createWorkforce(db, tenantA.id, ownerA, projectAId, {
      stakeholderId,
      name: 'Finishing team',
      role: 'Painters',
      headcount: 6,
      startDate: new Date(Date.UTC(2026, 0, 20)),
      status: 'planned',
    });

    const dashboard = await getResourcesDashboard(db, tenantA.id, ownerA, projectAId);
    expect(dashboard.workforcePresent).toBe(4);
    expect(dashboard.workforceExpected).toBe(6);
    expect(dashboard.companiesMobilized).toBe(1);
    expect(dashboard.equipmentTotal).toBe(2);
    expect(dashboard.equipmentAvailable).toBe(1);
    expect(dashboard.equipmentReadiness).toBe(100);
    expect(dashboard.materialsMissing).toBe(1);
    expect(dashboard.deliveriesExpected).toBe(1);
  });
});

describe('P3 dashboards', () => {
  it('aggregates G04 physical progress by weighted duration', async () => {
    const dashboard = await getFieldDashboard(db, tenantA.id, ownerA, projectAId);
    expect(dashboard.activitiesTotal).toBe(3);
    expect(dashboard.activitiesCompleted).toBe(1);
    expect(dashboard.activitiesInProgress).toBe(1);
    expect(dashboard.activitiesNotStarted).toBe(1);
    expect(dashboard.physicalProgress).toBe(65);
  });

  it('aggregates G07 finance in the project currency', async () => {
    const dashboard = await getFinanceDashboard(db, tenantA.id, ownerA, projectAId);
    expect(dashboard.currency).toBe('MAD');
    expect(dashboard.budget).toBe('1000000.0000');
    expect(dashboard.committedAmount).toBe('1000000.0000');
    expect(dashboard.executedAmount).toBe('1296.2954');
    expect(dashboard.paidAmount).toBe('1231.4806');
    expect(dashboard.variance).toBe('0.0000');
    expect(dashboard.financialPosition).toBe('998703.7046');
    expect(dashboard.certificationsVerified).toBe(1);
    expect(dashboard.statementsSubmitted).toBe(1);
  });

  it('aggregates G01 across the tenant', async () => {
    const dashboard = await getGeneralDashboard(db, tenantA.id, ownerA);
    expect(dashboard.projectsTotal).toBe(1);
    expect(dashboard.activeProjects).toBe(1);
    expect(dashboard.averageProgress).toBe(65);
    expect(dashboard.stakeholdersCount).toBe(1);
    expect(dashboard.financialByCurrency).toHaveLength(1);
    expect(dashboard.financialByCurrency[0]?.currency).toBe('MAD');
    expect(dashboard.financialByCurrency[0]?.position).toBe('998703.7046');
    expect(dashboard.performanceIndex).toBeGreaterThan(0);
    expect(dashboard.performanceIndex).toBeLessThanOrEqual(100);
  });
});

describe('P3 tenant isolation', () => {
  it('returns no P3 rows across tenants and fails closed without context', async () => {
    const crossTenant = await db.withTenant(tenantB.id, ownerB, async (tx) => {
      const result = await tx.execute(sql`
        select
          (select count(*)::int from schedule_activities where project_id = ${projectAId}) as activities,
          (select count(*)::int from quantities where project_id = ${projectAId}) as quantities,
          (select count(*)::int from work_certifications where project_id = ${projectAId}) as certifications,
          (select count(*)::int from progress_statements where project_id = ${projectAId}) as statements,
          (select count(*)::int from invoices where project_id = ${projectAId}) as invoices,
          (select count(*)::int from payments where project_id = ${projectAId}) as payments,
          (select count(*)::int from stock_items where project_id = ${projectAId}) as stock,
          (select count(*)::int from stakeholders where tenant_id = ${tenantA.id}) as stakeholders
      `);
      return result.rows[0] as Record<string, number>;
    });
    expect(crossTenant).toEqual({
      activities: 0,
      quantities: 0,
      certifications: 0,
      statements: 0,
      invoices: 0,
      payments: 0,
      stock: 0,
      stakeholders: 0,
    });

    const noContext = await db.app.execute(sql`
      select
        (select count(*)::int from schedule_activities) as activities,
        (select count(*)::int from quantities) as quantities,
        (select count(*)::int from work_certifications) as certifications,
        (select count(*)::int from progress_statements) as statements,
        (select count(*)::int from invoices) as invoices,
        (select count(*)::int from payments) as payments,
        (select count(*)::int from stock_items) as stock,
        (select count(*)::int from stakeholders) as stakeholders
    `);
    expect(noContext.rows[0]).toEqual({
      activities: 0,
      quantities: 0,
      certifications: 0,
      statements: 0,
      invoices: 0,
      payments: 0,
      stock: 0,
      stakeholders: 0,
    });

    await expectDomainError(
      createScheduleActivity(db, tenantB.id, ownerB, projectAId, {
        code: 'CROSS',
        name: 'Cross tenant activity',
        startDate: start(1),
        endDate: start(2),
      }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });
});
