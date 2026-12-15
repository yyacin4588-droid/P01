import { DomainError, newId } from '@p01/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { users } from '../src/schema';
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
  isForeignKeyViolation,
  isUniqueViolation,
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
let seq = 0;

function uniq(prefix: string): string {
  seq += 1;
  return `${prefix}-${runId}-${seq}`;
}

async function createUser(label: string): Promise<{ id: string; email: string }> {
  const email = uniq(`psb-${label}`).toLowerCase();
  const [created] = await db.auth
    .insert(users)
    .values({ name: `PS branches ${label}`, email: `${email}@p01.test`, emailVerified: true })
    .returning({ id: users.id });
  if (!created) {
    throw new Error(`Failed to create test user ${label}`);
  }
  return { id: created.id, email: `${email}@p01.test` };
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

async function expectRejection(action: Promise<unknown>): Promise<unknown> {
  let failure: unknown;
  try {
    await action;
  } catch (error) {
    failure = error;
  }
  expect(failure).toBeTruthy();
  return failure;
}

const boundary = { kind: 'perimeter', points: [1, 2, 3] };
const startDate = new Date(Date.UTC(2026, 0, 15));
const endDate = new Date(Date.UTC(2027, 5, 30));

let ownerA: { id: string; email: string };
let ownerB: { id: string; email: string };
let memberUser: { id: string; email: string };
let tenantA: TenantRecord;
let tenantB: TenantRecord;
let memberMembershipId: string;
let tenantBMembershipId: string;
let fullProject: ProjectRecord;
let minimalProject: ProjectRecord;
let otherProject: ProjectRecord;

async function makeProject(label: string): Promise<ProjectRecord> {
  return createProject(db, tenantA.id, ownerA.id, {
    code: uniq(`PS-${label}`),
    name: `Structure project ${label} ${runId}`,
    currency: 'USD',
  });
}

interface Hierarchy {
  projectId: string;
  buildingId: string;
  building2Id: string;
  floorId: string;
  floor2Id: string;
  zoneId: string;
  zone2Id: string;
  roomId: string;
  room2Id: string;
  lotId: string;
  lot2Id: string;
}

async function makeHierarchy(): Promise<Hierarchy> {
  const project = await makeProject('H');
  const building = await createBuilding(db, tenantA.id, ownerA.id, project.id, {
    code: uniq('BH'),
    name: 'Hierarchy building',
  });
  const building2 = await createBuilding(db, tenantA.id, ownerA.id, project.id, {
    code: uniq('BH2'),
    name: 'Second building',
  });
  const floor = await createFloor(db, tenantA.id, ownerA.id, project.id, {
    buildingId: building.id,
    code: uniq('FH'),
    name: 'Hierarchy floor',
  });
  const floor2 = await createFloor(db, tenantA.id, ownerA.id, project.id, {
    buildingId: building.id,
    code: uniq('FH2'),
    name: 'Second floor',
    level: 2,
  });
  const zone = await createZone(db, tenantA.id, ownerA.id, project.id, {
    floorId: floor.id,
    code: uniq('ZH'),
    name: 'Hierarchy zone',
  });
  const zone2 = await createZone(db, tenantA.id, ownerA.id, project.id, {
    floorId: floor.id,
    code: uniq('ZH2'),
    name: 'Second zone',
  });
  const room = await createRoom(db, tenantA.id, ownerA.id, project.id, {
    floorId: floor.id,
    zoneId: zone.id,
    code: uniq('RH'),
    name: 'Hierarchy room',
  });
  const room2 = await createRoom(db, tenantA.id, ownerA.id, project.id, {
    floorId: floor.id,
    code: uniq('RH2'),
    name: 'Second room',
  });
  const lot = await createLot(db, tenantA.id, ownerA.id, project.id, {
    code: uniq('LH'),
    name: 'Hierarchy lot',
  });
  const lot2 = await createLot(db, tenantA.id, ownerA.id, project.id, {
    code: uniq('LH2'),
    name: 'Second lot',
  });
  return {
    projectId: project.id,
    buildingId: building.id,
    building2Id: building2.id,
    floorId: floor.id,
    floor2Id: floor2.id,
    zoneId: zone.id,
    zone2Id: zone2.id,
    roomId: room.id,
    room2Id: room2.id,
    lotId: lot.id,
    lot2Id: lot2.id,
  };
}

beforeAll(async () => {
  ownerA = await createUser('owner-a');
  ownerB = await createUser('owner-b');
  memberUser = await createUser('member-a');

  tenantA = await createTenant(db, {
    userId: ownerA.id,
    name: `PS Branches Alpha ${runId}`,
    slug: uniq('ps-alpha').toLowerCase(),
    defaultLocale: 'fr',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });
  tenantB = await createTenant(db, {
    userId: ownerB.id,
    name: `PS Branches Beta ${runId}`,
    slug: uniq('ps-beta').toLowerCase(),
    defaultLocale: 'ar',
    currency: 'EUR',
    timezone: 'Europe/Paris',
  });

  await addMember(db, tenantA.id, ownerA.id, {
    email: memberUser.email,
    roleCodes: ['project_manager'],
  });
  const membership = await getMemberByUserId(db, tenantA.id, ownerA.id, memberUser.id);
  if (!membership) {
    throw new Error('Member membership was not provisioned');
  }
  memberMembershipId = membership.id;

  const tenantBMembership = await getMemberByUserId(db, tenantB.id, ownerB.id, ownerB.id);
  if (!tenantBMembership) {
    throw new Error('Owner B membership was not provisioned');
  }
  tenantBMembershipId = tenantBMembership.id;

  fullProject = await createProject(db, tenantA.id, ownerA.id, {
    code: uniq('PSF'),
    name: `PS Alpha Tower ${runId}`,
    description: 'Full-field project',
    clientName: 'Alpha client',
    clientContact: 'alpha@example.test',
    status: 'execution',
    plannedStartDate: startDate,
    plannedEndDate: endDate,
    budget: '2500000.0000',
    currency: 'EUR',
    siteAddress: '1 rue Alpha, Casablanca',
    siteLatitude: '33.573100',
    siteLongitude: '-7.589800',
    siteBoundary: boundary,
  });
  minimalProject = await createProject(db, tenantA.id, ownerA.id, {
    code: uniq('PSM'),
    name: `PS Minimal Depot ${runId}`,
  });
  otherProject = await createProject(db, tenantA.id, ownerA.id, {
    code: uniq('PSO'),
    name: `PS Other Annex ${runId}`,
    status: 'design',
  });
});

afterAll(async () => {
  await db.close();
});

describe('violation helpers', () => {
  it('classifies unique and foreign-key violations at any depth', () => {
    expect(isForeignKeyViolation({ code: '23503' })).toBe(true);
    expect(isForeignKeyViolation({ cause: { cause: { code: '23503' } } })).toBe(true);
    expect(isForeignKeyViolation({ code: '23505' })).toBe(false);
    expect(isForeignKeyViolation(null)).toBe(false);
    expect(isForeignKeyViolation('23503')).toBe(false);
    expect(isForeignKeyViolation(undefined)).toBe(false);
    let deepForeign: unknown = { code: '23503' };
    for (let depth = 0; depth < 6; depth += 1) {
      deepForeign = { cause: deepForeign };
    }
    expect(isForeignKeyViolation(deepForeign)).toBe(false);

    expect(
      isUniqueViolation(
        { code: '23505', constraint: 'projects_tenant_code_uq' },
        'projects_tenant_code_uq',
      ),
    ).toBe(true);
    expect(isUniqueViolation({ cause: { code: '23505', constraint: 'x_uq' } }, 'x_uq')).toBe(true);
    expect(
      isUniqueViolation({ code: '23505', constraint: 'other_uq' }, 'projects_tenant_code_uq'),
    ).toBe(false);
    expect(isUniqueViolation({ code: '23503', constraint: 'x_uq' }, 'x_uq')).toBe(false);
    expect(isUniqueViolation(null, 'x_uq')).toBe(false);
    expect(isUniqueViolation(42, 'x_uq')).toBe(false);
    let deepUnique: unknown = { code: '23505', constraint: 'x_uq' };
    for (let depth = 0; depth < 6; depth += 1) {
      deepUnique = { cause: deepUnique };
    }
    expect(isUniqueViolation(deepUnique, 'x_uq')).toBe(false);
  });
});

describe('project creation and listing', () => {
  it('round-trips a full-field project and defaults a minimal one', () => {
    expect(fullProject.description).toBe('Full-field project');
    expect(fullProject.clientName).toBe('Alpha client');
    expect(fullProject.clientContact).toBe('alpha@example.test');
    expect(fullProject.status).toBe('execution');
    expect(fullProject.plannedStartDate).toBe(startDate.toISOString());
    expect(fullProject.plannedEndDate).toBe(endDate.toISOString());
    expect(fullProject.budget).toBe('2500000.0000');
    expect(fullProject.currency).toBe('EUR');
    expect(fullProject.siteAddress).toBe('1 rue Alpha, Casablanca');
    expect(fullProject.siteLatitude).toBe('33.573100');
    expect(fullProject.siteLongitude).toBe('-7.589800');
    expect(fullProject.siteBoundary).toEqual(boundary);

    expect(minimalProject.status).toBe('design');
    expect(minimalProject.currency).toBe('MAD');
    expect(minimalProject.description).toBeNull();
    expect(minimalProject.clientName).toBeNull();
    expect(minimalProject.clientContact).toBeNull();
    expect(minimalProject.plannedStartDate).toBeNull();
    expect(minimalProject.plannedEndDate).toBeNull();
    expect(minimalProject.budget).toBeNull();
    expect(minimalProject.siteAddress).toBeNull();
    expect(minimalProject.siteLatitude).toBeNull();
    expect(minimalProject.siteLongitude).toBeNull();
    expect(minimalProject.siteBoundary).toBeNull();

    expect(otherProject.status).toBe('design');
    expect(otherProject.currency).toBe('MAD');
  });

  it('filters list by status and by name/code search with pagination', async () => {
    const byStatus = await listProjects(db, tenantA.id, ownerA.id, {
      page: 1,
      pageSize: 20,
      status: 'execution',
    });
    expect(byStatus.items.map((item) => item.id)).toContain(fullProject.id);
    expect(byStatus.items.map((item) => item.id)).not.toContain(minimalProject.id);

    const noneByStatus = await listProjects(db, tenantA.id, ownerA.id, {
      page: 1,
      pageSize: 20,
      status: 'completed',
    });
    expect(noneByStatus.total).toBe(0);
    expect(noneByStatus.items).toHaveLength(0);

    const byName = await listProjects(db, tenantA.id, ownerA.id, {
      page: 1,
      pageSize: 20,
      search: 'Alpha Tower',
    });
    expect(byName.items.map((item) => item.id)).toEqual([fullProject.id]);

    const byCode = await listProjects(db, tenantA.id, ownerA.id, {
      page: 1,
      pageSize: 20,
      search: fullProject.code,
    });
    expect(byCode.items.map((item) => item.id)).toEqual([fullProject.id]);

    const noMatch = await listProjects(db, tenantA.id, ownerA.id, {
      page: 1,
      pageSize: 20,
      search: uniq('NOPE'),
    });
    expect(noMatch.total).toBe(0);

    const firstPage = await listProjects(db, tenantA.id, ownerA.id, { page: 1, pageSize: 2 });
    expect(firstPage.total).toBe(3);
    expect(firstPage.items).toHaveLength(2);
    const secondPage = await listProjects(db, tenantA.id, ownerA.id, { page: 2, pageSize: 2 });
    expect(secondPage.total).toBe(3);
    expect(secondPage.items).toHaveLength(1);
    expect(secondPage.items[0]?.id).not.toBe(firstPage.items[0]?.id);
  });

  it('rejects duplicate codes, unknown tenants and foreign actors on create', async () => {
    await expectDomainError(
      createProject(db, tenantA.id, ownerA.id, {
        code: fullProject.code.toLowerCase(),
        name: 'Duplicate code project',
      }),
      'PROJECT_CODE_TAKEN',
      409,
    );

    await expectDomainError(
      createProject(db, newId(), ownerA.id, { code: uniq('PSX'), name: 'Ghost tenant' }),
      'TENANT_NOT_FOUND',
      404,
    );

    await expectDomainError(
      createProject(db, tenantA.id, ownerB.id, { code: uniq('PSY'), name: 'Outsider project' }),
      'TENANT_NOT_FOUND',
      404,
    );

    const outsiderFailure = await expectRejection(
      createProject(db, tenantA.id, ownerB.id, {
        code: uniq('PSZ'),
        name: 'Outsider project explicit currency',
        currency: 'EUR',
      }),
    );
    expect(outsiderFailure).toBeTruthy();
  });

  it('gets a project and hides it from another tenant', async () => {
    const fetched = await getProject(db, tenantA.id, ownerA.id, fullProject.id);
    expect(fetched.id).toBe(fullProject.id);
    expect(fetched.code).toBe(fullProject.code);

    await expectDomainError(
      getProject(db, tenantB.id, ownerB.id, fullProject.id),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      getProject(db, tenantA.id, ownerA.id, newId()),
      'PROJECT_NOT_FOUND',
      404,
    );
  });
});

describe('project update and archive', () => {
  it('applies every field, clears nullable fields and ignores an empty update', async () => {
    const newStart = new Date(Date.UTC(2026, 2, 1));
    const newEnd = new Date(Date.UTC(2028, 2, 1));
    const updatedCode = uniq('PSM2');
    const updated = await updateProject(db, tenantA.id, ownerA.id, minimalProject.id, {
      code: updatedCode,
      name: `PS Minimal Depot v2 ${runId}`,
      description: 'Now described',
      clientName: 'Beta client',
      clientContact: 'beta@example.test',
      status: 'completed',
      plannedStartDate: newStart,
      plannedEndDate: newEnd,
      budget: '750000.5000',
      currency: 'USD',
      siteAddress: '9 avenue Beta',
      siteLatitude: '48.856600',
      siteLongitude: '2.352200',
      siteBoundary: { kind: 'perimeter', points: [4, 5] },
    });
    expect(updated.code).toBe(updatedCode);
    expect(updated.name).toContain('v2');
    expect(updated.description).toBe('Now described');
    expect(updated.clientName).toBe('Beta client');
    expect(updated.clientContact).toBe('beta@example.test');
    expect(updated.status).toBe('completed');
    expect(updated.plannedStartDate).toBe(newStart.toISOString());
    expect(updated.plannedEndDate).toBe(newEnd.toISOString());
    expect(updated.budget).toBe('750000.5000');
    expect(updated.currency).toBe('USD');
    expect(updated.siteAddress).toBe('9 avenue Beta');
    expect(updated.siteLatitude).toBe('48.856600');
    expect(updated.siteLongitude).toBe('2.352200');
    expect(updated.siteBoundary).toEqual({ kind: 'perimeter', points: [4, 5] });

    const cleared = await updateProject(db, tenantA.id, ownerA.id, minimalProject.id, {
      description: null,
      clientName: null,
      clientContact: null,
      plannedStartDate: null,
      plannedEndDate: null,
      budget: null,
      siteAddress: null,
      siteLatitude: null,
      siteLongitude: null,
      siteBoundary: null,
    });
    expect(cleared.description).toBeNull();
    expect(cleared.clientName).toBeNull();
    expect(cleared.clientContact).toBeNull();
    expect(cleared.plannedStartDate).toBeNull();
    expect(cleared.plannedEndDate).toBeNull();
    expect(cleared.budget).toBeNull();
    expect(cleared.siteAddress).toBeNull();
    expect(cleared.siteLatitude).toBeNull();
    expect(cleared.siteLongitude).toBeNull();
    expect(cleared.siteBoundary).toBeNull();
    expect(cleared.code).toBe(updatedCode);
    expect(cleared.status).toBe('completed');

    const untouched = await updateProject(db, tenantA.id, ownerA.id, minimalProject.id, {});
    expect(untouched.code).toBe(updatedCode);
    expect(untouched.status).toBe('completed');
    expect(untouched.description).toBeNull();
  });

  it('rejects duplicate-code updates and unknown projects', async () => {
    await expectDomainError(
      updateProject(db, tenantA.id, ownerA.id, otherProject.id, {
        code: fullProject.code.toLowerCase(),
      }),
      'PROJECT_CODE_TAKEN',
      409,
    );

    await expectDomainError(
      updateProject(db, tenantA.id, ownerA.id, newId(), { name: 'Ghost' }),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateProject(db, tenantB.id, ownerB.id, otherProject.id, { name: 'Foreign' }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('archives a project so it disappears and cannot be updated or re-archived', async () => {
    const archivable = await createProject(db, tenantA.id, ownerA.id, {
      code: uniq('PSA'),
      name: `PS Archivable ${runId}`,
    });
    await archiveProject(db, tenantA.id, ownerA.id, archivable.id);

    await expectDomainError(
      getProject(db, tenantA.id, ownerA.id, archivable.id),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      archiveProject(db, tenantA.id, ownerA.id, archivable.id),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateProject(db, tenantA.id, ownerA.id, archivable.id, { name: 'Back' }),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      archiveProject(db, tenantB.id, ownerB.id, archivable.id),
      'PROJECT_NOT_FOUND',
      404,
    );

    const searched = await listProjects(db, tenantA.id, ownerA.id, {
      page: 1,
      pageSize: 20,
      search: archivable.code,
    });
    expect(searched.total).toBe(0);
  });
});

describe('project members', () => {
  it('adds, updates, lists and removes a project member', async () => {
    const member = await addProjectMember(db, tenantA.id, ownerA.id, minimalProject.id, {
      membershipId: memberMembershipId,
      projectRole: 'engineer',
    });
    expect(member.projectRole).toBe('engineer');
    expect(member.membershipId).toBe(memberMembershipId);
    expect(member.userId).toBe(memberUser.id);
    expect(member.email).toBe(memberUser.email);

    await expectDomainError(
      addProjectMember(db, tenantA.id, ownerA.id, minimalProject.id, {
        membershipId: memberMembershipId,
        projectRole: 'viewer',
      }),
      'PROJECT_MEMBER_EXISTS',
      409,
    );

    const updated = await updateProjectMember(
      db,
      tenantA.id,
      ownerA.id,
      minimalProject.id,
      member.id,
      { projectRole: 'supervisor' },
    );
    expect(updated.projectRole).toBe('supervisor');

    const members = await listProjectMembers(db, tenantA.id, ownerA.id, minimalProject.id);
    expect(members.map((entry) => entry.userId)).toContain(ownerA.id);
    expect(members.map((entry) => entry.userId)).toContain(memberUser.id);
    expect(members).toHaveLength(2);

    await removeProjectMember(db, tenantA.id, ownerA.id, minimalProject.id, member.id);
    const afterRemoval = await listProjectMembers(db, tenantA.id, ownerA.id, minimalProject.id);
    expect(afterRemoval.map((entry) => entry.userId)).not.toContain(memberUser.id);

    await expectDomainError(
      removeProjectMember(db, tenantA.id, ownerA.id, minimalProject.id, member.id),
      'PROJECT_MEMBER_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateProjectMember(db, tenantA.id, ownerA.id, minimalProject.id, member.id, {
        projectRole: 'viewer',
      }),
      'PROJECT_MEMBER_NOT_FOUND',
      404,
    );
  });

  it('rejects bogus memberships, foreign memberships and unknown projects', async () => {
    await expectDomainError(
      addProjectMember(db, tenantA.id, ownerA.id, minimalProject.id, {
        membershipId: newId(),
        projectRole: 'engineer',
      }),
      'MEMBERSHIP_NOT_FOUND',
      404,
    );
    await expectDomainError(
      addProjectMember(db, tenantA.id, ownerA.id, minimalProject.id, {
        membershipId: tenantBMembershipId,
        projectRole: 'engineer',
      }),
      'MEMBERSHIP_NOT_FOUND',
      404,
    );
    await expectDomainError(
      addProjectMember(db, tenantA.id, ownerA.id, newId(), {
        membershipId: memberMembershipId,
        projectRole: 'engineer',
      }),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateProjectMember(db, tenantA.id, ownerA.id, minimalProject.id, newId(), {
        projectRole: 'viewer',
      }),
      'PROJECT_MEMBER_NOT_FOUND',
      404,
    );
    await expectDomainError(
      listProjectMembers(db, tenantA.id, ownerA.id, newId()),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      listProjectMembers(db, tenantB.id, ownerB.id, minimalProject.id),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      removeProjectMember(db, tenantA.id, ownerA.id, newId(), newId()),
      'PROJECT_NOT_FOUND',
      404,
    );
  });
});

describe('structure creation defaults and tree', () => {
  it('creates minimal and full entities and nests them, including empty branches', async () => {
    const project = await createProject(db, tenantA.id, ownerA.id, {
      code: uniq('PST'),
      name: `PS Tree ${runId}`,
      currency: 'USD',
    });

    const minimalBuilding = await createBuilding(db, tenantA.id, ownerA.id, project.id, {
      code: uniq('BTM'),
      name: 'Minimal building',
    });
    expect(minimalBuilding.description).toBeNull();
    expect(minimalBuilding.floorCount).toBe(0);
    expect(minimalBuilding.sortOrder).toBe(0);

    const fullBuilding = await createBuilding(db, tenantA.id, ownerA.id, project.id, {
      code: uniq('BTF'),
      name: 'Full building',
      description: 'Tower',
      floorCount: 3,
      sortOrder: 7,
    });
    expect(fullBuilding.description).toBe('Tower');
    expect(fullBuilding.floorCount).toBe(3);
    expect(fullBuilding.sortOrder).toBe(7);

    const minimalFloor = await createFloor(db, tenantA.id, ownerA.id, project.id, {
      buildingId: fullBuilding.id,
      code: uniq('FTM'),
      name: 'Minimal floor',
    });
    expect(minimalFloor.level).toBe(0);
    expect(minimalFloor.elevation).toBeNull();
    expect(minimalFloor.area).toBeNull();
    expect(minimalFloor.sortOrder).toBe(0);

    const fullFloor = await createFloor(db, tenantA.id, ownerA.id, project.id, {
      buildingId: fullBuilding.id,
      code: uniq('FTF'),
      name: 'Full floor',
      level: 2,
      elevation: '12.500',
      area: '300.0000',
      sortOrder: 2,
    });
    expect(fullFloor.level).toBe(2);
    expect(fullFloor.elevation).toBe('12.500');
    expect(fullFloor.area).toBe('300.0000');
    expect(fullFloor.sortOrder).toBe(2);

    const minimalZone = await createZone(db, tenantA.id, ownerA.id, project.id, {
      floorId: fullFloor.id,
      code: uniq('ZTM'),
      name: 'Minimal zone',
    });
    expect(minimalZone.usage).toBeNull();
    expect(minimalZone.area).toBeNull();
    expect(minimalZone.sortOrder).toBe(0);

    const fullZone = await createZone(db, tenantA.id, ownerA.id, project.id, {
      floorId: fullFloor.id,
      code: uniq('ZTF'),
      name: 'Full zone',
      usage: 'Offices',
      area: '120.2500',
      sortOrder: 3,
    });
    expect(fullZone.usage).toBe('Offices');
    expect(fullZone.area).toBe('120.2500');
    expect(fullZone.sortOrder).toBe(3);

    const zonelessRoom = await createRoom(db, tenantA.id, ownerA.id, project.id, {
      floorId: fullFloor.id,
      code: uniq('RTM'),
      name: 'Zoneless room',
    });
    expect(zonelessRoom.zoneId).toBeNull();
    expect(zonelessRoom.usage).toBeNull();
    expect(zonelessRoom.area).toBeNull();
    expect(zonelessRoom.sortOrder).toBe(0);

    const nulledZoneRoom = await createRoom(db, tenantA.id, ownerA.id, project.id, {
      floorId: fullFloor.id,
      zoneId: null,
      code: uniq('RTN'),
      name: 'Null zone room',
    });
    expect(nulledZoneRoom.zoneId).toBeNull();

    const fullRoom = await createRoom(db, tenantA.id, ownerA.id, project.id, {
      floorId: fullFloor.id,
      zoneId: fullZone.id,
      code: uniq('RTF'),
      name: 'Full room',
      usage: 'Meeting',
      area: '45.5000',
      sortOrder: 4,
    });
    expect(fullRoom.zoneId).toBe(fullZone.id);
    expect(fullRoom.usage).toBe('Meeting');
    expect(fullRoom.area).toBe('45.5000');
    expect(fullRoom.sortOrder).toBe(4);

    const minimalLot = await createLot(db, tenantA.id, ownerA.id, project.id, {
      code: uniq('LTM'),
      name: 'Minimal lot',
    });
    expect(minimalLot.category).toBeNull();
    expect(minimalLot.description).toBeNull();
    expect(minimalLot.budget).toBeNull();
    expect(minimalLot.currency).toBe('USD');
    expect(minimalLot.sortOrder).toBe(0);

    const fullLot = await createLot(db, tenantA.id, ownerA.id, project.id, {
      code: uniq('LTF'),
      name: 'Full lot',
      category: 'Génie civil',
      description: 'Structural works',
      budget: '90000.0000',
      currency: 'EUR',
      sortOrder: 5,
    });
    expect(fullLot.category).toBe('Génie civil');
    expect(fullLot.description).toBe('Structural works');
    expect(fullLot.budget).toBe('90000.0000');
    expect(fullLot.currency).toBe('EUR');
    expect(fullLot.sortOrder).toBe(5);

    const structure = await getProjectStructure(db, tenantA.id, ownerA.id, project.id);
    expect(structure.project.id).toBe(project.id);
    expect(structure.buildings.map((entry) => entry.id)).toEqual([
      minimalBuilding.id,
      fullBuilding.id,
    ]);
    expect(structure.buildings[0]?.floors).toHaveLength(0);

    const fullBuildingNode = structure.buildings[1];
    expect(fullBuildingNode?.floors.map((entry) => entry.id)).toContain(minimalFloor.id);
    expect(fullBuildingNode?.floors.map((entry) => entry.id)).toContain(fullFloor.id);
    const minimalFloorNode = fullBuildingNode?.floors.find((entry) => entry.id === minimalFloor.id);
    expect(minimalFloorNode?.zones).toHaveLength(0);
    expect(minimalFloorNode?.rooms).toHaveLength(0);
    const fullFloorNode = fullBuildingNode?.floors.find((entry) => entry.id === fullFloor.id);
    expect(fullFloorNode?.zones.map((entry) => entry.id).sort()).toEqual(
      [minimalZone.id, fullZone.id].sort(),
    );
    expect(fullFloorNode?.rooms.map((entry) => entry.id)).toContain(fullRoom.id);
    expect(fullFloorNode?.rooms.map((entry) => entry.id)).toContain(zonelessRoom.id);
    expect(structure.lots.map((entry) => entry.id)).toEqual([minimalLot.id, fullLot.id]);

    await expectDomainError(
      getProjectStructure(db, tenantA.id, ownerA.id, newId()),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      getProjectStructure(db, tenantB.id, ownerB.id, project.id),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('rejects structure creation on an unknown project for every entity type', async () => {
    const ghostProject = newId();
    await expectDomainError(
      createBuilding(db, tenantA.id, ownerA.id, ghostProject, { code: uniq('BG'), name: 'Ghost' }),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createFloor(db, tenantA.id, ownerA.id, ghostProject, {
        buildingId: newId(),
        code: uniq('FG'),
        name: 'Ghost',
      }),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createZone(db, tenantA.id, ownerA.id, ghostProject, {
        floorId: newId(),
        code: uniq('ZG'),
        name: 'Ghost',
      }),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createRoom(db, tenantA.id, ownerA.id, ghostProject, {
        floorId: newId(),
        code: uniq('RG'),
        name: 'Ghost',
      }),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createLot(db, tenantA.id, ownerA.id, ghostProject, { code: uniq('LG'), name: 'Ghost' }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('rejects duplicate codes on create for every entity type', async () => {
    const h = await makeHierarchy();
    const t = tenantA.id;
    const u = ownerA.id;

    const structure = await getProjectStructure(db, t, u, h.projectId);
    const existingBuilding = structure.buildings.find((entry) => entry.id === h.buildingId);
    if (!existingBuilding) {
      throw new Error('Hierarchy building missing');
    }
    await expectDomainError(
      createBuilding(db, t, u, h.projectId, {
        code: existingBuilding.code.toLowerCase(),
        name: 'Duplicate building',
      }),
      'BUILDING_CODE_TAKEN',
      409,
    );
    const building = structure.buildings.find((entry) => entry.id === h.buildingId);
    const floor = building?.floors.find((entry) => entry.id === h.floorId);
    const zone = floor?.zones.find((entry) => entry.id === h.zoneId);
    const room = floor?.rooms.find((entry) => entry.id === h.roomId);
    const lot = structure.lots.find((entry) => entry.id === h.lotId);
    if (!building || !floor || !zone || !room || !lot) {
      throw new Error('Hierarchy fixture incomplete');
    }

    await expectDomainError(
      createFloor(db, t, u, h.projectId, {
        buildingId: h.buildingId,
        code: floor.code.toLowerCase(),
        name: 'Duplicate floor',
      }),
      'FLOOR_CODE_TAKEN',
      409,
    );
    await expectDomainError(
      createZone(db, t, u, h.projectId, {
        floorId: h.floorId,
        code: zone.code.toLowerCase(),
        name: 'Duplicate zone',
      }),
      'ZONE_CODE_TAKEN',
      409,
    );
    await expectDomainError(
      createRoom(db, t, u, h.projectId, {
        floorId: h.floorId,
        code: room.code.toLowerCase(),
        name: 'Duplicate room',
      }),
      'ROOM_CODE_TAKEN',
      409,
    );
    await expectDomainError(
      createLot(db, t, u, h.projectId, {
        code: lot.code.toLowerCase(),
        name: 'Duplicate lot',
      }),
      'LOT_CODE_TAKEN',
      409,
    );
  });

  it('rejects bogus, foreign and mismatched parents', async () => {
    const h = await makeHierarchy();
    const t = tenantA.id;
    const u = ownerA.id;
    const foreign = await makeHierarchy();

    await expectDomainError(
      createFloor(db, t, u, h.projectId, {
        buildingId: newId(),
        code: uniq('FB'),
        name: 'Bogus building',
      }),
      'BUILDING_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createFloor(db, t, u, h.projectId, {
        buildingId: foreign.buildingId,
        code: uniq('FF'),
        name: 'Foreign building',
      }),
      'BUILDING_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createZone(db, t, u, h.projectId, {
        floorId: newId(),
        code: uniq('ZB'),
        name: 'Bogus floor',
      }),
      'FLOOR_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createRoom(db, t, u, h.projectId, {
        floorId: newId(),
        code: uniq('RB'),
        name: 'Bogus floor room',
      }),
      'FLOOR_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createRoom(db, t, u, h.projectId, {
        floorId: h.floorId,
        zoneId: newId(),
        code: uniq('RZ'),
        name: 'Bogus zone room',
      }),
      'ZONE_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createRoom(db, t, u, h.projectId, {
        floorId: h.floorId,
        zoneId: foreign.zoneId,
        code: uniq('RF'),
        name: 'Foreign zone room',
      }),
      'ZONE_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createRoom(db, t, u, h.projectId, {
        floorId: h.floor2Id,
        zoneId: h.zoneId,
        code: uniq('RM'),
        name: 'Mismatched zone room',
      }),
      'ZONE_FLOOR_MISMATCH',
      400,
    );
  });
});

