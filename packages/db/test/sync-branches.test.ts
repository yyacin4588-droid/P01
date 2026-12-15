import { ALL_PERMISSION_KEYS, newId, type SyncPushOperation } from '@p01/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { users } from '../src/schema';
import { createTask } from '../src/services/collaboration';
import { createFileRecord, markFileScanResult } from '../src/services/documents';
import { createBuilding } from '../src/services/project-structure';
import { createProject } from '../src/services/projects';
import { isSyncPushableEntity, pullProjectChanges, pushProjectChanges } from '../src/services/sync';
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
      name: `Sync branches ${label}`,
      email: `sync-branches-${label}-${runId}@p01.test`,
      emailVerified: true,
    })
    .returning({ id: users.id });
  if (!created) {
    throw new Error(`Failed to create test user ${label}`);
  }
  return created.id;
}

let ownerId: string;
let assigneeId: string;
let tenant: TenantRecord;
let projectId: string;
let buildingId: string;
let cleanFileId: string;
let pendingFileId: string;

const context = () => ({
  tenantId: tenant.id,
  userId: ownerId,
  projectId,
  permissions: ALL_PERMISSION_KEYS,
});

function operation(
  entity: SyncPushOperation['entity'],
  action: SyncPushOperation['action'],
  entityId: string,
  values: Record<string, unknown>,
  baseUpdatedAt: string | null = null,
): SyncPushOperation {
  return {
    clientOperationId: newId(),
    entity,
    action,
    entityId,
    baseUpdatedAt,
    clientUpdatedAt: new Date().toISOString(),
    values,
  };
}

async function pushSingle(op: SyncPushOperation) {
  const response = await pushProjectChanges(db, context(), [op]);
  const result = response.results[0];
  if (!result) {
    throw new Error('expected one sync result');
  }
  return result;
}

async function createCleanFile(name: string): Promise<string> {
  const file = await createFileRecord(db, {
    tenantId: tenant.id,
    projectId,
    userId: ownerId,
    storageKey: `test/${runId}/${name}`,
    originalName: name,
    contentType: 'image/jpeg',
    sizeBytes: 1024,
  });
  await markFileScanResult(db, tenant.id, ownerId, projectId, file.id, {
    scanStatus: 'clean',
    checksumSha256: newId().replace(/-/g, '').padEnd(64, 'a').slice(0, 64),
    scanMessage: 'sync branches fixture',
  });
  return file.id;
}

beforeAll(async () => {
  ownerId = await createUser('owner');
  assigneeId = await createUser('assignee');

  tenant = await createTenant(db, {
    userId: ownerId,
    name: `Sync Branches Alpha ${runId}`,
    slug: `sync-branches-alpha-${runId}`,
    defaultLocale: 'fr',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });

  const project = await createProject(db, tenant.id, ownerId, {
    code: `SYB-${runId}`,
    name: 'Sync branches project',
    status: 'execution',
    currency: 'MAD',
  });
  projectId = project.id;

  const building = await createBuilding(db, tenant.id, ownerId, projectId, {
    code: `BSB-${runId}`,
    name: 'Bâtiment sync branches',
  });
  buildingId = building.id;

  cleanFileId = await createCleanFile('branch-photo.jpg');
  const pending = await createFileRecord(db, {
    tenantId: tenant.id,
    projectId,
    userId: ownerId,
    storageKey: `test/${runId}/pending-photo.jpg`,
    originalName: 'pending-photo.jpg',
    contentType: 'image/jpeg',
    sizeBytes: 512,
  });
  pendingFileId = pending.id;
});

afterAll(async () => {
  await db.close();
});

describe('sync pushable entity guard', () => {
  it('recognises pushable and non-pushable entities', () => {
    expect(isSyncPushableEntity('snag')).toBe(true);
    expect(isSyncPushableEntity('task')).toBe(true);
    expect(isSyncPushableEntity('building')).toBe(false);
    expect(isSyncPushableEntity('')).toBe(false);
  });
});

