import { DomainError, newId } from '@p01/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { users } from '../src/schema';
import {
  completeBimModelImport,
  completeBimPointCloud,
  completeBimProgressRender,
  createBimModel,
  createBimPointCloud,
  createBimProgressRender,
  createSnagFromClash,
  deleteBimPointCloud,
  detectAndStoreClashes,
  failBimModelImport,
  failBimPointCloud,
  failBimProgressRender,
  getBimClash,
  getBimElement,
  getBimModel,
  getBimModelFileId,
  getBimPointCloud,
  getBimPointCloudFileId,
  getBimProgressRender,
  getBimQuantitiesSummary,
  linkBimElementToActivity,
  listBimClashes,
  listBimElementLinks,
  listBimElements,
  listBimModels,
  listBimPointClouds,
  listBimProgressRenders,
  unlinkBimElementLink,
  updateBimClash,
  updateBimModel,
  type ImportedBimElement,
} from '../src/services/bim';
import { createFileRecord, markFileScanResult } from '../src/services/documents';
import { createScheduleActivity } from '../src/services/planning';
import { createBuilding } from '../src/services/project-structure';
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
      name: `BIM branches ${label}`,
      email: `bim-branches-${label}-${runId}@p01.test`,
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

async function createCleanFile(name: string): Promise<string> {
  const file = await createFileRecord(db, {
    tenantId: tenant.id,
    projectId,
    userId: ownerId,
    storageKey: `test/${runId}/${newId()}/${name}`,
    originalName: name,
    contentType: 'application/octet-stream',
    sizeBytes: 4096,
  });
  await markFileScanResult(db, tenant.id, ownerId, projectId, file.id, {
    scanStatus: 'clean',
    checksumSha256: 'b'.repeat(64),
    scanMessage: 'bim branches fixture',
  });
  return file.id;
}

function element(
  expressId: number,
  name: string,
  min: readonly [number, number, number],
  max: readonly [number, number, number],
  overrides: Partial<ImportedBimElement> = {},
): ImportedBimElement {
  return {
    expressId,
    globalId: `gid-${expressId}`,
    ifcType: 'IFCWALL',
    name,
    storeyExpressId: 8,
    storeyName: 'Level 1',
    buildingName: null,
    quantities: { Volume: 0.6 },
    properties: {},
    bounds: { min: [min[0], min[1], min[2]], max: [max[0], max[1], max[2]] },
    ...overrides,
  };
}

let ownerId: string;
let tenant: TenantRecord;
let projectId: string;
let buildingId: string;
let modelAId: string;
let modelBId: string;
let clashId: string;

beforeAll(async () => {
  ownerId = await createUser('owner');

  tenant = await createTenant(db, {
    userId: ownerId,
    name: `BIM Branches Alpha ${runId}`,
    slug: `bim-branches-alpha-${runId}`,
    defaultLocale: 'fr',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });

  const project = await createProject(db, tenant.id, ownerId, {
    code: `BB-${runId}`,
    name: 'BIM branches project',
    status: 'execution',
    currency: 'MAD',
  });
  projectId = project.id;

  const building = await createBuilding(db, tenant.id, ownerId, projectId, {
    code: `BB1-${runId}`,
    name: 'Bâtiment branches',
  });
  buildingId = building.id;

  const fileA = await createCleanFile('arch.ifc');
  modelAId = (
    await createBimModel(db, tenant.id, ownerId, projectId, {
      fileId: fileA,
      name: 'Architecture B',
      discipline: 'architecture',
    })
  ).id;
  await completeBimModelImport(db, tenant.id, ownerId, projectId, modelAId, {
    schema: 'IFC4',
    projectName: 'BB',
    storeyCount: 2,
    bounds: null,
    elements: [
      element(11, 'Wall A', [0, 0, 0], [5, 1, 3]),
      element(12, 'Slab A', [0, 0, 3], [4, 4, 3.2], {
        ifcType: 'IFCSLAB',
        storeyName: null,
        quantities: { Area: 16, Volume: Number.NaN },
      }),
    ],
  });

  const fileB = await createCleanFile('struct.ifc');
  modelBId = (
    await createBimModel(db, tenant.id, ownerId, projectId, {
      fileId: fileB,
      name: 'Structure B',
      discipline: 'structure',
    })
  ).id;
  await completeBimModelImport(db, tenant.id, ownerId, projectId, modelBId, {
    schema: 'IFC4',
    projectName: 'BB',
    storeyCount: 1,
    bounds: { min: [4, 0, 0], max: [9, 1, 3] },
    elements: [element(21, 'Wall B', [4, 0, 0], [9, 1, 3])],
  });

  const detected = await detectAndStoreClashes(
    db,
    tenant.id,
    ownerId,
    projectId,
    modelAId,
    modelBId,
  );
  expect(detected.detected).toBeGreaterThanOrEqual(1);
  const clashes = await listBimClashes(db, tenant.id, ownerId, projectId, {
    page: 1,
    pageSize: 20,
  });
  clashId = clashes.items[0]!.id;
});

