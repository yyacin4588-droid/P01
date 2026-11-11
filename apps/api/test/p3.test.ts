import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  registerUserWithTotp,
  startTestApp,
  uniqueRunId,
  type RegisteredUser,
  type TestAgent,
} from './support.js';

const runId = uniqueRunId();

interface TenantFixture {
  readonly agent: TestAgent;
  readonly user: RegisteredUser;
  readonly tenantId: string;
}

let app: INestApplication;
let alpha: TenantFixture;
let beta: TenantFixture;
let alphaProjectId: string;
let betaProjectId: string;
let readOnlyMembershipId: string;
let readOnlyAgent: TestAgent;
let activityA: string;
let activityB: string;
let activityC: string;
let stakeholderId: string;
let quantityId: string;
let certificationId: string;
let statementId: string;
let invoiceId: string;

async function createTenant(
  agent: TestAgent,
  input: { readonly name: string; readonly slug: string; readonly currency: string },
): Promise<string> {
  const response = await agent
    .post('/api/v1/tenants')
    .send({
      name: input.name,
      slug: input.slug,
      defaultLocale: 'ar',
      currency: input.currency,
      timezone: 'Africa/Casablanca',
    })
    .expect(201);

  const tenantId = response.body.tenant.id as unknown;
  if (typeof tenantId !== 'string') {
    throw new Error('Tenant creation response did not contain an id');
  }
  return tenantId;
}

async function createProject(agent: TestAgent, tenantId: string, code: string): Promise<string> {
  const response = await agent
    .post(`/api/v1/tenants/${tenantId}/projects`)
    .send({
      code,
      name: `Project ${code}`,
      status: 'execution',
      budget: '1000000.0000',
      currency: 'MAD',
    })
    .expect(201);

  const projectId = response.body.project.id as unknown;
  if (typeof projectId !== 'string') {
    throw new Error('Project creation response did not contain an id');
  }
  return projectId;
}

