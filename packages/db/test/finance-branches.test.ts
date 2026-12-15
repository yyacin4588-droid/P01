import { DomainError, newId } from '@p01/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { users } from '../src/schema';
import {
  createCertification,
  createInvoice,
  createPayment,
  createPenalty,
  createQuantity,
  createStatement,
  getCertification,
  listCertifications,
  listInvoices,
  listMaterialCatalog,
  listPayments,
  listPenalties,
  listQuantities,
  listRetentions,
  listStatements,
  releaseRetention,
  transitionCertification,
  transitionStatement,
  updateCertification,
  updateInvoice,
  updatePenalty,
  updateQuantity,
  type QuantityRecord,
} from '../src/services/finance';
import { addMember } from '../src/services/members';
import { createContract, createStakeholder } from '../src/services/parties';
import { createLot } from '../src/services/project-structure';
import { createProject } from '../src/services/projects';
import { createMaterial } from '../src/services/resources';
import { createTenant, type TenantRecord } from '../src/services/tenants';

const appDatabaseUrl = process.env.DATABASE_URL;
const authDatabaseUrl = process.env.AUTH_DATABASE_URL;
if (!appDatabaseUrl || !authDatabaseUrl) {
  throw new Error('DATABASE_URL and AUTH_DATABASE_URL must be configured for tests');
}

const db = new Database({ appDatabaseUrl, authDatabaseUrl, maxConnections: 4 });
const runId = newId().replace(/-/g, '').slice(0, 12);
let seq = 0;
const uniq = (prefix: string): string => `${prefix}-${++seq}`;

