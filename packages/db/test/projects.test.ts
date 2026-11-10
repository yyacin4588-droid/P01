import { DomainError, newId } from '@p01/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { users } from '../src/schema';
import { listAuditEntries, verifyAuditChain } from '../src/services/audit';
import { addMember, getMemberByUserId } from '../src/services/members';
import {
  createBuilding,
  createFloor,
  createLot,
  createRoom,
  createZone,
  updateBuilding,
  updateFloor,
  updateLot,
  updateRoom,
  updateZone,
} from '../src/services/project-structure';
import {
  addProjectMember,
  archiveProject,
  createProject,
  getProject,
  getProjectStructure,
  listProjectMembers,
  listProjects,
  removeProjectMember,
  updateProject,
  updateProjectMember,
  type ProjectRecord,
} from '../src/services/projects';
import { createTenant, type TenantRecord } from '../src/services/tenants';

const appDatabaseUrl = process.env.DATABASE_URL;
const authDatabaseUrl = process.env.AUTH_DATABASE_URL;
if (!appDatabaseUrl || !authDatabaseUrl) {
  throw new Error('DATABASE_URL and AUTH_DATABASE_URL must be configured for tests');
}

const db = new Database({ appDatabaseUrl, authDatabaseUrl, maxConnections: 4 });
const runId = newId().replace(/-/g, '').slice(0, 12);

