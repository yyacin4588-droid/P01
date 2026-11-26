import { DomainError, newId } from '@p01/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { users } from '../src/schema';
import {
  getArchitectureDashboard,
  getQualityDashboard,
} from '../src/services/dashboard';
import {
  createDocument,
  createDocumentVersion,
  createDocumentVisa,
  createFileRecord,
  markFileScanResult,
} from '../src/services/documents';
import {
  createLabTest,
  createSnag,
  deleteLabTest,
  getLabTest,
  listLabTests,
  updateLabTest,
} from '../src/services/field';
import { createStakeholder } from '../src/services/parties';
import {
  createBuilding,
  createFloor,
  createRoom,
} from '../src/services/project-structure';
import { createProject } from '../src/services/projects';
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
      name: `P2 quality ${label}`,
      email: `p2-quality-${label}-${runId}@p01.test`,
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

async function createCleanFile(
  tenantId: string,
  userId: string,
  projectId: string,
  originalName: string,
): Promise<string> {
  const file = await createFileRecord(db, {
    tenantId,
    projectId,
    userId,
    storageKey: `test/${runId}/${newId()}/${originalName}`,
    originalName,
    contentType: 'application/pdf',
    sizeBytes: 2048,
  });
  await markFileScanResult(db, tenantId, userId, projectId, file.id, {
    scanStatus: 'clean',
    checksumSha256: newId().replace(/-/g, '').padEnd(64, 'a').slice(0, 64),
    scanMessage: 'P2 quality test fixture',
  });
  return file.id;
}

let ownerA: string;
let ownerB: string;
let tenantA: TenantRecord;
let tenantB: TenantRecord;
let projectAId: string;
let designProjectId: string;
let stakeholderId: string;
let buildingId: string;

beforeAll(async () => {
  ownerA = await createUser('owner-a');
  ownerB = await createUser('owner-b');

  tenantA = await createTenant(db, {
    userId: ownerA,
    name: `P2 Quality Alpha ${runId}`,
    slug: `p2-quality-alpha-${runId}`,
    defaultLocale: 'fr',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });
  tenantB = await createTenant(db, {
    userId: ownerB,
    name: `P2 Quality Beta ${runId}`,
    slug: `p2-quality-beta-${runId}`,
    defaultLocale: 'ar',
    currency: 'EUR',
    timezone: 'Europe/Paris',
  });

  const project = await createProject(db, tenantA.id, ownerA, {
    code: `P2Q-A-${runId}`,
    name: 'P2 quality project',
    status: 'execution',
    currency: 'MAD',
  });
  projectAId = project.id;

  const designProject = await createProject(db, tenantA.id, ownerA, {
    code: `P2Q-D-${runId}`,
    name: 'P2 design project',
    status: 'design',
    currency: 'MAD',
  });
  designProjectId = designProject.id;
  expect(designProjectId).toBeTruthy();

  const stakeholder = await createStakeholder(db, tenantA.id, ownerA, {
    code: `SN-${runId}`,
    name: 'Alpha façades',
    type: 'subcontractor',
  });
  stakeholderId = stakeholder.id;

  const building = await createBuilding(db, tenantA.id, ownerA, projectAId, {
    code: 'B1',
    name: 'Bâtiment principal',
  });
  buildingId = building.id;
});

afterAll(async () => {
  await db.close();
});