async function createUser(label: string): Promise<string> {
  const [created] = await db.auth
    .insert(users)
    .values({
      name: `Finance branches ${label}`,
      email: `finbr-${label}-${runId}@p01.test`,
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

const day = (month: number, d: number): Date => new Date(Date.UTC(2026, month, d));

let ownerId: string;
let verifierId: string;
let ownerBId: string;
let tenant: TenantRecord;
let tenantB: TenantRecord;
let projectId: string;
let projectBId: string;
let emptyProjectId: string;
let lotId: string;
let lot2Id: string;
let stakeholderId: string;
let stakeholder2Id: string;
let contractId: string;

let qCert1: QuantityRecord;
let qCert2: QuantityRecord;

// IDs/refs produced by an earlier sequential test and consumed by a later one.
const shared: {
  mainCertId?: string;
  mainCertRef?: string;
  rejectedFlowId?: string;
  statementId?: string;
  statementRef?: string;
  smallCertId?: string;
  multiStatementId?: string;
  invoiceRef?: string;
  invoiceRefNew?: string;
  fullInvoiceId?: string;
  firstPayRef?: string;
} = {};

beforeAll(async () => {
  ownerId = await createUser('owner');
  verifierId = await createUser('verifier');
  ownerBId = await createUser('owner-b');

  tenant = await createTenant(db, {
    userId: ownerId,
    name: `Finance Branches ${runId}`,
    slug: `finbr-${runId}`,
    defaultLocale: 'fr',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });
  // The verifier acts inside this tenant, so it needs a real membership
  // with project visibility (RLS policies are user+project scoped via
  // app.can_access_project; the owner role carries project:read_all).
  await addMember(db, tenant.id, ownerId, {
    email: `finbr-verifier-${runId}@p01.test`,
    roleCodes: ['owner'],
  });

  tenantB = await createTenant(db, {
    userId: ownerBId,
    name: `Finance Branches B ${runId}`,
    slug: `finbr-b-${runId}`,
    defaultLocale: 'fr',
    currency: 'EUR',
    timezone: 'Europe/Paris',
  });

  const project = await createProject(db, tenant.id, ownerId, {
    code: `FINBR-${runId}`,
    name: 'Finance branches project',
    status: 'execution',
    budget: '1000000.0000',
    currency: 'MAD',
  });
  projectId = project.id;

  const emptyProject = await createProject(db, tenant.id, ownerId, {
    code: `FINBR-E-${runId}`,
    name: 'Finance branches empty project',
    status: 'design',
    currency: 'MAD',
  });
  emptyProjectId = emptyProject.id;

  const projectB = await createProject(db, tenantB.id, ownerBId, {
    code: `FINBR-B-${runId}`,
    name: 'Finance branches B project',
    status: 'execution',
    currency: 'EUR',
  });
  projectBId = projectB.id;
  expect(projectBId).toBeTruthy();

  const lot = await createLot(db, tenant.id, ownerId, projectId, {
    code: 'LOT-1',
    name: 'Gros oeuvre',
    category: 'structure',
  });
  lotId = lot.id;
  const lot2 = await createLot(db, tenant.id, ownerId, projectId, {
    code: 'LOT-2',
    name: 'Finitions',
  });
  lot2Id = lot2.id;

  const stakeholder = await createStakeholder(db, tenant.id, ownerId, {
    code: `STK1-${runId}`,
    name: 'FinBr contractor',
    type: 'contractor',
  });
  stakeholderId = stakeholder.id;
  const stakeholder2 = await createStakeholder(db, tenant.id, ownerId, {
    code: `STK2-${runId}`,
    name: 'FinBr supplier',
    type: 'supplier',
    contactName: 'Supplier contact',
  });
  stakeholder2Id = stakeholder2.id;

  const contract = await createContract(db, tenant.id, ownerId, projectId, {
    stakeholderId,
    reference: uniq('CT'),
    title: 'FinBr works contract',
    type: 'works',
    amount: '500000.0000',
    currency: 'MAD',
    startDate: day(0, 1),
    status: 'active',
  });
  contractId = contract.id;

  qCert1 = await createQuantity(db, tenant.id, ownerId, projectId, {
    code: uniq('QC'),
    description: `Certifiable concrete ${runId}`,
    unit: 'm3',
    contractQuantity: '100.0000',
    unitPrice: '10.0000',
    currency: 'MAD',
    lotId,
  });
  qCert2 = await createQuantity(db, tenant.id, ownerId, projectId, {
    code: uniq('QC'),
    description: `Certifiable steel ${runId}`,
    unit: 't',
    contractQuantity: '50.0000',
    unitPrice: '2.5000',
    currency: 'MAD',
    executedQuantity: '1.0000',
    lotId,
  });
});

afterAll(async () => {
  await db.close();
});

describe('finance quantities', () => {
  it('creates quantities with full and minimal fields, rejects duplicates and bad projects', async () => {
    const full = await createQuantity(db, tenant.id, ownerId, projectId, {
      code: uniq('QF'),
      description: `Full quantity ${runId}`,
      unit: 'm3',
      contractQuantity: '120.0000',
      unitPrice: '10.0000',
      currency: 'MAD',
      executedQuantity: '5.0000',
      sortOrder: 3,
      lotId,
    });
    expect(full.lotId).toBe(lotId);
    expect(full.executedQuantity).toBe('5.0000');
    expect(full.sortOrder).toBe(3);

    const minimal = await createQuantity(db, tenant.id, ownerId, projectId, {
      code: uniq('QM'),
      description: 'Minimal quantity',
      unit: 'kg',
      contractQuantity: '10.0000',
      unitPrice: '2.5000',
      currency: 'MAD',
    });
    expect(minimal.lotId).toBeNull();
    expect(minimal.executedQuantity).toBe('0.0000');
    expect(minimal.sortOrder).toBe(0);

    await expectDomainError(
      createQuantity(db, tenant.id, ownerId, projectId, {
        code: full.code,
        description: 'Duplicate code',
        unit: 'm3',
        contractQuantity: '1.0000',
        unitPrice: '1.0000',
        currency: 'MAD',
      }),
      'QUANTITY_CODE_TAKEN',
      409,
    );

    await expectDomainError(
      createQuantity(db, tenant.id, ownerId, newId(), {
        code: uniq('QX'),
        description: 'Unknown project',
        unit: 'm3',
        contractQuantity: '1.0000',
        unitPrice: '1.0000',
        currency: 'MAD',
      }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('lists quantities filtered by search and lot with pagination', async () => {
    const bySearch = await listQuantities(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      search: runId,
    });
    expect(bySearch.total).toBeGreaterThanOrEqual(3);
    expect(bySearch.items.every((item) => item.description.includes(runId))).toBe(true);

    const byCode = await listQuantities(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 10,
      search: qCert1.code,
    });
    expect(byCode.total).toBe(1);
    expect(byCode.items[0]?.id).toBe(qCert1.id);

    const byLot = await listQuantities(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      lotId,
    });
    expect(byLot.items.some((item) => item.id === qCert1.id)).toBe(true);

    const noLot = await listQuantities(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      lotId: newId(),
    });
    expect(noLot.total).toBe(0);
    expect(noLot.items).toEqual([]);

    const page1 = await listQuantities(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 1,
    });
    const page2 = await listQuantities(db, tenant.id, ownerId, projectId, {
      page: 2,
      pageSize: 1,
    });
    expect(page1.total).toBeGreaterThanOrEqual(2);
    expect(page1.items[0]?.id).not.toBe(page2.items[0]?.id);

    await expectDomainError(
      listQuantities(db, tenantB.id, ownerBId, projectId, { page: 1, pageSize: 10 }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('updates every quantity field, clears the lot and rejects duplicates and unknowns', async () => {
    const target = await createQuantity(db, tenant.id, ownerId, projectId, {
      code: uniq('QU'),
      description: 'To update',
      unit: 'unit',
      contractQuantity: '10.0000',
      unitPrice: '1.0000',
      currency: 'EUR',
      lotId,
    });
    const newCode = uniq('QUN');
    const updated = await updateQuantity(db, tenant.id, ownerId, projectId, target.id, {
      code: newCode,
      description: 'Updated quantity',
      unit: 'm2',
      contractQuantity: '20.0000',
      unitPrice: '3.2500',
      currency: 'MAD',
      executedQuantity: '7.0000',
      sortOrder: 9,
      lotId: lot2Id,
    });
    expect(updated.code).toBe(newCode);
    expect(updated.unitPrice).toBe('3.2500');
    expect(updated.lotId).toBe(lot2Id);
    expect(updated.executedQuantity).toBe('7.0000');

    const cleared = await updateQuantity(db, tenant.id, ownerId, projectId, target.id, {
      lotId: null,
    });
    expect(cleared.lotId).toBeNull();
    expect(cleared.code).toBe(newCode);

    await expectDomainError(
      updateQuantity(db, tenant.id, ownerId, projectId, target.id, { code: qCert1.code }),
      'QUANTITY_CODE_TAKEN',
      409,
    );
    await expectDomainError(
      updateQuantity(db, tenant.id, ownerId, projectId, newId(), { description: 'Missing' }),
      'QUANTITY_NOT_FOUND',
      404,
    );
  });
});

describe('finance certifications', () => {
  let certId: string;
  let certRef: string;

  it('creates a multi-line certification with exact totals and edits it while draft', async () => {
    certRef = uniq('CERT');
    const created = await createCertification(db, tenant.id, ownerId, projectId, {
      reference: certRef,
      title: `Main certification ${runId}`,
      lotId,
      periodStart: day(0, 1),
      periodEnd: day(0, 31),
      notes: 'initial notes',
      lines: [
        { quantityId: qCert1.id, quantity: '10.0000' },
        { quantityId: qCert2.id, quantity: '4.0000' },
      ],
    });
    certId = created.id;
    expect(created.status).toBe('draft');
    expect(created.totalAmount).toBe('110.0000');
    expect(created.currency).toBe('MAD');
    expect(created.lines).toHaveLength(2);
    expect(created.lines.find((l) => l.quantityId === qCert1.id)?.amount).toBe('100.0000');
    expect(created.lines.find((l) => l.quantityId === qCert2.id)?.amount).toBe('10.0000');
    expect(created.verifiedBy).toBeNull();
    expect(created.verifiedAt).toBeNull();

    const fetched = await getCertification(db, tenant.id, ownerId, projectId, certId);
    expect(fetched.id).toBe(certId);
    expect(fetched.lines).toHaveLength(2);

    const newRef = uniq('CERT');
    const edited = await updateCertification(db, tenant.id, ownerId, projectId, certId, {
      reference: newRef,
      title: 'Main certification edited',
      lotId: lot2Id,
      periodStart: day(1, 1),
      periodEnd: day(1, 28),
      notes: 'edited notes',
    });
    certRef = newRef;
    expect(edited.reference).toBe(newRef);
    expect(edited.title).toBe('Main certification edited');
    expect(edited.lotId).toBe(lot2Id);
    expect(edited.notes).toBe('edited notes');
    // Total is not recomputed by an update of header fields.
    expect(edited.totalAmount).toBe('110.0000');
  });

  it('rejects duplicate quantity lines, unknown quantities, duplicate references and empty lines', async () => {
    await expectDomainError(
      createCertification(db, tenant.id, ownerId, projectId, {
        reference: uniq('CERT'),
        title: 'Duplicate lines',
        periodStart: day(0, 1),
        periodEnd: day(0, 31),
        lines: [
          { quantityId: qCert1.id, quantity: '1.0000' },
          { quantityId: qCert1.id, quantity: '2.0000' },
        ],
      }),
      'VALIDATION_FAILED',
      400,
    );

    await expectDomainError(
      createCertification(db, tenant.id, ownerId, projectId, {
        reference: uniq('CERT'),
        title: 'Unknown quantity',
        periodStart: day(0, 1),
        periodEnd: day(0, 31),
        lines: [{ quantityId: newId(), quantity: '1.0000' }],
      }),
      'QUANTITY_NOT_FOUND',
      404,
    );

    await expectDomainError(
      createCertification(db, tenant.id, ownerId, projectId, {
        reference: certRef,
        title: 'Duplicate reference',
        periodStart: day(0, 1),
        periodEnd: day(0, 31),
        lines: [{ quantityId: qCert1.id, quantity: '1.0000' }],
      }),
      'CERTIFICATION_REFERENCE_TAKEN',
      409,
    );

    // No service-level guard exists for empty lines: the batch line insert
    // rejects and the transaction rolls back (no certification persists).
    await expect(
      createCertification(db, tenant.id, ownerId, projectId, {
        reference: uniq('CERTEMPTY'),
        title: 'Empty lines',
        periodStart: day(0, 1),
        periodEnd: day(0, 31),
        lines: [],
      }),
    ).rejects.toThrow();

    await expectDomainError(
      getCertification(db, tenant.id, ownerId, projectId, newId()),
      'CERTIFICATION_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateCertification(db, tenant.id, ownerId, projectId, newId(), { title: 'Missing' }),
      'CERTIFICATION_NOT_FOUND',
      404,
    );
    await expectDomainError(
      transitionCertification(db, tenant.id, ownerId, projectId, newId(), 'submitted'),
      'CERTIFICATION_NOT_FOUND',
      404,
    );
  });

  it('walks draft→submitted→verified→certified, guards every invalid jump and locks edits', async () => {
    for (const target of ['verified', 'certified', 'rejected', 'draft'] as const) {
      await expectDomainError(
        transitionCertification(db, tenant.id, ownerId, projectId, certId, target),
        'CERTIFICATION_NOT_VERIFIABLE',
        409,
      );
    }

    const submitted = await transitionCertification(
      db,
      tenant.id,
      ownerId,
      projectId,
      certId,
      'submitted',
      'submitted note',
    );
    expect(submitted.status).toBe('submitted');
    expect(submitted.notes).toBe('submitted note');

    await expectDomainError(
      updateCertification(db, tenant.id, ownerId, projectId, certId, { title: 'Locked' }),
      'CERTIFICATION_NOT_VERIFIABLE',
      409,
    );
    await expectDomainError(
      transitionCertification(db, tenant.id, ownerId, projectId, certId, 'certified'),
      'CERTIFICATION_NOT_VERIFIABLE',
      409,
    );

    const verified = await transitionCertification(
      db,
      tenant.id,
      verifierId,
      projectId,
      certId,
      'verified',
    );
    expect(verified.status).toBe('verified');
    expect(verified.verifiedBy).toBe(verifierId);
    expect(verified.verifiedAt).not.toBeNull();
    expect(verified.notes).toBe('submitted note');

    await expectDomainError(
      updateCertification(db, tenant.id, ownerId, projectId, certId, { title: 'Locked again' }),
      'CERTIFICATION_NOT_VERIFIABLE',
      409,
    );
    await expectDomainError(
      transitionCertification(db, tenant.id, ownerId, projectId, certId, 'submitted'),
      'CERTIFICATION_NOT_VERIFIABLE',
      409,
    );
    await expectDomainError(
      transitionCertification(db, tenant.id, ownerId, projectId, certId, 'rejected'),
      'CERTIFICATION_NOT_VERIFIABLE',
      409,
    );

    const certified = await transitionCertification(
      db,
      tenant.id,
      ownerId,
      projectId,
      certId,
      'certified',
      'certified note',
    );
    expect(certified.status).toBe('certified');
    expect(certified.notes).toBe('certified note');

    const quantities = await listQuantities(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      search: runId,
    });
    expect(quantities.items.find((q) => q.id === qCert1.id)?.executedQuantity).toBe('10.0000');
    // qCert2 started at 1.0000 executed; certifying 4.0000 more yields 5.0000.
    expect(quantities.items.find((q) => q.id === qCert2.id)?.executedQuantity).toBe('5.0000');

    await expectDomainError(
      transitionCertification(db, tenant.id, ownerId, projectId, certId, 'submitted'),
      'CERTIFICATION_NOT_VERIFIABLE',
      409,
    );

    shared.mainCertId = certId;
    shared.mainCertRef = certRef;
  });

  it('supports rejected→submitted→rejected cycles and editing a rejected certification', async () => {
    const rejected = await createCertification(db, tenant.id, ownerId, projectId, {
      reference: uniq('CERTREJ'),
      title: 'Rejected flow certification',
      periodStart: day(0, 1),
      periodEnd: day(0, 31),
      lines: [{ quantityId: qCert1.id, quantity: '1.0000' }],
    });
    await transitionCertification(db, tenant.id, ownerId, projectId, rejected.id, 'submitted');
    const firstReject = await transitionCertification(
      db,
      tenant.id,
      ownerId,
      projectId,
      rejected.id,
      'rejected',
      'rejected note',
    );
    expect(firstReject.status).toBe('rejected');
    expect(firstReject.notes).toBe('rejected note');

    await expectDomainError(
      transitionCertification(db, tenant.id, ownerId, projectId, rejected.id, 'verified'),
      'CERTIFICATION_NOT_VERIFIABLE',
      409,
    );

    const edited = await updateCertification(db, tenant.id, ownerId, projectId, rejected.id, {
      title: 'Rejected flow edited',
      notes: null,
    });
    expect(edited.title).toBe('Rejected flow edited');
    expect(edited.notes).toBeNull();

    await transitionCertification(db, tenant.id, ownerId, projectId, rejected.id, 'submitted');
    await transitionCertification(db, tenant.id, ownerId, projectId, rejected.id, 'rejected');
    await transitionCertification(db, tenant.id, ownerId, projectId, rejected.id, 'submitted');
    const verified = await transitionCertification(
      db,
      tenant.id,
      ownerId,
      projectId,
      rejected.id,
      'verified',
    );
    expect(verified.status).toBe('verified');

    shared.rejectedFlowId = rejected.id;
  });

  it('lists certifications by status, lot and search, including the empty page', async () => {
    const certId = shared.mainCertId as string;
    const certRef = shared.mainCertRef as string;

    const byStatus = await listCertifications(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      status: 'certified',
    });
    expect(byStatus.items.some((c) => c.id === certId)).toBe(true);
    expect(byStatus.items.every((c) => c.status === 'certified')).toBe(true);

    const bySearch = await listCertifications(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 10,
      search: certRef,
    });
    expect(bySearch.total).toBe(1);

    const byTitle = await listCertifications(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 10,
      search: 'Main certification edited',
    });
    expect(byTitle.items.some((c) => c.id === certId)).toBe(true);

    const byLot = await listCertifications(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      lotId: lot2Id,
    });
    expect(byLot.items.some((c) => c.id === certId)).toBe(true);

    const none = await listCertifications(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 10,
      search: `no-such-cert-${runId}`,
    });
    expect(none.total).toBe(0);
    expect(none.items).toEqual([]);

    const page1 = await listCertifications(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 1,
    });
    const page2 = await listCertifications(db, tenant.id, ownerId, projectId, {
      page: 2,
      pageSize: 1,
    });
    expect(page1.total).toBeGreaterThanOrEqual(2);
    expect(page1.items[0]?.id).not.toBe(page2.items[0]?.id);
    expect(page1.items[0]?.lines.length).toBeGreaterThanOrEqual(0);
  });

  it('computes a rounding-sensitive line amount', async () => {
    const qRound = await createQuantity(db, tenant.id, ownerId, projectId, {
      code: uniq('QR'),
      description: 'Rounding quantity',
      unit: 'unit',
      contractQuantity: '100.0000',
      unitPrice: '3.3333',
      currency: 'MAD',
    });
    const cert = await createCertification(db, tenant.id, ownerId, projectId, {
      reference: uniq('CERTR'),
      title: 'Rounding certification',
      periodStart: day(0, 1),
      periodEnd: day(0, 31),
      lines: [{ quantityId: qRound.id, quantity: '3.0000' }],
    });
    expect(cert.totalAmount).toBe('9.9999');
    expect(cert.lines[0]?.amount).toBe('9.9999');
  });

  it('rejects taking another certification reference through an update', async () => {
    const first = await createCertification(db, tenant.id, ownerId, projectId, {
      reference: uniq('CERTU1'),
      title: 'Update duplicate source',
      periodStart: day(0, 1),
      periodEnd: day(0, 31),
      lines: [{ quantityId: qCert1.id, quantity: '1.0000' }],
    });
    const second = await createCertification(db, tenant.id, ownerId, projectId, {
      reference: uniq('CERTU2'),
      title: 'Update duplicate target',
      periodStart: day(0, 1),
      periodEnd: day(0, 31),
      lines: [{ quantityId: qCert1.id, quantity: '1.0000' }],
    });
    await expectDomainError(
      updateCertification(db, tenant.id, ownerId, projectId, second.id, {
        reference: first.reference,
      }),
      'CERTIFICATION_REFERENCE_TAKEN',
      409,
    );
  });
});

