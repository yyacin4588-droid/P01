import {
  ALL_PERMISSION_KEYS,
  newId,
  type SyncPushOperation,
  type SyncPushResult,
} from '@p01/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { users } from '../src/schema';
import { createTask } from '../src/services/collaboration';
import {
  createDocument,
  createDocumentVersion,
  createFileRecord,
  markFileScanResult,
} from '../src/services/documents';
import {
  createBuilding,
  createFloor,
  createLot,
  createRoom,
  createZone,
} from '../src/services/project-structure';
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
const ANCIENT_BASE = '2000-01-01T00:00:00.000Z';

async function createUser(label: string): Promise<string> {
  const [created] = await db.auth
    .insert(users)
    .values({
      name: `Sync remaining ${label}`,
      email: `sync-remaining-${label}-${runId}@p01.test`,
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
let building2Id: string;
let floorId: string;
let zoneId: string;
let roomId: string;
let lotId: string;
let cleanFileId: string;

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

async function pushSingle(op: SyncPushOperation): Promise<SyncPushResult> {
  const response = await pushProjectChanges(db, context(), [op]);
  const result = response.results[0];
  if (!result) {
    throw new Error('expected one sync result');
  }
  return result;
}

function baseOf(result: SyncPushResult): string {
  return String(result.record?.updatedAt);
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
    scanMessage: 'sync remaining fixture',
  });
  return file.id;
}

beforeAll(async () => {
  ownerId = await createUser('owner');
  assigneeId = await createUser('assignee');

  tenant = await createTenant(db, {
    userId: ownerId,
    name: `Sync Remaining Alpha ${runId}`,
    slug: `sync-remaining-alpha-${runId}`,
    defaultLocale: 'fr',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });

  const project = await createProject(db, tenant.id, ownerId, {
    code: `SYR-${runId}`,
    name: 'Sync remaining branches project',
    status: 'execution',
    currency: 'MAD',
  });
  projectId = project.id;

  const building = await createBuilding(db, tenant.id, ownerId, projectId, {
    code: `BSR-${runId}`,
    name: 'Bâtiment sync remaining',
  });
  buildingId = building.id;

  const building2 = await createBuilding(db, tenant.id, ownerId, projectId, {
    code: `BSR2-${runId}`,
    name: 'Second bâtiment sync remaining',
  });
  building2Id = building2.id;

  const floor = await createFloor(db, tenant.id, ownerId, projectId, {
    buildingId,
    code: `FLR-${runId}`,
    name: 'Étage sync remaining',
  });
  floorId = floor.id;

  const zone = await createZone(db, tenant.id, ownerId, projectId, {
    floorId,
    code: `ZNR-${runId}`,
    name: 'Zone sync remaining',
  });
  zoneId = zone.id;

  const room = await createRoom(db, tenant.id, ownerId, projectId, {
    floorId,
    zoneId,
    code: `RMR-${runId}`,
    name: 'Local sync remaining',
  });
  roomId = room.id;

  const lot = await createLot(db, tenant.id, ownerId, projectId, {
    code: `LTR-${runId}`,
    name: 'Lot sync remaining',
  });
  lotId = lot.id;

  cleanFileId = await createCleanFile('remaining-photo.jpg');
});

afterAll(async () => {
  await db.close();
});

describe('offline create leftovers', () => {
  it('creates a site visit with explicit reference/status and rejects duplicates and bad values', async () => {
    const reference = `VIS-REM-${runId}`;
    const created = await pushSingle(
      operation('site_visit', 'create', newId(), {
        reference,
        title: '  Visite référencée  ',
        purpose: '   ',
        visitDate: '2026-11-05T09:00:00.000Z',
        weather: 'Ensoleillé',
        attendees: [{ name: 'Karim' }],
        notes: 'RAS',
        status: 'completed',
      }),
    );
    expect(created.status).toBe('applied');
    expect(created.record?.reference).toBe(reference);
    // requireString validates non-blankness but returns the value untrimmed.
    expect(created.record?.title).toBe('  Visite référencée  ');
    expect(created.record?.purpose).toBeNull();
    expect(created.record?.status).toBe('completed');

    const duplicate = await pushSingle(
      operation('site_visit', 'create', newId(), {
        reference,
        title: 'Doublon',
        visitDate: '2026-11-05T09:00:00.000Z',
      }),
    );
    expect(duplicate.status).toBe('rejected');
    expect(duplicate.code).toBe('SITE_VISIT_REFERENCE_TAKEN');

    const badStatus = await pushSingle(
      operation('site_visit', 'create', newId(), {
        title: 'X',
        visitDate: '2026-11-05T09:00:00.000Z',
        status: 'done',
      }),
    );
    expect(badStatus.status).toBe('rejected');
    expect(badStatus.code).toBe('SYNC_INVALID_VALUE');

    const badDate = await pushSingle(
      operation('site_visit', 'create', newId(), { title: 'X', visitDate: 'not-a-date' }),
    );
    expect(badDate.status).toBe('rejected');
    expect(badDate.code).toBe('SYNC_INVALID_VALUE');

    const invalidDateObject = await pushSingle(
      operation('site_visit', 'create', newId(), {
        title: 'X',
        visitDate: new Date(Number.NaN),
      }),
    );
    expect(invalidDateObject.status).toBe('rejected');

    const dateObject = await pushSingle(
      operation('site_visit', 'create', newId(), {
        title: 'Visite date objet',
        visitDate: new Date('2026-11-06T09:00:00.000Z'),
      }),
    );
    expect(dateObject.status).toBe('applied');
    expect(String(dateObject.record?.visitDate)).toContain('2026-11-06');

    const badPurpose = await pushSingle(
      operation('site_visit', 'create', newId(), {
        title: 'X',
        visitDate: '2026-11-05T09:00:00.000Z',
        purpose: 42,
      }),
    );
    expect(badPurpose.status).toBe('rejected');

    const badAttendees = await pushSingle(
      operation('site_visit', 'create', newId(), {
        title: 'X',
        visitDate: '2026-11-05T09:00:00.000Z',
        attendees: ['karim'],
      }),
    );
    expect(badAttendees.status).toBe('rejected');
  });

  it('creates a full observation and rejects duplicate references and bad dates', async () => {
    const visit = await pushSingle(
      operation('site_visit', 'create', newId(), {
        title: 'Visite parent observation',
        visitDate: '2026-11-07T09:00:00.000Z',
      }),
    );
    expect(visit.status).toBe('applied');

    const reference = `OBS-REM-${runId}`;
    const created = await pushSingle(
      operation('observation', 'create', newId(), {
        reference,
        title: 'Observation complète',
        description: 'Description complète',
        severity: 'high',
        visitId: visit.entityId,
        buildingId,
        floorId,
        zoneId,
        roomId,
        lotId,
        assignedTo: assigneeId,
        dueDate: '2026-12-15T00:00:00.000Z',
      }),
    );
    expect(created.status).toBe('applied');
    expect(created.record?.reference).toBe(reference);
    expect(created.record?.visitId).toBe(visit.entityId);
    expect(created.record?.buildingId).toBe(buildingId);
    expect(created.record?.floorId).toBe(floorId);
    expect(created.record?.zoneId).toBe(zoneId);
    expect(created.record?.roomId).toBe(roomId);
    expect(created.record?.lotId).toBe(lotId);
    expect(created.record?.assignedTo).toBe(assigneeId);
    expect(String(created.record?.dueDate)).toContain('2026-12-15');

    const duplicate = await pushSingle(
      operation('observation', 'create', newId(), { reference, title: 'Doublon' }),
    );
    expect(duplicate.status).toBe('rejected');
    expect(duplicate.code).toBe('OBSERVATION_REFERENCE_TAKEN');

    const badDueDate = await pushSingle(
      operation('observation', 'create', newId(), { title: 'X', dueDate: 'demain' }),
    );
    expect(badDueDate.status).toBe('rejected');
    expect(badDueDate.code).toBe('SYNC_INVALID_VALUE');

    const badDescription = await pushSingle(
      operation('observation', 'create', newId(), { title: 'X', description: { text: 'no' } }),
    );
    expect(badDescription.status).toBe('rejected');

    const selfAssigned = await pushSingle(
      operation('observation', 'create', newId(), {
        title: 'Auto-assignée',
        assignedTo: ownerId,
        dueDate: '',
      }),
    );
    expect(selfAssigned.status).toBe('applied');
    expect(selfAssigned.record?.dueDate).toBeNull();
  });

  it('creates a full snag assigned to someone else and rejects duplicates and bad priorities', async () => {
    const observation = await pushSingle(
      operation('observation', 'create', newId(), { title: 'Parent réserve' }),
    );
    expect(observation.status).toBe('applied');

    const reference = `SNAG-REM-${runId}`;
    const created = await pushSingle(
      operation('snag', 'create', newId(), {
        reference,
        title: 'Réserve complète',
        description: 'Desc réserve',
        priority: 'critical',
        observationId: observation.entityId,
        buildingId,
        floorId,
        zoneId,
        roomId,
        lotId,
        assignedTo: assigneeId,
        dueDate: '2026-12-20T00:00:00.000Z',
      }),
    );
    expect(created.status).toBe('applied');
    expect(created.record?.reference).toBe(reference);
    expect(created.record?.priority).toBe('critical');
    expect(created.record?.observationId).toBe(observation.entityId);
    expect(created.record?.lotId).toBe(lotId);
    expect(created.record?.assignedTo).toBe(assigneeId);

    const duplicate = await pushSingle(
      operation('snag', 'create', newId(), { reference, title: 'Doublon' }),
    );
    expect(duplicate.status).toBe('rejected');
    expect(duplicate.code).toBe('SNAG_REFERENCE_TAKEN');

    const badPriority = await pushSingle(
      operation('snag', 'create', newId(), { title: 'X', priority: 'urgent' }),
    );
    expect(badPriority.status).toBe('rejected');
    expect(badPriority.code).toBe('SYNC_INVALID_VALUE');

    const selfAssigned = await pushSingle(
      operation('snag', 'create', newId(), { title: 'Auto-assignée', assignedTo: ownerId }),
    );
    expect(selfAssigned.status).toBe('applied');
    expect(selfAssigned.record?.assignedTo).toBe(ownerId);
  });

  it('creates a quality check with checkedAt and hierarchy and rejects duplicate references', async () => {
    const reference = `QC-REM-${runId}`;
    const created = await pushSingle(
      operation('quality_check', 'create', newId(), {
        reference,
        title: 'Contrôle complet',
        checkedAt: '2026-11-08T10:00:00.000Z',
        inspectorId: assigneeId,
        buildingId,
        floorId,
        zoneId,
        roomId,
        lotId,
        notes: 'RAS',
      }),
    );
    expect(created.status).toBe('applied');
    expect(created.record?.reference).toBe(reference);
    expect(String(created.record?.checkedAt)).toContain('2026-11-08');
    expect(created.record?.inspectorId).toBe(assigneeId);
    expect(created.record?.roomId).toBe(roomId);

    const duplicate = await pushSingle(
      operation('quality_check', 'create', newId(), { reference, title: 'Doublon' }),
    );
    expect(duplicate.status).toBe('rejected');
    expect(duplicate.code).toBe('QUALITY_CHECK_REFERENCE_TAKEN');

    const badCheckedAt = await pushSingle(
      operation('quality_check', 'create', newId(), { title: 'X', checkedAt: 'hier' }),
    );
    expect(badCheckedAt.status).toBe('rejected');

    const explicit = await pushSingle(
      operation('quality_check', 'create', newId(), {
        title: 'Contrôle explicite',
        checklist: [{ label: 'Ferraillage', result: 'pass' }],
        result: 'pass',
        status: 'completed',
      }),
    );
    expect(explicit.status).toBe('applied');
    expect(explicit.record?.result).toBe('pass');
    expect(explicit.record?.status).toBe('completed');
    expect(explicit.record?.checklist).toEqual([{ label: 'Ferraillage', result: 'pass' }]);
  });

  it('validates daily report dates, temperatures and counts on create', async () => {
    const badFormat = await pushSingle(
      operation('daily_report', 'create', newId(), { reportDate: '15-11-2026' }),
    );
    expect(badFormat.status).toBe('rejected');
    expect(badFormat.code).toBe('SYNC_INVALID_VALUE');

    const badMonth = await pushSingle(
      operation('daily_report', 'create', newId(), { reportDate: '2026-13-01' }),
    );
    expect(badMonth.status).toBe('rejected');

    const rollover = await pushSingle(
      operation('daily_report', 'create', newId(), { reportDate: '2026-02-30' }),
    );
    expect(rollover.status).toBe('rejected');
    expect(rollover.code).toBe('SYNC_INVALID_VALUE');
    expect(rollover.message).toContain('not a valid calendar date');

    const hotTemp = await pushSingle(
      operation('daily_report', 'create', newId(), {
        reportDate: '2026-11-15',
        temperatureCelsius: 99,
      }),
    );
    expect(hotTemp.status).toBe('rejected');

    const nanTemp = await pushSingle(
      operation('daily_report', 'create', newId(), {
        reportDate: '2026-11-15',
        temperatureCelsius: 'chaud',
      }),
    );
    expect(nanTemp.status).toBe('rejected');

    const badWorkforce = await pushSingle(
      operation('daily_report', 'create', newId(), {
        reportDate: '2026-11-15',
        workforceCount: 2.5,
      }),
    );
    expect(badWorkforce.status).toBe('rejected');

    const badEquipment = await pushSingle(
      operation('daily_report', 'create', newId(), {
        reportDate: '2026-11-15',
        equipmentCount: -1,
      }),
    );
    expect(badEquipment.status).toBe('rejected');

    const created = await pushSingle(
      operation('daily_report', 'create', newId(), {
        reportDate: '2026-11-15',
        temperatureCelsius: '21.50',
      }),
    );
    expect(created.status).toBe('applied');
    expect(created.record?.temperatureCelsius).toBe('21.50');
    expect(created.record?.workforceCount).toBe(0);
    expect(created.record?.equipmentCount).toBe(0);

    const duplicateDate = await pushSingle(
      operation('daily_report', 'create', newId(), { reportDate: '2026-11-15' }),
    );
    expect(duplicateDate.status).toBe('rejected');
    expect(duplicateDate.code).toBe('DAILY_REPORT_DATE_TAKEN');

    // Reusing the entity id violates the primary key constraint, which
    // PostgreSQL reports before the redundant tenant/project/id unique index,
    // so the raw database error propagates out of the push.
    await expect(
      pushProjectChanges(db, context(), [
        operation('daily_report', 'create', created.entityId, { reportDate: '2026-11-16' }),
      ]),
    ).rejects.toThrow();
  });

  it('rejects media with an unknown file and creates a video with non-numeric duration', async () => {
    const visit = await pushSingle(
      operation('site_visit', 'create', newId(), {
        title: 'Visite parent média',
        visitDate: '2026-11-09T09:00:00.000Z',
      }),
    );
    expect(visit.status).toBe('applied');

    const unknownFile = await pushSingle(
      operation('photo', 'create', newId(), { fileId: newId(), visitId: visit.entityId }),
    );
    expect(unknownFile.status).toBe('rejected');
    expect(unknownFile.code).toBe('FILE_NOT_FOUND');

    const pendingFile = await createFileRecord(db, {
      tenantId: tenant.id,
      projectId,
      userId: ownerId,
      storageKey: `test/${runId}/pending-remaining.jpg`,
      originalName: 'pending-remaining.jpg',
      contentType: 'image/jpeg',
      sizeBytes: 512,
    });
    const unscanned = await pushSingle(
      operation('photo', 'create', newId(), { fileId: pendingFile.id, visitId: visit.entityId }),
    );
    expect(unscanned.status).toBe('rejected');
    expect(unscanned.code).toBe('FILE_NOT_CLEAN');

    const parentless = await pushSingle(
      operation('photo', 'create', newId(), { fileId: cleanFileId }),
    );
    expect(parentless.status).toBe('rejected');
    expect(parentless.code).toBe('SYNC_INVALID_VALUE');

    const missingParent = await pushSingle(
      operation('photo', 'create', newId(), { fileId: cleanFileId, visitId: newId() }),
    );
    expect(missingParent.status).toBe('rejected');
    expect(missingParent.code).toBe('SYNC_NOT_FOUND');

    const video = await pushSingle(
      operation('video', 'create', newId(), {
        fileId: cleanFileId,
        visitId: visit.entityId,
        caption: 'Vidéo durée texte',
        durationSeconds: 'douze',
        gpsLatitude: ' 33.57 ',
        gpsLongitude: -7.58,
      }),
    );
    expect(video.status).toBe('applied');
    expect(video.record?.durationSeconds).toBeNull();
    expect(video.record?.gpsLatitude).toBe('33.570000');
    expect(video.record?.gpsLongitude).toBe('-7.580000');

    const snag = await pushSingle(
      operation('snag', 'create', newId(), { title: 'Parent vidéo réserve' }),
    );
    expect(snag.status).toBe('applied');
    const snagVideo = await pushSingle(
      operation('video', 'create', newId(), {
        fileId: await createCleanFile('remaining-video-snag.jpg'),
        snagId: snag.entityId,
        durationSeconds: 12,
      }),
    );
    expect(snagVideo.status).toBe('applied');
    expect(snagVideo.record?.visitId).toBeNull();
    expect(snagVideo.record?.snagId).toBe(snag.entityId);
    expect(snagVideo.record?.durationSeconds).toBe(12);
  });
});

describe('offline site visit update leftovers', () => {
  it('applies every field, captures conflicts, and rejects invalid and duplicate values', async () => {
    const entityId = newId();
    const created = await pushSingle(
      operation('site_visit', 'create', entityId, {
        title: 'Visite base',
        visitDate: '2026-11-10T09:00:00.000Z',
      }),
    );
    expect(created.status).toBe('applied');

    const other = await pushSingle(
      operation('site_visit', 'create', newId(), {
        title: 'Autre visite',
        visitDate: '2026-11-10T09:00:00.000Z',
      }),
    );
    expect(other.status).toBe('applied');

    const updated = await pushSingle(
      operation(
        'site_visit',
        'update',
        entityId,
        {
          reference: `VIS-UPD-${runId}`,
          title: 'Visite mise à jour',
          purpose: 'Contrôle hebdomadaire',
          visitDate: '2026-11-11T09:00:00.000Z',
          weather: 'Vent',
          attendees: [{ name: 'Sara' }],
          notes: 'Note maj',
          status: 'cancelled',
        },
        baseOf(created),
      ),
    );
    expect(updated.status).toBe('applied');
    expect(updated.record?.reference).toBe(`VIS-UPD-${runId}`);
    expect(updated.record?.title).toBe('Visite mise à jour');
    expect(updated.record?.purpose).toBe('Contrôle hebdomadaire');
    expect(String(updated.record?.visitDate)).toContain('2026-11-11');
    expect(updated.record?.weather).toBe('Vent');
    expect(updated.record?.status).toBe('cancelled');
    const base = baseOf(updated);

    const unchanged = await pushSingle(
      operation('site_visit', 'update', entityId, { title: 'Visite mise à jour' }, base),
    );
    expect(unchanged.status).toBe('unchanged');

    const conflict = await pushSingle(
      operation('site_visit', 'update', entityId, { title: 'Édition périmée' }, ANCIENT_BASE),
    );
    expect(conflict.status).toBe('conflict');
    expect(conflict.record?.title).toBe('Visite mise à jour');
    expect(conflict.conflicts?.[0]?.field).toBe('title');

    const nullBase = await pushSingle(
      operation('site_visit', 'update', entityId, { weather: 'Pluie' }, null),
    );
    expect(nullBase.status).toBe('conflict');
    expect(nullBase.record?.weather).toBe('Vent');

    const invalidBase = await pushSingle(
      operation('site_visit', 'update', entityId, { weather: 'Neige' }, 'pas-une-date'),
    );
    expect(invalidBase.status).toBe('conflict');

    const duplicateRef = await pushSingle(
      operation(
        'site_visit',
        'update',
        other.entityId,
        { reference: `VIS-UPD-${runId}` },
        baseOf(other),
      ),
    );
    expect(duplicateRef.status).toBe('rejected');
    expect(duplicateRef.code).toBe('SITE_VISIT_REFERENCE_TAKEN');

    const blankRef = await pushSingle(
      operation('site_visit', 'update', entityId, { reference: '' }, base),
    );
    expect(blankRef.status).toBe('rejected');
    expect(blankRef.code).toBe('SYNC_INVALID_VALUE');

    const blankTitle = await pushSingle(
      operation('site_visit', 'update', entityId, { title: '   ' }, base),
    );
    expect(blankTitle.status).toBe('rejected');

    const badDate = await pushSingle(
      operation('site_visit', 'update', entityId, { visitDate: 'demain' }, base),
    );
    expect(badDate.status).toBe('rejected');
    expect(badDate.code).toBe('SYNC_INVALID_VALUE');
  });
});

describe('offline observation update leftovers', () => {
  it('walks resolvedAt through resolve/close/reopen and applies every parent link', async () => {
    const visit = await pushSingle(
      operation('site_visit', 'create', newId(), {
        title: 'Visite parent maj observation',
        visitDate: '2026-11-12T09:00:00.000Z',
      }),
    );
    expect(visit.status).toBe('applied');

    const entityId = newId();
    const created = await pushSingle(
      operation('observation', 'create', entityId, { title: 'Observation base' }),
    );
    expect(created.status).toBe('applied');

    const updated = await pushSingle(
      operation(
        'observation',
        'update',
        entityId,
        {
          reference: `OBS-UPD-${runId}`,
          title: 'Observation mise à jour',
          description: 'Desc maj',
          severity: 'critical',
          status: 'resolved',
          visitId: visit.entityId,
          assignedTo: assigneeId,
          dueDate: '2026-12-31T00:00:00.000Z',
          buildingId,
          floorId,
          zoneId,
          roomId,
          lotId,
        },
        baseOf(created),
      ),
    );
    expect(updated.status).toBe('applied');
    expect(updated.record?.reference).toBe(`OBS-UPD-${runId}`);
    expect(updated.record?.description).toBe('Desc maj');
    expect(updated.record?.status).toBe('resolved');
    expect(updated.record?.resolvedAt).toBeTruthy();
    expect(updated.record?.visitId).toBe(visit.entityId);
    expect(updated.record?.buildingId).toBe(buildingId);
    expect(updated.record?.floorId).toBe(floorId);
    expect(updated.record?.zoneId).toBe(zoneId);
    expect(updated.record?.roomId).toBe(roomId);
    expect(updated.record?.lotId).toBe(lotId);
    expect(updated.record?.assignedTo).toBe(assigneeId);
    const resolvedAt = String(updated.record?.resolvedAt);

    const closed = await pushSingle(
      operation('observation', 'update', entityId, { status: 'closed' }, baseOf(updated)),
    );
    expect(closed.status).toBe('applied');
    expect(closed.record?.resolvedAt).toBe(resolvedAt);

    const reopened = await pushSingle(
      operation(
        'observation',
        'update',
        entityId,
        {
          status: 'open',
          visitId: null,
          assignedTo: null,
          description: null,
          buildingId: null,
          floorId: null,
          zoneId: null,
          roomId: null,
          lotId: null,
        },
        baseOf(closed),
      ),
    );
    expect(reopened.status).toBe('applied');
    expect(reopened.record?.resolvedAt).toBeNull();
    expect(reopened.record?.visitId).toBeNull();
    expect(reopened.record?.assignedTo).toBeNull();
    expect(reopened.record?.description).toBeNull();
    expect(reopened.record?.buildingId).toBeNull();
    expect(reopened.record?.floorId).toBeNull();
    expect(reopened.record?.zoneId).toBeNull();
    expect(reopened.record?.roomId).toBeNull();
    expect(reopened.record?.lotId).toBeNull();

    // Title-only update: status untouched.
    const titled = await pushSingle(
      operation('observation', 'update', entityId, { title: 'Titre seul' }, baseOf(reopened)),
    );
    expect(titled.status).toBe('applied');
    expect(titled.record?.title).toBe('Titre seul');
    expect(titled.record?.status).toBe('open');

    // Non-editable fields are ignored by the merge.
    const nonEditable = await pushSingle(
      operation('observation', 'update', entityId, { tenantId: 'spoof' }, baseOf(titled)),
    );
    expect(nonEditable.status).toBe('unchanged');

    // Moving the observation to another building applies like any parent link.
    const moved = await pushSingle(
      operation('observation', 'update', entityId, { buildingId: building2Id }, baseOf(titled)),
    );
    expect(moved.status).toBe('applied');
    expect(moved.record?.buildingId).toBe(building2Id);

    const other = await pushSingle(
      operation('observation', 'create', newId(), { title: 'Autre observation' }),
    );
    expect(other.status).toBe('applied');
    const duplicateRef = await pushSingle(
      operation(
        'observation',
        'update',
        other.entityId,
        { reference: `OBS-UPD-${runId}` },
        baseOf(other),
      ),
    );
    expect(duplicateRef.status).toBe('rejected');
    expect(duplicateRef.code).toBe('OBSERVATION_REFERENCE_TAKEN');

    const base = baseOf(moved);
    const badSeverity = await pushSingle(
      operation('observation', 'update', entityId, { severity: 'extreme' }, base),
    );
    expect(badSeverity.status).toBe('rejected');
    expect(badSeverity.code).toBe('SYNC_INVALID_VALUE');

    const badDueDate = await pushSingle(
      operation('observation', 'update', entityId, { dueDate: 'bientôt' }, base),
    );
    expect(badDueDate.status).toBe('rejected');

    const unchanged = await pushSingle(
      operation('observation', 'update', entityId, { title: 'Titre seul' }, base),
    );
    expect(unchanged.status).toBe('unchanged');

    const conflict = await pushSingle(
      operation('observation', 'update', entityId, { title: 'Périmé' }, ANCIENT_BASE),
    );
    expect(conflict.status).toBe('conflict');
    expect(conflict.record?.title).toBe('Titre seul');
  });
});

describe('offline snag update leftovers', () => {
  it('applies every field, clears them all, and rejects invalid and duplicate values', async () => {
    const observation = await pushSingle(
      operation('observation', 'create', newId(), { title: 'Parent maj réserve' }),
    );
    expect(observation.status).toBe('applied');

    const entityId = newId();
    const created = await pushSingle(
      operation('snag', 'create', entityId, { title: 'Réserve base', priority: 'low' }),
    );
    expect(created.status).toBe('applied');

    const updated = await pushSingle(
      operation(
        'snag',
        'update',
        entityId,
        {
          reference: `SNAG-UPD-${runId}`,
          title: 'Réserve mise à jour',
          description: 'Desc maj réserve',
          priority: 'high',
          observationId: observation.entityId,
          assignedTo: assigneeId,
          dueDate: '2027-01-15T00:00:00.000Z',
          buildingId,
          floorId,
          zoneId,
          roomId,
          lotId,
        },
        baseOf(created),
      ),
    );
    expect(updated.status).toBe('applied');
    expect(updated.record?.reference).toBe(`SNAG-UPD-${runId}`);
    expect(updated.record?.title).toBe('Réserve mise à jour');
    expect(updated.record?.description).toBe('Desc maj réserve');
    expect(updated.record?.priority).toBe('high');
    expect(updated.record?.observationId).toBe(observation.entityId);
    expect(updated.record?.assignedTo).toBe(assigneeId);
    expect(updated.record?.buildingId).toBe(buildingId);
    expect(updated.record?.floorId).toBe(floorId);
    expect(updated.record?.zoneId).toBe(zoneId);
    expect(updated.record?.roomId).toBe(roomId);
    expect(updated.record?.lotId).toBe(lotId);
    expect(String(updated.record?.dueDate)).toContain('2027-01-15');

    const cleared = await pushSingle(
      operation(
        'snag',
        'update',
        entityId,
        {
          description: null,
          observationId: null,
          assignedTo: null,
          dueDate: null,
          buildingId: null,
          floorId: null,
          zoneId: null,
          roomId: null,
          lotId: null,
        },
        baseOf(updated),
      ),
    );
    expect(cleared.status).toBe('applied');
    expect(cleared.record?.description).toBeNull();
    expect(cleared.record?.observationId).toBeNull();
    expect(cleared.record?.assignedTo).toBeNull();
    expect(cleared.record?.dueDate).toBeNull();
    expect(cleared.record?.buildingId).toBeNull();
    expect(cleared.record?.floorId).toBeNull();
    expect(cleared.record?.zoneId).toBeNull();
    expect(cleared.record?.roomId).toBeNull();
    expect(cleared.record?.lotId).toBeNull();
    const base = baseOf(cleared);

    const badPriority = await pushSingle(
      operation('snag', 'update', entityId, { priority: 'urgent' }, base),
    );
    expect(badPriority.status).toBe('rejected');
    expect(badPriority.code).toBe('SYNC_INVALID_VALUE');

    const blankTitle = await pushSingle(operation('snag', 'update', entityId, { title: '' }, base));
    expect(blankTitle.status).toBe('rejected');

    const numericRef = await pushSingle(
      operation('snag', 'update', entityId, { reference: 123 }, base),
    );
    expect(numericRef.status).toBe('rejected');

    const badDueDate = await pushSingle(
      operation('snag', 'update', entityId, { dueDate: 'bientôt' }, base),
    );
    expect(badDueDate.status).toBe('rejected');

    const badStatus = await pushSingle(
      operation('snag', 'update', entityId, { status: 'bogus' }, base),
    );
    expect(badStatus.status).toBe('rejected');
    expect(badStatus.code).toBe('SYNC_INVALID_VALUE');

    const other = await pushSingle(
      operation('snag', 'create', newId(), { title: 'Autre réserve' }),
    );
    expect(other.status).toBe('applied');
    const duplicateRef = await pushSingle(
      operation(
        'snag',
        'update',
        other.entityId,
        { reference: `SNAG-UPD-${runId}` },
        baseOf(other),
      ),
    );
    expect(duplicateRef.status).toBe('rejected');
    expect(duplicateRef.code).toBe('SNAG_REFERENCE_TAKEN');

    const unchanged = await pushSingle(
      operation('snag', 'update', entityId, { title: 'Réserve mise à jour' }, base),
    );
    expect(unchanged.status).toBe('unchanged');

    const conflict = await pushSingle(
      operation('snag', 'update', entityId, { title: 'Périmé' }, ANCIENT_BASE),
    );
    expect(conflict.status).toBe('conflict');
    expect(conflict.record?.title).toBe('Réserve mise à jour');
  });

  it('walks the snag lifecycle and enforces transitions and proof requirements', async () => {
    const entityId = newId();
    const created = await pushSingle(
      operation('snag', 'create', entityId, { title: 'Réserve cycle de vie' }),
    );
    expect(created.status).toBe('applied');
    let base = baseOf(created);

    const skipToVerified = await pushSingle(
      operation('snag', 'update', entityId, { status: 'verified' }, base),
    );
    expect(skipToVerified.status).toBe('rejected');
    expect(skipToVerified.code).toBe('INVALID_SNAG_TRANSITION');

    const closeWithoutProof = await pushSingle(
      operation('snag', 'update', entityId, { status: 'closed' }, base),
    );
    expect(closeWithoutProof.status).toBe('rejected');
    expect(closeWithoutProof.code).toBe('SNAG_PROOF_REQUIRED');

    const raised = await pushSingle(
      operation('snag', 'update', entityId, { status: 'raised' }, base),
    );
    expect(raised.status).toBe('applied');
    expect(raised.record?.status).toBe('raised');
    expect(raised.record?.raisedAt).toBeTruthy();
    expect(raised.record?.raisedBy).toBe(ownerId);
    base = baseOf(raised);

    const backToOpen = await pushSingle(
      operation('snag', 'update', entityId, { status: 'open' }, base),
    );
    expect(backToOpen.status).toBe('rejected');
    expect(backToOpen.code).toBe('INVALID_SNAG_TRANSITION');

    const verified = await pushSingle(
      operation('snag', 'update', entityId, { status: 'verified' }, base),
    );
    expect(verified.status).toBe('applied');
    expect(verified.record?.verifiedAt).toBeTruthy();
    expect(verified.record?.verifiedBy).toBe(ownerId);
    base = baseOf(verified);

    const reopenVerified = await pushSingle(
      operation('snag', 'update', entityId, { status: 'open' }, base),
    );
    expect(reopenVerified.status).toBe('rejected');
    expect(reopenVerified.code).toBe('INVALID_SNAG_TRANSITION');

    const closeVerifiedWithoutProof = await pushSingle(
      operation('snag', 'update', entityId, { status: 'closed' }, base),
    );
    expect(closeVerifiedWithoutProof.status).toBe('rejected');
    expect(closeVerifiedWithoutProof.code).toBe('SNAG_PROOF_REQUIRED');

    // Same-status update with another field change leaves the status machinery alone.
    const retitled = await pushSingle(
      operation('snag', 'update', entityId, { status: 'verified', title: 'Cycle renommé' }, base),
    );
    expect(retitled.status).toBe('applied');
    expect(retitled.record?.title).toBe('Cycle renommé');
    expect(retitled.record?.status).toBe('verified');
    base = baseOf(retitled);

    const proof = await pushSingle(
      operation('photo', 'create', newId(), {
        fileId: cleanFileId,
        snagId: entityId,
        role: 'proof',
        caption: 'Preuve de levée',
      }),
    );
    expect(proof.status).toBe('applied');

    const closed = await pushSingle(
      operation('snag', 'update', entityId, { status: 'closed' }, base),
    );
    expect(closed.status).toBe('applied');
    expect(closed.record?.closedAt).toBeTruthy();
    expect(closed.record?.closedBy).toBe(ownerId);
    base = baseOf(closed);

    const closedToRaised = await pushSingle(
      operation('snag', 'update', entityId, { status: 'raised' }, base),
    );
    expect(closedToRaised.status).toBe('rejected');
    expect(closedToRaised.code).toBe('INVALID_SNAG_TRANSITION');

    const reopened = await pushSingle(
      operation('snag', 'update', entityId, { status: 'open' }, base),
    );
    expect(reopened.status).toBe('applied');
    expect(reopened.record?.status).toBe('open');
    expect(reopened.record?.raisedAt).toBeNull();
    expect(reopened.record?.raisedBy).toBeNull();
    expect(reopened.record?.verifiedAt).toBeNull();
    expect(reopened.record?.verifiedBy).toBeNull();
    expect(reopened.record?.closedAt).toBeNull();
    expect(reopened.record?.closedBy).toBeNull();
    base = baseOf(reopened);

    // open -> closed is allowed directly now that a proof photo exists.
    const closedDirectly = await pushSingle(
      operation('snag', 'update', entityId, { status: 'closed' }, base),
    );
    expect(closedDirectly.status).toBe('applied');
    expect(closedDirectly.record?.status).toBe('closed');
  });
});

describe('offline quality check update leftovers', () => {
  it('applies hierarchy links, preserves checkedAt on completion, and rejects invalid values', async () => {
    const entityId = newId();
    const created = await pushSingle(
      operation('quality_check', 'create', entityId, { title: 'Contrôle maj' }),
    );
    expect(created.status).toBe('applied');

    const updated = await pushSingle(
      operation(
        'quality_check',
        'update',
        entityId,
        {
          reference: `QC-UPD-${runId}`,
          title: 'Contrôle mis à jour',
          checklist: [{ label: 'Espacement', result: 'fail' }],
          result: 'fail',
          status: 'completed',
          inspectorId: assigneeId,
          notes: 'Non-conformité',
          buildingId,
          floorId,
          zoneId,
          roomId,
          lotId,
        },
        baseOf(created),
      ),
    );
    expect(updated.status).toBe('applied');
    expect(updated.record?.reference).toBe(`QC-UPD-${runId}`);
    expect(updated.record?.result).toBe('fail');
    expect(updated.record?.status).toBe('completed');
    expect(updated.record?.checkedAt).toBeTruthy();
    expect(updated.record?.inspectorId).toBe(assigneeId);
    expect(updated.record?.buildingId).toBe(buildingId);
    expect(updated.record?.floorId).toBe(floorId);
    expect(updated.record?.zoneId).toBe(zoneId);
    expect(updated.record?.roomId).toBe(roomId);
    expect(updated.record?.lotId).toBe(lotId);
    const autoCheckedAt = String(updated.record?.checkedAt);

    const cleared = await pushSingle(
      operation(
        'quality_check',
        'update',
        entityId,
        {
          inspectorId: null,
          buildingId: null,
          floorId: null,
          zoneId: null,
          roomId: null,
          lotId: null,
          notes: null,
          checkedAt: null,
        },
        baseOf(updated),
      ),
    );
    expect(cleared.status).toBe('applied');
    expect(cleared.record?.inspectorId).toBeNull();
    expect(cleared.record?.buildingId).toBeNull();
    expect(cleared.record?.floorId).toBeNull();
    expect(cleared.record?.zoneId).toBeNull();
    expect(cleared.record?.roomId).toBeNull();
    expect(cleared.record?.lotId).toBeNull();
    expect(cleared.record?.checkedAt).toBeNull();

    // Completing a check that already has checkedAt keeps the original timestamp.
    const preChecked = await pushSingle(
      operation('quality_check', 'create', newId(), {
        title: 'Contrôle pré-daté',
        checkedAt: '2026-11-20T08:00:00.000Z',
      }),
    );
    expect(preChecked.status).toBe('applied');
    const completed = await pushSingle(
      operation(
        'quality_check',
        'update',
        preChecked.entityId,
        { status: 'completed' },
        baseOf(preChecked),
      ),
    );
    expect(completed.status).toBe('applied');
    expect(String(completed.record?.checkedAt)).toContain('2026-11-20');
    expect(String(completed.record?.checkedAt)).not.toBe(autoCheckedAt);

    const base = baseOf(cleared);
    const badResult = await pushSingle(
      operation('quality_check', 'update', entityId, { result: 'great' }, base),
    );
    expect(badResult.status).toBe('rejected');
    expect(badResult.code).toBe('SYNC_INVALID_VALUE');

    const badChecklist = await pushSingle(
      operation('quality_check', 'update', entityId, { checklist: 'nope' }, base),
    );
    expect(badChecklist.status).toBe('rejected');

    const badCheckedAt = await pushSingle(
      operation('quality_check', 'update', entityId, { checkedAt: 'hier' }, base),
    );
    expect(badCheckedAt.status).toBe('rejected');

    const other = await pushSingle(
      operation('quality_check', 'create', newId(), { title: 'Autre contrôle' }),
    );
    expect(other.status).toBe('applied');
    const duplicateRef = await pushSingle(
      operation(
        'quality_check',
        'update',
        other.entityId,
        { reference: `QC-UPD-${runId}` },
        baseOf(other),
      ),
    );
    expect(duplicateRef.status).toBe('rejected');
    expect(duplicateRef.code).toBe('QUALITY_CHECK_REFERENCE_TAKEN');

    const unchanged = await pushSingle(
      operation('quality_check', 'update', entityId, { title: 'Contrôle mis à jour' }, base),
    );
    expect(unchanged.status).toBe('unchanged');

    const conflict = await pushSingle(
      operation('quality_check', 'update', entityId, { title: 'Périmé' }, ANCIENT_BASE),
    );
    expect(conflict.status).toBe('conflict');
    expect(conflict.record?.title).toBe('Contrôle mis à jour');
  });
});

describe('offline daily report update leftovers', () => {
  it('applies every field and rejects invalid temperatures, counts, dates and transitions', async () => {
    const entityId = newId();
    const created = await pushSingle(
      operation('daily_report', 'create', entityId, {
        reportDate: '2026-11-21',
        temperatureCelsius: 18,
      }),
    );
    expect(created.status).toBe('applied');

    const updated = await pushSingle(
      operation(
        'daily_report',
        'update',
        entityId,
        {
          reportDate: '2026-11-22',
          weather: 'Pluvieux',
          temperatureCelsius: '22.50',
          workforceCount: 12,
          equipmentCount: 3,
          worksExecuted: 'Coffrage dalle',
          incidents: 'Aucun',
          deliveries: 'Béton livré',
          notes: 'Note jour',
          status: 'submitted',
        },
        baseOf(created),
      ),
    );
    expect(updated.status).toBe('applied');
    expect(updated.record?.reportDate).toBe('2026-11-22');
    expect(updated.record?.weather).toBe('Pluvieux');
    expect(updated.record?.temperatureCelsius).toBe('22.50');
    expect(updated.record?.workforceCount).toBe(12);
    expect(updated.record?.equipmentCount).toBe(3);
    expect(updated.record?.worksExecuted).toBe('Coffrage dalle');
    expect(updated.record?.incidents).toBe('Aucun');
    expect(updated.record?.deliveries).toBe('Béton livré');
    expect(updated.record?.notes).toBe('Note jour');
    expect(updated.record?.status).toBe('submitted');
    let base = baseOf(updated);

    const clearedTemp = await pushSingle(
      operation('daily_report', 'update', entityId, { temperatureCelsius: '' }, base),
    );
    expect(clearedTemp.status).toBe('applied');
    expect(clearedTemp.record?.temperatureCelsius).toBeNull();
    base = baseOf(clearedTemp);

    const hotTemp = await pushSingle(
      operation('daily_report', 'update', entityId, { temperatureCelsius: 120 }, base),
    );
    expect(hotTemp.status).toBe('rejected');
    expect(hotTemp.code).toBe('SYNC_INVALID_VALUE');

    const fracWorkforce = await pushSingle(
      operation('daily_report', 'update', entityId, { workforceCount: 1.5 }, base),
    );
    expect(fracWorkforce.status).toBe('rejected');

    const negEquipment = await pushSingle(
      operation('daily_report', 'update', entityId, { equipmentCount: -2 }, base),
    );
    expect(negEquipment.status).toBe('rejected');

    const rolloverDate = await pushSingle(
      operation('daily_report', 'update', entityId, { reportDate: '2026-02-30' }, base),
    );
    expect(rolloverDate.status).toBe('rejected');
    expect(rolloverDate.message).toContain('not a valid calendar date');

    const badFormatDate = await pushSingle(
      operation('daily_report', 'update', entityId, { reportDate: '22/11/2026' }, base),
    );
    expect(badFormatDate.status).toBe('rejected');
    expect(badFormatDate.message).toContain('YYYY-MM-DD');

    const bogusStatus = await pushSingle(
      operation('daily_report', 'update', entityId, { status: 'archived' }, base),
    );
    expect(bogusStatus.status).toBe('rejected');

    const other = await pushSingle(
      operation('daily_report', 'create', newId(), { reportDate: '2026-11-23' }),
    );
    expect(other.status).toBe('applied');

    const dupDate = await pushSingle(
      operation(
        'daily_report',
        'update',
        other.entityId,
        { reportDate: '2026-11-22' },
        baseOf(other),
      ),
    );
    expect(dupDate.status).toBe('rejected');
    expect(dupDate.code).toBe('DAILY_REPORT_DATE_TAKEN');

    const invalidTransition = await pushSingle(
      operation('daily_report', 'update', other.entityId, { status: 'approved' }, baseOf(other)),
    );
    expect(invalidTransition.status).toBe('rejected');
    expect(invalidTransition.code).toBe('DAILY_REPORT_STATUS_INVALID');

    const unchanged = await pushSingle(
      operation('daily_report', 'update', entityId, { weather: 'Pluvieux' }, base),
    );
    expect(unchanged.status).toBe('unchanged');

    const conflict = await pushSingle(
      operation('daily_report', 'update', entityId, { weather: 'Sec' }, ANCIENT_BASE),
    );
    expect(conflict.status).toBe('conflict');
    expect(conflict.record?.weather).toBe('Pluvieux');
  });
});

describe('offline photo, video and task update leftovers', () => {
  it('rejects updates for missing records of every pushable entity', async () => {
    const entities: SyncPushOperation['entity'][] = [
      'site_visit',
      'observation',
      'snag',
      'quality_check',
      'daily_report',
      'photo',
      'video',
      'task',
    ];
    for (const entity of entities) {
      const result = await pushSingle(
        operation(entity, 'update', newId(), { title: 'Fantôme', status: 'open' }, ANCIENT_BASE),
      );
      expect(result.status).toBe('rejected');
      expect(result.code).toBe('SYNC_NOT_FOUND');
    }
  });

  it('updates photo fields, rejects invalid dates/coordinates, and reports unchanged/conflict', async () => {
    const visit = await pushSingle(
      operation('site_visit', 'create', newId(), {
        title: 'Visite parent photo maj',
        visitDate: '2026-11-25T09:00:00.000Z',
      }),
    );
    expect(visit.status).toBe('applied');

    const photoId = newId();
    const created = await pushSingle(
      operation('photo', 'create', photoId, {
        fileId: await createCleanFile('remaining-photo-update.jpg'),
        visitId: visit.entityId,
        caption: 'Avant',
        gpsLatitude: 33.57,
      }),
    );
    expect(created.status).toBe('applied');

    const updated = await pushSingle(
      operation(
        'photo',
        'update',
        photoId,
        {
          caption: 'Après',
          role: 'proof',
          takenAt: '2026-11-25T10:00:00.000Z',
          gpsLatitude: null,
          gpsLongitude: ' -7.58 ',
        },
        baseOf(created),
      ),
    );
    expect(updated.status).toBe('applied');
    expect(updated.record?.caption).toBe('Après');
    expect(updated.record?.role).toBe('proof');
    expect(String(updated.record?.takenAt)).toContain('2026-11-25T10:00');
    expect(updated.record?.gpsLatitude).toBeNull();
    expect(updated.record?.gpsLongitude).toBe('-7.580000');

    // Caption-only update leaves dates and coordinates untouched.
    const captionOnly = await pushSingle(
      operation('photo', 'update', photoId, { caption: 'Après retouche' }, baseOf(updated)),
    );
    expect(captionOnly.status).toBe('applied');
    expect(captionOnly.record?.caption).toBe('Après retouche');
    expect(captionOnly.record?.gpsLongitude).toBe('-7.580000');
    const base = baseOf(captionOnly);

    const badTakenAt = await pushSingle(
      operation('photo', 'update', photoId, { takenAt: 'maintenant' }, base),
    );
    expect(badTakenAt.status).toBe('rejected');
    expect(badTakenAt.code).toBe('SYNC_INVALID_VALUE');

    const badCoordinate = await pushSingle(
      operation('photo', 'update', photoId, { gpsLatitude: { degrees: 33 } }, base),
    );
    expect(badCoordinate.status).toBe('rejected');

    const unchanged = await pushSingle(
      operation('photo', 'update', photoId, { caption: 'Après retouche' }, base),
    );
    expect(unchanged.status).toBe('unchanged');

    const conflict = await pushSingle(
      operation('photo', 'update', photoId, { caption: 'Périmé' }, ANCIENT_BASE),
    );
    expect(conflict.status).toBe('conflict');
    expect(conflict.record?.caption).toBe('Après retouche');
  });

  it('applies a numeric video duration and reports unchanged/conflict', async () => {
    const visit = await pushSingle(
      operation('site_visit', 'create', newId(), {
        title: 'Visite parent vidéo maj',
        visitDate: '2026-11-26T09:00:00.000Z',
      }),
    );
    expect(visit.status).toBe('applied');

    const videoId = newId();
    const created = await pushSingle(
      operation('video', 'create', videoId, {
        fileId: await createCleanFile('remaining-video-update.jpg'),
        visitId: visit.entityId,
      }),
    );
    expect(created.status).toBe('applied');
    expect(created.record?.durationSeconds).toBeNull();

    const updated = await pushSingle(
      operation(
        'video',
        'update',
        videoId,
        {
          caption: 'Vidéo maj',
          recordedAt: '2026-11-26T11:00:00.000Z',
          durationSeconds: 99,
          gpsLatitude: '33.57',
          gpsLongitude: null,
        },
        baseOf(created),
      ),
    );
    expect(updated.status).toBe('applied');
    expect(updated.record?.caption).toBe('Vidéo maj');
    expect(updated.record?.durationSeconds).toBe(99);
    expect(updated.record?.gpsLatitude).toBe('33.570000');
    expect(updated.record?.gpsLongitude).toBeNull();

    // Longitude-only update clears the duration via a non-numeric value and
    // leaves caption, recording date and latitude untouched.
    const longitudeOnly = await pushSingle(
      operation(
        'video',
        'update',
        videoId,
        { gpsLongitude: 45.5, durationSeconds: 'abc' },
        baseOf(updated),
      ),
    );
    expect(longitudeOnly.status).toBe('applied');
    expect(longitudeOnly.record?.gpsLongitude).toBe('45.500000');
    expect(longitudeOnly.record?.durationSeconds).toBeNull();
    expect(longitudeOnly.record?.caption).toBe('Vidéo maj');

    // Caption-only update leaves the duration untouched.
    const captionOnly = await pushSingle(
      operation('video', 'update', videoId, { caption: 'Vidéo maj finale' }, baseOf(longitudeOnly)),
    );
    expect(captionOnly.status).toBe('applied');
    expect(captionOnly.record?.durationSeconds).toBeNull();
    expect(captionOnly.record?.gpsLongitude).toBe('45.500000');
    const base = baseOf(captionOnly);

    const unchanged = await pushSingle(
      operation('video', 'update', videoId, { caption: 'Vidéo maj finale' }, base),
    );
    expect(unchanged.status).toBe('unchanged');

    const conflict = await pushSingle(
      operation('video', 'update', videoId, { caption: 'Périmé' }, ANCIENT_BASE),
    );
    expect(conflict.status).toBe('conflict');
    expect(conflict.record?.caption).toBe('Vidéo maj finale');
  });

  it('reports unchanged and conflict for tasks and clears completedAt when leaving done', async () => {
    const offlineCreate = await pushSingle(
      operation('task', 'create', newId(), { title: 'Tâche hors ligne' }),
    );
    expect(offlineCreate.status).toBe('rejected');
    expect(offlineCreate.code).toBe('SYNC_UNSUPPORTED');

    const task = await createTask(db, tenant.id, ownerId, projectId, {
      reference: `TSK-REM-${runId}`,
      title: 'Tâche sync remaining',
    });
    const createdBase = String(task.updatedAt);

    const unchanged = await pushSingle(
      operation('task', 'update', task.id, { status: 'todo' }, createdBase),
    );
    expect(unchanged.status).toBe('unchanged');

    const blocked = await pushSingle(
      operation('task', 'update', task.id, { status: 'blocked' }, createdBase),
    );
    expect(blocked.status).toBe('applied');
    expect(blocked.record?.completedAt).toBeNull();

    const conflict = await pushSingle(
      operation('task', 'update', task.id, { status: 'done' }, createdBase),
    );
    expect(conflict.status).toBe('conflict');
    expect(conflict.record?.status).toBe('blocked');

    const done = await pushSingle(
      operation('task', 'update', task.id, { status: 'done' }, baseOf(blocked)),
    );
    expect(done.status).toBe('applied');
    expect(done.record?.completedAt).toBeTruthy();

    const reopened = await pushSingle(
      operation('task', 'update', task.id, { status: 'todo' }, baseOf(done)),
    );
    expect(reopened.status).toBe('applied');
    expect(reopened.record?.status).toBe('todo');
    expect(reopened.record?.completedAt).toBeNull();
  });
});

describe('offline pull of documents with current versions', () => {
  it('enriches documents with their current version file and revision', async () => {
    const bare = await createDocument(db, tenant.id, ownerId, projectId, {
      code: `DOC-REM-BARE-${runId}`,
      title: 'Document sans version',
    });

    // No document carries a current version yet.
    const barePull = await pullProjectChanges(
      db,
      tenant.id,
      ownerId,
      projectId,
      new Date(0),
      ALL_PERMISSION_KEYS,
    );
    const bareOnly = barePull.changes.find(
      (change) => change.entity === 'document' && change.id === bare.id,
    );
    expect(bareOnly).toBeDefined();
    expect(bareOnly?.data.fileId).toBeNull();

    // A caller without any read permission receives no changes at all.
    const emptyPull = await pullProjectChanges(db, tenant.id, ownerId, projectId, new Date(0), []);
    expect(emptyPull.changes).toEqual([]);
    expect(emptyPull.hasMore).toBe(false);

    const versioned = await createDocument(db, tenant.id, ownerId, projectId, {
      code: `DOC-REM-VER-${runId}`,
      title: 'Document versionné',
    });
    const fileId = await createCleanFile('remaining-document.pdf');
    await createDocumentVersion(db, tenant.id, ownerId, projectId, versioned.id, {
      fileId,
      revision: 'A',
      notes: 'Première émission',
    });

    const response = await pullProjectChanges(
      db,
      tenant.id,
      ownerId,
      projectId,
      new Date(0),
      ALL_PERMISSION_KEYS,
    );
    const bareChange = response.changes.find(
      (change) => change.entity === 'document' && change.id === bare.id,
    );
    const versionedChange = response.changes.find(
      (change) => change.entity === 'document' && change.id === versioned.id,
    );
    expect(bareChange).toBeDefined();
    expect(bareChange?.data.fileId).toBeNull();
    expect(bareChange?.data.revision).toBeNull();
    expect(versionedChange).toBeDefined();
    expect(versionedChange?.data.fileId).toBe(fileId);
    expect(versionedChange?.data.revision).toBe('A');
    expect(versionedChange?.data.versionNotes).toBe('Première émission');
  });
});

describe('offline push defensive paths', () => {
  it('rejects unsupported entities on create and update', async () => {
    // A caller-supplied permission list containing the undefined key that
    // non-pushable entities resolve to reaches the exhaustive switch guards.
    const forgedPermissions = [undefined] as unknown as string[];
    const forgedContext = {
      tenantId: tenant.id,
      userId: ownerId,
      projectId,
      permissions: forgedPermissions,
    };
    const createOp = {
      clientOperationId: newId(),
      entity: 'building',
      action: 'create',
      entityId: newId(),
      baseUpdatedAt: null,
      clientUpdatedAt: new Date().toISOString(),
      values: { title: 'Bâtiment' },
    } as unknown as SyncPushOperation;
    const createdResponse = await pushProjectChanges(db, forgedContext, [createOp]);
    expect(createdResponse.results[0]?.status).toBe('rejected');
    expect(createdResponse.results[0]?.code).toBe('SYNC_UNSUPPORTED');

    const updateOp = {
      clientOperationId: newId(),
      entity: 'building',
      action: 'update',
      entityId: newId(),
      baseUpdatedAt: ANCIENT_BASE,
      clientUpdatedAt: new Date().toISOString(),
      values: { title: 'Bâtiment' },
    } as unknown as SyncPushOperation;
    const updatedResponse = await pushProjectChanges(db, forgedContext, [updateOp]);
    expect(updatedResponse.results[0]?.status).toBe('rejected');
    expect(updatedResponse.results[0]?.code).toBe('SYNC_UNSUPPORTED');
  });

  it('rejects pushes without the entity permission and deduplicates retries', async () => {
    const denied = await pushProjectChanges(
      db,
      { tenantId: tenant.id, userId: ownerId, projectId, permissions: [] },
      [operation('observation', 'create', newId(), { title: 'Refusée' })],
    );
    expect(denied.results[0]?.status).toBe('rejected');
    expect(denied.results[0]?.code).toBe('FORBIDDEN');

    const retried = operation('observation', 'create', newId(), { title: 'Retryée' });
    const first = await pushSingle(retried);
    expect(first.status).toBe('applied');
    const second = await pushSingle(retried);
    expect(second.status).toBe('duplicate');
    expect(second.entityId).toBe(retried.entityId);
  });

  it('propagates foreign-key failures when an update points at a missing parent', async () => {
    const missingBuildingId = newId();
    const cases: { entity: SyncPushOperation['entity']; values: Record<string, unknown> }[] = [
      { entity: 'observation', values: { title: 'Observation FK' } },
      { entity: 'snag', values: { title: 'Réserve FK' } },
      { entity: 'quality_check', values: { title: 'Contrôle FK' } },
    ];
    for (const { entity, values } of cases) {
      const created = await pushSingle(operation(entity, 'create', newId(), values));
      expect(created.status).toBe('applied');
      await expect(
        pushProjectChanges(db, context(), [
          operation(
            entity,
            'update',
            created.entityId,
            { buildingId: missingBuildingId },
            baseOf(created),
          ),
        ]),
      ).rejects.toThrow();
    }
  });

  it('propagates malformed entity ids instead of swallowing the database error', async () => {
    await expect(
      pushProjectChanges(db, context(), [
        operation('observation', 'create', 'pas-un-uuid', { title: 'Identifiant invalide' }),
      ]),
    ).rejects.toThrow();
  });
});
