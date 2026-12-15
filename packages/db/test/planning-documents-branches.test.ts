import { DomainError, newId } from '@p01/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { scheduleDependencies, users } from '../src/schema';
import {
  archiveDocument,
  createDocument,
  createDocumentVersion,
  createDocumentVisa,
  createFileRecord,
  getDocument,
  getFileRecord,
  listDocuments,
  listDocumentVersions,
  listDocumentVisas,
  loadDocumentRow,
  loadFileRow,
  markFileScanResult,
  updateDocument,
} from '../src/services/documents';
import { addMember } from '../src/services/members';
import {
  createScheduleActivity,
  createScheduleDependency,
  deleteScheduleDependency,
  getCriticalPath,
  getScheduleActivity,
  listAllScheduleActivities,
  listScheduleActivities,
  listScheduleDependencies,
  updateScheduleActivity,
} from '../src/services/planning';
import {
  createBuilding,
  createFloor,
  createLot,
  createRoom,
  createZone,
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
let seq = 0;
const uniq = (prefix: string): string => `${prefix}-${++seq}`;

async function createUser(label: string): Promise<string> {
  const [created] = await db.auth
    .insert(users)
    .values({
      name: `Planning documents ${label}`,
      email: `plandoc-${label}-${runId}@p01.test`,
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

const day = (d: number): Date => new Date(Date.UTC(2026, 0, d));
const checksum = (): string => newId().replace(/-/g, '').repeat(4).slice(0, 64);

async function makeFile(
  status: 'pending_upload' | 'clean' | 'infected' | 'failed',
): Promise<{ id: string; checksum: string }> {
  const sum = checksum();
  const file = await createFileRecord(db, {
    tenantId: tenant.id,
    projectId,
    userId: ownerId,
    storageKey: `test/${runId}/${newId()}/fixture.pdf`,
    originalName: 'fixture.pdf',
    contentType: 'application/pdf',
    sizeBytes: 2048,
  });
  if (status !== 'pending_upload') {
    await markFileScanResult(db, tenant.id, ownerId, projectId, file.id, {
      scanStatus: status,
      checksumSha256: sum,
      scanMessage: `${status} fixture`,
    });
  }
  return { id: file.id, checksum: sum };
}

async function makeProject(): Promise<string> {
  const project = await createProject(db, tenant.id, ownerId, {
    code: uniq('CPM'),
    name: `CPM project ${runId}`,
    status: 'execution',
    currency: 'MAD',
  });
  return project.id;
}

let ownerId: string;
let deciderId: string;
let ownerBId: string;
let tenant: TenantRecord;
let tenantB: TenantRecord;
let projectId: string;
let emptyProjectId: string;
let buildingId: string;
let floorId: string;
let roomId: string;
let lotId: string;
let lot2Id: string;

// IDs produced by an earlier sequential test and consumed by a later one.
const shared: {
  fileId?: string;
  versionDocId?: string;
  v1FileId?: string;
  v2FileId?: string;
} = {};

let minimalDocId: string;
let minimalDocCode: string;
let correspondenceDocId: string;
let plainFileId: string;

beforeAll(async () => {
  ownerId = await createUser('owner');
  deciderId = await createUser('decider');
  ownerBId = await createUser('owner-b');

  tenant = await createTenant(db, {
    userId: ownerId,
    name: `Planning Documents ${runId}`,
    slug: `plandoc-${runId}`,
    defaultLocale: 'fr',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });
  // The decider acts inside this tenant/project: RLS visibility is via
  // app.can_access_project, which the owner role satisfies (project:read_all).
  await addMember(db, tenant.id, ownerId, {
    email: `plandoc-decider-${runId}@p01.test`,
    roleCodes: ['owner'],
  });

  tenantB = await createTenant(db, {
    userId: ownerBId,
    name: `Planning Documents B ${runId}`,
    slug: `plandoc-b-${runId}`,
    defaultLocale: 'fr',
    currency: 'EUR',
    timezone: 'Europe/Paris',
  });

  const project = await createProject(db, tenant.id, ownerId, {
    code: `PLANDOC-${runId}`,
    name: 'Planning documents project',
    status: 'execution',
    budget: '1000000.0000',
    currency: 'MAD',
  });
  projectId = project.id;

  const emptyProject = await createProject(db, tenant.id, ownerId, {
    code: `PLANDOC-E-${runId}`,
    name: 'Planning documents empty project',
    status: 'design',
    currency: 'MAD',
  });
  emptyProjectId = emptyProject.id;

  const building = await createBuilding(db, tenant.id, ownerId, projectId, {
    code: 'B1',
    name: 'Main building',
  });
  buildingId = building.id;
  const floor = await createFloor(db, tenant.id, ownerId, projectId, {
    buildingId,
    code: 'F1',
    name: 'Ground floor',
    level: 0,
  });
  floorId = floor.id;
  const zone = await createZone(db, tenant.id, ownerId, projectId, {
    floorId,
    code: 'Z1',
    name: 'North zone',
  });
  const room = await createRoom(db, tenant.id, ownerId, projectId, {
    floorId,
    zoneId: zone.id,
    code: 'R1',
    name: 'Room 101',
  });
  roomId = room.id;
  const lot = await createLot(db, tenant.id, ownerId, projectId, {
    code: 'LOT-1',
    name: 'Structure',
  });
  lotId = lot.id;
  const lot2 = await createLot(db, tenant.id, ownerId, projectId, {
    code: 'LOT-2',
    name: 'Finishing',
  });
  lot2Id = lot2.id;
});

afterAll(async () => {
  await db.close();
});

describe('planning schedule activities', () => {
  let parentId: string;
  let childId: string;
  let milestoneId: string;

  it('creates activities with full hierarchy and with defaults, and reads them back', async () => {
    const parent = await createScheduleActivity(db, tenant.id, ownerId, projectId, {
      code: uniq('ACT'),
      name: `Parent activity ${runId}`,
      startDate: day(1),
      endDate: day(5),
    });
    parentId = parent.id;
    expect(parent.progress).toBe('0.00');
    expect(parent.status).toBe('not_started');
    expect(parent.isMilestone).toBe(false);
    expect(parent.parentId).toBeNull();
    expect(parent.description).toBeNull();

    const child = await createScheduleActivity(db, tenant.id, ownerId, projectId, {
      code: uniq('ACT'),
      name: 'Child activity',
      description: 'child description',
      parentId,
      lotId,
      buildingId,
      floorId,
      roomId,
      startDate: day(6),
      endDate: day(10),
      progress: '25.00',
      status: 'in_progress',
      isMilestone: false,
      sortOrder: 5,
    });
    childId = child.id;
    expect(child.parentId).toBe(parentId);
    expect(child.lotId).toBe(lotId);
    expect(child.buildingId).toBe(buildingId);
    expect(child.floorId).toBe(floorId);
    expect(child.roomId).toBe(roomId);
    expect(child.progress).toBe('25.00');
    expect(child.sortOrder).toBe(5);

    const milestone = await createScheduleActivity(db, tenant.id, ownerId, projectId, {
      code: uniq('ACTM'),
      name: 'Milestone',
      startDate: day(31),
      endDate: day(31),
      isMilestone: true,
      status: 'completed',
    });
    milestoneId = milestone.id;
    expect(milestone.isMilestone).toBe(true);

    const fetched = await getScheduleActivity(db, tenant.id, ownerId, projectId, childId);
    expect(fetched.id).toBe(childId);
    expect(fetched.code).toBe(child.code);

    await expectDomainError(
      getScheduleActivity(db, tenant.id, ownerId, projectId, newId()),
      'ACTIVITY_NOT_FOUND',
      404,
    );
    await expectDomainError(
      getScheduleActivity(db, tenantB.id, ownerBId, projectId, childId),
      'ACTIVITY_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createScheduleActivity(db, tenant.id, ownerId, projectId, {
        code: child.code,
        name: 'Duplicate code',
        startDate: day(1),
        endDate: day(2),
      }),
      'ACTIVITY_CODE_TAKEN',
      409,
    );
    await expectDomainError(
      createScheduleActivity(db, tenant.id, ownerId, newId(), {
        code: uniq('ACT'),
        name: 'Unknown project',
        startDate: day(1),
        endDate: day(2),
      }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('rejects every unknown hierarchy reference on create', async () => {
    const base = {
      code: uniq('ACTH'),
      name: 'Hierarchy probe',
      startDate: day(1),
      endDate: day(2),
    };
    await expectDomainError(
      createScheduleActivity(db, tenant.id, ownerId, projectId, {
        ...base,
        code: uniq('ACTH'),
        parentId: newId(),
      }),
      'ACTIVITY_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createScheduleActivity(db, tenant.id, ownerId, projectId, {
        ...base,
        code: uniq('ACTH'),
        lotId: newId(),
      }),
      'LOT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createScheduleActivity(db, tenant.id, ownerId, projectId, {
        ...base,
        code: uniq('ACTH'),
        buildingId: newId(),
      }),
      'BUILDING_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createScheduleActivity(db, tenant.id, ownerId, projectId, {
        ...base,
        code: uniq('ACTH'),
        floorId: newId(),
      }),
      'FLOOR_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createScheduleActivity(db, tenant.id, ownerId, projectId, {
        ...base,
        code: uniq('ACTH'),
        roomId: newId(),
      }),
      'ROOM_NOT_FOUND',
      404,
    );
  });

  it('lists activities by search, status, lot and building with pagination', async () => {
    const byCode = await listScheduleActivities(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 10,
      search: uniq('nomatch'),
    });
    expect(byCode.total).toBe(0);

    const parent = await getScheduleActivity(db, tenant.id, ownerId, projectId, parentId);
    const byParentCode = await listScheduleActivities(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 10,
      search: parent.code,
    });
    expect(byParentCode.total).toBe(1);

    const byName = await listScheduleActivities(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 10,
      search: 'Parent activity',
    });
    expect(byName.items.some((a) => a.id === parentId)).toBe(true);

    const byStatus = await listScheduleActivities(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      status: 'in_progress',
    });
    expect(byStatus.items.some((a) => a.id === childId)).toBe(true);
    expect(byStatus.items.every((a) => a.status === 'in_progress')).toBe(true);

    const byLot = await listScheduleActivities(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      lotId,
    });
    expect(byLot.items.some((a) => a.id === childId)).toBe(true);

    const byBuilding = await listScheduleActivities(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      buildingId,
    });
    expect(byBuilding.items.some((a) => a.id === childId)).toBe(true);

    const page1 = await listScheduleActivities(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 1,
    });
    const page2 = await listScheduleActivities(db, tenant.id, ownerId, projectId, {
      page: 2,
      pageSize: 1,
    });
    expect(page1.total).toBeGreaterThanOrEqual(3);
    expect(page1.items[0]?.id).not.toBe(page2.items[0]?.id);

    await expectDomainError(
      listScheduleActivities(db, tenant.id, ownerId, newId(), { page: 1, pageSize: 10 }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('updates every activity field, clears hierarchy links and rejects bad updates', async () => {
    const target = await createScheduleActivity(db, tenant.id, ownerId, projectId, {
      code: uniq('ACTU'),
      name: 'To update',
      startDate: day(1),
      endDate: day(3),
    });
    const newCode = uniq('ACTUN');
    const updated = await updateScheduleActivity(db, tenant.id, ownerId, projectId, target.id, {
      code: newCode,
      name: 'Updated activity',
      description: 'updated description',
      parentId,
      lotId: lot2Id,
      buildingId,
      floorId,
      roomId,
      startDate: day(2),
      endDate: day(9),
      progress: '80.00',
      status: 'delayed',
      isMilestone: true,
      sortOrder: 9,
    });
    expect(updated.code).toBe(newCode);
    expect(updated.parentId).toBe(parentId);
    expect(updated.lotId).toBe(lot2Id);
    expect(updated.progress).toBe('80.00');
    expect(updated.status).toBe('delayed');
    expect(updated.isMilestone).toBe(true);
    expect(updated.sortOrder).toBe(9);

    const cleared = await updateScheduleActivity(db, tenant.id, ownerId, projectId, target.id, {
      description: null,
      parentId: null,
      lotId: null,
      buildingId: null,
      floorId: null,
      roomId: null,
      progress: '0.00',
      status: 'not_started',
      isMilestone: false,
    });
    expect(cleared.description).toBeNull();
    expect(cleared.parentId).toBeNull();
    expect(cleared.lotId).toBeNull();
    expect(cleared.buildingId).toBeNull();
    expect(cleared.floorId).toBeNull();
    expect(cleared.roomId).toBeNull();

    const untouched = await updateScheduleActivity(
      db,
      tenant.id,
      ownerId,
      projectId,
      target.id,
      {},
    );
    expect(untouched.code).toBe(newCode);

    await expectDomainError(
      updateScheduleActivity(db, tenant.id, ownerId, projectId, target.id, {
        code: milestoneId
          ? (await getScheduleActivity(db, tenant.id, ownerId, projectId, milestoneId)).code
          : 'x',
      }),
      'ACTIVITY_CODE_TAKEN',
      409,
    );
    await expectDomainError(
      updateScheduleActivity(db, tenant.id, ownerId, projectId, newId(), { name: 'Missing' }),
      'ACTIVITY_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateScheduleActivity(db, tenant.id, ownerId, projectId, target.id, {
        parentId: newId(),
      }),
      'ACTIVITY_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateScheduleActivity(db, tenant.id, ownerId, projectId, target.id, { lotId: newId() }),
      'LOT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateScheduleActivity(db, tenant.id, ownerId, projectId, target.id, {
        buildingId: newId(),
      }),
      'BUILDING_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateScheduleActivity(db, tenant.id, ownerId, projectId, target.id, { floorId: newId() }),
      'FLOOR_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateScheduleActivity(db, tenant.id, ownerId, projectId, target.id, { roomId: newId() }),
      'ROOM_NOT_FOUND',
      404,
    );
  });

  it('lists all activities newest-start first, including on an empty project', async () => {
    const all = await listAllScheduleActivities(db, tenant.id, ownerId, projectId);
    expect(all.some((a) => a.id === childId)).toBe(true);
    expect(all.some((a) => a.id === milestoneId)).toBe(true);
    const starts = all.map((a) => new Date(a.startDate).getTime());
    for (let i = 1; i < starts.length; i += 1) {
      expect(starts[i - 1] as number).toBeGreaterThanOrEqual(starts[i] as number);
    }

    const empty = await listAllScheduleActivities(db, tenant.id, ownerId, emptyProjectId);
    expect(empty).toEqual([]);

    await expectDomainError(
      listAllScheduleActivities(db, tenant.id, ownerId, newId()),
      'PROJECT_NOT_FOUND',
      404,
    );
  });
});

