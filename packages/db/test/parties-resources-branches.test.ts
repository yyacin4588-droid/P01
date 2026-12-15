import { DomainError, newId } from '@p01/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { users } from '../src/schema';
import {
  createContract,
  createStakeholder,
  getContract,
  getStakeholder,
  listContracts,
  listStakeholders,
  loadContractRow,
  loadStakeholderRow,
  updateContract,
  updateStakeholder,
} from '../src/services/parties';
import {
  createBuilding,
  createFloor,
  createLot,
  createRoom,
} from '../src/services/project-structure';
import { createProject } from '../src/services/projects';
import {
  createEquipment,
  createMaterial,
  createStockItem,
  createStockMovement,
  createWorkforce,
  listEquipment,
  listMaterials,
  listStockItems,
  listStockMovements,
  listWorkforce,
  updateEquipment,
  updateMaterial,
  updateStockItem,
  updateWorkforce,
} from '../src/services/resources';
import { createTenant, type TenantRecord } from '../src/services/tenants';

const appDatabaseUrl = process.env.DATABASE_URL;
const authDatabaseUrl = process.env.AUTH_DATABASE_URL;
if (!appDatabaseUrl || !authDatabaseUrl) {
  throw new Error('DATABASE_URL and AUTH_DATABASE_URL must be configured for tests');
}

const db = new Database({ appDatabaseUrl, authDatabaseUrl, maxConnections: 4 });
const runId = newId().replace(/-/g, '').slice(0, 12);
let counter = 0;

function uniqueRef(prefix: string): string {
  counter += 1;
  return `${prefix}-${runId}-${counter}`;
}