describe('offline observation create/update branches', () => {
  it('creates a full observation, then applies a current-base update', async () => {
    const entityId = newId();
    const created = await pushSingle(
      operation('observation', 'create', entityId, {
        reference: `OBS-FULL-${runId}`,
        title: 'Fissure dalle',
        description: 'Fissure traversante',
        severity: 'high',
        buildingId,
        assignedTo: assigneeId,
        dueDate: '2026-12-01T00:00:00.000Z',
      }),
    );
    expect(created.status).toBe('applied');
    expect(created.record?.reference).toBe(`OBS-FULL-${runId}`);
    const base = created.record?.updatedAt as string;

    const updated = await pushSingle(
      operation(
        'observation',
        'update',
        entityId,
        { title: 'Fissure dalle nord', severity: 'critical', status: 'in_progress', dueDate: '' },
        base,
      ),
    );
    expect(updated.status).toBe('applied');
    expect(updated.record?.title).toBe('Fissure dalle nord');
    expect(updated.record?.severity).toBe('critical');
    expect(updated.record?.status).toBe('in_progress');
    expect(updated.record?.dueDate).toBeNull();
  });

  it('creates a minimal observation with generated reference and default severity', async () => {
    const created = await pushSingle(
      operation('observation', 'create', newId(), { title: 'Sans référence' }),
    );
    expect(created.status).toBe('applied');
    expect(String(created.record?.reference)).toContain('OBS');
    expect(created.record?.severity).toBe('medium');
  });

  it('rejects invalid observation creates and updates, and reports stale conflicts', async () => {
    const badSeverity = await pushSingle(
      operation('observation', 'create', newId(), { title: 'X', severity: 'extreme' }),
    );
    expect(badSeverity.status).toBe('rejected');
    expect(badSeverity.code).toBe('SYNC_INVALID_VALUE');

    const noTitle = await pushSingle(operation('observation', 'create', newId(), {}));
    expect(noTitle.status).toBe('rejected');

    const entityId = newId();
    const created = await pushSingle(
      operation('observation', 'create', entityId, { title: 'Base' }),
    );
    const base = created.record?.updatedAt as string;

    // Same value as server -> unchanged, nothing applied.
    const unchanged = await pushSingle(
      operation('observation', 'update', entityId, { title: 'Base' }, base),
    );
    expect(unchanged.status).toBe('unchanged');

    // Non-editable field only -> unchanged.
    const ignored = await pushSingle(
      operation('observation', 'update', entityId, { tenantId: 'spoof' }, base),
    );
    expect(ignored.status).toBe('unchanged');

    // Stale base -> server wins with a conflict entry.
    const conflict = await pushSingle(
      operation(
        'observation',
        'update',
        entityId,
        { title: 'Stale edit' },
        '2000-01-01T00:00:00.000Z',
      ),
    );
    expect(conflict.status).toBe('conflict');
    expect(conflict.record?.title).toBe('Base');
    expect(conflict.conflicts?.[0]?.field).toBe('title');

    // Invalid enum on a current base -> rejected.
    const badStatus = await pushSingle(
      operation('observation', 'update', entityId, { status: 'bogus' }, base),
    );
    expect(badStatus.status).toBe('rejected');
    expect(badStatus.code).toBe('SYNC_INVALID_VALUE');

    // Missing record -> rejected SYNC_NOT_FOUND.
    const missing = await pushSingle(
      operation('observation', 'update', newId(), { title: 'Ghost' }, base),
    );
    expect(missing.status).toBe('rejected');
    expect(missing.code).toBe('SYNC_NOT_FOUND');
  });
});