describe('planning dependencies', () => {
  it('creates, lists and deletes dependencies of every type with cycle guards', async () => {
    const make = async (name: string): Promise<string> =>
      (
        await createScheduleActivity(db, tenant.id, ownerId, projectId, {
          code: uniq('DEPA'),
          name,
          startDate: day(1),
          endDate: day(3),
        })
      ).id;
    const a = await make('Dep A');
    const b = await make('Dep B');
    const c = await make('Dep C');
    const d = await make('Dep D');

    const fs = await createScheduleDependency(db, tenant.id, ownerId, projectId, {
      predecessorId: a,
      successorId: b,
      type: 'FS',
      lagDays: 2,
    });
    expect(fs.type).toBe('FS');
    expect(fs.lagDays).toBe(2);

    const defaulted = await createScheduleDependency(db, tenant.id, ownerId, projectId, {
      predecessorId: b,
      successorId: c,
    });
    expect(defaulted.type).toBe('FS');
    expect(defaulted.lagDays).toBe(0);

    const ss = await createScheduleDependency(db, tenant.id, ownerId, projectId, {
      predecessorId: a,
      successorId: d,
      type: 'SS',
      lagDays: 1,
    });
    expect(ss.type).toBe('SS');
    const ff = await createScheduleDependency(db, tenant.id, ownerId, projectId, {
      predecessorId: b,
      successorId: d,
      type: 'FF',
      lagDays: 1,
    });
    expect(ff.type).toBe('FF');
    const sf = await createScheduleDependency(db, tenant.id, ownerId, projectId, {
      predecessorId: c,
      successorId: d,
      type: 'SF',
      lagDays: 3,
    });
    expect(sf.type).toBe('SF');

    const listed = await listScheduleDependencies(db, tenant.id, ownerId, projectId);
    expect(listed.map((dep) => dep.id)).toEqual(
      expect.arrayContaining([fs.id, defaulted.id, ss.id, ff.id, sf.id]),
    );

    await expectDomainError(
      createScheduleDependency(db, tenant.id, ownerId, projectId, {
        predecessorId: a,
        successorId: b,
        type: 'FS',
      }),
      'DEPENDENCY_EXISTS',
      409,
    );
    await expectDomainError(
      createScheduleDependency(db, tenant.id, ownerId, projectId, {
        predecessorId: a,
        successorId: a,
      }),
      'DEPENDENCY_CYCLE',
      409,
    );
    await expectDomainError(
      createScheduleDependency(db, tenant.id, ownerId, projectId, {
        predecessorId: c,
        successorId: a,
      }),
      'DEPENDENCY_CYCLE',
      409,
    );
    await expectDomainError(
      createScheduleDependency(db, tenant.id, ownerId, projectId, {
        predecessorId: newId(),
        successorId: b,
      }),
      'ACTIVITY_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createScheduleDependency(db, tenant.id, ownerId, projectId, {
        predecessorId: a,
        successorId: newId(),
      }),
      'ACTIVITY_NOT_FOUND',
      404,
    );
    await expectDomainError(
      listScheduleDependencies(db, tenant.id, ownerId, newId()),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createScheduleDependency(db, tenant.id, ownerId, newId(), {
        predecessorId: a,
        successorId: b,
      }),
      'PROJECT_NOT_FOUND',
      404,
    );

    // Migration 0014 grants app_user a tenant/project-scoped DELETE on
    // schedule_dependencies (0005 omitted it, making the delete unreachable).
    await deleteScheduleDependency(db, tenant.id, ownerId, projectId, sf.id);
    const afterDelete = await listScheduleDependencies(db, tenant.id, ownerId, projectId);
    expect(afterDelete.some((dep) => dep.id === sf.id)).toBe(false);
    await expectDomainError(
      deleteScheduleDependency(db, tenant.id, ownerId, projectId, sf.id),
      'DEPENDENCY_NOT_FOUND',
      404,
    );

    const emptyDeps = await listScheduleDependencies(db, tenant.id, ownerId, emptyProjectId);
    expect(emptyDeps).toEqual([]);
  });
});