afterAll(async () => {
  await db.close();
});

describe('BIM model lifecycle branches', () => {
  it('filters the model catalogue by search, status, discipline and building', async () => {
    const bySearch = await listBimModels(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 20,
      search: 'Architecture',
    });
    expect(bySearch.items.map((m) => m.id)).toEqual([modelAId]);

    const byStatus = await listBimModels(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 20,
      status: 'ready',
    });
    expect(byStatus.total).toBeGreaterThanOrEqual(2);

    const byDiscipline = await listBimModels(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 20,
      discipline: 'structure',
    });
    expect(byDiscipline.items.map((m) => m.id)).toEqual([modelBId]);

    const byBuilding = await listBimModels(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 20,
      buildingId,
    });
    expect(byBuilding.total).toBe(0);
  });

  it('updates a model, fails an import and rejects double completion', async () => {
    const renamed = await updateBimModel(db, tenant.id, ownerId, projectId, modelBId, {
      name: 'Structure B (coordination)',
      discipline: 'other',
      buildingId,
    });
    expect(renamed.name).toBe('Structure B (coordination)');
    expect(renamed.buildingId).toBe(buildingId);

    await expectDomainError(
      completeBimModelImport(db, tenant.id, ownerId, projectId, modelAId, {
        schema: 'IFC4',
        projectName: 'BB',
        storeyCount: 1,
        bounds: null,
        elements: [],
      }),
      'CONFLICT',
      409,
    );

    const fileC = await createCleanFile('broken.ifc');
    const broken = await createBimModel(db, tenant.id, ownerId, projectId, {
      fileId: fileC,
      name: 'Broken B',
    });
    const failed = await failBimModelImport(
      db,
      tenant.id,
      ownerId,
      projectId,
      broken.id,
      'parse error',
    );
    expect(failed.status).toBe('failed');
    expect(failed.processingError).toBe('parse error');

    await expectDomainError(
      getBimModel(db, tenant.id, ownerId, projectId, newId()),
      'BIM_MODEL_NOT_FOUND',
      404,
    );
  });
});

