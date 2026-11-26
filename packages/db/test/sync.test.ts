import { ALL_PERMISSION_KEYS, newId } from '@p01/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { files, users } from '../src/schema';
import { createSnag, updateDailyReport, updateSnag } from '../src/services/field';
import { createBuilding } from '../src/services/project-structure';
import { createProject } from '../src/services/projects';
import { pullProjectChanges, pushProjectChanges } from '../src/services/sync';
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
      name: `Sync ${label}`,
      email: `sync-${label}-${runId}@p01.test`,
      emailVerified: true,
    })
    .returning({ id: users.id });
  if (!created) {
    throw new Error(`Failed to create test user ${label}`);
  }
  return created.id;
}

let ownerA: string;
let ownerB: string;
let tenantA: TenantRecord;
let tenantB: TenantRecord;
let projectAId: string;
let projectBId: string;
let snagBId: string;

beforeAll(async () => {
  ownerA = await createUser('owner-a');
  ownerB = await createUser('owner-b');

  tenantA = await createTenant(db, {
    userId: ownerA,
    name: `Sync Alpha ${runId}`,
    slug: `sync-alpha-${runId}`,
    defaultLocale: 'ar',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });
  tenantB = await createTenant(db, {
    userId: ownerB,
    name: `Sync Beta ${runId}`,
    slug: `sync-beta-${runId}`,
    defaultLocale: 'fr',
    currency: 'EUR',
    timezone: 'Europe/Paris',
  });

  const projectA = await createProject(db, tenantA.id, ownerA, {
    code: `SYNCA-${runId}`,
    name: 'Sync Alpha project',
    status: 'execution',
    currency: 'MAD',
  });
  projectAId = projectA.id;

  const projectB = await createProject(db, tenantB.id, ownerB, {
    code: `SYNCB-${runId}`,
    name: 'Sync Beta project',
    status: 'execution',
    currency: 'EUR',
  });
  projectBId = projectB.id;

  await createBuilding(db, tenantA.id, ownerA, projectAId, {
    code: 'BAT-SYNC-A',
    name: 'Bâtiment Sync A',
  });
  await createBuilding(db, tenantB.id, ownerB, projectBId, {
    code: 'BAT-SYNC-B',
    name: 'Bâtiment Sync B',
  });

  const snagB = await createSnag(db, tenantB.id, ownerB, projectBId, {
    reference: `SNG-SYNC-B-${runId}`,
    title: 'Snag tenant B',
  });
  snagBId = snagB.id;
});

afterAll(async () => {
  await db.close();
});

describe('offline sync pull', () => {
  it('returns project structure and excludes other tenants', async () => {
    const response = await pullProjectChanges(
      db,
      tenantA.id,
      ownerA,
      projectAId,
      new Date(0),
      ALL_PERMISSION_KEYS,
    );

    expect(response.changes.some((change) => change.entity === 'building')).toBe(true);
    expect(
      response.changes.some((change) => change.entity === 'snag' && change.id === snagBId),
    ).toBe(false);
    expect(response.hasMore).toBe(false);
    expect(new Date(response.serverTime).getTime()).toBeGreaterThan(0);
  });

  it('filters entities by permission', async () => {
    const response = await pullProjectChanges(db, tenantA.id, ownerA, projectAId, new Date(0), [
      'project:read',
    ]);

    expect(response.changes.every((change) => change.entity === 'building')).toBe(true);
  });
});