describe('planning critical path', () => {
  const act = async (
    pid: string,
    name: string,
    start: number,
    end: number,
    extra: Partial<Parameters<typeof createScheduleActivity>[4]> = {},
  ): Promise<string> =>
    (
      await createScheduleActivity(db, tenant.id, ownerId, pid, {
        code: uniq('CPMA'),
        name,
        startDate: day(start),
        endDate: day(end),
        ...extra,
      })
    ).id;

  it('returns an empty result for a project without activities or with only cancelled ones', async () => {
    const pid = await makeProject();
    const empty = await getCriticalPath(db, tenant.id, ownerId, pid);
    expect(empty.activities).toEqual([]);
    expect(empty.dependencies).toEqual([]);
    expect(empty.projectDurationDays).toBe(0);
    expect(empty.criticalPath).toEqual([]);
    expect(empty.generatedAt).toBeTruthy();

    const x = await act(pid, 'Cancelled X', 1, 2, { status: 'cancelled' });
    const y = await act(pid, 'Cancelled Y', 3, 4, { status: 'cancelled' });
    await createScheduleDependency(db, tenant.id, ownerId, pid, {
      predecessorId: x,
      successorId: y,
      type: 'FS',
    });
    const cancelledOnly = await getCriticalPath(db, tenant.id, ownerId, pid);
    expect(cancelledOnly.activities).toEqual([]);
    expect(cancelledOnly.dependencies).toEqual([]);
    expect(cancelledOnly.projectDurationDays).toBe(0);

    await expectDomainError(
      getCriticalPath(db, tenant.id, ownerId, newId()),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('computes the FS chain, leaves an independent activity with float, ignores cancelled links and ends at a milestone', async () => {
    const pid = await makeProject();
    const a = await act(pid, 'FS A', 1, 5);
    const b = await act(pid, 'FS B', 10, 12);
    const c = await act(pid, 'FS independent C', 10, 11);
    const x = await act(pid, 'FS cancelled X', 1, 2, { status: 'cancelled' });
    await createScheduleDependency(db, tenant.id, ownerId, pid, {
      predecessorId: a,
      successorId: b,
      type: 'FS',
      lagDays: 2,
    });
    await createScheduleDependency(db, tenant.id, ownerId, pid, {
      predecessorId: a,
      successorId: x,
      type: 'FS',
      lagDays: 0,
    });

    const cpm = await getCriticalPath(db, tenant.id, ownerId, pid);
    expect(cpm.projectDurationDays).toBe(10);
    expect(cpm.criticalPath).toEqual([a, b]);
    expect(cpm.activities.map((item) => item.id)).not.toContain(x);
    // The cancelled-link dependency is still reported, just not computed.
    expect(cpm.dependencies).toHaveLength(2);
    const byId = new Map(cpm.activities.map((item) => [item.id, item]));
    expect(byId.get(a)?.durationDays).toBe(5);
    expect(byId.get(b)?.earlyStart).toBe(7);
    expect(byId.get(b)?.earlyFinish).toBe(10);
    expect(byId.get(b)?.totalFloat).toBe(0);
    expect(byId.get(c)?.totalFloat).toBe(8);
    expect(byId.get(c)?.isCritical).toBe(false);

    const m = await act(pid, 'FS milestone', 31, 31, { isMilestone: true });
    await createScheduleDependency(db, tenant.id, ownerId, pid, {
      predecessorId: b,
      successorId: m,
      type: 'FS',
      lagDays: 0,
    });
    const withMilestone = await getCriticalPath(db, tenant.id, ownerId, pid);
    const byId2 = new Map(withMilestone.activities.map((item) => [item.id, item]));
    expect(byId2.get(m)?.durationDays).toBe(0);
    expect(byId2.get(m)?.earlyStart).toBe(10);
    expect(withMilestone.criticalPath).toEqual([a, b, m]);
  });

  it('computes SS, FF and SF dependency arithmetic', async () => {
    // SS: A(5d) -SS+2-> B(4d): B starts at day-offset 2, both critical, total 6.
    const ssPid = await makeProject();
    const ssA = await act(ssPid, 'SS A', 1, 5);
    const ssB = await act(ssPid, 'SS B', 6, 9);
    await createScheduleDependency(db, tenant.id, ownerId, ssPid, {
      predecessorId: ssA,
      successorId: ssB,
      type: 'SS',
      lagDays: 2,
    });
    const ss = await getCriticalPath(db, tenant.id, ownerId, ssPid);
    const ssById = new Map(ss.activities.map((item) => [item.id, item]));
    expect(ss.projectDurationDays).toBe(6);
    expect(ssById.get(ssB)?.earlyStart).toBe(2);
    expect(ssById.get(ssA)?.totalFloat).toBe(0);
    expect(ssById.get(ssB)?.totalFloat).toBe(0);
    expect(ss.criticalPath).toEqual([ssA, ssB]);

    // FF: A(5d) -FF+1-> B(4d): B ES = 5+1-4 = 2, both critical, total 6.
    const ffPid = await makeProject();
    const ffA = await act(ffPid, 'FF A', 1, 5);
    const ffB = await act(ffPid, 'FF B', 6, 9);
    await createScheduleDependency(db, tenant.id, ownerId, ffPid, {
      predecessorId: ffA,
      successorId: ffB,
      type: 'FF',
      lagDays: 1,
    });
    const ff = await getCriticalPath(db, tenant.id, ownerId, ffPid);
    const ffById = new Map(ff.activities.map((item) => [item.id, item]));
    expect(ff.projectDurationDays).toBe(6);
    expect(ffById.get(ffB)?.earlyStart).toBe(2);
    expect(ff.criticalPath).toEqual([ffA, ffB]);

    // SF: A(5d) -SF+3-> B(4d): B ES = max(0, 0+3-4) = 0; A critical, B float 1.
    const sfPid = await makeProject();
    const sfA = await act(sfPid, 'SF A', 1, 5);
    const sfB = await act(sfPid, 'SF B', 6, 9);
    await createScheduleDependency(db, tenant.id, ownerId, sfPid, {
      predecessorId: sfA,
      successorId: sfB,
      type: 'SF',
      lagDays: 3,
    });
    const sf = await getCriticalPath(db, tenant.id, ownerId, sfPid);
    const sfById = new Map(sf.activities.map((item) => [item.id, item]));
    expect(sf.projectDurationDays).toBe(5);
    expect(sfById.get(sfB)?.earlyStart).toBe(0);
    expect(sfById.get(sfB)?.totalFloat).toBe(1);
    expect(sfById.get(sfB)?.isCritical).toBe(false);
    expect(sf.criticalPath).toEqual([sfA]);
  });

  it('detects a cycle inserted directly in the database', async () => {
    const pid = await makeProject();
    const a = await act(pid, 'Cycle A', 1, 3);
    const b = await act(pid, 'Cycle B', 4, 6);
    await createScheduleDependency(db, tenant.id, ownerId, pid, {
      predecessorId: a,
      successorId: b,
      type: 'FS',
    });
    // Bypass the service guard so the CPM topological sort sees the cycle.
    await db.withTenant(tenant.id, ownerId, async (tx) => {
      await tx.insert(scheduleDependencies).values({
        id: newId(),
        tenantId: tenant.id,
        projectId: pid,
        predecessorId: b,
        successorId: a,
        type: 'FS',
        lagDays: 0,
        createdBy: ownerId,
        updatedBy: ownerId,
      });
    });
    await expectDomainError(getCriticalPath(db, tenant.id, ownerId, pid), 'DEPENDENCY_CYCLE', 409);
  });
});

describe('documents CRUD and listing', () => {
  it('creates documents with defaults and with every correspondence/plan field', async () => {
    minimalDocCode = uniq('DOC');
    const minimal = await createDocument(db, tenant.id, ownerId, projectId, {
      code: minimalDocCode,
      title: `Minimal document ${runId}`,
    });
    minimalDocId = minimal.id;
    expect(minimal.type).toBe('other');
    expect(minimal.status).toBe('draft');
    expect(minimal.confidentiality).toBe('internal');
    expect(minimal.description).toBeNull();
    expect(minimal.direction).toBeNull();
    expect(minimal.buildingId).toBeNull();
    expect(minimal.currentVersionId).toBeNull();
    expect(minimal.correspondenceDate).toBeNull();
    expect(minimal.issuedAt).toBeNull();

    const corrDate = day(15);
    const correspondence = await createDocument(db, tenant.id, ownerId, projectId, {
      code: uniq('DOC'),
      title: `Incoming letter ${runId}`,
      description: 'correspondence description',
      type: 'correspondence',
      confidentiality: 'restricted',
      discipline: 'structure',
      category: 'ged-category',
      direction: 'incoming',
      counterparty: 'Client SA',
      reference: uniq('REF'),
      correspondenceDate: corrDate,
      buildingId,
      lotId,
      issuedAt: day(16),
    });
    correspondenceDocId = correspondence.id;
    expect(correspondence.type).toBe('correspondence');
    expect(correspondence.direction).toBe('incoming');
    expect(correspondence.confidentiality).toBe('restricted');
    expect(correspondence.correspondenceDate).toBe(corrDate.toISOString());
    expect(correspondence.buildingId).toBe(buildingId);
    expect(correspondence.lotId).toBe(lotId);

    const plan = await createDocument(db, tenant.id, ownerId, projectId, {
      code: uniq('DOCP'),
      title: 'Floor plan',
      type: 'plan',
      planType: 'floor_plan',
      discipline: 'architecture',
      buildingId,
    });
    expect(plan.planType).toBe('floor_plan');

    await expectDomainError(
      createDocument(db, tenant.id, ownerId, projectId, {
        code: minimalDocCode,
        title: 'Duplicate code',
      }),
      'DOCUMENT_CODE_TAKEN',
      409,
    );
    await expectDomainError(
      createDocument(db, tenant.id, ownerId, newId(), {
        code: uniq('DOC'),
        title: 'Unknown project',
      }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('loads document and file rows directly and lists documents with every filter', async () => {
    const file = await createFileRecord(db, {
      tenantId: tenant.id,
      projectId,
      userId: ownerId,
      storageKey: `test/${runId}/${newId()}/plain.pdf`,
      originalName: 'plain.pdf',
      contentType: 'application/pdf',
      sizeBytes: 1024,
    });
    plainFileId = file.id;
    expect(file.scanStatus).toBe('pending_upload');

    const loadedDoc = await db.withTenant(tenant.id, ownerId, async (tx) =>
      loadDocumentRow(tx, tenant.id, projectId, minimalDocId),
    );
    expect(loadedDoc.code).toBe(minimalDocCode);
    const loadedFile = await db.withTenant(tenant.id, ownerId, async (tx) =>
      loadFileRow(tx, tenant.id, projectId, plainFileId),
    );
    expect(loadedFile.id).toBe(plainFileId);

    await expectDomainError(
      db.withTenant(tenant.id, ownerId, async (tx) =>
        loadDocumentRow(tx, tenant.id, projectId, newId()),
      ),
      'DOCUMENT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      db.withTenant(tenant.id, ownerId, async (tx) =>
        loadFileRow(tx, tenant.id, projectId, newId()),
      ),
      'FILE_NOT_FOUND',
      404,
    );

    const detail = await getDocument(db, tenant.id, ownerId, projectId, minimalDocId);
    expect(detail.currentVersion).toBeNull();
    expect(detail.versions).toEqual([]);
    expect(detail.visas).toEqual([]);
    await expectDomainError(
      getDocument(db, tenant.id, ownerId, projectId, newId()),
      'DOCUMENT_NOT_FOUND',
      404,
    );

    const byType = await listDocuments(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 10,
      type: 'correspondence',
    });
    expect(byType.items.some((doc) => doc.id === correspondenceDocId)).toBe(true);

    const byStatus = await listDocuments(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      status: 'draft',
    });
    expect(byStatus.items.some((doc) => doc.id === minimalDocId)).toBe(true);

    const byConf = await listDocuments(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 10,
      confidentiality: 'restricted',
    });
    expect(byConf.items.some((doc) => doc.id === correspondenceDocId)).toBe(true);

    const byBuilding = await listDocuments(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      buildingId,
    });
    expect(byBuilding.items.some((doc) => doc.id === correspondenceDocId)).toBe(true);

    const byLot = await listDocuments(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 10,
      lotId,
    });
    expect(byLot.items.some((doc) => doc.id === correspondenceDocId)).toBe(true);

    const byCode = await listDocuments(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 10,
      search: minimalDocCode,
    });
    expect(byCode.total).toBe(1);

    const byTitle = await listDocuments(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 10,
      search: 'Incoming letter',
    });
    expect(byTitle.items.some((doc) => doc.id === correspondenceDocId)).toBe(true);

    const none = await listDocuments(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 10,
      search: `no-such-doc-${runId}`,
    });
    expect(none.total).toBe(0);

    const page1 = await listDocuments(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 1,
    });
    const page2 = await listDocuments(db, tenant.id, ownerId, projectId, {
      page: 2,
      pageSize: 1,
    });
    expect(page1.total).toBeGreaterThanOrEqual(3);
    expect(page1.items[0]?.id).not.toBe(page2.items[0]?.id);

    await expectDomainError(
      listDocuments(db, tenant.id, ownerId, newId(), { page: 1, pageSize: 10 }),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      listDocuments(db, tenantB.id, ownerBId, projectId, { page: 1, pageSize: 10 }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('updates every document field, clears nullable fields and guards correspondence direction', async () => {
    const target = await createDocument(db, tenant.id, ownerId, projectId, {
      code: uniq('DOCU'),
      title: 'To update',
      type: 'report',
    });
    const newCode = uniq('DOCUN');
    const updated = await updateDocument(db, tenant.id, ownerId, projectId, target.id, {
      code: newCode,
      title: 'Updated document',
      description: 'updated description',
      type: 'plan',
      status: 'in_review',
      confidentiality: 'confidential',
      discipline: 'architecture',
      category: 'new-category',
      planType: 'section',
      direction: 'outgoing',
      counterparty: 'Contractor SA',
      reference: uniq('REFU'),
      correspondenceDate: day(20),
      buildingId,
      lotId: lot2Id,
      issuedAt: day(21),
    });
    expect(updated.code).toBe(newCode);
    expect(updated.status).toBe('in_review');
    expect(updated.confidentiality).toBe('confidential');
    expect(updated.planType).toBe('section');
    expect(updated.lotId).toBe(lot2Id);
    expect(updated.issuedAt).toBe(day(21).toISOString());

    const cleared = await updateDocument(db, tenant.id, ownerId, projectId, target.id, {
      description: null,
      discipline: null,
      category: null,
      planType: null,
      direction: null,
      counterparty: null,
      reference: null,
      correspondenceDate: null,
      buildingId: null,
      lotId: null,
      issuedAt: null,
    });
    expect(cleared.description).toBeNull();
    expect(cleared.direction).toBeNull();
    expect(cleared.buildingId).toBeNull();
    expect(cleared.lotId).toBeNull();
    expect(cleared.issuedAt).toBeNull();

    const untouched = await updateDocument(db, tenant.id, ownerId, projectId, target.id, {});
    expect(untouched.code).toBe(newCode);

    await expectDomainError(
      updateDocument(db, tenant.id, ownerId, projectId, target.id, { code: minimalDocCode }),
      'DOCUMENT_CODE_TAKEN',
      409,
    );
    await expectDomainError(
      updateDocument(db, tenant.id, ownerId, projectId, newId(), { title: 'Missing' }),
      'DOCUMENT_NOT_FOUND',
      404,
    );

    // Plain document -> correspondence without a direction.
    await expectDomainError(
      updateDocument(db, tenant.id, ownerId, projectId, target.id, { type: 'correspondence' }),
      'DOCUMENT_DIRECTION_REQUIRED',
      400,
    );
    // Clearing the direction of an existing correspondence document.
    await expectDomainError(
      updateDocument(db, tenant.id, ownerId, projectId, correspondenceDocId, {
        direction: null,
      }),
      'DOCUMENT_DIRECTION_REQUIRED',
      400,
    );
    // Supplying the direction makes the same transition succeed...
    const nowCorr = await updateDocument(db, tenant.id, ownerId, projectId, target.id, {
      type: 'correspondence',
      direction: 'incoming',
    });
    expect(nowCorr.type).toBe('correspondence');
    expect(nowCorr.direction).toBe('incoming');
    // ...and afterwards a title-only update keeps the stored direction.
    const retitled = await updateDocument(db, tenant.id, ownerId, projectId, target.id, {
      title: 'Correspondence retitled',
    });
    expect(retitled.direction).toBe('incoming');
  });
});

describe('document file records and scan results', () => {
  it('creates and reads file records, rejects duplicate keys and unknown projects', async () => {
    const storageKey = `test/${runId}/${newId()}/dup.pdf`;
    const created = await createFileRecord(db, {
      tenantId: tenant.id,
      projectId,
      userId: ownerId,
      storageKey,
      originalName: 'dup.pdf',
      contentType: 'application/pdf',
      sizeBytes: 4096,
    });
    expect(created.scanStatus).toBe('pending_upload');
    expect(created.checksumSha256).toBeNull();
    expect(created.scanMessage).toBeNull();
    expect(created.scannedAt).toBeNull();
    expect(created.uploadedBy).toBe(ownerId);

    await expectDomainError(
      createFileRecord(db, {
        tenantId: tenant.id,
        projectId,
        userId: ownerId,
        storageKey,
        originalName: 'dup-again.pdf',
        contentType: 'application/pdf',
        sizeBytes: 1,
      }),
      'FILE_STORAGE_KEY_TAKEN',
      409,
    );
    await expectDomainError(
      createFileRecord(db, {
        tenantId: tenant.id,
        projectId: newId(),
        userId: ownerId,
        storageKey: `test/${runId}/${newId()}/x.pdf`,
        originalName: 'x.pdf',
        contentType: 'application/pdf',
        sizeBytes: 1,
      }),
      'PROJECT_NOT_FOUND',
      404,
    );

    const fetched = await getFileRecord(db, tenant.id, ownerId, projectId, created.id);
    expect(fetched.id).toBe(created.id);
    await expectDomainError(
      getFileRecord(db, tenant.id, ownerId, projectId, newId()),
      'FILE_NOT_FOUND',
      404,
    );

    shared.fileId = created.id;
  });

  it('walks pending→clean→infected→failed→clean scan transitions preserving the checksum', async () => {
    const fileId = shared.fileId as string;
    const sum1 = checksum();
    const clean = await markFileScanResult(db, tenant.id, ownerId, projectId, fileId, {
      scanStatus: 'clean',
      checksumSha256: sum1,
      scanMessage: 'clean message',
    });
    expect(clean.scanStatus).toBe('clean');
    expect(clean.checksumSha256).toBe(sum1);
    expect(clean.scanMessage).toBe('clean message');
    expect(clean.scannedAt).not.toBeNull();

    const infected = await markFileScanResult(db, tenant.id, ownerId, projectId, fileId, {
      scanStatus: 'infected',
      scanMessage: 'virus found',
    });
    expect(infected.scanStatus).toBe('infected');
    // No checksum supplied: the previously stored checksum is preserved.
    expect(infected.checksumSha256).toBe(sum1);

    const sum2 = checksum();
    const failed = await markFileScanResult(db, tenant.id, ownerId, projectId, fileId, {
      scanStatus: 'failed',
      checksumSha256: sum2,
      scanMessage: null,
    });
    expect(failed.scanStatus).toBe('failed');
    expect(failed.checksumSha256).toBe(sum2);
    expect(failed.scanMessage).toBeNull();

    const recleaned = await markFileScanResult(db, tenant.id, ownerId, projectId, fileId, {
      scanStatus: 'clean',
    });
    expect(recleaned.scanStatus).toBe('clean');
    expect(recleaned.scanMessage).toBeNull();
    expect(recleaned.checksumSha256).toBe(sum2);

    await expectDomainError(
      markFileScanResult(db, tenant.id, ownerId, projectId, newId(), { scanStatus: 'clean' }),
      'FILE_NOT_FOUND',
      404,
    );
    await expectDomainError(
      markFileScanResult(db, tenant.id, ownerId, emptyProjectId, fileId, {
        scanStatus: 'clean',
      }),
      'FILE_NOT_FOUND',
      404,
    );
  });
});

describe('document versions', () => {
  let docId: string;
  let firstVersionId: string;
  let secondVersionId: string;

  it('attaches clean files as successive current versions', async () => {
    const doc = await createDocument(db, tenant.id, ownerId, projectId, {
      code: uniq('DOCV'),
      title: 'Versioned document',
      type: 'report',
    });
    docId = doc.id;

    const v1File = await makeFile('clean');
    const v1 = await createDocumentVersion(db, tenant.id, ownerId, projectId, docId, {
      fileId: v1File.id,
      revision: 'A',
      notes: 'first revision',
    });
    firstVersionId = v1.id;
    expect(v1.isCurrent).toBe(true);
    expect(v1.notes).toBe('first revision');

    const afterV1 = await getDocument(db, tenant.id, ownerId, projectId, docId);
    expect(afterV1.status).toBe('in_review');
    expect(afterV1.currentVersionId).toBe(v1.id);
    expect(afterV1.currentVersion?.id).toBe(v1.id);

    const v2File = await makeFile('clean');
    const v2 = await createDocumentVersion(db, tenant.id, ownerId, projectId, docId, {
      fileId: v2File.id,
      revision: 'B',
    });
    secondVersionId = v2.id;
    expect(v2.isCurrent).toBe(true);
    expect(v2.notes).toBeNull();

    const versions = await listDocumentVersions(db, tenant.id, ownerId, projectId, docId);
    expect(versions).toHaveLength(2);
    expect(versions.find((v) => v.id === firstVersionId)?.isCurrent).toBe(false);
    expect(versions.find((v) => v.id === secondVersionId)?.isCurrent).toBe(true);

    const afterV2 = await getDocument(db, tenant.id, ownerId, projectId, docId);
    expect(afterV2.currentVersion?.id).toBe(secondVersionId);
    expect(afterV2.currentVersionId).toBe(secondVersionId);

    shared.versionDocId = docId;
    shared.v1FileId = v1File.id;
    shared.v2FileId = v2File.id;
  });

  it('rejects unclean files, unknown documents/files, duplicate revisions and reused files', async () => {
    for (const status of ['pending_upload', 'infected', 'failed'] as const) {
      const badFile = await makeFile(status);
      await expectDomainError(
        createDocumentVersion(db, tenant.id, ownerId, projectId, docId, {
          fileId: badFile.id,
          revision: uniq('R'),
        }),
        'FILE_NOT_CLEAN',
        409,
      );
    }

    const cleanFile = await makeFile('clean');
    await expectDomainError(
      createDocumentVersion(db, tenant.id, ownerId, projectId, newId(), {
        fileId: cleanFile.id,
        revision: 'A',
      }),
      'DOCUMENT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createDocumentVersion(db, tenant.id, ownerId, projectId, docId, {
        fileId: newId(),
        revision: uniq('R'),
      }),
      'FILE_NOT_FOUND',
      404,
    );

    // Case-insensitive revision clash with the existing 'A'.
    const clashFile = await makeFile('clean');
    await expectDomainError(
      createDocumentVersion(db, tenant.id, ownerId, projectId, docId, {
        fileId: clashFile.id,
        revision: 'a',
      }),
      'REVISION_TAKEN',
      409,
    );

    // The file behind version B cannot be linked again, here or elsewhere.
    const v2FileId = shared.v2FileId as string;
    await expectDomainError(
      createDocumentVersion(db, tenant.id, ownerId, projectId, docId, {
        fileId: v2FileId,
        revision: 'C',
      }),
      'FILE_ALREADY_LINKED',
      409,
    );
    const otherDoc = await createDocument(db, tenant.id, ownerId, projectId, {
      code: uniq('DOCV2'),
      title: 'Other versioned document',
    });
    const v1FileId = shared.v1FileId as string;
    await expectDomainError(
      createDocumentVersion(db, tenant.id, ownerId, projectId, otherDoc.id, {
        fileId: v1FileId,
        revision: 'A',
      }),
      'FILE_ALREADY_LINKED',
      409,
    );

    const emptyVersions = await listDocumentVersions(
      db,
      tenant.id,
      ownerId,
      projectId,
      minimalDocId,
    );
    expect(emptyVersions).toEqual([]);
    await expectDomainError(
      listDocumentVersions(db, tenant.id, ownerId, projectId, newId()),
      'DOCUMENT_NOT_FOUND',
      404,
    );
  });
});