beforeAll(async () => {
  app = await startTestApp();

  const alphaUser = await registerUserWithTotp(app, {
    email: `p3-alpha-${runId}@p01.test`,
    name: 'P3 Alpha Owner',
    ip: '10.50.0.1',
  });
  alpha = {
    agent: alphaUser.agent,
    user: alphaUser.user,
    tenantId: await createTenant(alphaUser.agent, {
      name: `P3 Alpha ${runId}`,
      slug: `p3-alpha-${runId}`,
      currency: 'MAD',
    }),
  };
  alphaProjectId = await createProject(alpha.agent, alpha.tenantId, `P3A-${runId}`);

  const betaUser = await registerUserWithTotp(app, {
    email: `p3-beta-${runId}@p01.test`,
    name: 'P3 Beta Owner',
    ip: '10.50.0.2',
  });
  beta = {
    agent: betaUser.agent,
    user: betaUser.user,
    tenantId: await createTenant(betaUser.agent, {
      name: `P3 Beta ${runId}`,
      slug: `p3-beta-${runId}`,
      currency: 'EUR',
    }),
  };
  betaProjectId = await createProject(beta.agent, beta.tenantId, `P3B-${runId}`);

  const readerUser = await registerUserWithTotp(app, {
    email: `p3-reader-${runId}@p01.test`,
    name: 'P3 Technical Controller',
    ip: '10.50.0.3',
  });
  readOnlyAgent = readerUser.agent;
  const member = await alpha.agent
    .post(`/api/v1/tenants/${alpha.tenantId}/members`)
    .send({
      email: readerUser.user.email,
      roleCodes: ['technical_controller'],
      departmentCode: 'etudes_documentation',
    })
    .expect(201);
  readOnlyMembershipId = member.body.member.id as string;

  await alpha.agent
    .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/members`)
    .send({ membershipId: readOnlyMembershipId, projectRole: 'viewer' })
    .expect(201);
});

afterAll(async () => {
  await app.close();
});

describe('P3 planning HTTP workflow', () => {
  it('creates activities, links dependencies and computes the critical path', async () => {
    const first = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/schedule/activities`)
      .send({
        code: 'A1',
        name: 'Foundations',
        startDate: '2026-01-05',
        endDate: '2026-01-09',
        progress: '100',
        status: 'completed',
      })
      .expect(201);
    activityA = first.body.activity.id as string;
    expect(first.body.activity.status).toBe('completed');

    const second = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/schedule/activities`)
      .send({
        code: 'A2',
        name: 'Structure',
        startDate: '2026-01-12',
        endDate: '2026-01-14',
        progress: '50',
        status: 'in_progress',
      })
      .expect(201);
    activityB = second.body.activity.id as string;

    const third = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/schedule/activities`)
      .send({
        code: 'A3',
        name: 'Landscaping',
        startDate: '2026-01-12',
        endDate: '2026-01-13',
      })
      .expect(201);
    activityC = third.body.activity.id as string;

    const dependency = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/schedule/dependencies`)
      .send({ predecessorId: activityA, successorId: activityB, type: 'FS', lagDays: 0 })
      .expect(201);
    expect(dependency.body.dependency.type).toBe('FS');

    const duplicate = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/schedule/dependencies`)
      .send({ predecessorId: activityA, successorId: activityB, type: 'FS', lagDays: 0 })
      .expect(409);
    expect(duplicate.body.error.code).toBe('DEPENDENCY_EXISTS');

    const cycle = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/schedule/dependencies`)
      .send({ predecessorId: activityB, successorId: activityA, type: 'FS', lagDays: 0 })
      .expect(409);
    expect(cycle.body.error.code).toBe('DEPENDENCY_CYCLE');

    const critical = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/schedule/critical-path`)
      .expect(200);
    expect(critical.body.criticalPath.projectDurationDays).toBe(8);
    expect(critical.body.criticalPath.criticalPath).toEqual([activityA, activityB]);

    const activities = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/schedule/activities`)
      .query({ page: 1, pageSize: 10 })
      .expect(200);
    expect(activities.body.total).toBe(3);

    const field = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/dashboard/field`)
      .expect(200);
    expect(field.body.dashboard.physicalProgress).toBe(65);
    expect(field.body.dashboard.activitiesTotal).toBe(3);
    expect(field.body.dashboard.activitiesInProgress).toBe(1);
    expect(field.body.dashboard.activitiesCompleted).toBe(1);
  });

  it('rejects invalid activity dates and updates progress', async () => {
    const invalid = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/schedule/activities`)
      .send({
        code: 'BAD',
        name: 'Invalid dates',
        startDate: '2026-02-10',
        endDate: '2026-02-01',
      })
      .expect(400);
    expect(invalid.body.error.code).toBe('VALIDATION_FAILED');

    const updated = await alpha.agent
      .patch(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/schedule/activities/${activityC}`,
      )
      .send({ status: 'in_progress', progress: '25' })
      .expect(200);
    expect(updated.body.activity.status).toBe('in_progress');
    expect(updated.body.activity.progress).toBe('25.00');
  });
});