describe('offline quality check create/update branches', () => {
  it('creates and updates a quality check across its fields', async () => {
    const entityId = newId();
    const created = await pushSingle(
      operation('quality_check', 'create', entityId, {
        reference: `QC-FULL-${runId}`,
        title: 'Contrôle ferraillage',
        checklist: [{ label: 'Espacement', result: 'pass' }],
        result: 'pass',
        status: 'planned',
        buildingId,
        notes: 'RAS',
      }),
    );
    expect(created.status).toBe('applied');
    const base = created.record?.updatedAt as string;

    const updated = await pushSingle(
      operation(
        'quality_check',
        'update',
        entityId,
        {
          title: 'Contrôle ferraillage v2',
          checklist: [{ label: 'Espacement', result: 'fail' }],
          result: 'fail',
          status: 'completed',
          checkedAt: '2026-11-01T08:00:00.000Z',
          inspectorId: assigneeId,
          notes: null,
        },
        base,
      ),
    );
    expect(updated.status).toBe('applied');
    expect(updated.record?.result).toBe('fail');
    expect(updated.record?.status).toBe('completed');
    expect(updated.record?.checkedAt).toBeTruthy();
  });

  it('defaults a minimal quality check and rejects malformed checklists', async () => {
    const created = await pushSingle(
      operation('quality_check', 'create', newId(), { title: 'Minimal QC' }),
    );
    expect(created.status).toBe('applied');
    expect(created.record?.result).toBe('pending');
    expect(created.record?.status).toBe('planned');
    expect(String(created.record?.reference)).toContain('QC');

    const notArray = await pushSingle(
      operation('quality_check', 'create', newId(), { title: 'X', checklist: 'nope' }),
    );
    expect(notArray.status).toBe('rejected');

    const badItem = await pushSingle(
      operation('quality_check', 'create', newId(), { title: 'X', checklist: ['nope'] }),
    );
    expect(badItem.status).toBe('rejected');

    const badResult = await pushSingle(
      operation('quality_check', 'create', newId(), { title: 'X', result: 'great' }),
    );
    expect(badResult.status).toBe('rejected');
  });
});

describe('offline media update branches', () => {
  it('creates a video offline and updates its caption, dates and coordinates', async () => {
    const snagCreated = await pushSingle(
      operation('snag', 'create', newId(), { title: 'Parent snag vidéo' }),
    );
    expect(snagCreated.status).toBe('applied');
    const snagId = snagCreated.entityId;

    const videoId = newId();
    const created = await pushSingle(
      operation('video', 'create', videoId, {
        fileId: cleanFileId,
        snagId,
        caption: 'Visite vidéo',
        durationSeconds: 42,
        gpsLatitude: 33.57,
        gpsLongitude: ' -7.58 ',
      }),
    );
    expect(created.status).toBe('applied');
    expect(created.record?.gpsLatitude).toBe('33.570000');
    const base = created.record?.updatedAt as string;

    const updated = await pushSingle(
      operation(
        'video',
        'update',
        videoId,
        {
          caption: 'Vidéo corrigée',
          recordedAt: '2026-11-02T10:00:00.000Z',
          durationSeconds: 'not-a-number',
          gpsLatitude: null,
          gpsLongitude: 45.5,
        },
        base,
      ),
    );
    expect(updated.status).toBe('applied');
    expect(updated.record?.caption).toBe('Vidéo corrigée');
    expect(updated.record?.durationSeconds).toBeNull();
    expect(updated.record?.gpsLatitude).toBeNull();
    expect(updated.record?.gpsLongitude).toBe('45.500000');
  });

  it('updates a photo caption/role/dates and rejects an invalid role', async () => {
    const visit = await pushSingle(
      operation('site_visit', 'create', newId(), {
        title: 'Visite parent photo',
        visitDate: '2026-11-01T09:00:00.000Z',
      }),
    );
    expect(visit.status).toBe('applied');

    const photoId = newId();
    const created = await pushSingle(
      operation('photo', 'create', photoId, {
        fileId: cleanFileId,
        visitId: visit.entityId,
        role: 'evidence',
        gpsLatitude: '33.5',
      }),
    );
    expect(created.status).toBe('applied');
    const base = created.record?.updatedAt as string;

    const updated = await pushSingle(
      operation(
        'photo',
        'update',
        photoId,
        { caption: 'Photo annotée', role: 'proof', takenAt: '2026-11-01T09:30:00.000Z' },
        base,
      ),
    );
    expect(updated.status).toBe('applied');
    expect(updated.record?.role).toBe('proof');

    const badRole = await pushSingle(
      operation(
        'photo',
        'update',
        photoId,
        { role: 'selfie' },
        updated.record?.updatedAt as string,
      ),
    );
    expect(badRole.status).toBe('rejected');

    const badCoord = await pushSingle(
      operation('photo', 'create', newId(), {
        fileId: cleanFileId,
        visitId: visit.entityId,
        gpsLatitude: { degrees: 1 },
      }),
    );
    expect(badCoord.status).toBe('rejected');
  });

  it('rejects media attached to an unscanned file', async () => {
    const visit = await pushSingle(
      operation('site_visit', 'create', newId(), {
        title: 'Visite parent fichier',
        visitDate: '2026-11-01T09:00:00.000Z',
      }),
    );
    const rejected = await pushSingle(
      operation('photo', 'create', newId(), { fileId: pendingFileId, visitId: visit.entityId }),
    );
    expect(rejected.status).toBe('rejected');
    expect(rejected.code).toBe('FILE_NOT_CLEAN');
  });
});