async function createUser(label: string): Promise<{ id: string; email: string }> {
  const email = `projects-${label}-${runId}@p01.test`;
  const [created] = await db.auth
    .insert(users)
    .values({ name: `Projects ${label}`, email, emailVerified: true })
    .returning({ id: users.id });
  if (!created) {
    throw new Error(`Failed to create test user ${label}`);
  }
  return { id: created.id, email };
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

let ownerA: { id: string; email: string };
let ownerB: { id: string; email: string };
let projectManager: { id: string; email: string };
let tenantA: TenantRecord;
let tenantB: TenantRecord;
let projectA1: ProjectRecord;
let projectA2: ProjectRecord;
let projectManagerMembershipId: string;

beforeAll(async () => {
  ownerA = await createUser('owner-a');
  ownerB = await createUser('owner-b');
  projectManager = await createUser('manager-a');

  tenantA = await createTenant(db, {
    userId: ownerA.id,
    name: `Projects Alpha ${runId}`,
    slug: `projects-alpha-${runId}`,
    defaultLocale: 'ar',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });

  tenantB = await createTenant(db, {
    userId: ownerB.id,
    name: `Projects Beta ${runId}`,
    slug: `projects-beta-${runId}`,
    defaultLocale: 'fr',
    currency: 'EUR',
    timezone: 'Europe/Paris',
  });

  await addMember(db, tenantA.id, ownerA.id, {
    email: projectManager.email,
    roleCodes: ['project_manager'],
  });
  const membership = await getMemberByUserId(db, tenantA.id, ownerA.id, projectManager.id);
  if (!membership) {
    throw new Error('Project manager membership was not provisioned');
  }
  projectManagerMembershipId = membership.id;

  projectA1 = await createProject(db, tenantA.id, ownerA.id, {
    code: `A1-${runId}`,
    name: 'Residential tower',
    status: 'execution',
    budget: '1500000.0000',
  });
  projectA2 = await createProject(db, tenantA.id, ownerA.id, {
    code: `A2-${runId}`,
    name: 'Logistics warehouse',
  });
});

afterAll(async () => {
  await db.close();
});

describe('project visibility', () => {
  it('isolates projects between tenants and requires project membership', async () => {
    const ownerList = await listProjects(db, tenantA.id, ownerA.id, { page: 1, pageSize: 20 });
    expect(ownerList.total).toBe(2);

    const unassigned = await listProjects(db, tenantA.id, projectManager.id, {
      page: 1,
      pageSize: 20,
    });
    expect(unassigned.total).toBe(0);

    const foreignList = await listProjects(db, tenantB.id, ownerB.id, { page: 1, pageSize: 20 });
    expect(foreignList.total).toBe(0);

    await expectDomainError(
      getProject(db, tenantB.id, ownerB.id, projectA1.id),
      'PROJECT_NOT_FOUND',
      404,
    );

    const member = await addProjectMember(db, tenantA.id, ownerA.id, projectA1.id, {
      membershipId: projectManagerMembershipId,
      projectRole: 'engineer',
    });
    expect(member.projectRole).toBe('engineer');
    expect(member.membershipId).toBe(projectManagerMembershipId);

    const assigned = await listProjects(db, tenantA.id, projectManager.id, {
      page: 1,
      pageSize: 20,
    });
    expect(assigned.items.map((item) => item.id)).toEqual([projectA1.id]);

    await expectDomainError(
      addProjectMember(db, tenantA.id, ownerA.id, projectA1.id, {
        membershipId: projectManagerMembershipId,
        projectRole: 'viewer',
      }),
      'PROJECT_MEMBER_EXISTS',
      409,
    );

    const updated = await updateProjectMember(db, tenantA.id, ownerA.id, projectA1.id, member.id, {
      projectRole: 'supervisor',
    });
    expect(updated.projectRole).toBe('supervisor');

    const members = await listProjectMembers(db, tenantA.id, ownerA.id, projectA1.id);
    expect(members.map((entry) => entry.userId)).toContain(ownerA.id);
    expect(members.map((entry) => entry.userId)).toContain(projectManager.id);

    await removeProjectMember(db, tenantA.id, ownerA.id, projectA1.id, member.id);
    const revoked = await listProjects(db, tenantA.id, projectManager.id, {
      page: 1,
      pageSize: 20,
    });
    expect(revoked.total).toBe(0);

    await expectDomainError(
      removeProjectMember(db, tenantA.id, ownerA.id, projectA1.id, member.id),
      'PROJECT_MEMBER_NOT_FOUND',
      404,
    );
  });
});

describe('project structure', () => {
  it('creates and updates the building, floor, zone, room and lot hierarchy', async () => {
    const building = await createBuilding(db, tenantA.id, ownerA.id, projectA1.id, {
      code: 'B01',
      name: 'Main building',
      floorCount: 4,
    });
    expect(building.code).toBe('B01');

    const floor = await createFloor(db, tenantA.id, ownerA.id, projectA1.id, {
      buildingId: building.id,
      code: 'RDC',
      name: 'Ground floor',
      level: 0,
      area: '450.5000',
    });
    expect(floor.buildingId).toBe(building.id);

    const zone = await createZone(db, tenantA.id, ownerA.id, projectA1.id, {
      floorId: floor.id,
      code: 'Z-NORD',
      name: 'North wing',
    });

    const room = await createRoom(db, tenantA.id, ownerA.id, projectA1.id, {
      floorId: floor.id,
      zoneId: zone.id,
      code: 'R-101',
      name: 'Meeting room',
      area: '32.0000',
    });
    expect(room.zoneId).toBe(zone.id);

    const unzonedRoom = await createRoom(db, tenantA.id, ownerA.id, projectA1.id, {
      floorId: floor.id,
      code: 'R-102',
      name: 'Storage',
    });
    expect(unzonedRoom.zoneId).toBeNull();

    const lot = await createLot(db, tenantA.id, ownerA.id, projectA1.id, {
      code: 'LOT-01',
      name: 'Gros oeuvre',
      category: 'Génie civil',
    });
    expect(lot.currency).toBe('MAD');

    const structure = await getProjectStructure(db, tenantA.id, ownerA.id, projectA1.id);
    expect(structure.buildings).toHaveLength(1);
    expect(structure.buildings[0]?.floors).toHaveLength(1);
    expect(structure.buildings[0]?.floors[0]?.zones.map((entry) => entry.id)).toEqual([zone.id]);
    expect(structure.buildings[0]?.floors[0]?.rooms).toHaveLength(2);
    expect(structure.lots.map((entry) => entry.id)).toEqual([lot.id]);

    const renamedBuilding = await updateBuilding(
      db,
      tenantA.id,
      ownerA.id,
      projectA1.id,
      building.id,
      { name: 'Main building A', floorCount: 5 },
    );
    expect(renamedBuilding.floorCount).toBe(5);

    const updatedFloor = await updateFloor(db, tenantA.id, ownerA.id, projectA1.id, floor.id, {
      name: 'Rez-de-chaussée',
      level: 1,
    });
    expect(updatedFloor.level).toBe(1);

    const updatedZone = await updateZone(db, tenantA.id, ownerA.id, projectA1.id, zone.id, {
      usage: 'Offices',
    });
    expect(updatedZone.usage).toBe('Offices');

    const updatedRoom = await updateRoom(db, tenantA.id, ownerA.id, projectA1.id, room.id, {
      zoneId: null,
      name: 'Meeting room A',
    });
    expect(updatedRoom.zoneId).toBeNull();

    const updatedLot = await updateLot(db, tenantA.id, ownerA.id, projectA1.id, lot.id, {
      budget: '250000.0000',
      currency: 'EUR',
    });
    expect(updatedLot.currency).toBe('EUR');

    const audit = await listAuditEntries(db, tenantA.id, ownerA.id, { page: 1, pageSize: 100 });
    const actions = audit.items
      .filter((entry) => entry.projectId === projectA1.id)
      .map((entry) => entry.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'building.created',
        'building.updated',
        'floor.created',
        'floor.updated',
        'zone.created',
        'zone.updated',
        'room.created',
        'room.updated',
        'lot.created',
        'lot.updated',
      ]),
    );
    expect(await verifyAuditChain(db, tenantA.id, ownerA.id)).toEqual({
      valid: true,
      brokenEntryId: null,
    });
  });

  it('rejects duplicate codes and parents outside the project', async () => {
    await expectDomainError(
      createBuilding(db, tenantA.id, ownerA.id, projectA1.id, {
        code: 'b01',
        name: 'Duplicate building',
      }),
      'BUILDING_CODE_TAKEN',
      409,
    );

    const structure = await getProjectStructure(db, tenantA.id, ownerA.id, projectA1.id);
    const building = structure.buildings[0];
    const floor = building?.floors[0];
    if (!building || !floor) {
      throw new Error('Expected hierarchy fixture');
    }

    await expectDomainError(
      createFloor(db, tenantA.id, ownerA.id, projectA1.id, {
        buildingId: building.id,
        code: 'rdc',
        name: 'Duplicate floor',
      }),
      'FLOOR_CODE_TAKEN',
      409,
    );

    const foreignBuilding = await createBuilding(db, tenantA.id, ownerA.id, projectA2.id, {
      code: 'B02',
      name: 'Warehouse building',
    });

    await expectDomainError(
      createFloor(db, tenantA.id, ownerA.id, projectA1.id, {
        buildingId: foreignBuilding.id,
        code: 'F-02',
        name: 'Invalid parent',
      }),
      'BUILDING_NOT_FOUND',
      404,
    );

    const foreignZone = await createZone(db, tenantA.id, ownerA.id, projectA2.id, {
      floorId: (
        await createFloor(db, tenantA.id, ownerA.id, projectA2.id, {
          buildingId: foreignBuilding.id,
          code: 'RDC',
          name: 'Warehouse ground floor',
        })
      ).id,
      code: 'Z-01',
      name: 'Warehouse zone',
    });

    await expectDomainError(
      createRoom(db, tenantA.id, ownerA.id, projectA1.id, {
        floorId: floor.id,
        zoneId: foreignZone.id,
        code: 'R-103',
        name: 'Invalid zone',
      }),
      'ZONE_NOT_FOUND',
      404,
    );

    const otherZone = await createZone(db, tenantA.id, ownerA.id, projectA1.id, {
      floorId: floor.id,
      code: 'Z-SUD',
      name: 'South wing',
    });
    const otherFloor = await createFloor(db, tenantA.id, ownerA.id, projectA1.id, {
      buildingId: building.id,
      code: 'ETAGE-1',
      name: 'First floor',
      level: 1,
    });

    await expectDomainError(
      createRoom(db, tenantA.id, ownerA.id, projectA1.id, {
        floorId: otherFloor.id,
        zoneId: otherZone.id,
        code: 'R-201',
        name: 'Wrong floor zone',
      }),
      'ZONE_FLOOR_MISMATCH',
      400,
    );
  });
});

describe('project lifecycle', () => {
  it('updates project details and rejects duplicate codes', async () => {
    const updated = await updateProject(db, tenantA.id, ownerA.id, projectA1.id, {
      name: 'Residential tower A',
      status: 'suspended',
    });
    expect(updated.name).toBe('Residential tower A');
    expect(updated.status).toBe('suspended');

    await expectDomainError(
      createProject(db, tenantA.id, ownerA.id, {
        code: projectA1.code,
        name: 'Duplicate project',
      }),
      'PROJECT_CODE_TAKEN',
      409,
    );
  });

  it('archives a project and removes it from the visible list', async () => {
    await archiveProject(db, tenantA.id, ownerA.id, projectA2.id);

    const list = await listProjects(db, tenantA.id, ownerA.id, { page: 1, pageSize: 20 });
    expect(list.items.map((item) => item.id)).not.toContain(projectA2.id);

    await expectDomainError(
      getProject(db, tenantA.id, ownerA.id, projectA2.id),
      'PROJECT_NOT_FOUND',
      404,
    );

    const audit = await listAuditEntries(db, tenantA.id, ownerA.id, { page: 1, pageSize: 100 });
    expect(audit.items.some((entry) => entry.action === 'project.archived')).toBe(true);
  });
});