describe('document visas', () => {
  it('records approved, approved-with-comments and rejected visas across versions', async () => {
    const doc = await createDocument(db, tenant.id, ownerId, projectId, {
      code: uniq('DOCVIS'),
      title: 'Visa document',
      type: 'plan',
    });

    const f1 = await makeFile('clean');
    const v1 = await createDocumentVersion(db, tenant.id, ownerId, projectId, doc.id, {
      fileId: f1.id,
      revision: 'A',
    });

    await expectDomainError(
      createDocumentVisa(db, tenant.id, deciderId, projectId, doc.id, {
        documentVersionId: newId(),
        decision: 'approved',
      }),
      'DOCUMENT_VERSION_NOT_FOUND',
      404,
    );
    // A version belonging to another document is not found for this one.
    const versionDocId = shared.versionDocId as string;
    const foreignVersions = await listDocumentVersions(
      db,
      tenant.id,
      ownerId,
      projectId,
      versionDocId,
    );
    await expectDomainError(
      createDocumentVisa(db, tenant.id, deciderId, projectId, doc.id, {
        documentVersionId: foreignVersions[0]?.id as string,
        decision: 'approved',
      }),
      'DOCUMENT_VERSION_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createDocumentVisa(db, tenant.id, deciderId, projectId, newId(), {
        documentVersionId: v1.id,
        decision: 'approved',
      }),
      'DOCUMENT_NOT_FOUND',
      404,
    );

    const approved = await createDocumentVisa(db, tenant.id, deciderId, projectId, doc.id, {
      documentVersionId: v1.id,
      decision: 'approved',
      comment: 'looks good',
    });
    expect(approved.decision).toBe('approved');
    expect(approved.comment).toBe('looks good');
    expect(approved.fileChecksumSha256).toBe(f1.checksum);
    expect(approved.decidedBy).toBe(deciderId);
    expect((await getDocument(db, tenant.id, ownerId, projectId, doc.id)).status).toBe('approved');

    await expectDomainError(
      createDocumentVisa(db, tenant.id, deciderId, projectId, doc.id, {
        documentVersionId: v1.id,
        decision: 'approved',
      }),
      'VISA_ALREADY_RECORDED',
      409,
    );

    const f2 = await makeFile('clean');
    const v2 = await createDocumentVersion(db, tenant.id, ownerId, projectId, doc.id, {
      fileId: f2.id,
      revision: 'B',
    });
    expect((await getDocument(db, tenant.id, ownerId, projectId, doc.id)).status).toBe('in_review');
    const withComments = await createDocumentVisa(db, tenant.id, ownerId, projectId, doc.id, {
      documentVersionId: v2.id,
      decision: 'approved_with_comments',
    });
    expect(withComments.decision).toBe('approved_with_comments');
    expect(withComments.comment).toBeNull();
    expect(withComments.decidedBy).toBe(ownerId);
    expect((await getDocument(db, tenant.id, ownerId, projectId, doc.id)).status).toBe('approved');

    const f3 = await makeFile('clean');
    const v3 = await createDocumentVersion(db, tenant.id, ownerId, projectId, doc.id, {
      fileId: f3.id,
      revision: 'C',
    });
    const rejected = await createDocumentVisa(db, tenant.id, deciderId, projectId, doc.id, {
      documentVersionId: v3.id,
      decision: 'rejected',
      comment: 'needs rework',
    });
    expect(rejected.decision).toBe('rejected');
    expect((await getDocument(db, tenant.id, ownerId, projectId, doc.id)).status).toBe('rejected');

    const visas = await listDocumentVisas(db, tenant.id, ownerId, projectId, doc.id);
    expect(visas).toHaveLength(3);
    expect(visas.map((visa) => visa.decision).sort()).toEqual(
      ['approved', 'approved_with_comments', 'rejected'].sort(),
    );

    const detail = await getDocument(db, tenant.id, ownerId, projectId, doc.id);
    expect(detail.visas).toHaveLength(3);
    expect(detail.currentVersion?.id).toBe(v3.id);

    const emptyVisas = await listDocumentVisas(db, tenant.id, ownerId, projectId, minimalDocId);
    expect(emptyVisas).toEqual([]);
    await expectDomainError(
      listDocumentVisas(db, tenant.id, ownerId, projectId, newId()),
      'DOCUMENT_NOT_FOUND',
      404,
    );
  });

  it('refuses a visa when the version file is no longer clean, then succeeds once re-cleaned', async () => {
    const doc = await createDocument(db, tenant.id, ownerId, projectId, {
      code: uniq('DOCVIS2'),
      title: 'Visa rescanned document',
    });
    const file = await makeFile('clean');
    const version = await createDocumentVersion(db, tenant.id, ownerId, projectId, doc.id, {
      fileId: file.id,
      revision: 'A',
    });
    await markFileScanResult(db, tenant.id, ownerId, projectId, file.id, {
      scanStatus: 'infected',
      scanMessage: 'late detection',
    });
    await expectDomainError(
      createDocumentVisa(db, tenant.id, ownerId, projectId, doc.id, {
        documentVersionId: version.id,
        decision: 'approved',
      }),
      'FILE_NOT_CLEAN',
      409,
    );

    await markFileScanResult(db, tenant.id, ownerId, projectId, file.id, {
      scanStatus: 'clean',
      checksumSha256: file.checksum,
    });
    const visa = await createDocumentVisa(db, tenant.id, ownerId, projectId, doc.id, {
      documentVersionId: version.id,
      decision: 'approved',
    });
    expect(visa.decision).toBe('approved');
    expect(visa.fileChecksumSha256).toBe(file.checksum);
  });
});