describe('offline task and visit update branches', () => {
  it('rejects offline task creation but applies status updates', async () => {
    const task = await createTask(db, tenant.id, ownerId, projectId, {
      reference: `TSK-SYB-${runId}`,
      title: 'Sync branch task',
    });

    const created = await pushSingle(
      operation('task', 'create', newId(), { reference: `TSK-X-${runId}`, title: 'Offline task' }),
    );
    expect(created.status).toBe('rejected');
    expect(created.code).toBe('SYNC_UNSUPPORTED');

    const pushed = await pushSingle(
      operation('task', 'update', task.id, { status: 'in_progress' }, String(task.updatedAt)),
    );
    expect(pushed.status).toBe('applied');
    const done = await pushSingle(
      operation('task', 'update', task.id, { status: 'done' }, pushed.record?.updatedAt as string),
    );
    expect(done.status).toBe('applied');
    expect(done.record?.completedAt).toBeTruthy();

    const badStatus = await pushSingle(
      operation(
        'task',
        'update',
        task.id,
        { status: 'whatever' },
        done.record?.updatedAt as string,
      ),
    );
    expect(badStatus.status).toBe('rejected');

    const missing = await pushSingle(
      operation('task', 'update', newId(), { status: 'todo' }, done.record?.updatedAt as string),
    );
    expect(missing.status).toBe('rejected');
    expect(missing.code).toBe('SYNC_NOT_FOUND');
  });

  it('rejects invalid site visit attendees on update', async () => {
    const visit = await pushSingle(
      operation('site_visit', 'create', newId(), {
        title: 'Visite attendees',
        visitDate: '2026-11-03T09:00:00.000Z',
        attendees: [{ name: 'Karim' }],
      }),
    );
    expect(visit.status).toBe('applied');
    const base = visit.record?.updatedAt as string;

    const updated = await pushSingle(
      operation(
        'site_visit',
        'update',
        visit.entityId,
        {
          purpose: 'Contrôle hebdomadaire',
          weather: 'Vent',
          notes: 'RAS',
          attendees: [{ name: 'Sara' }],
        },
        base,
      ),
    );
    expect(updated.status).toBe('applied');
    expect(updated.record?.purpose).toBe('Contrôle hebdomadaire');

    const badAttendees = await pushSingle(
      operation(
        'site_visit',
        'update',
        visit.entityId,
        { attendees: 'karim,sara' },
        updated.record?.updatedAt as string,
      ),
    );
    expect(badAttendees.status).toBe('rejected');
  });
});

describe('sync pull watermark branches', () => {
  it('returns created observations, quality checks and videos after epoch', async () => {
    const response = await pullProjectChanges(
      db,
      tenant.id,
      ownerId,
      projectId,
      new Date(0),
      ALL_PERMISSION_KEYS,
    );
    const entities = new Set(response.changes.map((change) => change.entity));
    expect(entities.has('observation')).toBe(true);
    expect(entities.has('quality_check')).toBe(true);
    expect(entities.has('video')).toBe(true);
    expect(entities.has('member')).toBe(true);
  });

  it('returns nothing after a far-future watermark', async () => {
    const response = await pullProjectChanges(
      db,
      tenant.id,
      ownerId,
      projectId,
      new Date(Date.now() + 86_400_000),
      ALL_PERMISSION_KEYS,
    );
    expect(response.changes).toEqual([]);
    expect(response.hasMore).toBe(false);
  });
});