describe('finance statements and retentions', () => {
  let statementId: string;
  let statementRef: string;

  async function makeVerifiedCert(quantityId: string, quantity: string): Promise<string> {
    const cert = await createCertification(db, tenant.id, ownerId, projectId, {
      reference: uniq('CERTV'),
      title: 'Statement source certification',
      periodStart: day(1, 1),
      periodEnd: day(1, 28),
      lines: [{ quantityId, quantity }],
    });
    await transitionCertification(db, tenant.id, ownerId, projectId, cert.id, 'submitted');
    await transitionCertification(db, tenant.id, ownerId, projectId, cert.id, 'verified');
    return cert.id;
  }

  it('creates a statement with retention and discount arithmetic and a held retention', async () => {
    const certId = shared.mainCertId as string;
    statementRef = uniq('ST');
    const statement = await createStatement(db, tenant.id, ownerId, projectId, {
      reference: statementRef,
      periodStart: day(1, 1),
      periodEnd: day(1, 28),
      retentionRate: '10',
      discountAmount: '5.0000',
      certificationIds: [certId],
      notes: 'statement notes',
    });
    statementId = statement.id;
    expect(statement.status).toBe('draft');
    expect(statement.totalWork).toBe('110.0000');
    expect(statement.retentionRate).toBe('10.00');
    expect(statement.retentionAmount).toBe('11.0000');
    expect(statement.discountAmount).toBe('5.0000');
    expect(statement.netAmount).toBe('94.0000');
    expect(statement.approvedBy).toBeNull();
    expect(statement.notes).toBe('statement notes');

    const retentions = await listRetentions(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      status: 'held',
    });
    const mine = retentions.items.find((r) => r.statementId === statementId);
    expect(mine?.amount).toBe('11.0000');
    expect(mine?.currency).toBe('MAD');

    shared.statementId = statementId;
    shared.statementRef = statementRef;
  });

  it('deduplicates certification ids and creates no retention row at a zero rate', async () => {
    const rejectedFlowId = shared.rejectedFlowId as string;
    const before = await listRetentions(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
    });
    const statement = await createStatement(db, tenant.id, ownerId, projectId, {
      reference: uniq('STZERO'),
      periodStart: day(1, 1),
      periodEnd: day(1, 28),
      retentionRate: '0',
      discountAmount: '0',
      certificationIds: [rejectedFlowId, rejectedFlowId],
    });
    // Rejected-flow cert: 1.0000 × 10.0000 = 10.0000, counted once.
    expect(statement.totalWork).toBe('10.0000');
    expect(statement.retentionAmount).toBe('0.0000');
    expect(statement.netAmount).toBe('10.0000');

    const after = await listRetentions(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
    });
    expect(after.total).toBe(before.total);
    expect(after.items.some((r) => r.statementId === statement.id)).toBe(false);
  });

  it('rejects unknown, ineligible and already-included certifications, negative nets and duplicates', async () => {
    const certId = shared.mainCertId as string;

    await expectDomainError(
      createStatement(db, tenant.id, ownerId, projectId, {
        reference: uniq('ST'),
        periodStart: day(1, 1),
        periodEnd: day(1, 28),
        retentionRate: '5',
        discountAmount: '0',
        certificationIds: [newId()],
      }),
      'CERTIFICATION_NOT_FOUND',
      404,
    );

    // A merely submitted certification is not eligible.
    const pending = await createCertification(db, tenant.id, ownerId, projectId, {
      reference: uniq('CERTP'),
      title: 'Pending certification',
      periodStart: day(1, 1),
      periodEnd: day(1, 28),
      lines: [{ quantityId: qCert2.id, quantity: '2.0000' }],
    });
    await transitionCertification(db, tenant.id, ownerId, projectId, pending.id, 'submitted');
    await expectDomainError(
      createStatement(db, tenant.id, ownerId, projectId, {
        reference: uniq('ST'),
        periodStart: day(1, 1),
        periodEnd: day(1, 28),
        retentionRate: '5',
        discountAmount: '0',
        certificationIds: [pending.id],
      }),
      'STATEMENT_CERTIFICATION_NOT_ELIGIBLE',
      409,
    );

    // certId is already included in the first statement.
    await expectDomainError(
      createStatement(db, tenant.id, ownerId, projectId, {
        reference: uniq('ST'),
        periodStart: day(1, 1),
        periodEnd: day(1, 28),
        retentionRate: '5',
        discountAmount: '0',
        certificationIds: [certId],
      }),
      'CERTIFICATION_ALREADY_IN_STATEMENT',
      409,
    );

    const smallCertId = await makeVerifiedCert(qCert2.id, '2.0000'); // 2 × 2.5 = 5.0000
    await expectDomainError(
      createStatement(db, tenant.id, ownerId, projectId, {
        reference: uniq('STNEG'),
        periodStart: day(1, 1),
        periodEnd: day(1, 28),
        retentionRate: '0',
        discountAmount: '999.0000',
        certificationIds: [smallCertId],
      }),
      'VALIDATION_FAILED',
      400,
    );

    await expectDomainError(
      createStatement(db, tenant.id, ownerId, projectId, {
        reference: statementRef,
        periodStart: day(1, 1),
        periodEnd: day(1, 28),
        retentionRate: '0',
        discountAmount: '0',
        certificationIds: [smallCertId],
      }),
      'STATEMENT_REFERENCE_TAKEN',
      409,
    );

    // Empty certification list: no guard, the batch line insert rejects.
    await expect(
      createStatement(db, tenant.id, ownerId, projectId, {
        reference: uniq('STEMPTY'),
        periodStart: day(1, 1),
        periodEnd: day(1, 28),
        retentionRate: '5',
        discountAmount: '0',
        certificationIds: [],
      }),
    ).rejects.toThrow();

    shared.smallCertId = smallCertId;
  });

  it('sums several certifications into one statement', async () => {
    const smallCertId = shared.smallCertId as string;
    const otherCertId = await makeVerifiedCert(qCert1.id, '5.0000'); // 50.0000
    const statement = await createStatement(db, tenant.id, ownerId, projectId, {
      reference: uniq('STMULTI'),
      periodStart: day(1, 1),
      periodEnd: day(1, 28),
      retentionRate: '10',
      discountAmount: '5.5000',
      certificationIds: [smallCertId, otherCertId],
    });
    expect(statement.totalWork).toBe('55.0000');
    expect(statement.retentionAmount).toBe('5.5000');
    expect(statement.netAmount).toBe('44.0000');

    const retentions = await listRetentions(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      status: 'held',
    });
    expect(retentions.items.some((r) => r.statementId === statement.id)).toBe(true);
    shared.multiStatementId = statement.id;
  });

  it('lists statements by search and status and walks every transition branch', async () => {
    const sid = shared.statementId as string;
    const sref = shared.statementRef as string;

    const bySearch = await listStatements(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 10,
      search: sref,
    });
    expect(bySearch.total).toBe(1);

    const none = await listStatements(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 10,
      search: `no-such-statement-${runId}`,
    });
    expect(none.total).toBe(0);

    const drafts = await listStatements(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      status: 'draft',
    });
    expect(drafts.items.some((s) => s.id === sid)).toBe(true);

    await expectDomainError(
      transitionStatement(db, tenant.id, ownerId, projectId, sid, 'approved'),
      'STATEMENT_INVALID_STATUS',
      409,
    );
    await expectDomainError(
      transitionStatement(db, tenant.id, ownerId, projectId, sid, 'paid'),
      'STATEMENT_INVALID_STATUS',
      409,
    );
    await expectDomainError(
      transitionStatement(db, tenant.id, ownerId, projectId, newId(), 'submitted'),
      'STATEMENT_NOT_FOUND',
      404,
    );

    // draft → rejected → submitted → rejected → submitted → approved → paid
    const lifeCertId = await makeVerifiedCert(qCert2.id, '2.0000');
    const life = await createStatement(db, tenant.id, ownerId, projectId, {
      reference: uniq('STLIFE'),
      periodStart: day(1, 1),
      periodEnd: day(1, 28),
      retentionRate: '0',
      discountAmount: '0',
      certificationIds: [lifeCertId],
    });
    expect(
      (await transitionStatement(db, tenant.id, ownerId, projectId, life.id, 'rejected')).status,
    ).toBe('rejected');
    await expectDomainError(
      transitionStatement(db, tenant.id, ownerId, projectId, life.id, 'approved'),
      'STATEMENT_INVALID_STATUS',
      409,
    );
    await transitionStatement(db, tenant.id, ownerId, projectId, life.id, 'submitted');
    await transitionStatement(db, tenant.id, ownerId, projectId, life.id, 'rejected');
    await transitionStatement(db, tenant.id, ownerId, projectId, life.id, 'submitted');
    const approved = await transitionStatement(
      db,
      tenant.id,
      verifierId,
      projectId,
      life.id,
      'approved',
    );
    expect(approved.approvedBy).toBe(verifierId);
    expect(approved.approvedAt).not.toBeNull();
    await expectDomainError(
      transitionStatement(db, tenant.id, ownerId, projectId, life.id, 'submitted'),
      'STATEMENT_INVALID_STATUS',
      409,
    );
    expect(
      (await transitionStatement(db, tenant.id, ownerId, projectId, life.id, 'paid')).status,
    ).toBe('paid');
    await expectDomainError(
      transitionStatement(db, tenant.id, ownerId, projectId, life.id, 'submitted'),
      'STATEMENT_INVALID_STATUS',
      409,
    );

    // Main statement: draft → submitted → approved → paid
    await transitionStatement(db, tenant.id, ownerId, projectId, sid, 'submitted');
    await transitionStatement(db, tenant.id, ownerId, projectId, sid, 'approved');
    expect((await transitionStatement(db, tenant.id, ownerId, projectId, sid, 'paid')).status).toBe(
      'paid',
    );
  });

  it('releases retentions with and without a note and guards double release', async () => {
    const sid = shared.statementId as string;
    const held = await listRetentions(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      status: 'held',
    });
    const mine = held.items.find((r) => r.statementId === sid);
    expect(mine).toBeTruthy();
    const retentionId = mine?.id as string;

    const released = await releaseRetention(
      db,
      tenant.id,
      ownerId,
      projectId,
      retentionId,
      'released note',
    );
    expect(released.status).toBe('released');
    expect(released.releasedBy).toBe(ownerId);
    expect(released.releasedAt).not.toBeNull();
    expect(released.notes).toBe('released note');

    await expectDomainError(
      releaseRetention(db, tenant.id, ownerId, projectId, retentionId),
      'RETENTION_ALREADY_RELEASED',
      409,
    );
    await expectDomainError(
      releaseRetention(db, tenant.id, ownerId, projectId, newId()),
      'RETENTION_NOT_FOUND',
      404,
    );

    // Release without a note keeps the previously stored (null) notes.
    const multiId = shared.multiStatementId as string;
    const multiHeld = await listRetentions(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      status: 'held',
    });
    const multi = multiHeld.items.find((r) => r.statementId === multiId);
    expect(multi).toBeTruthy();
    const released2 = await releaseRetention(
      db,
      tenant.id,
      ownerId,
      projectId,
      multi?.id as string,
    );
    expect(released2.status).toBe('released');
    expect(released2.notes).toBeNull();

    const paged = await listRetentions(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 1,
    });
    expect(paged.total).toBeGreaterThanOrEqual(2);
    expect(paged.items).toHaveLength(1);
  });
});