describe('offline sync push', () => {
  const entityId = newId();
  const operation = {
    clientOperationId: newId(),
    entity: 'snag' as const,
    action: 'create' as const,
    entityId,
    baseUpdatedAt: null,
    clientUpdatedAt: new Date().toISOString(),
    values: {
      title: 'Offline snag',
      priority: 'high' as const,
      description: 'Created without connectivity',
    },
  };
  let createdUpdatedAt = '';

  it('creates a record offline with a generated reference', async () => {
    const response = await pushProjectChanges(
      db,
      {
        tenantId: tenantA.id,
        userId: ownerA,
        projectId: projectAId,
        permissions: ALL_PERMISSION_KEYS,
      },
      [operation],
    );

    expect(response.results).toHaveLength(1);
    const result = response.results[0];
    expect(result?.status).toBe('applied');
    expect(result?.entityId).toBe(entityId);
    expect(result?.record?.reference).toMatch(/^SNAG-\d{8}-[0-9A-F]{6}$/);
    createdUpdatedAt = String(result?.record?.updatedAt);
    expect(createdUpdatedAt).not.toBe('undefined');
  });

  it('returns duplicate on a retried operation without creating a second row', async () => {
    const response = await pushProjectChanges(
      db,
      {
        tenantId: tenantA.id,
        userId: ownerA,
        projectId: projectAId,
        permissions: ALL_PERMISSION_KEYS,
      },
      [operation],
    );

    expect(response.results[0]?.status).toBe('duplicate');
    expect(response.results[0]?.entityId).toBe(entityId);
  });

  it('keeps the server value and reports a conflict on a stale base', async () => {
    await updateSnag(db, tenantA.id, ownerA, projectAId, entityId, {
      title: 'Server title',
    });

    const response = await pushProjectChanges(
      db,
      {
        tenantId: tenantA.id,
        userId: ownerA,
        projectId: projectAId,
        permissions: ALL_PERMISSION_KEYS,
      },
      [
        {
          clientOperationId: newId(),
          entity: 'snag',
          action: 'update',
          entityId,
          baseUpdatedAt: createdUpdatedAt,
          clientUpdatedAt: new Date().toISOString(),
          values: { title: 'Offline title' },
        },
      ],
    );

    const result = response.results[0];
    expect(result?.status).toBe('conflict');
    expect(result?.record?.title).toBe('Server title');
    expect(result?.conflicts).toEqual([
      {
        field: 'title',
        clientValue: 'Offline title',
        serverValue: 'Server title',
        resolved: 'server',
      },
    ]);
  });

  it('applies an update when the base version is current', async () => {
    const pulled = await pullProjectChanges(
      db,
      tenantA.id,
      ownerA,
      projectAId,
      new Date(0),
      ALL_PERMISSION_KEYS,
    );
    const current = pulled.changes.find(
      (change) => change.entity === 'snag' && change.id === entityId,
    );
    expect(current).toBeDefined();

    const response = await pushProjectChanges(
      db,
      {
        tenantId: tenantA.id,
        userId: ownerA,
        projectId: projectAId,
        permissions: ALL_PERMISSION_KEYS,
      },
      [
        {
          clientOperationId: newId(),
          entity: 'snag',
          action: 'update',
          entityId,
          baseUpdatedAt: String(current?.updatedAt),
          clientUpdatedAt: new Date().toISOString(),
          values: { description: 'Updated from the field' },
        },
      ],
    );

    expect(response.results[0]?.status).toBe('applied');
    expect(response.results[0]?.record?.description).toBe('Updated from the field');
  });

  it('rejects operations outside the tenant without leaking the row', async () => {
    const response = await pushProjectChanges(
      db,
      {
        tenantId: tenantA.id,
        userId: ownerA,
        projectId: projectAId,
        permissions: ALL_PERMISSION_KEYS,
      },
      [
        {
          clientOperationId: newId(),
          entity: 'snag',
          action: 'update',
          entityId: snagBId,
          baseUpdatedAt: new Date(0).toISOString(),
          clientUpdatedAt: new Date().toISOString(),
          values: { title: 'Hijacked' },
        },
      ],
    );

    expect(response.results[0]?.status).toBe('rejected');
    expect(response.results[0]?.code).toBe('SYNC_NOT_FOUND');
  });

  it('rejects operations without the entity permission', async () => {
    const response = await pushProjectChanges(
      db,
      {
        tenantId: tenantA.id,
        userId: ownerA,
        projectId: projectAId,
        permissions: ['snag:read'],
      },
      [
        {
          clientOperationId: newId(),
          entity: 'snag',
          action: 'create',
          entityId: newId(),
          baseUpdatedAt: null,
          clientUpdatedAt: new Date().toISOString(),
          values: { title: 'Denied' },
        },
      ],
    );

    expect(response.results[0]?.status).toBe('rejected');
    expect(response.results[0]?.code).toBe('FORBIDDEN');
  });
});