describe('P3 finance HTTP workflow', () => {
  it('runs certification, statement, invoice and payment with exact decimals', async () => {
    const stakeholder = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/stakeholders`)
      .send({ code: `STK-${runId}`, name: 'Alpha contractor', type: 'contractor' })
      .expect(201);
    stakeholderId = stakeholder.body.stakeholder.id as string;

    const contract = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/contracts`)
      .send({
        stakeholderId,
        reference: 'CT-01',
        title: 'Works contract',
        type: 'works',
        amount: '1000000.0000',
        currency: 'MAD',
        startDate: '2026-01-01',
        status: 'active',
      })
      .expect(201);
    expect(contract.body.contract.amount).toBe('1000000.0000');

    const quantity = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/quantities`)
      .send({
        code: 'Q-01',
        description: 'Reinforced concrete',
        unit: 'm3',
        contractQuantity: '100.0000',
        unitPrice: '123.4567',
        currency: 'MAD',
      })
      .expect(201);
    quantityId = quantity.body.quantity.id as string;

    const certification = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/certifications`)
      .send({
        reference: 'CERT-01',
        title: 'First certification',
        periodStart: '2026-01-01',
        periodEnd: '2026-01-31',
        lines: [{ quantityId, quantity: '10.5000' }],
      })
      .expect(201);
    certificationId = certification.body.certification.id as string;
    expect(certification.body.certification.totalAmount).toBe('1296.2954');

    const notEligible = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/statements`)
      .send({
        reference: 'ST-00',
        periodStart: '2026-01-01',
        periodEnd: '2026-01-31',
        retentionRate: '5',
        discountAmount: '0',
        certificationIds: [certificationId],
      })
      .expect(409);
    expect(notEligible.body.error.code).toBe('STATEMENT_CERTIFICATION_NOT_ELIGIBLE');

    for (const status of ['submitted', 'verified', 'certified']) {
      await alpha.agent
        .post(
          `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/certifications/${certificationId}/transition`,
        )
        .send({ status })
        .expect(201);
    }

    const quantities = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/quantities`)
      .query({ page: 1, pageSize: 10 })
      .expect(200);
    expect(quantities.body.items[0].executedQuantity).toBe('10.5000');

    const statement = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/statements`)
      .send({
        reference: 'ST-01',
        periodStart: '2026-01-01',
        periodEnd: '2026-01-31',
        retentionRate: '5',
        discountAmount: '0',
        certificationIds: [certificationId],
      })
      .expect(201);
    statementId = statement.body.statement.id as string;
    expect(statement.body.statement.totalWork).toBe('1296.2954');
    expect(statement.body.statement.retentionAmount).toBe('64.8148');
    expect(statement.body.statement.netAmount).toBe('1231.4806');

    const retentions = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/retentions`)
      .query({ page: 1, pageSize: 10 })
      .expect(200);
    expect(retentions.body.total).toBe(1);
    expect(retentions.body.items[0].status).toBe('held');

    const released = await alpha.agent
      .post(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/retentions/${retentions.body.items[0].id}/release`,
      )
      .send({ note: 'Final acceptance' })
      .expect(201);
    expect(released.body.retention.status).toBe('released');

    const invoice = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/invoices`)
      .send({
        stakeholderId,
        statementId,
        reference: 'INV-01',
        title: 'Statement 01 invoice',
        invoiceDate: '2026-01-31',
        amount: '1231.4806',
        currency: 'MAD',
      })
      .expect(201);
    invoiceId = invoice.body.invoice.id as string;
    expect(invoice.body.invoice.status).toBe('received');

    await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/payments`)
      .send({
        invoiceId,
        reference: 'PAY-01',
        paymentDate: '2026-01-31',
        amount: '1000.0000',
        currency: 'MAD',
        method: 'bank_transfer',
      })
      .expect(201);

    const overpayment = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/payments`)
      .send({
        invoiceId,
        reference: 'PAY-OVER',
        paymentDate: '2026-01-31',
        amount: '300.0000',
        currency: 'MAD',
        method: 'bank_transfer',
      })
      .expect(409);
    expect(overpayment.body.error.code).toBe('PAYMENT_EXCEEDS_INVOICE');

    await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/payments`)
      .send({
        invoiceId,
        reference: 'PAY-02',
        paymentDate: '2026-01-31',
        amount: '231.4806',
        currency: 'MAD',
        method: 'cheque',
      })
      .expect(201);

    const invoices = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/invoices`)
      .query({ page: 1, pageSize: 10 })
      .expect(200);
    expect(invoices.body.items[0].status).toBe('paid');

    for (const status of ['submitted', 'approved', 'paid']) {
      await alpha.agent
        .post(
          `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/statements/${statementId}/transition`,
        )
        .send({ status })
        .expect(201);
    }

    const finance = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/dashboard/finance`)
      .expect(200);
    expect(finance.body.dashboard.currency).toBe('MAD');
    expect(finance.body.dashboard.budget).toBe('1000000.0000');
    expect(finance.body.dashboard.committedAmount).toBe('1000000.0000');
    expect(finance.body.dashboard.executedAmount).toBe('1296.2954');
    expect(finance.body.dashboard.paidAmount).toBe('1231.4806');
    expect(finance.body.dashboard.variance).toBe('0.0000');
    expect(finance.body.dashboard.financialPosition).toBe('998703.7046');
    expect(finance.body.dashboard.statementsSubmitted).toBe(1);
    expect(finance.body.dashboard.certificationsVerified).toBe(1);
  });

  it('records a penalty against the contractor', async () => {
    const penalty = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/penalties`)
      .send({
        stakeholderId,
        reference: 'PEN-01',
        reason: 'Late delivery',
        amount: '500.0000',
        currency: 'MAD',
        appliedDate: '2026-02-01',
        status: 'applied',
      })
      .expect(201);
    expect(penalty.body.penalty.status).toBe('applied');

    const penalties = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/penalties`)
      .query({ page: 1, pageSize: 10 })
      .expect(200);
    expect(penalties.body.total).toBe(1);
  });
});

describe('P3 resources HTTP workflow', () => {
  it('tracks materials, stock, equipment and workforce', async () => {
    const material = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/materials`)
      .send({ code: 'MAT-01', name: 'Cement', unit: 'bag', unitCost: '75.5000', currency: 'MAD' })
      .expect(201);
    const materialId = material.body.material.id as string;

    const stock = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/stock-items`)
      .send({ materialId, quantity: '10.0000', minQuantity: '5.0000', location: 'Warehouse A' })
      .expect(201);
    const stockItemId = stock.body.stockItem.id as string;
    expect(stock.body.stockItem.quantity).toBe('10.0000');

    for (const movement of [
      { type: 'in', quantity: '5.0000', occurredAt: '2026-01-10' },
      { type: 'out', quantity: '3.0000', occurredAt: '2026-01-11' },
      { type: 'waste', quantity: '2.0000', occurredAt: '2026-01-12' },
      { type: 'adjustment', quantity: '7.0000', occurredAt: '2026-01-13' },
    ]) {
      await alpha.agent
        .post(
          `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/stock-items/${stockItemId}/movements`,
        )
        .send(movement)
        .expect(201);
    }

    const insufficient = await alpha.agent
      .post(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/stock-items/${stockItemId}/movements`,
      )
      .send({ type: 'out', quantity: '8.0000', occurredAt: '2026-01-14' })
      .expect(409);
    expect(insufficient.body.error.code).toBe('STOCK_INSUFFICIENT');

    const items = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/stock-items`)
      .query({ page: 1, pageSize: 10 })
      .expect(200);
    expect(items.body.items[0].quantity).toBe('7.0000');

    const missingMaterial = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/materials`)
      .send({ code: 'MAT-02', name: 'Rebar', unit: 't', unitCost: '8000.0000', currency: 'MAD' })
      .expect(201);
    await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/stock-items`)
      .send({
        materialId: missingMaterial.body.material.id,
        quantity: '0.0000',
        minQuantity: '2.0000',
      })
      .expect(201);

    await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/equipment`)
      .send({
        code: 'EQ-01',
        name: 'Tower crane',
        status: 'available',
        ownership: 'owned',
        dailyCost: '1500.0000',
        currency: 'MAD',
      })
      .expect(201);
    await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/equipment`)
      .send({
        code: 'EQ-02',
        name: 'Concrete pump',
        status: 'in_use',
        ownership: 'rented',
        dailyCost: '900.0000',
        currency: 'MAD',
      })
      .expect(201);

    await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/workforce`)
      .send({
        stakeholderId,
        name: 'Site team',
        role: 'Masons',
        headcount: 4,
        startDate: '2026-01-01',
        status: 'active',
      })
      .expect(201);
    await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/workforce`)
      .send({
        stakeholderId,
        name: 'Finishing team',
        role: 'Painters',
        headcount: 6,
        startDate: '2026-01-20',
        status: 'planned',
      })
      .expect(201);

    const resources = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/dashboard/resources`)
      .expect(200);
    expect(resources.body.dashboard.workforcePresent).toBe(4);
    expect(resources.body.dashboard.workforceExpected).toBe(6);
    expect(resources.body.dashboard.companiesMobilized).toBe(1);
    expect(resources.body.dashboard.equipmentTotal).toBe(2);
    expect(resources.body.dashboard.equipmentAvailable).toBe(1);
    expect(resources.body.dashboard.equipmentReadiness).toBe(100);
    expect(resources.body.dashboard.materialsMissing).toBe(1);
    expect(resources.body.dashboard.deliveriesExpected).toBe(1);
  });
});