describe('BIM element and link branches', () => {
  it('filters elements by type, storey, search and link state', async () => {
    const slabs = await listBimElements(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 20,
      ifcType: 'IFCSLAB',
    });
    expect(slabs.items.map((e) => e.name)).toEqual(['Slab A']);

    const byStorey = await listBimElements(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 20,
      storeyExpressId: 8,
    });
    expect(byStorey.total).toBeGreaterThanOrEqual(2);

    const bySearch = await listBimElements(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 20,
      search: 'Wall B',
    });
    expect(bySearch.items.map((e) => e.name)).toEqual(['Wall B']);

    const unlinked = await listBimElements(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 20,
      linked: false,
    });
    expect(unlinked.total).toBeGreaterThanOrEqual(3);

    const element = slabs.items[0]!;
    const loaded = await getBimElement(db, tenant.id, ownerId, projectId, element.id);
    expect(loaded.ifcType).toBe('IFCSLAB');
    expect(loaded.storeyName).toBeNull();

    await expectDomainError(
      getBimElement(db, tenant.id, ownerId, projectId, newId()),
      'BIM_ELEMENT_NOT_FOUND',
      404,
    );
  });

  it('links, lists, duplicate-rejects and unlinks element-activity links', async () => {
    const activity = await createScheduleActivity(db, tenant.id, ownerId, projectId, {
      code: `ACT-BB-${runId}`,
      name: 'Couler dalle',
      startDate: new Date('2026-01-01T00:00:00.000Z'),
      endDate: new Date('2026-02-01T00:00:00.000Z'),
    });
    const elements = await listBimElements(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 1,
      modelId: modelAId,
    });
    const elementId = elements.items[0]!.id;

    const link = await linkBimElementToActivity(
      db,
      tenant.id,
      ownerId,
      projectId,
      elementId,
      activity.id,
    );
    expect(link.activityId).toBe(activity.id);

    await expect(
      linkBimElementToActivity(db, tenant.id, ownerId, projectId, elementId, activity.id),
    ).rejects.toBeInstanceOf(DomainError);

    const byElement = await listBimElementLinks(db, tenant.id, ownerId, projectId, elementId);
    expect(byElement.map((l) => l.id)).toEqual([link.id]);
    const all = await listBimElementLinks(db, tenant.id, ownerId, projectId);
    expect(all.length).toBeGreaterThanOrEqual(1);

    const linkedOnly = await listBimElements(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 20,
      linked: true,
    });
    expect(linkedOnly.items.map((e) => e.id)).toEqual([elementId]);

    await unlinkBimElementLink(db, tenant.id, ownerId, projectId, link.id);
    expect(await listBimElementLinks(db, tenant.id, ownerId, projectId, elementId)).toEqual([]);

    await expectDomainError(
      unlinkBimElementLink(db, tenant.id, ownerId, projectId, link.id),
      'BIM_ELEMENT_LINK_NOT_FOUND',
      404,
    );
  });
});

describe('BIM clash and quantities branches', () => {
  it('reads and updates a clash and rejects unknown clashes', async () => {
    const loaded = await getBimClash(db, tenant.id, ownerId, projectId, clashId);
    expect(loaded.id).toBe(clashId);

    const updated = await updateBimClash(db, tenant.id, ownerId, projectId, clashId, {
      status: 'reviewed',
      severity: 'high',
      notes: 'Coordination B',
    });
    expect(updated.status).toBe('reviewed');
    expect(updated.severity).toBe('high');

    await expectDomainError(
      getBimClash(db, tenant.id, ownerId, projectId, newId()),
      'BIM_CLASH_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createSnagFromClash(db, tenant.id, ownerId, projectId, newId(), { priority: 'medium' }),
      'BIM_CLASH_NOT_FOUND',
      404,
    );

    const filtered = await listBimClashes(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 20,
      status: 'reviewed',
      severity: 'high',
      modelId: modelAId,
    });
    expect(filtered.items.map((c) => c.id)).toEqual([clashId]);
  });

  it('summarises quantities with and without a model filter, skipping non-finite values', async () => {
    const all = await getBimQuantitiesSummary(db, tenant.id, ownerId, projectId);
    expect(all.modelCount).toBe(2);
    expect(all.elementCount).toBeGreaterThanOrEqual(3);
    expect(all.byStorey.some((s) => s.storeyName === 'Unassigned')).toBe(true);
    expect(all.totals.Area).toBeCloseTo(16, 5);

    const scoped = await getBimQuantitiesSummary(db, tenant.id, ownerId, projectId, modelAId);
    expect(scoped.modelCount).toBe(1);
    expect(scoped.elementCount).toBe(2);
    expect(scoped.byType.map((t) => t.ifcType).sort()).toEqual(['IFCSLAB', 'IFCWALL']);
  });
});