describe('offline sync visit status and media parents', () => {
  const visitId = newId();
  let visitUpdatedAt = '';

  it('creates a site visit and accepts the completed status on update', async () => {
    const created = await pushProjectChanges(
      db,
      {
        tenantId: tenantA.id,
        userId: ownerA,
        projectId: projectAId,
        permissions: ALL_PERMISSION_KEYS,
      },
      [
        {
          clientOperationId: newId(),
          entity: 'site_visit',
          action: 'create',
          entityId: visitId,
          baseUpdatedAt: null,
          clientUpdatedAt: new Date().toISOString(),
          values: {
            title: 'Offline visit',
            visitDate: '2026-11-10T08:00:00.000Z',
          },
        },
      ],
    );
    expect(created.results[0]?.status).toBe('applied');
    visitUpdatedAt = String(created.results[0]?.record?.updatedAt);

    const updated = await pushProjectChanges(
      db,
      {
        tenantId: tenantA.id,
        userId: ownerA,
        projectId: projectAId,
        permissions: ALL_PERMISSION_KEYS,
      },
      [
        {
          clientOperationId: newId(),
          entity: 'site_visit',
          action: 'update',
          entityId: visitId,
          baseUpdatedAt: visitUpdatedAt,
          clientUpdatedAt: new Date().toISOString(),
          values: { status: 'completed' },
        },
      ],
    );

    expect(updated.results[0]?.status).toBe('applied');
    expect(updated.results[0]?.record?.status).toBe('completed');
  });

  it('rejects media without a parent record', async () => {
    const fileId = await createCleanFile();
    const response = await pushProjectChanges(
      db,
      {
        tenantId: tenantA.id,
        userId: ownerA,
        projectId: projectAId,
        permissions: ALL_PERMISSION_KEYS,
      },
      [
        {
          clientOperationId: newId(),
          entity: 'photo',
          action: 'create',
          entityId: newId(),
          baseUpdatedAt: null,
          clientUpdatedAt: new Date().toISOString(),
          values: { fileId },
        },
      ],
    );

    expect(response.results[0]?.status).toBe('rejected');
    expect(response.results[0]?.code).toBe('SYNC_INVALID_VALUE');
  });

  it('rejects media attached to a record of another tenant', async () => {
    const fileId = await createCleanFile();
    const response = await pushProjectChanges(
      db,
      {
        tenantId: tenantA.id,
        userId: ownerA,
        projectId: projectAId,
        permissions: ALL_PERMISSION_KEYS,
      },
      [
        {
          clientOperationId: newId(),
          entity: 'photo',
          action: 'create',
          entityId: newId(),
          baseUpdatedAt: null,
          clientUpdatedAt: new Date().toISOString(),
          values: { fileId, snagId: snagBId },
        },
      ],
    );

    expect(response.results[0]?.status).toBe('rejected');
    expect(response.results[0]?.code).toBe('SYNC_NOT_FOUND');
  });

  it('creates a photo attached to a visit of the same project', async () => {
    const fileId = await createCleanFile();
    const photoId = newId();
    const response = await pushProjectChanges(
      db,
      {
        tenantId: tenantA.id,
        userId: ownerA,
        projectId: projectAId,
        permissions: ALL_PERMISSION_KEYS,
      },
      [
        {
          clientOperationId: newId(),
          entity: 'photo',
          action: 'create',
          entityId: photoId,
          baseUpdatedAt: null,
          clientUpdatedAt: new Date().toISOString(),
          values: { fileId, visitId, caption: 'Offline photo', role: 'evidence' },
        },
      ],
    );

    expect(response.results[0]?.status).toBe('applied');
    expect(response.results[0]?.record?.fileId).toBe(fileId);
    expect(response.results[0]?.record?.visitId).toBe(visitId);
  });
});