describe('laboratory test services', () => {
  it('records, filters and updates a laboratory test', async () => {
    const created = await createLabTest(db, tenantA.id, ownerA, projectAId, {
      reference: `LAB-${runId}`,
      title: 'Concrete cube compressive strength',
      testType: 'concrete',
      sampleReference: 'S-01',
      sampledAt: new Date(Date.UTC(2026, 1, 1)),
      testedAt: new Date(Date.UTC(2026, 1, 3)),
      result: 'pending',
      measurements: [
        {
          label: 'Compressive strength',
          value: '32.5',
          unit: 'MPa',
          requirement: '>= 25 MPa',
          compliant: true,
        },
      ],
      buildingId,
    });
    expect(created.testType).toBe('concrete');
    expect(created.result).toBe('pending');
    expect(created.measurements).toHaveLength(1);
    expect(created.buildingId).toBe(buildingId);

    const listed = await listLabTests(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: `LAB-${runId}`,
      testType: 'concrete',
    });
    expect(listed.total).toBe(1);
    expect(listed.items[0]?.id).toBe(created.id);

    const updated = await updateLabTest(db, tenantA.id, ownerA, projectAId, created.id, {
      result: 'pass',
      notes: 'Compliant with the specification',
    });
    expect(updated.result).toBe('pass');
    expect(updated.notes).toBe('Compliant with the specification');
  });

  it('locks tests with a recorded result and deletes pending tests', async () => {
    const completed = await createLabTest(db, tenantA.id, ownerA, projectAId, {
      reference: `LAB-PASS-${runId}`,
      title: 'Steel tensile test',
      testType: 'steel',
      result: 'pass',
    });
    await expectDomainError(
      deleteLabTest(db, tenantA.id, ownerA, projectAId, completed.id),
      'LAB_TEST_LOCKED',
      409,
    );

    const pending = await createLabTest(db, tenantA.id, ownerA, projectAId, {
      reference: `LAB-PENDING-${runId}`,
      title: 'Soil compaction sample',
      testType: 'soil',
      result: 'pending',
    });
    await deleteLabTest(db, tenantA.id, ownerA, projectAId, pending.id);
    await expectDomainError(
      getLabTest(db, tenantA.id, ownerA, projectAId, pending.id),
      'LAB_TEST_NOT_FOUND',
      404,
    );
  });

  it('rejects duplicate references and keeps tenants isolated', async () => {
    await expectDomainError(
      createLabTest(db, tenantA.id, ownerA, projectAId, {
        reference: `LAB-${runId}`,
        title: 'Duplicate reference',
        testType: 'concrete',
      }),
      'LAB_TEST_REFERENCE_TAKEN',
      409,
    );

    await expectDomainError(
      listLabTests(db, tenantB.id, ownerB, projectAId, { page: 1, pageSize: 20 }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });
});

describe('quality dashboard company grouping', () => {
  it('groups réserves by responsible company', async () => {
    const snag = await createSnag(db, tenantA.id, ownerA, projectAId, {
      reference: `RES-COMP-${runId}`,
      title: 'Enduit façade nord',
      priority: 'medium',
      stakeholderId,
    });
    expect(snag.stakeholderId).toBe(stakeholderId);

    const dashboard = await getQualityDashboard(db, tenantA.id, ownerA, projectAId);
    expect(
      dashboard.snagsByCompany.some(
        (group) => group.id === stakeholderId && group.name === 'Alpha façades' && group.count >= 1,
      ),
    ).toBe(true);
  });
});

describe('architecture dashboard services', () => {
  it('computes plan production, visas and designed area', async () => {
    const floor = await createFloor(db, tenantA.id, ownerA, projectAId, {
      buildingId,
      code: 'RDC',
      name: 'Rez-de-chaussée',
      level: 0,
    });
    await createRoom(db, tenantA.id, ownerA, projectAId, {
      floorId: floor.id,
      code: 'L01',
      name: 'Accueil',
      area: '125.5000',
    });

    const approvedFile = await createCleanFile(
      tenantA.id,
      ownerA,
      projectAId,
      'plan-approved.pdf',
    );
    const approved = await createDocument(db, tenantA.id, ownerA, projectAId, {
      code: `PLAN-A-${runId}`,
      title: 'Plan architectural RDC',
      type: 'plan',
      planType: 'floor_plan',
      buildingId,
    });
    const approvedVersion = await createDocumentVersion(
      db,
      tenantA.id,
      ownerA,
      projectAId,
      approved.id,
      { fileId: approvedFile, revision: 'A' },
    );
    await createDocumentVisa(db, tenantA.id, ownerA, projectAId, approved.id, {
      documentVersionId: approvedVersion.id,
      decision: 'approved',
    });

    const rejectedFile = await createCleanFile(
      tenantA.id,
      ownerA,
      projectAId,
      'plan-rejected.pdf',
    );
    const rejected = await createDocument(db, tenantA.id, ownerA, projectAId, {
      code: `PLAN-R-${runId}`,
      title: 'Plan architectural étage 1',
      type: 'plan',
      planType: 'floor_plan',
    });
    const rejectedVersion = await createDocumentVersion(
      db,
      tenantA.id,
      ownerA,
      projectAId,
      rejected.id,
      { fileId: rejectedFile, revision: 'A' },
    );
    await createDocumentVisa(db, tenantA.id, ownerA, projectAId, rejected.id, {
      documentVersionId: rejectedVersion.id,
      decision: 'rejected',
    });

    const dashboard = await getArchitectureDashboard(db, tenantA.id, ownerA, projectAId);
    expect(dashboard.projectsInDesign).toBe(1);
    expect(dashboard.plansTotal).toBe(2);
    expect(dashboard.plansApproved).toBe(1);
    expect(dashboard.plansRejected).toBe(1);
    expect(dashboard.plansAwaitingRevision).toBe(1);
    expect(dashboard.revisionsCount).toBe(2);
    expect(dashboard.designedArea).toBe(125.5);
    expect(dashboard.designProgress).toBe(50);
    expect(dashboard.coordinationAlerts).toBeGreaterThanOrEqual(1);
  });
});