describe('BIM point cloud and progress render branches', () => {
  it('runs a point cloud through processing, completion, failure and deletion', async () => {
    const file = await createCleanFile('leved.las');
    const cloud = await createBimPointCloud(db, tenant.id, ownerId, projectId, {
      fileId: file,
      name: 'Levé B',
    });
    expect(cloud.status).toBe('uploaded');
    expect((await getBimPointCloud(db, tenant.id, ownerId, projectId, cloud.id)).name).toBe(
      'Levé B',
    );

    const completed = await completeBimPointCloud(db, tenant.id, ownerId, projectId, cloud.id, {
      format: 'xyz',
      pointCount: 12000,
      bounds: { min: [0, 0, 0], max: [10, 10, 5] },
      truncated: false,
    });
    expect(completed.status).toBe('ready');
    expect(completed.pointCount).toBe(12000);
    expect(
      (await listBimPointClouds(db, tenant.id, ownerId, projectId)).some((c) => c.id === cloud.id),
    ).toBe(true);

    const file2 = await createCleanFile('leved2.las');
    const broken = await createBimPointCloud(db, tenant.id, ownerId, projectId, {
      fileId: file2,
      name: 'Levé cassé',
    });
    const failed = await failBimPointCloud(
      db,
      tenant.id,
      ownerId,
      projectId,
      broken.id,
      'bad header',
    );
    expect(failed.status).toBe('failed');

    await deleteBimPointCloud(db, tenant.id, ownerId, projectId, broken.id);
    await expectDomainError(
      getBimPointCloud(db, tenant.id, ownerId, projectId, broken.id),
      'BIM_POINT_CLOUD_NOT_FOUND',
      404,
    );
  });

  it('runs a progress render through completion and failure', async () => {
    const render = await createBimProgressRender(db, tenant.id, ownerId, projectId, {
      name: 'Vidéo B',
      startDate: new Date('2026-01-01T00:00:00.000Z'),
      endDate: new Date('2026-03-01T00:00:00.000Z'),
      frameCount: 12,
    });
    expect(render.status).toBe('processing');
    expect((await getBimProgressRender(db, tenant.id, ownerId, projectId, render.id)).name).toBe(
      'Vidéo B',
    );
    expect(
      (await listBimProgressRenders(db, tenant.id, ownerId, projectId)).some(
        (r) => r.id === render.id,
      ),
    ).toBe(true);

    const videoFile = await createCleanFile('render.mp4');
    const ready = await completeBimProgressRender(
      db,
      tenant.id,
      ownerId,
      projectId,
      render.id,
      videoFile,
    );
    expect(ready.status).toBe('ready');
    expect(ready.fileId).toBe(videoFile);

    const render2 = await createBimProgressRender(db, tenant.id, ownerId, projectId, {
      name: 'Vidéo B échec',
      startDate: new Date('2026-01-01T00:00:00.000Z'),
      endDate: new Date('2026-02-01T00:00:00.000Z'),
      frameCount: 4,
    });
    const failed = await failBimProgressRender(
      db,
      tenant.id,
      ownerId,
      projectId,
      render2.id,
      'ffmpeg boom',
    );
    expect(failed.status).toBe('failed');
    expect(failed.errorMessage).toBe('ffmpeg boom');

    await expectDomainError(
      getBimProgressRender(db, tenant.id, ownerId, projectId, newId()),
      'BIM_PROGRESS_RENDER_NOT_FOUND',
      404,
    );
  });

  it('resolves model and point-cloud storage files, then reports a missing file', async () => {
    const resolved = await getBimModelFileId(db, tenant.id, ownerId, projectId, modelAId);
    expect(resolved.originalName).toBeTruthy();
    expect(resolved.storageKey).toContain('arch.ifc');

    const file = await createCleanFile('cloud.las');
    const cloud = await createBimPointCloud(db, tenant.id, ownerId, projectId, {
      fileId: file,
      name: 'Levé fichier',
    });
    const resolvedCloud = await getBimPointCloudFileId(db, tenant.id, ownerId, projectId, cloud.id);
    expect(resolvedCloud.fileId).toBe(file);

    // Unknown point clouds fail before any file lookup happens.
    await expectDomainError(
      getBimPointCloudFileId(db, tenant.id, ownerId, projectId, newId()),
      'BIM_POINT_CLOUD_NOT_FOUND',
      404,
    );
  });
});