async function createUser(label: string): Promise<string> {
  const [created] = await db.auth
    .insert(users)
    .values({
      name: `Parties resources branches ${label}`,
      email: `parties-resources-branches-${label}-${runId}@p01.test`,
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

async function expectRejection(action: Promise<unknown>): Promise<void> {
  let failure: unknown;
  try {
    await action;
  } catch (error) {
    failure = error;
  }
  expect(failure).toBeTruthy();
}

const jan = (day: number): Date => new Date(Date.UTC(2026, 0, day, 10, 0, 0));
const janDay = (day: number): Date => new Date(Date.UTC(2026, 0, day));

let ownerA: string;
let ownerB: string;
let tenantA: TenantRecord;
let tenantB: TenantRecord;
let projectAId: string;

beforeAll(async () => {
  ownerA = await createUser('owner-a');
  ownerB = await createUser('owner-b');

  tenantA = await createTenant(db, {
    userId: ownerA,
    name: `Parties Resources Alpha ${runId}`,
    slug: `parties-resources-alpha-${runId}`,
    defaultLocale: 'fr',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });
  tenantB = await createTenant(db, {
    userId: ownerB,
    name: `Parties Resources Beta ${runId}`,
    slug: `parties-resources-beta-${runId}`,
    defaultLocale: 'ar',
    currency: 'EUR',
    timezone: 'Europe/Paris',
  });

  const projectA = await createProject(db, tenantA.id, ownerA, {
    code: `PR-A-${runId}`,
    name: 'Parties and resources branches project',
    status: 'execution',
    currency: 'MAD',
  });
  projectAId = projectA.id;

  const building = await createBuilding(db, tenantA.id, ownerA, projectAId, {
    code: 'B1',
    name: 'Main building',
    floorCount: 3,
  });
  const floor = await createFloor(db, tenantA.id, ownerA, projectAId, {
    buildingId: building.id,
    code: 'RDC',
    name: 'Ground floor',
    level: 0,
  });
  await createRoom(db, tenantA.id, ownerA, projectAId, {
    floorId: floor.id,
    code: 'R-102',
    name: 'Storage room',
  });
  await createLot(db, tenantA.id, ownerA, projectAId, {
    code: 'LOT-PR',
    name: 'Resources lot',
    category: 'Genie civil',
  });
});

afterAll(async () => {
  await db.close();
});

async function stockQuantity(stockItemId: string): Promise<string> {
  const page = await listStockItems(db, tenantA.id, ownerA, projectAId, {
    page: 1,
    pageSize: 100,
  });
  const item = page.items.find((row) => row.id === stockItemId);
  if (!item) {
    throw new Error('Stock item missing from listing');
  }
  return item.quantity;
}

describe('stakeholders', () => {
  it('creates a stakeholder with defaults when optional fields are absent', async () => {
    const stakeholder = await createStakeholder(db, tenantA.id, ownerA, {
      code: uniqueRef('STK-MIN'),
      name: 'Minimal stakeholder',
    });
    expect(stakeholder.type).toBe('contractor');
    expect(stakeholder.isActive).toBe(true);
    expect(stakeholder.legalId).toBeNull();
    expect(stakeholder.contactName).toBeNull();
    expect(stakeholder.email).toBeNull();
    expect(stakeholder.phone).toBeNull();
    expect(stakeholder.address).toBeNull();
    expect(stakeholder.notes).toBeNull();
    expect(stakeholder.tenantId).toBe(tenantA.id);
  });

  it('creates a stakeholder with every optional field including inactive flag', async () => {
    const stakeholder = await createStakeholder(db, tenantA.id, ownerA, {
      code: uniqueRef('STK-FULL'),
      name: 'Full stakeholder SARL',
      type: 'supplier',
      legalId: 'RC-9999',
      contactName: 'Sara Amrani',
      email: 'sara@example.test',
      phone: '+212600000000',
      address: '12 Rueimen Avenue, Casablanca',
      notes: 'Framework supplier',
      isActive: false,
    });
    expect(stakeholder.type).toBe('supplier');
    expect(stakeholder.legalId).toBe('RC-9999');
    expect(stakeholder.contactName).toBe('Sara Amrani');
    expect(stakeholder.email).toBe('sara@example.test');
    expect(stakeholder.phone).toBe('+212600000000');
    expect(stakeholder.address).toBe('12 Rueimen Avenue, Casablanca');
    expect(stakeholder.notes).toBe('Framework supplier');
    expect(stakeholder.isActive).toBe(false);
  });

  it('rejects duplicate stakeholder codes case-insensitively', async () => {
    const code = uniqueRef('STK-DUP');
    await createStakeholder(db, tenantA.id, ownerA, { code, name: 'Original stakeholder' });
    await expectDomainError(
      createStakeholder(db, tenantA.id, ownerA, {
        code: code.toLowerCase(),
        name: 'Duplicate stakeholder',
      }),
      'STAKEHOLDER_CODE_TAKEN',
      409,
    );
  });

  it('gets a stakeholder, loads its row directly and reports missing or cross-tenant rows', async () => {
    const created = await createStakeholder(db, tenantA.id, ownerA, {
      code: uniqueRef('STK-GET'),
      name: 'Fetchable stakeholder',
      type: 'laboratory',
    });
    const fetched = await getStakeholder(db, tenantA.id, ownerA, created.id);
    expect(fetched.id).toBe(created.id);
    expect(fetched.type).toBe('laboratory');

    await db.withTenant(tenantA.id, ownerA, async (tx) => {
      const row = await loadStakeholderRow(tx, tenantA.id, created.id);
      expect(row.id).toBe(created.id);
      expect(row.code).toBe(created.code);
      await expectDomainError(
        loadStakeholderRow(tx, tenantA.id, newId()),
        'STAKEHOLDER_NOT_FOUND',
        404,
      );
    });

    await expectDomainError(
      getStakeholder(db, tenantA.id, ownerA, newId()),
      'STAKEHOLDER_NOT_FOUND',
      404,
    );
    await expectDomainError(
      getStakeholder(db, tenantB.id, ownerB, created.id),
      'STAKEHOLDER_NOT_FOUND',
      404,
    );
  });

  it('lists stakeholders filtered by type, active flag and search with pagination', async () => {
    const token = `STK${runId}`;
    const alpha = await createStakeholder(db, tenantA.id, ownerA, {
      code: uniqueRef('STK-LIST-A'),
      name: `${token} Alpha Contractor`,
      type: 'contractor',
      contactName: 'Alpha Contact',
      isActive: true,
    });
    await createStakeholder(db, tenantA.id, ownerA, {
      code: uniqueRef('STK-LIST-B'),
      name: `${token} Beta Supplier`,
      type: 'supplier',
      contactName: `${token} Unique Contact`,
      isActive: false,
    });
    const gamma = await createStakeholder(db, tenantA.id, ownerA, {
      code: uniqueRef('STK-LIST-C'),
      name: `${token} Gamma Bet`,
      type: 'bet',
      isActive: true,
    });

    const searched = await listStakeholders(db, tenantA.id, ownerA, {
      page: 1,
      pageSize: 20,
      search: token,
    });
    expect(searched.total).toBe(3);

    const byType = await listStakeholders(db, tenantA.id, ownerA, {
      page: 1,
      pageSize: 20,
      search: token,
      type: 'bet',
    });
    expect(byType.items.map((row) => row.id)).toEqual([gamma.id]);

    const activeOnly = await listStakeholders(db, tenantA.id, ownerA, {
      page: 1,
      pageSize: 20,
      search: token,
      active: true,
    });
    expect(activeOnly.total).toBe(2);
    expect(activeOnly.items.map((row) => row.id).sort()).toEqual([alpha.id, gamma.id].sort());

    const inactiveOnly = await listStakeholders(db, tenantA.id, ownerA, {
      page: 1,
      pageSize: 20,
      search: token,
      active: false,
    });
    expect(inactiveOnly.total).toBe(1);
    expect(inactiveOnly.items[0]?.isActive).toBe(false);

    const combined = await listStakeholders(db, tenantA.id, ownerA, {
      page: 1,
      pageSize: 20,
      search: token,
      type: 'supplier',
      active: false,
    });
    expect(combined.total).toBe(1);

    const byCode = await listStakeholders(db, tenantA.id, ownerA, {
      page: 1,
      pageSize: 20,
      search: alpha.code,
    });
    expect(byCode.items.map((row) => row.id)).toEqual([alpha.id]);

    const byContact = await listStakeholders(db, tenantA.id, ownerA, {
      page: 1,
      pageSize: 20,
      search: `${token} Unique Contact`,
    });
    expect(byContact.total).toBe(1);
    expect(byContact.items[0]?.contactName).toBe(`${token} Unique Contact`);

    const page1 = await listStakeholders(db, tenantA.id, ownerA, {
      page: 1,
      pageSize: 2,
      search: token,
    });
    const page2 = await listStakeholders(db, tenantA.id, ownerA, {
      page: 2,
      pageSize: 2,
      search: token,
    });
    expect(page1.items).toHaveLength(2);
    expect(page2.items).toHaveLength(1);
    expect(page2.page).toBe(2);

    const none = await listStakeholders(db, tenantA.id, ownerA, {
      page: 1,
      pageSize: 20,
      search: `missing-${token}`,
    });
    expect(none.total).toBe(0);

    const foreign = await listStakeholders(db, tenantB.id, ownerB, {
      page: 1,
      pageSize: 20,
      search: token,
    });
    expect(foreign.total).toBe(0);
  });

  it('updates stakeholders partially, fully, clears nullable fields and accepts empty patches', async () => {
    const created = await createStakeholder(db, tenantA.id, ownerA, {
      code: uniqueRef('STK-UPD'),
      name: 'Updatable stakeholder',
      type: 'client',
      legalId: 'RC-1',
      contactName: 'Initial Contact',
      email: 'initial@example.test',
      phone: '0600000000',
      address: 'Old address',
      notes: 'Initial notes',
      isActive: true,
    });

    const partial = await updateStakeholder(db, tenantA.id, ownerA, created.id, {
      name: 'Renamed stakeholder',
    });
    expect(partial.name).toBe('Renamed stakeholder');
    expect(partial.legalId).toBe('RC-1');
    expect(partial.type).toBe('client');

    const newCode = uniqueRef('STK-UPD2');
    const full = await updateStakeholder(db, tenantA.id, ownerA, created.id, {
      code: newCode,
      name: 'Fully updated stakeholder',
      type: 'control_body',
      legalId: 'RC-2',
      contactName: 'New Contact',
      email: 'new@example.test',
      phone: '0611111111',
      address: 'New address',
      notes: 'Updated notes',
      isActive: false,
    });
    expect(full.code).toBe(newCode);
    expect(full.type).toBe('control_body');
    expect(full.legalId).toBe('RC-2');
    expect(full.contactName).toBe('New Contact');
    expect(full.isActive).toBe(false);

    const cleared = await updateStakeholder(db, tenantA.id, ownerA, created.id, {
      legalId: null,
      contactName: null,
      email: null,
      phone: null,
      address: null,
      notes: null,
      isActive: true,
    });
    expect(cleared.legalId).toBeNull();
    expect(cleared.contactName).toBeNull();
    expect(cleared.email).toBeNull();
    expect(cleared.phone).toBeNull();
    expect(cleared.address).toBeNull();
    expect(cleared.notes).toBeNull();
    expect(cleared.isActive).toBe(true);

    const untouched = await updateStakeholder(db, tenantA.id, ownerA, created.id, {});
    expect(untouched.id).toBe(created.id);
    expect(untouched.code).toBe(newCode);
  });

  it('rejects invalid stakeholder updates', async () => {
    const first = await createStakeholder(db, tenantA.id, ownerA, {
      code: uniqueRef('STK-UPDERR-A'),
      name: 'Stakeholder A',
    });
    const second = await createStakeholder(db, tenantA.id, ownerA, {
      code: uniqueRef('STK-UPDERR-B'),
      name: 'Stakeholder B',
    });
    await expectDomainError(
      updateStakeholder(db, tenantA.id, ownerA, first.id, { code: second.code.toLowerCase() }),
      'STAKEHOLDER_CODE_TAKEN',
      409,
    );
    await expectDomainError(
      updateStakeholder(db, tenantA.id, ownerA, newId(), { name: 'Ghost' }),
      'STAKEHOLDER_NOT_FOUND',
      404,
    );
  });
});

describe('contracts', () => {
  it('creates a contract with defaults and zero amount handling', async () => {
    const stakeholder = await createStakeholder(db, tenantA.id, ownerA, {
      code: uniqueRef('STK-CTR'),
      name: 'Contract party',
    });
    const contract = await createContract(db, tenantA.id, ownerA, projectAId, {
      stakeholderId: stakeholder.id,
      reference: uniqueRef('CTR-MIN'),
      title: 'Minimal contract',
      amount: '0.0000',
      currency: 'MAD',
      startDate: jan(1),
    });
    expect(contract.type).toBe('works');
    expect(contract.status).toBe('draft');
    expect(contract.amount).toBe('0.0000');
    expect(contract.endDate).toBeNull();
    expect(contract.signedAt).toBeNull();
    expect(contract.notes).toBeNull();
    expect(contract.stakeholderId).toBe(stakeholder.id);
  });

  it('creates contracts with every optional field and each type and status variant', async () => {
    const stakeholder = await createStakeholder(db, tenantA.id, ownerA, {
      code: uniqueRef('STK-CTRFULL'),
      name: 'Full contract party',
      type: 'contractor',
    });
    const works = await createContract(db, tenantA.id, ownerA, projectAId, {
      stakeholderId: stakeholder.id,
      reference: uniqueRef('CTR-FULL'),
      title: 'Main works contract',
      type: 'works',
      amount: '1234567.8901',
      currency: 'MAD',
      startDate: jan(2),
      endDate: jan(31),
      signedAt: jan(1),
      status: 'active',
      notes: 'Signed on site',
    });
    expect(works.amount).toBe('1234567.8901');
    expect(works.type).toBe('works');
    expect(works.status).toBe('active');
    expect(works.endDate).toBe(jan(31).toISOString());
    expect(works.signedAt).toBe(jan(1).toISOString());
    expect(works.notes).toBe('Signed on site');

    for (const [type, status] of [
      ['services', 'suspended'],
      ['supply', 'completed'],
      ['consultancy', 'terminated'],
    ] as const) {
      const contract = await createContract(db, tenantA.id, ownerA, projectAId, {
        stakeholderId: stakeholder.id,
        reference: uniqueRef(`CTR-${type.toUpperCase()}`),
        title: `${type} contract`,
        type,
        amount: '100.0000',
        currency: 'EUR',
        startDate: jan(3),
        status,
      });
      expect(contract.type).toBe(type);
      expect(contract.status).toBe(status);
    }
  });

  it('rejects contracts with reversed dates, negative amounts, bad currency, duplicates and unknown parties', async () => {
    const stakeholder = await createStakeholder(db, tenantA.id, ownerA, {
      code: uniqueRef('STK-CTRBAD'),
      name: 'Bad contract party',
    });
    await expectRejection(
      createContract(db, tenantA.id, ownerA, projectAId, {
        stakeholderId: stakeholder.id,
        reference: uniqueRef('CTR-REVERSED'),
        title: 'Reversed dates contract',
        amount: '10.0000',
        currency: 'MAD',
        startDate: jan(20),
        endDate: jan(10),
      }),
    );
    await expectRejection(
      createContract(db, tenantA.id, ownerA, projectAId, {
        stakeholderId: stakeholder.id,
        reference: uniqueRef('CTR-NEG'),
        title: 'Negative amount contract',
        amount: '-5.0000',
        currency: 'MAD',
        startDate: jan(10),
      }),
    );
    await expectRejection(
      createContract(db, tenantA.id, ownerA, projectAId, {
        stakeholderId: stakeholder.id,
        reference: uniqueRef('CTR-CUR'),
        title: 'Bad currency contract',
        amount: '5.0000',
        currency: 'mad',
        startDate: jan(10),
      }),
    );

    const reference = uniqueRef('CTR-DUP');
    await createContract(db, tenantA.id, ownerA, projectAId, {
      stakeholderId: stakeholder.id,
      reference,
      title: 'Original contract',
      amount: '10.0000',
      currency: 'MAD',
      startDate: jan(5),
    });
    await expectDomainError(
      createContract(db, tenantA.id, ownerA, projectAId, {
        stakeholderId: stakeholder.id,
        reference: reference.toLowerCase(),
        title: 'Duplicate contract',
        amount: '20.0000',
        currency: 'MAD',
        startDate: jan(6),
      }),
      'CONTRACT_REFERENCE_TAKEN',
      409,
    );
    await expectDomainError(
      createContract(db, tenantA.id, ownerA, projectAId, {
        stakeholderId: newId(),
        reference: uniqueRef('CTR-BADSTK'),
        title: 'Contract with unknown stakeholder',
        amount: '10.0000',
        currency: 'MAD',
        startDate: jan(5),
      }),
      'STAKEHOLDER_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createContract(db, tenantA.id, ownerA, newId(), {
        stakeholderId: stakeholder.id,
        reference: uniqueRef('CTR-BADPROJ'),
        title: 'Contract in unknown project',
        amount: '10.0000',
        currency: 'MAD',
        startDate: jan(5),
      }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('gets a contract, loads its row directly and reports missing or cross-tenant contracts', async () => {
    const stakeholder = await createStakeholder(db, tenantA.id, ownerA, {
      code: uniqueRef('STK-CTRGET'),
      name: 'Fetchable contract party',
    });
    const created = await createContract(db, tenantA.id, ownerA, projectAId, {
      stakeholderId: stakeholder.id,
      reference: uniqueRef('CTR-GET'),
      title: 'Fetchable contract',
      amount: '42.5000',
      currency: 'MAD',
      startDate: jan(7),
    });
    const fetched = await getContract(db, tenantA.id, ownerA, projectAId, created.id);
    expect(fetched.id).toBe(created.id);
    expect(fetched.amount).toBe('42.5000');

    await db.withTenant(tenantA.id, ownerA, async (tx) => {
      const row = await loadContractRow(tx, tenantA.id, projectAId, created.id);
      expect(row.id).toBe(created.id);
      expect(row.reference).toBe(created.reference);
      await expectDomainError(
        loadContractRow(tx, tenantA.id, projectAId, newId()),
        'CONTRACT_NOT_FOUND',
        404,
      );
    });

    await expectDomainError(
      getContract(db, tenantA.id, ownerA, projectAId, newId()),
      'CONTRACT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      getContract(db, tenantB.id, ownerB, projectAId, created.id),
      'CONTRACT_NOT_FOUND',
      404,
    );
  });

  it('lists contracts filtered by status, type, stakeholder and search with pagination', async () => {
    const token = `CTR${runId}`;
    const stakeholderA = await createStakeholder(db, tenantA.id, ownerA, {
      code: uniqueRef('STK-LISTCTR-A'),
      name: `${token} Party A`,
    });
    const stakeholderB = await createStakeholder(db, tenantA.id, ownerA, {
      code: uniqueRef('STK-LISTCTR-B'),
      name: `${token} Party B`,
    });
    const draft = await createContract(db, tenantA.id, ownerA, projectAId, {
      stakeholderId: stakeholderA.id,
      reference: uniqueRef('CTR-LIST-A'),
      title: `${token} Draft works`,
      type: 'works',
      amount: '100.0000',
      currency: 'MAD',
      startDate: jan(8),
      status: 'draft',
    });
    await createContract(db, tenantA.id, ownerA, projectAId, {
      stakeholderId: stakeholderB.id,
      reference: uniqueRef('CTR-LIST-B'),
      title: `${token} Active services`,
      type: 'services',
      amount: '200.0000',
      currency: 'MAD',
      startDate: jan(9),
      status: 'active',
    });
    await createContract(db, tenantA.id, ownerA, projectAId, {
      stakeholderId: stakeholderA.id,
      reference: uniqueRef('CTR-LIST-C'),
      title: `${token} Active supply`,
      type: 'supply',
      amount: '300.0000',
      currency: 'EUR',
      startDate: jan(10),
      status: 'active',
    });

    const searched = await listContracts(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
    });
    expect(searched.total).toBe(3);

    const byStatus = await listContracts(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      status: 'draft',
    });
    expect(byStatus.items.map((row) => row.id)).toEqual([draft.id]);

    const byType = await listContracts(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      type: 'supply',
    });
    expect(byType.total).toBe(1);
    expect(byType.items[0]?.type).toBe('supply');

    const byStakeholder = await listContracts(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      stakeholderId: stakeholderB.id,
    });
    expect(byStakeholder.total).toBe(1);
    expect(byStakeholder.items[0]?.stakeholderId).toBe(stakeholderB.id);

    const combined = await listContracts(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      status: 'active',
      type: 'supply',
      stakeholderId: stakeholderA.id,
    });
    expect(combined.total).toBe(1);

    const byReference = await listContracts(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: draft.reference,
    });
    expect(byReference.items.map((row) => row.id)).toEqual([draft.id]);

    const page1 = await listContracts(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 2,
      search: token,
    });
    const page2 = await listContracts(db, tenantA.id, ownerA, projectAId, {
      page: 2,
      pageSize: 2,
      search: token,
    });
    expect(page1.items).toHaveLength(2);
    expect(page2.items).toHaveLength(1);

    const none = await listContracts(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: `missing-${token}`,
    });
    expect(none.total).toBe(0);

    await expectDomainError(
      listContracts(db, tenantA.id, ownerA, newId(), { page: 1, pageSize: 20 }),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      listContracts(db, tenantB.id, ownerB, projectAId, { page: 1, pageSize: 20 }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('updates contracts partially, fully, clears nullable fields and rejects invalid updates', async () => {
    const stakeholderA = await createStakeholder(db, tenantA.id, ownerA, {
      code: uniqueRef('STK-UPDCTR-A'),
      name: 'Update contract party A',
    });
    const stakeholderB = await createStakeholder(db, tenantA.id, ownerA, {
      code: uniqueRef('STK-UPDCTR-B'),
      name: 'Update contract party B',
    });
    const created = await createContract(db, tenantA.id, ownerA, projectAId, {
      stakeholderId: stakeholderA.id,
      reference: uniqueRef('CTR-UPD'),
      title: 'Updatable contract',
      type: 'works',
      amount: '500.0000',
      currency: 'MAD',
      startDate: jan(10),
      endDate: jan(20),
      signedAt: jan(9),
      status: 'draft',
      notes: 'Initial notes',
    });

    const partial = await updateContract(db, tenantA.id, ownerA, projectAId, created.id, {
      status: 'active',
    });
    expect(partial.status).toBe('active');
    expect(partial.amount).toBe('500.0000');
    expect(partial.stakeholderId).toBe(stakeholderA.id);

    const newReference = uniqueRef('CTR-UPD2');
    const full = await updateContract(db, tenantA.id, ownerA, projectAId, created.id, {
      stakeholderId: stakeholderB.id,
      reference: newReference,
      title: 'Fully updated contract',
      type: 'consultancy',
      amount: '750.2500',
      currency: 'EUR',
      startDate: jan(11),
      endDate: jan(21),
      signedAt: jan(10),
      status: 'suspended',
      notes: 'Updated notes',
    });
    expect(full.reference).toBe(newReference);
    expect(full.stakeholderId).toBe(stakeholderB.id);
    expect(full.type).toBe('consultancy');
    expect(full.amount).toBe('750.2500');
    expect(full.currency).toBe('EUR');
    expect(full.startDate).toBe(jan(11).toISOString());
    expect(full.endDate).toBe(jan(21).toISOString());
    expect(full.signedAt).toBe(jan(10).toISOString());
    expect(full.status).toBe('suspended');

    const cleared = await updateContract(db, tenantA.id, ownerA, projectAId, created.id, {
      endDate: null,
      signedAt: null,
      notes: null,
    });
    expect(cleared.endDate).toBeNull();
    expect(cleared.signedAt).toBeNull();
    expect(cleared.notes).toBeNull();

    const untouched = await updateContract(db, tenantA.id, ownerA, projectAId, created.id, {});
    expect(untouched.id).toBe(created.id);
    expect(untouched.reference).toBe(newReference);

    const other = await createContract(db, tenantA.id, ownerA, projectAId, {
      stakeholderId: stakeholderA.id,
      reference: uniqueRef('CTR-UPDERR'),
      title: 'Other contract',
      amount: '1.0000',
      currency: 'MAD',
      startDate: jan(12),
    });
    await expectDomainError(
      updateContract(db, tenantA.id, ownerA, projectAId, created.id, {
        reference: other.reference,
      }),
      'CONTRACT_REFERENCE_TAKEN',
      409,
    );
    await expectDomainError(
      updateContract(db, tenantA.id, ownerA, projectAId, created.id, {
        stakeholderId: newId(),
      }),
      'STAKEHOLDER_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateContract(db, tenantA.id, ownerA, projectAId, newId(), { title: 'Ghost' }),
      'CONTRACT_NOT_FOUND',
      404,
    );
    await expectRejection(
      updateContract(db, tenantA.id, ownerA, projectAId, other.id, {
        startDate: jan(15),
        endDate: jan(14),
      }),
    );
    const unchanged = await getContract(db, tenantA.id, ownerA, projectAId, other.id);
    expect(unchanged.startDate).toBe(jan(12).toISOString());
  });
});

describe('materials and stock items', () => {
  it('creates a material with defaults and a material with every field across units', async () => {
    const minimal = await createMaterial(db, tenantA.id, ownerA, projectAId, {
      code: uniqueRef('MAT-MIN'),
      name: 'Minimal material',
      unit: 'unit',
      currency: 'MAD',
    });
    expect(minimal.specification).toBeNull();
    expect(minimal.unitCost).toBe('0.0000');
    expect(minimal.unit).toBe('unit');

    const full = await createMaterial(db, tenantA.id, ownerA, projectAId, {
      code: uniqueRef('MAT-FULL'),
      name: 'Ready mix concrete',
      unit: 'm3',
      specification: 'C30/37',
      unitCost: '850.5000',
      currency: 'MAD',
    });
    expect(full.specification).toBe('C30/37');
    expect(full.unitCost).toBe('850.5000');
    expect(full.unit).toBe('m3');

    for (const unit of ['kg', 't', 'm', 'm2', 'l', 'bag', 'roll', 'hour', 'day'] as const) {
      const material = await createMaterial(db, tenantA.id, ownerA, projectAId, {
        code: uniqueRef(`MAT-${unit.toUpperCase()}`),
        name: `Material in ${unit}`,
        unit,
        currency: 'EUR',
      });
      expect(material.unit).toBe(unit);
    }
  });

  it('rejects duplicate material codes case-insensitively', async () => {
    const code = uniqueRef('MAT-DUP');
    await createMaterial(db, tenantA.id, ownerA, projectAId, {
      code,
      name: 'Original material',
      unit: 'kg',
      currency: 'MAD',
    });
    await expectDomainError(
      createMaterial(db, tenantA.id, ownerA, projectAId, {
        code: code.toLowerCase(),
        name: 'Duplicate material',
        unit: 'kg',
        currency: 'MAD',
      }),
      'MATERIAL_CODE_TAKEN',
      409,
    );
    await expectDomainError(
      createMaterial(db, tenantA.id, ownerA, newId(), {
        code: uniqueRef('MAT-BADPROJ'),
        name: 'Material in unknown project',
        unit: 'kg',
        currency: 'MAD',
      }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('lists materials by search with pagination and reports unknown projects', async () => {
    const token = `MAT${runId}`;
    await createMaterial(db, tenantA.id, ownerA, projectAId, {
      code: uniqueRef('MAT-LIST-A'),
      name: `${token} Cement`,
      unit: 'bag',
      currency: 'MAD',
    });
    await createMaterial(db, tenantA.id, ownerA, projectAId, {
      code: `${token}-CODE`,
      name: 'Unnamed token material',
      unit: 'kg',
      currency: 'MAD',
    });
    await createMaterial(db, tenantA.id, ownerA, projectAId, {
      code: uniqueRef('MAT-LIST-C'),
      name: `${token} Steel`,
      unit: 't',
      currency: 'MAD',
    });

    const searched = await listMaterials(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
    });
    expect(searched.total).toBe(3);

    const page1 = await listMaterials(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 2,
      search: token,
    });
    const page2 = await listMaterials(db, tenantA.id, ownerA, projectAId, {
      page: 2,
      pageSize: 2,
      search: token,
    });
    expect(page1.items).toHaveLength(2);
    expect(page2.items).toHaveLength(1);

    const none = await listMaterials(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: `missing-${token}`,
    });
    expect(none.total).toBe(0);

    await expectDomainError(
      listMaterials(db, tenantA.id, ownerA, newId(), { page: 1, pageSize: 20 }),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      listMaterials(db, tenantB.id, ownerB, projectAId, { page: 1, pageSize: 20 }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('updates materials partially, fully, clears specification and rejects invalid updates', async () => {
    const created = await createMaterial(db, tenantA.id, ownerA, projectAId, {
      code: uniqueRef('MAT-UPD'),
      name: 'Updatable material',
      unit: 'kg',
      specification: 'Initial spec',
      unitCost: '10.0000',
      currency: 'MAD',
    });

    const partial = await updateMaterial(db, tenantA.id, ownerA, projectAId, created.id, {
      name: 'Renamed material',
    });
    expect(partial.name).toBe('Renamed material');
    expect(partial.specification).toBe('Initial spec');
    expect(partial.unitCost).toBe('10.0000');

    const newCode = uniqueRef('MAT-UPD2');
    const full = await updateMaterial(db, tenantA.id, ownerA, projectAId, created.id, {
      code: newCode,
      name: 'Fully updated material',
      unit: 'bag',
      specification: 'Updated spec',
      unitCost: '12.7500',
      currency: 'EUR',
    });
    expect(full.code).toBe(newCode);
    expect(full.unit).toBe('bag');
    expect(full.specification).toBe('Updated spec');
    expect(full.unitCost).toBe('12.7500');
    expect(full.currency).toBe('EUR');

    const cleared = await updateMaterial(db, tenantA.id, ownerA, projectAId, created.id, {
      specification: null,
    });
    expect(cleared.specification).toBeNull();

    const untouched = await updateMaterial(db, tenantA.id, ownerA, projectAId, created.id, {});
    expect(untouched.id).toBe(created.id);
    expect(untouched.code).toBe(newCode);

    const other = await createMaterial(db, tenantA.id, ownerA, projectAId, {
      code: uniqueRef('MAT-UPDERR'),
      name: 'Other material',
      unit: 't',
      currency: 'MAD',
    });
    await expectDomainError(
      updateMaterial(db, tenantA.id, ownerA, projectAId, created.id, {
        code: other.code.toLowerCase(),
      }),
      'MATERIAL_CODE_TAKEN',
      409,
    );
    await expectDomainError(
      updateMaterial(db, tenantA.id, ownerA, projectAId, newId(), { name: 'Ghost' }),
      'MATERIAL_NOT_FOUND',
      404,
    );
  });

  it('creates stock items with defaults, below-minimum flag, duplicates and unknown materials', async () => {
    const defaultMaterial = await createMaterial(db, tenantA.id, ownerA, projectAId, {
      code: uniqueRef('MAT-STKDEF'),
      name: 'Default stock material',
      unit: 'unit',
      currency: 'MAD',
    });
    const minimal = await createStockItem(db, tenantA.id, ownerA, projectAId, {
      materialId: defaultMaterial.id,
    });
    expect(minimal.location).toBeNull();
    expect(minimal.quantity).toBe('0.0000');
    expect(minimal.minQuantity).toBe('0.0000');
    expect(minimal.belowMinimum).toBe(false);
    expect(minimal.materialCode).toBe(defaultMaterial.code);
    expect(minimal.materialName).toBe('Default stock material');
    expect(minimal.materialUnit).toBe('unit');

    const lowMaterial = await createMaterial(db, tenantA.id, ownerA, projectAId, {
      code: uniqueRef('MAT-STKLOW'),
      name: 'Low stock material',
      unit: 'kg',
      currency: 'MAD',
    });
    const low = await createStockItem(db, tenantA.id, ownerA, projectAId, {
      materialId: lowMaterial.id,
      location: 'Warehouse B',
      quantity: '1.0000',
      minQuantity: '5.0000',
    });
    expect(low.belowMinimum).toBe(true);
    expect(low.location).toBe('Warehouse B');

    await expectDomainError(
      createStockItem(db, tenantA.id, ownerA, projectAId, { materialId: lowMaterial.id }),
      'STOCK_ITEM_EXISTS',
      409,
    );
    await expectDomainError(
      createStockItem(db, tenantA.id, ownerA, projectAId, { materialId: newId() }),
      'MATERIAL_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createStockItem(db, tenantA.id, ownerA, newId(), { materialId: lowMaterial.id }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('lists stock items by search and below-minimum flag with pagination', async () => {
    const token = `STK${runId}`;
    const lowMaterial = await createMaterial(db, tenantA.id, ownerA, projectAId, {
      code: `${token}-LOW`,
      name: `${token} Low material`,
      unit: 'bag',
      currency: 'MAD',
    });
    await createStockItem(db, tenantA.id, ownerA, projectAId, {
      materialId: lowMaterial.id,
      quantity: '1.0000',
      minQuantity: '9.0000',
    });
    const okMaterial = await createMaterial(db, tenantA.id, ownerA, projectAId, {
      code: uniqueRef('MAT-STKOK'),
      name: `${token} Stocked material`,
      unit: 'kg',
      currency: 'MAD',
    });
    await createStockItem(db, tenantA.id, ownerA, projectAId, {
      materialId: okMaterial.id,
      quantity: '20.0000',
      minQuantity: '5.0000',
      location: 'Warehouse A',
    });

    const searched = await listStockItems(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
    });
    expect(searched.total).toBe(2);

    const below = await listStockItems(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      belowMinimum: true,
    });
    expect(below.total).toBe(1);
    expect(below.items[0]?.materialId).toBe(lowMaterial.id);
    expect(below.items[0]?.belowMinimum).toBe(true);

    const notBelowFilter = await listStockItems(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      belowMinimum: false,
    });
    expect(notBelowFilter.total).toBe(2);

    const byCode = await listStockItems(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: `${token}-LOW`,
    });
    expect(byCode.items.map((row) => row.materialId)).toEqual([lowMaterial.id]);

    const page1 = await listStockItems(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 1,
      search: token,
    });
    const page2 = await listStockItems(db, tenantA.id, ownerA, projectAId, {
      page: 2,
      pageSize: 1,
      search: token,
    });
    expect(page1.items).toHaveLength(1);
    expect(page2.items).toHaveLength(1);
    expect(page1.items[0]?.id).not.toBe(page2.items[0]?.id);

    const none = await listStockItems(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: `missing-${token}`,
    });
    expect(none.total).toBe(0);

    await expectDomainError(
      listStockItems(db, tenantA.id, ownerA, newId(), { page: 1, pageSize: 20 }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('updates stock items partially, clears location, flips below-minimum and rejects unknowns', async () => {
    const material = await createMaterial(db, tenantA.id, ownerA, projectAId, {
      code: uniqueRef('MAT-STKUPD'),
      name: 'Updatable stock material',
      unit: 'm',
      currency: 'MAD',
    });
    const created = await createStockItem(db, tenantA.id, ownerA, projectAId, {
      materialId: material.id,
      location: 'Yard 1',
      quantity: '10.0000',
      minQuantity: '2.0000',
    });
    expect(created.belowMinimum).toBe(false);

    const partial = await updateStockItem(db, tenantA.id, ownerA, projectAId, created.id, {
      location: 'Yard 2',
    });
    expect(partial.location).toBe('Yard 2');
    expect(partial.minQuantity).toBe('2.0000');

    const raised = await updateStockItem(db, tenantA.id, ownerA, projectAId, created.id, {
      minQuantity: '15.0000',
    });
    expect(raised.minQuantity).toBe('15.0000');
    expect(raised.belowMinimum).toBe(true);
    expect(raised.location).toBe('Yard 2');

    const cleared = await updateStockItem(db, tenantA.id, ownerA, projectAId, created.id, {
      location: null,
    });
    expect(cleared.location).toBeNull();
    expect(cleared.quantity).toBe('10.0000');

    const untouched = await updateStockItem(db, tenantA.id, ownerA, projectAId, created.id, {});
    expect(untouched.id).toBe(created.id);

    await expectDomainError(
      updateStockItem(db, tenantA.id, ownerA, projectAId, newId(), { location: 'Nowhere' }),
      'STOCK_ITEM_NOT_FOUND',
      404,
    );
  });
});

describe('stock movements', () => {
  it('applies in, out, waste and adjustment movements with fractional quantities', async () => {
    const material = await createMaterial(db, tenantA.id, ownerA, projectAId, {
      code: uniqueRef('MAT-MOVE'),
      name: 'Movable material',
      unit: 'bag',
      currency: 'MAD',
    });
    const stock = await createStockItem(db, tenantA.id, ownerA, projectAId, {
      materialId: material.id,
      quantity: '10.0000',
      minQuantity: '5.0000',
      location: 'Warehouse C',
    });

    const inbound = await createStockMovement(db, tenantA.id, ownerA, projectAId, stock.id, {
      type: 'in',
      quantity: '5.0000',
      reference: uniqueRef('MOV-IN'),
      occurredAt: jan(10),
      notes: 'Delivery note',
    });
    expect(inbound.type).toBe('in');
    expect(inbound.quantity).toBe('5.0000');
    expect(inbound.reference).toBeTruthy();
    expect(inbound.notes).toBe('Delivery note');
    expect(await stockQuantity(stock.id)).toBe('15.0000');

    await createStockMovement(db, tenantA.id, ownerA, projectAId, stock.id, {
      type: 'out',
      quantity: '3.0000',
      occurredAt: jan(11),
    });
    expect(await stockQuantity(stock.id)).toBe('12.0000');

    await createStockMovement(db, tenantA.id, ownerA, projectAId, stock.id, {
      type: 'waste',
      quantity: '2.5000',
      occurredAt: jan(12),
    });
    expect(await stockQuantity(stock.id)).toBe('9.5000');

    const adjustment = await createStockMovement(db, tenantA.id, ownerA, projectAId, stock.id, {
      type: 'adjustment',
      quantity: '7.0000',
      occurredAt: jan(13),
    });
    expect(adjustment.type).toBe('adjustment');
    expect(adjustment.reference).toBeNull();
    expect(adjustment.notes).toBeNull();
    expect(await stockQuantity(stock.id)).toBe('7.0000');

    await createStockMovement(db, tenantA.id, ownerA, projectAId, stock.id, {
      type: 'out',
      quantity: '7.0000',
      occurredAt: jan(14),
    });
    expect(await stockQuantity(stock.id)).toBe('0.0000');

    await createStockMovement(db, tenantA.id, ownerA, projectAId, stock.id, {
      type: 'in',
      quantity: '1.2500',
      occurredAt: jan(15),
    });
    expect(await stockQuantity(stock.id)).toBe('1.2500');

    const belowPage = await listStockItems(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 100,
      belowMinimum: true,
    });
    expect(belowPage.items.some((row) => row.id === stock.id)).toBe(true);
  });

  it('guards insufficient stock, zero and negative quantities without changing stock', async () => {
    const material = await createMaterial(db, tenantA.id, ownerA, projectAId, {
      code: uniqueRef('MAT-MOVEGUARD'),
      name: 'Guarded material',
      unit: 'kg',
      currency: 'MAD',
    });
    const stock = await createStockItem(db, tenantA.id, ownerA, projectAId, {
      materialId: material.id,
      quantity: '4.0000',
      minQuantity: '1.0000',
    });

    await expectDomainError(
      createStockMovement(db, tenantA.id, ownerA, projectAId, stock.id, {
        type: 'out',
        quantity: '5.0000',
        occurredAt: jan(16),
      }),
      'STOCK_INSUFFICIENT',
      409,
    );
    expect(await stockQuantity(stock.id)).toBe('4.0000');

    await expectDomainError(
      createStockMovement(db, tenantA.id, ownerA, projectAId, stock.id, {
        type: 'waste',
        quantity: '4.5000',
        occurredAt: jan(16),
      }),
      'STOCK_INSUFFICIENT',
      409,
    );

    await expectDomainError(
      createStockMovement(db, tenantA.id, ownerA, projectAId, stock.id, {
        type: 'adjustment',
        quantity: '-1.0000',
        occurredAt: jan(16),
      }),
      'STOCK_INSUFFICIENT',
      409,
    );

    await expectRejection(
      createStockMovement(db, tenantA.id, ownerA, projectAId, stock.id, {
        type: 'in',
        quantity: '0.0000',
        occurredAt: jan(16),
      }),
    );
    await expectRejection(
      createStockMovement(db, tenantA.id, ownerA, projectAId, stock.id, {
        type: 'out',
        quantity: '-1.0000',
        occurredAt: jan(16),
      }),
    );
    expect(await stockQuantity(stock.id)).toBe('4.0000');

    await expectDomainError(
      createStockMovement(db, tenantA.id, ownerA, projectAId, newId(), {
        type: 'in',
        quantity: '1.0000',
        occurredAt: jan(16),
      }),
      'STOCK_ITEM_NOT_FOUND',
      404,
    );
  });

  it('lists stock movements filtered by type with pagination and unknown stock items', async () => {
    const material = await createMaterial(db, tenantA.id, ownerA, projectAId, {
      code: uniqueRef('MAT-MOVELIST'),
      name: 'Listed movement material',
      unit: 't',
      currency: 'MAD',
    });
    const stock = await createStockItem(db, tenantA.id, ownerA, projectAId, {
      materialId: material.id,
      quantity: '10.0000',
      minQuantity: '0.0000',
    });
    await createStockMovement(db, tenantA.id, ownerA, projectAId, stock.id, {
      type: 'in',
      quantity: '2.0000',
      occurredAt: jan(17),
    });
    await createStockMovement(db, tenantA.id, ownerA, projectAId, stock.id, {
      type: 'out',
      quantity: '1.0000',
      occurredAt: jan(18),
    });
    await createStockMovement(db, tenantA.id, ownerA, projectAId, stock.id, {
      type: 'waste',
      quantity: '1.0000',
      occurredAt: jan(19),
    });
    await createStockMovement(db, tenantA.id, ownerA, projectAId, stock.id, {
      type: 'adjustment',
      quantity: '8.0000',
      occurredAt: jan(20),
    });
    await createStockMovement(db, tenantA.id, ownerA, projectAId, stock.id, {
      type: 'in',
      quantity: '1.0000',
      occurredAt: jan(21),
    });

    const all = await listStockMovements(db, tenantA.id, ownerA, projectAId, stock.id, {
      page: 1,
      pageSize: 20,
    });
    expect(all.total).toBe(5);
    expect(all.items[0]?.type).toBe('in');
    expect(all.items[0]?.occurredAt).toBe(jan(21).toISOString());

    const inbound = await listStockMovements(db, tenantA.id, ownerA, projectAId, stock.id, {
      page: 1,
      pageSize: 20,
      type: 'in',
    });
    expect(inbound.total).toBe(2);

    const outbound = await listStockMovements(db, tenantA.id, ownerA, projectAId, stock.id, {
      page: 1,
      pageSize: 20,
      type: 'out',
    });
    expect(outbound.total).toBe(1);
    expect(outbound.items[0]?.quantity).toBe('1.0000');

    const waste = await listStockMovements(db, tenantA.id, ownerA, projectAId, stock.id, {
      page: 1,
      pageSize: 20,
      type: 'waste',
    });
    expect(waste.total).toBe(1);

    const adjustment = await listStockMovements(db, tenantA.id, ownerA, projectAId, stock.id, {
      page: 1,
      pageSize: 20,
      type: 'adjustment',
    });
    expect(adjustment.total).toBe(1);
    expect(adjustment.items[0]?.quantity).toBe('8.0000');

    const page1 = await listStockMovements(db, tenantA.id, ownerA, projectAId, stock.id, {
      page: 1,
      pageSize: 2,
    });
    const page2 = await listStockMovements(db, tenantA.id, ownerA, projectAId, stock.id, {
      page: 2,
      pageSize: 2,
    });
    expect(page1.items).toHaveLength(2);
    expect(page2.items).toHaveLength(2);
    expect(page2.page).toBe(2);

    await expectDomainError(
      listStockMovements(db, tenantA.id, ownerA, projectAId, newId(), { page: 1, pageSize: 20 }),
      'STOCK_ITEM_NOT_FOUND',
      404,
    );
  });
});

describe('equipment', () => {
  it('creates equipment with defaults and with every optional field and status variant', async () => {
    const minimal = await createEquipment(db, tenantA.id, ownerA, projectAId, {
      code: uniqueRef('EQ-MIN'),
      name: 'Minimal equipment',
      currency: 'MAD',
    });
    expect(minimal.status).toBe('available');
    expect(minimal.ownership).toBe('owned');
    expect(minimal.category).toBeNull();
    expect(minimal.location).toBeNull();
    expect(minimal.dailyCost).toBe('0.0000');
    expect(minimal.notes).toBeNull();

    const full = await createEquipment(db, tenantA.id, ownerA, projectAId, {
      code: uniqueRef('EQ-FULL'),
      name: 'Tower crane',
      category: 'Lifting',
      status: 'in_use',
      ownership: 'rented',
      location: 'North yard',
      dailyCost: '1500.0000',
      currency: 'MAD',
      notes: 'Inspected weekly',
    });
    expect(full.status).toBe('in_use');
    expect(full.ownership).toBe('rented');
    expect(full.category).toBe('Lifting');
    expect(full.dailyCost).toBe('1500.0000');

    for (const status of ['maintenance', 'out_of_service'] as const) {
      const equipment = await createEquipment(db, tenantA.id, ownerA, projectAId, {
        code: uniqueRef(`EQ-${status.toUpperCase()}`),
        name: `Equipment ${status}`,
        status,
        currency: 'EUR',
      });
      expect(equipment.status).toBe(status);
    }
  });

  it('rejects duplicate equipment codes and unknown projects', async () => {
    const code = uniqueRef('EQ-DUP');
    await createEquipment(db, tenantA.id, ownerA, projectAId, {
      code,
      name: 'Original equipment',
      currency: 'MAD',
    });
    await expectDomainError(
      createEquipment(db, tenantA.id, ownerA, projectAId, {
        code: code.toLowerCase(),
        name: 'Duplicate equipment',
        currency: 'MAD',
      }),
      'EQUIPMENT_CODE_TAKEN',
      409,
    );
    await expectDomainError(
      createEquipment(db, tenantA.id, ownerA, newId(), {
        code: uniqueRef('EQ-BADPROJ'),
        name: 'Equipment in unknown project',
        currency: 'MAD',
      }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('lists equipment filtered by status and search with pagination', async () => {
    const token = `EQ${runId}`;
    await createEquipment(db, tenantA.id, ownerA, projectAId, {
      code: uniqueRef('EQ-LIST-A'),
      name: `${token} Crane`,
      status: 'available',
      currency: 'MAD',
    });
    await createEquipment(db, tenantA.id, ownerA, projectAId, {
      code: `${token}-PUMP`,
      name: `${token} Pump`,
      status: 'in_use',
      currency: 'MAD',
    });
    await createEquipment(db, tenantA.id, ownerA, projectAId, {
      code: uniqueRef('EQ-LIST-C'),
      name: `${token} Mixer`,
      status: 'available',
      currency: 'EUR',
    });

    const searched = await listEquipment(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
    });
    expect(searched.total).toBe(3);

    const available = await listEquipment(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      status: 'available',
    });
    expect(available.total).toBe(2);

    const inUse = await listEquipment(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      status: 'in_use',
    });
    expect(inUse.items[0]?.name).toContain('Pump');

    const byCode = await listEquipment(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: `${token}-PUMP`,
    });
    expect(byCode.total).toBe(1);

    const page1 = await listEquipment(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 2,
      search: token,
    });
    const page2 = await listEquipment(db, tenantA.id, ownerA, projectAId, {
      page: 2,
      pageSize: 2,
      search: token,
    });
    expect(page1.items).toHaveLength(2);
    expect(page2.items).toHaveLength(1);

    const none = await listEquipment(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: `missing-${token}`,
      status: 'maintenance',
    });
    expect(none.total).toBe(0);

    await expectDomainError(
      listEquipment(db, tenantA.id, ownerA, newId(), { page: 1, pageSize: 20 }),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      listEquipment(db, tenantB.id, ownerB, projectAId, { page: 1, pageSize: 20 }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('updates equipment partially, fully, clears nullable fields and rejects invalid updates', async () => {
    const created = await createEquipment(db, tenantA.id, ownerA, projectAId, {
      code: uniqueRef('EQ-UPD'),
      name: 'Updatable equipment',
      category: 'Initial category',
      status: 'available',
      ownership: 'owned',
      location: 'Old yard',
      dailyCost: '100.0000',
      currency: 'MAD',
      notes: 'Initial notes',
    });

    const partial = await updateEquipment(db, tenantA.id, ownerA, projectAId, created.id, {
      status: 'maintenance',
    });
    expect(partial.status).toBe('maintenance');
    expect(partial.category).toBe('Initial category');

    const newCode = uniqueRef('EQ-UPD2');
    const full = await updateEquipment(db, tenantA.id, ownerA, projectAId, created.id, {
      code: newCode,
      name: 'Fully updated equipment',
      category: 'Updated category',
      status: 'out_of_service',
      ownership: 'rented',
      location: 'Workshop',
      dailyCost: '250.5000',
      currency: 'EUR',
      notes: 'Updated notes',
    });
    expect(full.code).toBe(newCode);
    expect(full.ownership).toBe('rented');
    expect(full.dailyCost).toBe('250.5000');
    expect(full.currency).toBe('EUR');

    const cleared = await updateEquipment(db, tenantA.id, ownerA, projectAId, created.id, {
      category: null,
      location: null,
      notes: null,
    });
    expect(cleared.category).toBeNull();
    expect(cleared.location).toBeNull();
    expect(cleared.notes).toBeNull();

    const untouched = await updateEquipment(db, tenantA.id, ownerA, projectAId, created.id, {});
    expect(untouched.id).toBe(created.id);
    expect(untouched.code).toBe(newCode);

    const other = await createEquipment(db, tenantA.id, ownerA, projectAId, {
      code: uniqueRef('EQ-UPDERR'),
      name: 'Other equipment',
      currency: 'MAD',
    });
    await expectDomainError(
      updateEquipment(db, tenantA.id, ownerA, projectAId, created.id, {
        code: other.code.toLowerCase(),
      }),
      'EQUIPMENT_CODE_TAKEN',
      409,
    );
    await expectDomainError(
      updateEquipment(db, tenantA.id, ownerA, projectAId, newId(), { name: 'Ghost' }),
      'EQUIPMENT_NOT_FOUND',
      404,
    );
  });
});

describe('workforce', () => {
  it('creates workforce assignments with defaults, stakeholder links and status variants', async () => {
    const stakeholder = await createStakeholder(db, tenantA.id, ownerA, {
      code: uniqueRef('STK-WF'),
      name: 'Workforce company',
      type: 'contractor',
    });
    const minimal = await createWorkforce(db, tenantA.id, ownerA, projectAId, {
      name: 'Minimal crew',
      headcount: 3,
      startDate: janDay(5),
    });
    expect(minimal.status).toBe('planned');
    expect(minimal.stakeholderId).toBeNull();
    expect(minimal.role).toBeNull();
    expect(minimal.endDate).toBeNull();
    expect(minimal.notes).toBeNull();
    expect(minimal.startDate.slice(0, 10)).toBe('2026-01-05');

    const full = await createWorkforce(db, tenantA.id, ownerA, projectAId, {
      stakeholderId: stakeholder.id,
      name: 'Masonry crew',
      role: 'Masons',
      headcount: 12,
      startDate: janDay(6),
      endDate: janDay(6),
      status: 'active',
      notes: 'Same-day mobilization boundary',
    });
    expect(full.stakeholderId).toBe(stakeholder.id);
    expect(full.role).toBe('Masons');
    expect(full.headcount).toBe(12);
    expect(full.status).toBe('active');
    expect(full.endDate?.slice(0, 10)).toBe('2026-01-06');

    const demobilized = await createWorkforce(db, tenantA.id, ownerA, projectAId, {
      stakeholderId: null,
      name: 'Finished crew',
      role: 'Painters',
      headcount: 2,
      startDate: janDay(7),
      endDate: janDay(20),
      status: 'demobilized',
    });
    expect(demobilized.status).toBe('demobilized');
    expect(demobilized.stakeholderId).toBeNull();
  });

  it('rejects reversed workforce dates, zero headcount and unknown stakeholders', async () => {
    await expectRejection(
      createWorkforce(db, tenantA.id, ownerA, projectAId, {
        name: 'Time travelling crew',
        headcount: 2,
        startDate: janDay(20),
        endDate: janDay(10),
      }),
    );
    await expectRejection(
      createWorkforce(db, tenantA.id, ownerA, projectAId, {
        name: 'Empty crew',
        headcount: 0,
        startDate: janDay(10),
      }),
    );
    await expectRejection(
      createWorkforce(db, tenantA.id, ownerA, projectAId, {
        stakeholderId: newId(),
        name: 'Ghost company crew',
        headcount: 2,
        startDate: janDay(10),
      }),
    );
    await expectDomainError(
      createWorkforce(db, tenantA.id, ownerA, newId(), {
        name: 'Crew in unknown project',
        headcount: 2,
        startDate: janDay(10),
      }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('lists workforce filtered by status and search over name and role with pagination', async () => {
    const token = `WF${runId}`;
    await createWorkforce(db, tenantA.id, ownerA, projectAId, {
      name: `${token} Alpha crew`,
      role: 'Masons',
      headcount: 4,
      startDate: janDay(8),
      status: 'planned',
    });
    await createWorkforce(db, tenantA.id, ownerA, projectAId, {
      name: `${token} Beta crew`,
      role: `${token} Electricians`,
      headcount: 5,
      startDate: janDay(9),
      status: 'active',
    });
    await createWorkforce(db, tenantA.id, ownerA, projectAId, {
      name: 'Gamma crew',
      role: `${token} Plumbers`,
      headcount: 6,
      startDate: janDay(10),
      status: 'active',
    });

    const searched = await listWorkforce(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
    });
    expect(searched.total).toBe(3);

    const active = await listWorkforce(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      status: 'active',
    });
    expect(active.total).toBe(2);

    const byRole = await listWorkforce(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: `${token} Plumbers`,
    });
    expect(byRole.total).toBe(1);
    expect(byRole.items[0]?.role).toBe(`${token} Plumbers`);

    const planned = await listWorkforce(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      status: 'planned',
    });
    expect(planned.items[0]?.name).toContain('Alpha');

    const page1 = await listWorkforce(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 2,
      search: token,
    });
    const page2 = await listWorkforce(db, tenantA.id, ownerA, projectAId, {
      page: 2,
      pageSize: 2,
      search: token,
    });
    expect(page1.items).toHaveLength(2);
    expect(page2.items).toHaveLength(1);
    expect(page1.items[0]?.startDate.slice(0, 10)).toBe('2026-01-08');

    const none = await listWorkforce(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      search: `missing-${token}`,
      status: 'demobilized',
    });
    expect(none.total).toBe(0);

    await expectDomainError(
      listWorkforce(db, tenantA.id, ownerA, newId(), { page: 1, pageSize: 20 }),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      listWorkforce(db, tenantB.id, ownerB, projectAId, { page: 1, pageSize: 20 }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('updates workforce partially, fully, clears nullable fields and rejects invalid updates', async () => {
    const stakeholderA = await createStakeholder(db, tenantA.id, ownerA, {
      code: uniqueRef('STK-WFUPD-A'),
      name: 'Workforce update company A',
    });
    const stakeholderB = await createStakeholder(db, tenantA.id, ownerA, {
      code: uniqueRef('STK-WFUPD-B'),
      name: 'Workforce update company B',
    });
    const created = await createWorkforce(db, tenantA.id, ownerA, projectAId, {
      stakeholderId: stakeholderA.id,
      name: 'Updatable crew',
      role: 'Carpenters',
      headcount: 3,
      startDate: janDay(12),
      endDate: janDay(22),
      status: 'planned',
      notes: 'Initial notes',
    });

    const partial = await updateWorkforce(db, tenantA.id, ownerA, projectAId, created.id, {
      headcount: 7,
    });
    expect(partial.headcount).toBe(7);
    expect(partial.role).toBe('Carpenters');
    expect(partial.status).toBe('planned');

    const full = await updateWorkforce(db, tenantA.id, ownerA, projectAId, created.id, {
      stakeholderId: stakeholderB.id,
      name: 'Fully updated crew',
      role: 'Steel fixers',
      headcount: 9,
      startDate: janDay(13),
      endDate: janDay(23),
      status: 'active',
      notes: 'Updated notes',
    });
    expect(full.stakeholderId).toBe(stakeholderB.id);
    expect(full.name).toBe('Fully updated crew');
    expect(full.role).toBe('Steel fixers');
    expect(full.headcount).toBe(9);
    expect(full.startDate.slice(0, 10)).toBe('2026-01-13');
    expect(full.endDate?.slice(0, 10)).toBe('2026-01-23');
    expect(full.status).toBe('active');

    const cleared = await updateWorkforce(db, tenantA.id, ownerA, projectAId, created.id, {
      stakeholderId: null,
      role: null,
      endDate: null,
      notes: null,
    });
    expect(cleared.stakeholderId).toBeNull();
    expect(cleared.role).toBeNull();
    expect(cleared.endDate).toBeNull();
    expect(cleared.notes).toBeNull();

    const untouched = await updateWorkforce(db, tenantA.id, ownerA, projectAId, created.id, {});
    expect(untouched.id).toBe(created.id);
    expect(untouched.name).toBe('Fully updated crew');

    await expectDomainError(
      updateWorkforce(db, tenantA.id, ownerA, projectAId, newId(), { name: 'Ghost' }),
      'WORKFORCE_NOT_FOUND',
      404,
    );
    await expectRejection(
      updateWorkforce(db, tenantA.id, ownerA, projectAId, created.id, {
        startDate: janDay(24),
        endDate: janDay(23),
      }),
    );
    await expectRejection(
      updateWorkforce(db, tenantA.id, ownerA, projectAId, created.id, {
        stakeholderId: newId(),
      }),
    );
    await expectRejection(
      updateWorkforce(db, tenantA.id, ownerA, projectAId, created.id, { headcount: 0 }),
    );
  });
});
