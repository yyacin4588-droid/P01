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
  deleteBimModel,
  detectAndStoreClashes,
  getBimModel,
  getBimQuantitiesSummary,
  getFourDTimeline,
  linkBimElementToActivity,
  listBimClashes,
  listBimElements,
  listBimModels,
  listBimPointClouds,
  listBimProgressRenders,
  updateBimClash,
} from '../src/services/bim';
import { getBimDashboard, getTechnicalDashboard } from '../src/services/dashboard';
import { createFileRecord, markFileScanResult } from '../src/services/documents';
import { createScheduleActivity } from '../src/services/planning';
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
      name: `P4 ${label}`,
      email: `p4-${label}-${runId}@p01.test`,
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
    contentType: 'application/octet-stream',
    sizeBytes: 2048,
  });
  await markFileScanResult(db, tenantId, userId, projectId, file.id, {
    scanStatus: 'clean',
    checksumSha256: 'a'.repeat(64),
    scanMessage: 'P4 test fixture',
  });
  return file.id;
}

const wall = (
  expressId: number,
  name: string,
  globalId: string,
  min: readonly [number, number, number],
  max: readonly [number, number, number],
) => ({
  expressId,
  globalId,
  ifcType: 'IFCWALL',
  name,
  storeyExpressId: 8,
  storeyName: 'Level 1',
  buildingName: null,
  quantities: { Length: max[0] - min[0], Volume: 0.6 },
  properties: { IsExternal: false },
  bounds: { min, max },
});

let ownerA: string;
let ownerB: string;
let tenantA: TenantRecord;
let tenantB: TenantRecord;
let projectAId: string;
let modelAId: string;
let modelBId: string;
let elementAId: string;
let clashId: string;

beforeAll(async () => {
  ownerA = await createUser('owner-a');
  ownerB = await createUser('owner-b');

  tenantA = await createTenant(db, {
    userId: ownerA,
    name: `P4 Alpha ${runId}`,
    slug: `p4-alpha-${runId}`,
    defaultLocale: 'fr',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });
  tenantB = await createTenant(db, {
    userId: ownerB,
    name: `P4 Beta ${runId}`,
    slug: `p4-beta-${runId}`,
    defaultLocale: 'fr',
    currency: 'EUR',
    timezone: 'Europe/Paris',
  });

  const projectA = await createProject(db, tenantA.id, ownerA, {
    code: `P4-A-${runId}`,
    name: 'P4 Alpha project',
    status: 'execution',
    budget: '1000000.0000',
    currency: 'MAD',
  });
  projectAId = projectA.id;

  await createProject(db, tenantB.id, ownerB, {
    code: `P4-B-${runId}`,
    name: 'P4 Beta project',
    status: 'execution',
    budget: '500000.0000',
    currency: 'EUR',
  });
});

afterAll(async () => {
  await db.close();
});