describe('finance invoices and payments', () => {
  let invoiceId: string;
  let invoiceRef: string;

  it('creates invoices with full and minimal fields and rejects bad references', async () => {
    const sid = shared.statementId as string;
    invoiceRef = uniq('INV');
    const full = await createInvoice(db, tenant.id, ownerId, projectId, {
      stakeholderId,
      statementId: sid,
      reference: invoiceRef,
      title: `Full invoice ${runId}`,
      invoiceDate: day(1, 28),
      dueDate: day(2, 15),
      amount: '94.0000',
      currency: 'MAD',
      status: 'approved',
      notes: 'full invoice notes',
    });
    expect(full.status).toBe('approved');
    expect(full.statementId).toBe(sid);
    expect(full.dueDate).not.toBeNull();

    const minimal = await createInvoice(db, tenant.id, ownerId, projectId, {
      stakeholderId,
      reference: uniq('INV'),
      title: 'Minimal invoice',
      invoiceDate: day(1, 28),
      amount: '100.0000',
      currency: 'MAD',
    });
    invoiceId = minimal.id;
    expect(minimal.status).toBe('received');
    expect(minimal.statementId).toBeNull();
    expect(minimal.dueDate).toBeNull();
    expect(minimal.notes).toBeNull();

    await expectDomainError(
      createInvoice(db, tenant.id, ownerId, projectId, {
        stakeholderId,
        reference: invoiceRef,
        title: 'Duplicate',
        invoiceDate: day(1, 28),
        amount: '1.0000',
        currency: 'MAD',
      }),
      'INVOICE_REFERENCE_TAKEN',
      409,
    );
    await expectDomainError(
      createInvoice(db, tenant.id, ownerId, projectId, {
        stakeholderId: newId(),
        reference: uniq('INV'),
        title: 'Unknown stakeholder',
        invoiceDate: day(1, 28),
        amount: '1.0000',
        currency: 'MAD',
      }),
      'STAKEHOLDER_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createInvoice(db, tenant.id, ownerId, projectId, {
        stakeholderId,
        statementId: newId(),
        reference: uniq('INV'),
        title: 'Unknown statement',
        invoiceDate: day(1, 28),
        amount: '1.0000',
        currency: 'MAD',
      }),
      'STATEMENT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createInvoice(db, tenant.id, ownerId, newId(), {
        stakeholderId,
        reference: uniq('INV'),
        title: 'Unknown project',
        invoiceDate: day(1, 28),
        amount: '1.0000',
        currency: 'MAD',
      }),
      'PROJECT_NOT_FOUND',
      404,
    );

    shared.invoiceRef = invoiceRef;
    shared.fullInvoiceId = full.id;
  });

  it('updates every invoice field including clearing statement and due date', async () => {
    const sid = shared.statementId as string;
    const newRef = uniq('INVNEW');
    const updated = await updateInvoice(db, tenant.id, ownerId, projectId, invoiceId, {
      stakeholderId: stakeholder2Id,
      statementId: sid,
      reference: newRef,
      title: 'Updated invoice',
      invoiceDate: day(1, 10),
      dueDate: day(2, 1),
      amount: '100.0000',
      currency: 'EUR',
      status: 'draft',
      notes: 'updated notes',
    });
    expect(updated.stakeholderId).toBe(stakeholder2Id);
    expect(updated.reference).toBe(newRef);
    expect(updated.currency).toBe('EUR');
    expect(updated.status).toBe('draft');
    invoiceRef = newRef;

    const cleared = await updateInvoice(db, tenant.id, ownerId, projectId, invoiceId, {
      statementId: null,
      dueDate: null,
      currency: 'MAD',
      status: 'received',
      notes: null,
    });
    expect(cleared.statementId).toBeNull();
    expect(cleared.dueDate).toBeNull();
    expect(cleared.notes).toBeNull();
    expect(cleared.amount).toBe('100.0000');

    const fullInvoiceId = shared.fullInvoiceId as string;
    const untouched = await updateInvoice(db, tenant.id, ownerId, projectId, fullInvoiceId, {});
    expect(untouched.amount).toBe('94.0000');

    const fullInvoiceRef = shared.invoiceRef as string;
    await expectDomainError(
      updateInvoice(db, tenant.id, ownerId, projectId, invoiceId, { reference: fullInvoiceRef }),
      'INVOICE_REFERENCE_TAKEN',
      409,
    );
    await expectDomainError(
      updateInvoice(db, tenant.id, ownerId, projectId, invoiceId, {
        stakeholderId: newId(),
      }),
      'STAKEHOLDER_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateInvoice(db, tenant.id, ownerId, projectId, invoiceId, { statementId: newId() }),
      'STATEMENT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateInvoice(db, tenant.id, ownerId, projectId, newId(), { title: 'Missing' }),
      'INVOICE_NOT_FOUND',
      404,
    );

    shared.invoiceRefNew = invoiceRef;
  });

  it('lists invoices by status, stakeholder and search', async () => {
    const byStatus = await listInvoices(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      status: 'received',
    });
    expect(byStatus.items.some((i) => i.id === invoiceId)).toBe(true);

    const byStakeholder = await listInvoices(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      stakeholderId: stakeholder2Id,
    });
    expect(byStakeholder.items.some((i) => i.id === invoiceId)).toBe(true);
    expect(byStakeholder.items.every((i) => i.stakeholderId === stakeholder2Id)).toBe(true);

    const bySearch = await listInvoices(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 10,
      search: 'Full invoice',
    });
    expect(bySearch.total).toBeGreaterThanOrEqual(1);

    const none = await listInvoices(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 10,
      search: `no-such-invoice-${runId}`,
    });
    expect(none.total).toBe(0);

    const page1 = await listInvoices(db, tenant.id, ownerId, projectId, { page: 1, pageSize: 1 });
    const page2 = await listInvoices(db, tenant.id, ownerId, projectId, { page: 2, pageSize: 1 });
    expect(page1.items[0]?.id).not.toBe(page2.items[0]?.id);
  });

  it('applies partial, pending, failed and exact-completion payments', async () => {
    const pending = await createPayment(db, tenant.id, ownerId, projectId, {
      invoiceId,
      reference: uniq('PAYPEND'),
      paymentDate: day(1, 28),
      amount: '150.0000',
      currency: 'MAD',
      method: 'cash',
      status: 'pending',
      notes: 'pending over amount',
    });
    expect(pending.status).toBe('pending');
    expect(pending.method).toBe('cash');

    const failed = await createPayment(db, tenant.id, ownerId, projectId, {
      invoiceId,
      reference: uniq('PAYFAIL'),
      paymentDate: day(1, 28),
      amount: '150.0000',
      currency: 'MAD',
      method: 'other',
      status: 'failed',
    });
    expect(failed.status).toBe('failed');

    const firstRef = uniq('PAY');
    const first = await createPayment(db, tenant.id, ownerId, projectId, {
      invoiceId,
      reference: firstRef,
      paymentDate: day(1, 28),
      amount: '60.0000',
      currency: 'MAD',
    });
    expect(first.status).toBe('completed');
    expect(first.method).toBe('bank_transfer');

    await expectDomainError(
      createPayment(db, tenant.id, ownerId, projectId, {
        invoiceId,
        reference: uniq('PAYOVER'),
        paymentDate: day(1, 28),
        amount: '40.0001',
        currency: 'MAD',
      }),
      'PAYMENT_EXCEEDS_INVOICE',
      409,
    );

    const second = await createPayment(db, tenant.id, ownerId, projectId, {
      invoiceId,
      reference: uniq('PAY'),
      paymentDate: day(1, 28),
      amount: '40.0000',
      currency: 'MAD',
      method: 'cheque',
      notes: 'final instalment',
    });
    expect(second.status).toBe('completed');

    const invoices = await listInvoices(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 10,
      search: shared.invoiceRefNew as string,
    });
    expect(invoices.items[0]?.status).toBe('paid');

    await expectDomainError(
      createPayment(db, tenant.id, ownerId, projectId, {
        invoiceId,
        reference: uniq('PAYLATE'),
        paymentDate: day(1, 28),
        amount: '1.0000',
        currency: 'MAD',
      }),
      'PAYMENT_EXCEEDS_INVOICE',
      409,
    );

    await expectDomainError(
      createPayment(db, tenant.id, ownerId, projectId, {
        invoiceId,
        reference: firstRef,
        paymentDate: day(1, 28),
        amount: '1.0000',
        currency: 'MAD',
        status: 'pending',
      }),
      'PAYMENT_REFERENCE_TAKEN',
      409,
    );

    await expectDomainError(
      createPayment(db, tenant.id, ownerId, projectId, {
        invoiceId: newId(),
        reference: uniq('PAY'),
        paymentDate: day(1, 28),
        amount: '1.0000',
        currency: 'MAD',
      }),
      'INVOICE_NOT_FOUND',
      404,
    );

    shared.firstPayRef = firstRef;
  });

  it('lists payments by status, invoice and search', async () => {
    const byInvoice = await listPayments(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      invoiceId,
    });
    expect(byInvoice.total).toBeGreaterThanOrEqual(4);
    expect(byInvoice.items.every((p) => p.invoiceId === invoiceId)).toBe(true);

    const pending = await listPayments(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      status: 'pending',
      invoiceId,
    });
    expect(pending.items).toHaveLength(1);
    expect(pending.items[0]?.status).toBe('pending');

    const failedList = await listPayments(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      status: 'failed',
      invoiceId,
    });
    expect(failedList.items).toHaveLength(1);

    const bySearch = await listPayments(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 10,
      search: shared.firstPayRef as string,
    });
    expect(bySearch.total).toBe(1);

    const none = await listPayments(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 10,
      search: `no-such-payment-${runId}`,
    });
    expect(none.total).toBe(0);

    const page1 = await listPayments(db, tenant.id, ownerId, projectId, { page: 1, pageSize: 2 });
    const page2 = await listPayments(db, tenant.id, ownerId, projectId, { page: 2, pageSize: 2 });
    expect(page1.items).toHaveLength(2);
    expect(page1.items[0]?.id).not.toBe(page2.items[0]?.id);
  });
});