describe('P3 authorization and isolation', () => {
  it('grants read access and denies writes to a read-only project member', async () => {
    const allowed = await readOnlyAgent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/schedule/activities`)
      .query({ page: 1, pageSize: 10 })
      .expect(200);
    expect(allowed.body.total).toBeGreaterThanOrEqual(3);

    const denied = await readOnlyAgent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/schedule/activities`)
      .send({
        code: 'DENIED',
        name: 'Denied activity',
        startDate: '2026-03-01',
        endDate: '2026-03-02',
      })
      .expect(403);
    expect(denied.body.error.code).toBe('FORBIDDEN');

    const deniedFinance = await readOnlyAgent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/invoices`)
      .expect(403);
    expect(deniedFinance.body.error.code).toBe('FORBIDDEN');
  });

  it('returns no P3 data across tenants', async () => {
    const crossProject = await beta.agent
      .get(`/api/v1/tenants/${beta.tenantId}/projects/${alphaProjectId}/schedule/activities`)
      .expect(404);
    expect(crossProject.body.error.code).toBe('PROJECT_NOT_FOUND');

    const ownSchedule = await beta.agent
      .get(`/api/v1/tenants/${beta.tenantId}/projects/${betaProjectId}/schedule/activities`)
      .query({ page: 1, pageSize: 10 })
      .expect(200);
    expect(ownSchedule.body.total).toBe(0);

    const ownFinance = await beta.agent
      .get(`/api/v1/tenants/${beta.tenantId}/projects/${betaProjectId}/dashboard/finance`)
      .expect(200);
    expect(ownFinance.body.dashboard.currency).toBe('MAD');
    expect(ownFinance.body.dashboard.executedAmount).toBe('0.0000');
    expect(ownFinance.body.dashboard.paidAmount).toBe('0.0000');

    const foreignStakeholders = await beta.agent
      .get(`/api/v1/tenants/${beta.tenantId}/stakeholders`)
      .query({ page: 1, pageSize: 10 })
      .expect(200);
    expect(foreignStakeholders.body.total).toBe(0);
  });

  it('aggregates the G01 general dashboard for the tenant', async () => {
    const general = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/dashboard/general`)
      .expect(200);
    expect(general.body.dashboard.projectsTotal).toBe(1);
    expect(general.body.dashboard.activeProjects).toBe(1);
    expect(general.body.dashboard.averageProgress).toBe(70);
    expect(general.body.dashboard.stakeholdersCount).toBe(1);
    expect(general.body.dashboard.financialByCurrency).toHaveLength(1);
    expect(general.body.dashboard.financialByCurrency[0].currency).toBe('MAD');
    expect(general.body.dashboard.financialByCurrency[0].position).toBe('998703.7046');
    expect(general.body.dashboard.performanceIndex).toBeGreaterThan(0);
    expect(general.body.dashboard.performanceIndex).toBeLessThanOrEqual(100);
  });
});