describe('offline sync daily reports', () => {
  const reportId = newId();
  const reportDate = '2026-11-20';
  const createOperation = {
    clientOperationId: newId(),
    entity: 'daily_report' as const,
    action: 'create' as const,
    entityId: reportId,
    baseUpdatedAt: null,
    clientUpdatedAt: new Date().toISOString(),
    values: {
      reportDate,
      weather: 'Cloudy',
      temperatureCelsius: 18.25,
      workforceCount: 8,
      equipmentCount: 2,
      worksExecuted: 'Foundation pouring',
    },
  };
  let currentUpdatedAt = '';

  it('creates a daily report from an offline operation', async () => {
    const response = await pushProjectChanges(
      db,
      {
        tenantId: tenantA.id,
        userId: ownerA,
        projectId: projectAId,
        permissions: ALL_PERMISSION_KEYS,
      },
      [createOperation],
    );

    expect(response.results[0]?.status).toBe('applied');
    expect(response.results[0]?.entityId).toBe(reportId);
    expect(response.results[0]?.record?.reportDate).toBe(reportDate);
    expect(response.results[0]?.record?.status).toBe('draft');
    expect(Number(response.results[0]?.record?.temperatureCelsius)).toBeCloseTo(18.25);
    currentUpdatedAt = String(response.results[0]?.record?.updatedAt);
  });

  it('pulls the offline daily report into the project change set', async () => {
    const response = await pullProjectChanges(
      db,
      tenantA.id,
      ownerA,
      projectAId,
      new Date(0),
      ALL_PERMISSION_KEYS,
    );

    const change = response.changes.find(
      (item) => item.entity === 'daily_report' && item.id === reportId,
    );
    expect(change?.data.reportDate).toBe(reportDate);
    expect(change?.data.status).toBe('draft');
  });

  it('returns duplicate when the create operation is retried', async () => {
    const response = await pushProjectChanges(
      db,
      {
        tenantId: tenantA.id,
        userId: ownerA,
        projectId: projectAId,
        permissions: ALL_PERMISSION_KEYS,
      },
      [createOperation],
    );

    expect(response.results[0]?.status).toBe('duplicate');
  });

  it('rejects a second report for the same calendar date', async () => {
    const response = await pushProjectChanges(
      db,
      {
        tenantId: tenantA.id,
        userId: ownerA,
        projectId: projectAId,
        permissions: ALL_PERMISSION_KEYS,
      },
      [
        {
          clientOperationId: newId(),
          entity: 'daily_report',
          action: 'create',
          entityId: newId(),
          baseUpdatedAt: null,
          clientUpdatedAt: new Date().toISOString(),
          values: { reportDate },
        },
      ],
    );

    expect(response.results[0]?.status).toBe('rejected');
    expect(response.results[0]?.code).toBe('DAILY_REPORT_DATE_TAKEN');
  });

  it('reports a conflict when a field changed on the server', async () => {
    await updateDailyReport(db, tenantA.id, ownerA, projectAId, reportId, {
      notes: 'Server note',
    });

    const response = await pushProjectChanges(
      db,
      {
        tenantId: tenantA.id,
        userId: ownerA,
        projectId: projectAId,
        permissions: ALL_PERMISSION_KEYS,
      },
      [
        {
          clientOperationId: newId(),
          entity: 'daily_report',
          action: 'update',
          entityId: reportId,
          baseUpdatedAt: currentUpdatedAt,
          clientUpdatedAt: new Date().toISOString(),
          values: { notes: 'Offline note' },
        },
      ],
    );

    expect(response.results[0]?.status).toBe('conflict');
    expect(response.results[0]?.record?.notes).toBe('Server note');
  });

  it('applies valid field and status changes from a current base', async () => {
    const pulled = await pullProjectChanges(
      db,
      tenantA.id,
      ownerA,
      projectAId,
      new Date(0),
      ALL_PERMISSION_KEYS,
    );
    const current = pulled.changes.find(
      (change) => change.entity === 'daily_report' && change.id === reportId,
    );

    const response = await pushProjectChanges(
      db,
      {
        tenantId: tenantA.id,
        userId: ownerA,
        projectId: projectAId,
        permissions: ALL_PERMISSION_KEYS,
      },
      [
        {
          clientOperationId: newId(),
          entity: 'daily_report',
          action: 'update',
          entityId: reportId,
          baseUpdatedAt: String(current?.updatedAt),
          clientUpdatedAt: new Date().toISOString(),
          values: { status: 'submitted', workforceCount: 9 },
        },
      ],
    );

    expect(response.results[0]?.status).toBe('applied');
    expect(response.results[0]?.record?.status).toBe('submitted');
    expect(response.results[0]?.record?.workforceCount).toBe(9);
    currentUpdatedAt = String(response.results[0]?.record?.updatedAt);
  });

  it('enforces the daily report status workflow', async () => {
    const approve = await pushProjectChanges(
      db,
      {
        tenantId: tenantA.id,
        userId: ownerA,
        projectId: projectAId,
        permissions: ALL_PERMISSION_KEYS,
      },
      [
        {
          clientOperationId: newId(),
          entity: 'daily_report',
          action: 'update',
          entityId: reportId,
          baseUpdatedAt: currentUpdatedAt,
          clientUpdatedAt: new Date().toISOString(),
          values: { status: 'approved' },
        },
      ],
    );
    expect(approve.results[0]?.status).toBe('applied');
    currentUpdatedAt = String(approve.results[0]?.record?.updatedAt);

    const reopen = await pushProjectChanges(
      db,
      {
        tenantId: tenantA.id,
        userId: ownerA,
        projectId: projectAId,
        permissions: ALL_PERMISSION_KEYS,
      },
      [
        {
          clientOperationId: newId(),
          entity: 'daily_report',
          action: 'update',
          entityId: reportId,
          baseUpdatedAt: currentUpdatedAt,
          clientUpdatedAt: new Date().toISOString(),
          values: { status: 'submitted' },
        },
      ],
    );
    expect(reopen.results[0]?.status).toBe('rejected');
    expect(reopen.results[0]?.code).toBe('DAILY_REPORT_STATUS_INVALID');
  });

  it('rejects offline writes without the daily report permission', async () => {
    const response = await pushProjectChanges(
      db,
      {
        tenantId: tenantA.id,
        userId: ownerA,
        projectId: projectAId,
        permissions: ['site_visit:read'],
      },
      [
        {
          clientOperationId: newId(),
          entity: 'daily_report',
          action: 'create',
          entityId: newId(),
          baseUpdatedAt: null,
          clientUpdatedAt: new Date().toISOString(),
          values: { reportDate: '2026-11-21' },
        },
      ],
    );

    expect(response.results[0]?.status).toBe('rejected');
    expect(response.results[0]?.code).toBe('FORBIDDEN');
  });
});

async function createCleanFile(): Promise<string> {
  const fileId = newId();
  await db.withTenant(tenantA.id, ownerA, async (tx) => {
    await tx.insert(files).values({
      id: fileId,
      tenantId: tenantA.id,
      projectId: projectAId,
      storageKey: `tests/${runId}/${fileId}`,
      originalName: 'photo.jpg',
      contentType: 'image/jpeg',
      sizeBytes: 128,
      scanStatus: 'clean',
      uploadedBy: ownerA,
      createdBy: ownerA,
      updatedBy: ownerA,
    });
  });
  return fileId;
}