describe('finance penalties and material catalog', () => {
  it('creates, lists and updates penalties including contract clearing', async () => {
    const reason = `Late delivery penalty ${runId}`;
    const full = await createPenalty(db, tenant.id, ownerId, projectId, {
      contractId,
      stakeholderId,
      reference: uniq('PEN'),
      reason,
      amount: '15.0000',
      currency: 'MAD',
      appliedDate: day(1, 15),
      status: 'applied',
      notes: 'penalty notes',
    });
    expect(full.status).toBe('applied');
    expect(full.contractId).toBe(contractId);

    const minimal = await createPenalty(db, tenant.id, ownerId, projectId, {
      stakeholderId,
      reference: uniq('PEN'),
      reason: 'Minimal penalty',
      amount: '5.0000',
      currency: 'MAD',
      appliedDate: day(1, 16),
    });
    expect(minimal.status).toBe('draft');
    expect(minimal.contractId).toBeNull();
    expect(minimal.notes).toBeNull();

    await expectDomainError(
      createPenalty(db, tenant.id, ownerId, projectId, {
        stakeholderId,
        reference: full.reference,
        reason: 'Duplicate',
        amount: '1.0000',
        currency: 'MAD',
        appliedDate: day(1, 17),
      }),
      'PENALTY_REFERENCE_TAKEN',
      409,
    );
    await expectDomainError(
      createPenalty(db, tenant.id, ownerId, projectId, {
        contractId: newId(),
        stakeholderId,
        reference: uniq('PEN'),
        reason: 'Unknown contract',
        amount: '1.0000',
        currency: 'MAD',
        appliedDate: day(1, 17),
      }),
      'CONTRACT_NOT_FOUND',
      404,
    );

    const updated = await updatePenalty(db, tenant.id, ownerId, projectId, minimal.id, {
      contractId,
      stakeholderId: stakeholder2Id,
      reference: uniq('PENNEW'),
      reason: 'Updated penalty reason',
      amount: '20.0000',
      currency: 'EUR',
      appliedDate: day(2, 1),
      status: 'waived',
      notes: 'waived notes',
    });
    expect(updated.stakeholderId).toBe(stakeholder2Id);
    expect(updated.amount).toBe('20.0000');
    expect(updated.status).toBe('waived');

    const cleared = await updatePenalty(db, tenant.id, ownerId, projectId, minimal.id, {
      contractId: null,
      notes: null,
      currency: 'MAD',
      status: 'applied',
    });
    expect(cleared.contractId).toBeNull();
    expect(cleared.notes).toBeNull();

    const untouched = await updatePenalty(db, tenant.id, ownerId, projectId, full.id, {});
    expect(untouched.reference).toBe(full.reference);

    await expectDomainError(
      updatePenalty(db, tenant.id, ownerId, projectId, minimal.id, {
        reference: full.reference,
      }),
      'PENALTY_REFERENCE_TAKEN',
      409,
    );
    await expectDomainError(
      updatePenalty(db, tenant.id, ownerId, projectId, minimal.id, { contractId: newId() }),
      'CONTRACT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updatePenalty(db, tenant.id, ownerId, projectId, newId(), { reason: 'Missing' }),
      'PENALTY_NOT_FOUND',
      404,
    );

    const byStatus = await listPenalties(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      status: 'applied',
    });
    expect(byStatus.items.some((p) => p.id === full.id)).toBe(true);

    const byStakeholder = await listPenalties(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      stakeholderId: stakeholder2Id,
    });
    expect(byStakeholder.items.some((p) => p.id === minimal.id)).toBe(true);
    expect(byStakeholder.items.every((p) => p.stakeholderId === stakeholder2Id)).toBe(true);

    const bySearch = await listPenalties(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 10,
      search: reason,
    });
    expect(bySearch.total).toBe(1);

    const byRef = await listPenalties(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 1,
      search: full.reference,
    });
    expect(byRef.items[0]?.id).toBe(full.id);

    const none = await listPenalties(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 10,
      search: `no-such-penalty-${runId}`,
    });
    expect(none.total).toBe(0);

    const page1 = await listPenalties(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 1,
    });
    const page2 = await listPenalties(db, tenant.id, ownerId, projectId, {
      page: 2,
      pageSize: 1,
    });
    expect(page1.items[0]?.id).not.toBe(page2.items[0]?.id);
  });

  it('lists the material catalog ordered by name and scoped to the project', async () => {
    const sand = await createMaterial(db, tenant.id, ownerId, projectId, {
      code: uniq('MAT'),
      name: `Zulu aggregates ${runId}`,
      unit: 't',
      unitCost: '100.0000',
      currency: 'MAD',
    });
    const cement = await createMaterial(db, tenant.id, ownerId, projectId, {
      code: uniq('MAT'),
      name: `Alpha cement ${runId}`,
      unit: 'bag',
      currency: 'MAD',
    });
    expect(cement.unitCost).toBe('0.0000');

    const catalog = await listMaterialCatalog(db, tenant.id, ownerId, projectId);
    const mine = catalog.filter((m) => m.id === sand.id || m.id === cement.id);
    expect(mine).toHaveLength(2);
    expect(mine[0]?.name).toBe(cement.name);
    expect(mine[0]).toEqual(
      expect.objectContaining({ id: cement.id, code: cement.code, unit: 'bag' }),
    );
    expect(mine[1]?.name).toBe(sand.name);

    const empty = await listMaterialCatalog(db, tenant.id, ownerId, emptyProjectId);
    expect(empty).toEqual([]);

    await expectDomainError(
      listMaterialCatalog(db, tenant.id, ownerId, newId()),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      listMaterialCatalog(db, tenantB.id, ownerBId, projectId),
      'PROJECT_NOT_FOUND',
      404,
    );
    expect(projectBId).toBeTruthy();
  });
});