describe('P4 BIM persistence', () => {
  it('imports two models and exposes their elements', async () => {
    const fileA = await createCleanFile(tenantA.id, ownerA, projectAId, 'architecture.ifc');
    const fileB = await createCleanFile(tenantA.id, ownerA, projectAId, 'structure.ifc');

    const modelA = await createBimModel(db, tenantA.id, ownerA, projectAId, {
      fileId: fileA,
      name: 'Architecture',
      discipline: 'architecture',
    });
    expect(modelA.status).toBe('processing');
    modelAId = modelA.id;

    const readyA = await completeBimModelImport(db, tenantA.id, ownerA, projectAId, modelAId, {
      schema: 'IFC4',
      projectName: 'P4 Alpha',
      storeyCount: 1,
      bounds: { min: [0, 0, 0], max: [9, 0.2, 3] },
      elements: [wall(11, 'Wall A', 'global-a', [0, 0, 0], [5, 0.2, 3])],
    });
    expect(readyA.status).toBe('ready');
    expect(readyA.elementCount).toBe(1);
    expect(readyA.storeyCount).toBe(1);

    const modelB = await createBimModel(db, tenantA.id, ownerA, projectAId, {
      fileId: fileB,
      name: 'Structure',
      discipline: 'structure',
    });
    modelBId = modelB.id;
    await completeBimModelImport(db, tenantA.id, ownerA, projectAId, modelBId, {
      schema: 'IFC4',
      projectName: 'P4 Alpha',
      storeyCount: 1,
      bounds: { min: [4, 0, 0], max: [9, 0.2, 3] },
      elements: [wall(21, 'Wall B', 'global-b', [4, 0, 0], [9, 0.2, 3])],
    });

    const models = await listBimModels(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
    });
    expect(models.total).toBe(2);
    expect(models.items.map((model) => model.name).sort()).toEqual(['Architecture', 'Structure']);

    const elements = await listBimElements(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      modelId: modelAId,
    });
    expect(elements.total).toBe(1);
    expect(elements.items[0]?.ifcType).toBe('IFCWALL');
    expect(elements.items[0]?.quantities.Volume).toBeCloseTo(0.6, 5);
    elementAId = elements.items[0]!.id;
  });

  it('detects clashes idempotently and links a snag', async () => {
    const first = await detectAndStoreClashes(
      db,
      tenantA.id,
      ownerA,
      projectAId,
      modelAId,
      modelBId,
    );
    expect(first.detected).toBe(1);
    expect(first.inserted).toBe(1);

    const second = await detectAndStoreClashes(
      db,
      tenantA.id,
      ownerA,
      projectAId,
      modelAId,
      modelBId,
    );
    expect(second.detected).toBe(1);
    expect(second.inserted).toBe(0);

    const clashes = await listBimClashes(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
    });
    expect(clashes.total).toBe(1);
    const clash = clashes.items[0]!;
    clashId = clash.id;
    expect(Number(clash.overlapVolume)).toBeCloseTo(0.6, 5);
    expect(clash.status).toBe('open');
    expect(clash.snagId).toBeNull();

    const updated = await updateBimClash(db, tenantA.id, ownerA, projectAId, clashId, {
      status: 'resolved',
      notes: 'Resolved during coordination review',
    });
    expect(updated.status).toBe('resolved');
    expect(updated.notes).toBe('Resolved during coordination review');

    const snag = await createSnagFromClash(db, tenantA.id, ownerA, projectAId, clashId, {
      reference: `P4-${runId}-SNAG`,
      title: 'Clash between architecture and structure',
      priority: 'high',
    });
    expect(snag.clashId).toBe(clashId);
    expect(snag.snagId).toBeTruthy();

    const withSnag = await listBimClashes(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
    });
    expect(withSnag.items[0]?.snagId).toBe(snag.snagId);

    await expectDomainError(
      createSnagFromClash(db, tenantA.id, ownerA, projectAId, clashId, {
        priority: 'medium',
      }),
      'BIM_CLASH_ALREADY_LINKED',
      409,
    );
  });

  it('links elements to activities and builds the 4D timeline', async () => {
    const activity = await createScheduleActivity(db, tenantA.id, ownerA, projectAId, {
      code: 'A1',
      name: 'Walls level 1',
      startDate: new Date(Date.UTC(2026, 0, 5)),
      endDate: new Date(Date.UTC(2026, 0, 9)),
      progress: '50.0000',
      status: 'in_progress',
    });

    const link = await linkBimElementToActivity(
      db,
      tenantA.id,
      ownerA,
      projectAId,
      elementAId,
      activity.id,
    );
    expect(link.activityId).toBe(activity.id);
    expect(link.activityCode).toBe('A1');

    const timeline = await getFourDTimeline(db, tenantA.id, ownerA, projectAId);
    expect(timeline.elements).toHaveLength(2);
    const linked = timeline.elements.find((element) => element.id === elementAId);
    expect(linked?.activities).toHaveLength(1);
    expect(linked?.progress).toBeCloseTo(50, 5);
    expect(linked?.startDate).toBeTruthy();
    expect(linked?.endDate).toBeTruthy();
    expect(linked?.status).toBe('in_progress');

    const unlinked = timeline.elements.find((element) => element.id !== elementAId);
    expect(unlinked?.status).toBe('unlinked');

    const linkedOnly = await listBimElements(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      linked: true,
    });
    expect(linkedOnly.total).toBe(1);
    expect(linkedOnly.items[0]?.id).toBe(elementAId);

    const unlinkedOnly = await listBimElements(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
      linked: false,
    });
    expect(unlinkedOnly.total).toBe(1);
    expect(unlinkedOnly.items[0]?.id).not.toBe(elementAId);
  });

  it('aggregates quantities by type and storey', async () => {
    const summary = await getBimQuantitiesSummary(db, tenantA.id, ownerA, projectAId, undefined);
    expect(summary.modelCount).toBe(2);
    expect(summary.elementCount).toBe(2);
    expect(summary.linkedElementCount).toBe(1);
    expect(summary.byType).toHaveLength(1);
    expect(summary.byType[0]?.ifcType).toBe('IFCWALL');
    expect(summary.byType[0]?.elementCount).toBe(2);
    expect(summary.byStorey[0]?.storeyName).toBe('Level 1');
    expect(summary.totals.Volume).toBeCloseTo(1.2, 5);

    const filtered = await getBimQuantitiesSummary(db, tenantA.id, ownerA, projectAId, modelAId);
    expect(filtered.modelCount).toBe(1);
    expect(filtered.elementCount).toBe(1);
  });

  it('completes point cloud and progress render processing', async () => {
    const cloudFile = await createCleanFile(tenantA.id, ownerA, projectAId, 'scan.xyz');
    const cloud = await createBimPointCloud(db, tenantA.id, ownerA, projectAId, {
      fileId: cloudFile,
      name: 'Topographic scan',
    });
    expect(cloud.status).toBe('uploaded');
    const readyCloud = await completeBimPointCloud(db, tenantA.id, ownerA, projectAId, cloud.id, {
      format: 'xyz',
      pointCount: 3,
      bounds: { min: [-1, 0, 0], max: [1, 2, 5] },
      truncated: false,
    });
    expect(readyCloud.status).toBe('ready');
    expect(readyCloud.pointCount).toBe(3);
    const clouds = await listBimPointClouds(db, tenantA.id, ownerA, projectAId);
    expect(clouds).toHaveLength(1);

    const render = await createBimProgressRender(db, tenantA.id, ownerA, projectAId, {
      name: 'January progress',
      startDate: new Date(Date.UTC(2026, 0, 1)),
      endDate: new Date(Date.UTC(2026, 0, 31)),
      frameCount: 8,
    });
    expect(render.status).toBe('processing');
    const gifFile = await createCleanFile(tenantA.id, ownerA, projectAId, 'render.gif');
    const readyRender = await completeBimProgressRender(
      db,
      tenantA.id,
      ownerA,
      projectAId,
      render.id,
      gifFile,
    );
    expect(readyRender.status).toBe('ready');
    expect(readyRender.fileId).toBe(gifFile);
    const renders = await listBimProgressRenders(db, tenantA.id, ownerA, projectAId);
    expect(renders).toHaveLength(1);
  });

  it('computes the G10 and G03 dashboards', async () => {
    const bim = await getBimDashboard(db, tenantA.id, ownerA, projectAId);
    expect(bim.modelsTotal).toBe(2);
    expect(bim.modelsReady).toBe(2);
    expect(bim.elementsTotal).toBe(2);
    expect(bim.elementsLinked).toBe(1);
    expect(bim.linkRate).toBeCloseTo(50, 5);
    expect(bim.clashesTotal).toBe(1);
    expect(bim.clashesOpen).toBe(1);
    expect(bim.clashResolutionRate).toBeCloseTo(0, 5);
    expect(bim.pointCloudsReady).toBe(1);
    expect(bim.progressRendersReady).toBe(1);
    expect(bim.digitalTwinIndex).toBeGreaterThan(0);

    const technical = await getTechnicalDashboard(db, tenantA.id, ownerA, projectAId);
    expect(technical.progressByBucket).toHaveLength(7);
    expect(technical.technicalClashes).toBe(1);
    expect(technical.criticalClashes).toBe(1);
    expect(technical.generatedAt).toBeTruthy();
  });

  it('isolates BIM data between tenants', async () => {
    const betaModels = await listBimModels(db, tenantB.id, ownerB, projectAId, {
      page: 1,
      pageSize: 20,
    }).catch((error: unknown) => error);
    expect(betaModels).toBeInstanceOf(DomainError);
    expect((betaModels as DomainError).code).toBe('PROJECT_NOT_FOUND');

    await expectDomainError(
      getBimModel(db, tenantB.id, ownerB, projectAId, modelAId),
      'BIM_MODEL_NOT_FOUND',
      404,
    );
  });

  it('soft deletes models and keeps the catalogue consistent', async () => {
    await deleteBimModel(db, tenantA.id, ownerA, projectAId, modelBId);
    const models = await listBimModels(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 20,
    });
    expect(models.total).toBe(1);
    expect(models.items[0]?.id).toBe(modelAId);

    await expectDomainError(
      getBimModel(db, tenantA.id, ownerA, projectAId, modelBId),
      'BIM_MODEL_NOT_FOUND',
      404,
    );
  });
});