describe('document archiving guards', () => {
  it('archives with and without a reason and locks every later modification', async () => {
    const doc = await createDocument(db, tenant.id, ownerId, projectId, {
      code: uniq('DOCARCH'),
      title: 'Archivable document',
    });
    const file = await makeFile('clean');
    const version = await createDocumentVersion(db, tenant.id, ownerId, projectId, doc.id, {
      fileId: file.id,
      revision: 'A',
    });

    const archived = await archiveDocument(
      db,
      tenant.id,
      ownerId,
      projectId,
      doc.id,
      'superseded by revision B',
    );
    expect(archived.status).toBe('archived');

    await expectDomainError(
      updateDocument(db, tenant.id, ownerId, projectId, doc.id, { title: 'Nope' }),
      'DOCUMENT_ARCHIVED',
      409,
    );

    const anotherFile = await makeFile('clean');
    await expectDomainError(
      createDocumentVersion(db, tenant.id, ownerId, projectId, doc.id, {
        fileId: anotherFile.id,
        revision: 'B',
      }),
      'DOCUMENT_ARCHIVED',
      409,
    );
    await expectDomainError(
      createDocumentVisa(db, tenant.id, ownerId, projectId, doc.id, {
        documentVersionId: version.id,
        decision: 'approved',
      }),
      'DOCUMENT_ARCHIVED',
      409,
    );

    // Archiving an already archived document is allowed by the service.
    const again = await archiveDocument(db, tenant.id, ownerId, projectId, doc.id);
    expect(again.status).toBe('archived');

    const other = await createDocument(db, tenant.id, ownerId, projectId, {
      code: uniq('DOCARCH2'),
      title: 'Archivable without reason',
    });
    expect((await archiveDocument(db, tenant.id, ownerId, projectId, other.id)).status).toBe(
      'archived',
    );

    const archivedList = await listDocuments(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      status: 'archived',
    });
    expect(archivedList.items.some((item) => item.id === doc.id)).toBe(true);
    expect(archivedList.items.some((item) => item.id === other.id)).toBe(true);

    await expectDomainError(
      archiveDocument(db, tenant.id, ownerId, projectId, newId()),
      'DOCUMENT_NOT_FOUND',
      404,
    );
  });
});
