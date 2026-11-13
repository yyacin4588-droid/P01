import { ALL_PERMISSION_KEYS, newId } from '@p01/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { files, users } from '../src/schema';
import { createSnag, updateSnag } from '../src/services/field';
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
      response.changes.some(
        (change) => change.entity === 'snag' && change.id === snagBId,
      ),
    ).toBe(false);
    expect(response.hasMore).toBe(false);
    expect(new Date(response.serverTime).getTime()).toBeGreaterThan(0);
  });

  it('filters entities by permission', async () => {
    const response = await pullProjectChanges(
      db,
      tenantA.id,
      ownerA,
      projectAId,
      new Date(0),
      ['project:read'],
    );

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