describe('structure updates', () => {
  it('updates a building fully, clears description, no-ops, and rejects dup/unknown', async () => {
    const h = await makeHierarchy();
    const t = tenantA.id;
    const u = ownerA.id;
    const newCode = uniq('BUPD');

    const updated = await updateBuilding(db, t, u, h.projectId, h.buildingId, {
      code: newCode,
      name: 'Renamed building',
      description: 'Described building',
      floorCount: 9,
      sortOrder: 11,
    });
    expect(updated.code).toBe(newCode);
    expect(updated.name).toBe('Renamed building');
    expect(updated.description).toBe('Described building');
    expect(updated.floorCount).toBe(9);
    expect(updated.sortOrder).toBe(11);

    const cleared = await updateBuilding(db, t, u, h.projectId, h.buildingId, {
      description: null,
    });
    expect(cleared.description).toBeNull();
    expect(cleared.code).toBe(newCode);
    expect(cleared.floorCount).toBe(9);

    const untouched = await updateBuilding(db, t, u, h.projectId, h.buildingId, {});
    expect(untouched.code).toBe(newCode);
    expect(untouched.name).toBe('Renamed building');

    await expectDomainError(
      updateBuilding(db, t, u, h.projectId, h.building2Id, { code: newCode.toLowerCase() }),
      'BUILDING_CODE_TAKEN',
      409,
    );
    await expectDomainError(
      updateBuilding(db, t, u, h.projectId, newId(), { name: 'Ghost' }),
      'BUILDING_NOT_FOUND',
      404,
    );
    const foreign = await makeHierarchy();
    await expectDomainError(
      updateBuilding(db, t, u, h.projectId, foreign.buildingId, { name: 'Foreign' }),
      'BUILDING_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateBuilding(db, t, u, newId(), h.buildingId, { name: 'Ghost project' }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('updates a floor fully, clears elevation/area, no-ops, and rejects dup/unknown', async () => {
    const h = await makeHierarchy();
    const t = tenantA.id;
    const u = ownerA.id;
    const newCode = uniq('FUPD');

    const updated = await updateFloor(db, t, u, h.projectId, h.floorId, {
      code: newCode,
      name: 'Renamed floor',
      level: 5,
      elevation: '15.250',
      area: '410.0000',
      sortOrder: 6,
    });
    expect(updated.code).toBe(newCode);
    expect(updated.name).toBe('Renamed floor');
    expect(updated.level).toBe(5);
    expect(updated.elevation).toBe('15.250');
    expect(updated.area).toBe('410.0000');
    expect(updated.sortOrder).toBe(6);

    const cleared = await updateFloor(db, t, u, h.projectId, h.floorId, {
      elevation: null,
      area: null,
    });
    expect(cleared.elevation).toBeNull();
    expect(cleared.area).toBeNull();
    expect(cleared.code).toBe(newCode);

    const untouched = await updateFloor(db, t, u, h.projectId, h.floorId, {});
    expect(untouched.code).toBe(newCode);
    expect(untouched.level).toBe(5);

    await expectDomainError(
      updateFloor(db, t, u, h.projectId, h.floor2Id, { code: newCode.toLowerCase() }),
      'FLOOR_CODE_TAKEN',
      409,
    );
    await expectDomainError(
      updateFloor(db, t, u, h.projectId, newId(), { name: 'Ghost' }),
      'FLOOR_NOT_FOUND',
      404,
    );
  });

  it('updates a zone fully, clears usage/area, no-ops, and rejects dup/unknown', async () => {
    const h = await makeHierarchy();
    const t = tenantA.id;
    const u = ownerA.id;
    const newCode = uniq('ZUPD');

    const updated = await updateZone(db, t, u, h.projectId, h.zoneId, {
      code: newCode,
      name: 'Renamed zone',
      usage: 'Storage',
      area: '80.0000',
      sortOrder: 8,
    });
    expect(updated.code).toBe(newCode);
    expect(updated.name).toBe('Renamed zone');
    expect(updated.usage).toBe('Storage');
    expect(updated.area).toBe('80.0000');
    expect(updated.sortOrder).toBe(8);

    const cleared = await updateZone(db, t, u, h.projectId, h.zoneId, {
      usage: null,
      area: null,
    });
    expect(cleared.usage).toBeNull();
    expect(cleared.area).toBeNull();
    expect(cleared.code).toBe(newCode);

    const untouched = await updateZone(db, t, u, h.projectId, h.zoneId, {});
    expect(untouched.code).toBe(newCode);
    expect(untouched.name).toBe('Renamed zone');

    await expectDomainError(
      updateZone(db, t, u, h.projectId, h.zone2Id, { code: newCode.toLowerCase() }),
      'ZONE_CODE_TAKEN',
      409,
    );
    await expectDomainError(
      updateZone(db, t, u, h.projectId, newId(), { name: 'Ghost' }),
      'ZONE_NOT_FOUND',
      404,
    );
  });

  it('updates a room fully, reassigns/clears its zone, and rejects dup/unknown/mismatch', async () => {
    const h = await makeHierarchy();
    const t = tenantA.id;
    const u = ownerA.id;
    const newCode = uniq('RUPD');

    const updated = await updateRoom(db, t, u, h.projectId, h.roomId, {
      zoneId: h.zone2Id,
      code: newCode,
      name: 'Renamed room',
      usage: 'Office',
      area: '25.5000',
      sortOrder: 9,
    });
    expect(updated.zoneId).toBe(h.zone2Id);
    expect(updated.code).toBe(newCode);
    expect(updated.name).toBe('Renamed room');
    expect(updated.usage).toBe('Office');
    expect(updated.area).toBe('25.5000');
    expect(updated.sortOrder).toBe(9);

    const cleared = await updateRoom(db, t, u, h.projectId, h.roomId, {
      zoneId: null,
      usage: null,
      area: null,
    });
    expect(cleared.zoneId).toBeNull();
    expect(cleared.usage).toBeNull();
    expect(cleared.area).toBeNull();
    expect(cleared.code).toBe(newCode);

    const untouched = await updateRoom(db, t, u, h.projectId, h.roomId, {});
    expect(untouched.code).toBe(newCode);
    expect(untouched.zoneId).toBeNull();

    await expectDomainError(
      updateRoom(db, t, u, h.projectId, h.room2Id, { code: newCode.toLowerCase() }),
      'ROOM_CODE_TAKEN',
      409,
    );
    await expectDomainError(
      updateRoom(db, t, u, h.projectId, newId(), { name: 'Ghost' }),
      'ROOM_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateRoom(db, t, u, h.projectId, h.roomId, { zoneId: newId() }),
      'ZONE_NOT_FOUND',
      404,
    );
    const otherFloorZone = await createZone(db, t, u, h.projectId, {
      floorId: h.floor2Id,
      code: uniq('ZX'),
      name: 'Other floor zone',
    });
    await expectDomainError(
      updateRoom(db, t, u, h.projectId, h.roomId, { zoneId: otherFloorZone.id }),
      'ZONE_FLOOR_MISMATCH',
      400,
    );
  });

  it('updates a lot fully, clears nullable fields, no-ops, and rejects dup/unknown', async () => {
    const h = await makeHierarchy();
    const t = tenantA.id;
    const u = ownerA.id;
    const newCode = uniq('LUPD');

    const updated = await updateLot(db, t, u, h.projectId, h.lotId, {
      code: newCode,
      name: 'Renamed lot',
      category: 'Plomberie',
      description: 'Sanitary works',
      budget: '120000.0000',
      currency: 'GBP',
      sortOrder: 12,
    });
    expect(updated.code).toBe(newCode);
    expect(updated.name).toBe('Renamed lot');
    expect(updated.category).toBe('Plomberie');
    expect(updated.description).toBe('Sanitary works');
    expect(updated.budget).toBe('120000.0000');
    expect(updated.currency).toBe('GBP');
    expect(updated.sortOrder).toBe(12);

    const cleared = await updateLot(db, t, u, h.projectId, h.lotId, {
      category: null,
      description: null,
      budget: null,
      currency: null,
    });
    expect(cleared.category).toBeNull();
    expect(cleared.description).toBeNull();
    expect(cleared.budget).toBeNull();
    expect(cleared.currency).toBeNull();
    expect(cleared.code).toBe(newCode);

    const untouched = await updateLot(db, t, u, h.projectId, h.lotId, {});
    expect(untouched.code).toBe(newCode);
    expect(untouched.name).toBe('Renamed lot');
    expect(untouched.sortOrder).toBe(12);

    await expectDomainError(
      updateLot(db, t, u, h.projectId, h.lot2Id, { code: newCode.toLowerCase() }),
      'LOT_CODE_TAKEN',
      409,
    );
    await expectDomainError(
      updateLot(db, t, u, h.projectId, newId(), { name: 'Ghost' }),
      'LOT_NOT_FOUND',
      404,
    );
    const foreign = await makeHierarchy();
    await expectDomainError(
      updateLot(db, t, u, h.projectId, foreign.lotId, { name: 'Foreign' }),
      'LOT_NOT_FOUND',
      404,
    );
  });
});
