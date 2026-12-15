import { DomainError, newId, type DailyReportStatus } from '@p01/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { users } from '../src/schema';
import { createDocument, createFileRecord, markFileScanResult } from '../src/services/documents';
import {
  assertDailyReportTransition,
  closeQualityCheck,
  createDailyReport,
  createLabTest,
  createObservation,
  createPhoto,
  createQualityCheck,
  createSiteVisit,
  createSnag,
  createSnagInTransaction,
  deleteDailyReport,
  deleteLabTest,
  getDailyReport,
  getLabTest,
  getObservation,
  getPhoto,
  getQualityCheck,
  getSiteVisit,
  getSnag,
  listDailyReports,
  listLabTests,
  listObservations,
  listPhotos,
  listQualityChecks,
  listSiteVisits,
  listSnags,
  loadObservationRow,
  transitionSnag,
  updateDailyReport,
  updateLabTest,
  updateObservation,
  updateQualityCheck,
  updateSiteVisit,
  updateSnag,
} from '../src/services/field';
import { addMember } from '../src/services/members';
import { createStakeholder } from '../src/services/parties';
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

async function createUser(label: string): Promise<{ id: string; email: string }> {
  const email = `field-branches-${label}-${runId}@p01.test`;
  const [created] = await db.auth
    .insert(users)
    .values({ name: `Field branches ${label}`, email, emailVerified: true })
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

function expectTransitionError(from: DailyReportStatus, to: DailyReportStatus): void {
  let failure: unknown;
  try {
    assertDailyReportTransition(from, to);
  } catch (error) {
    failure = error;
  }
  expect(failure).toBeInstanceOf(DomainError);
  expect((failure as DomainError).code).toBe('DAILY_REPORT_STATUS_INVALID');
  expect((failure as DomainError).statusCode).toBe(409);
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
    storageKey: `test/field-branches/${runId}/${newId()}/${originalName}`,
    originalName,
    contentType: 'image/jpeg',
    sizeBytes: 4096,
  });
  await markFileScanResult(db, tenantId, userId, projectId, file.id, {
    scanStatus: 'clean',
    checksumSha256: newId().replace(/-/g, '').padEnd(64, 'b').slice(0, 64),
    scanMessage: 'field-branches fixture',
  });
  return file.id;
}

async function createUnscannedFile(
  tenantId: string,
  userId: string,
  projectId: string,
  originalName: string,
): Promise<string> {
  const file = await createFileRecord(db, {
    tenantId,
    projectId,
    userId,
    storageKey: `test/field-branches/${runId}/${newId()}/${originalName}`,
    originalName,
    contentType: 'image/jpeg',
    sizeBytes: 4096,
  });
  return file.id;
}

let ownerId: string;
let assigneeId: string;
let ownerBId: string;
let tenant: TenantRecord;
let tenantB: TenantRecord;
let projectId: string;
let buildingId: string;
let building2Id: string;
let floorId: string;
let floor2Id: string;
let zoneId: string;
let zoneAltId: string;
let zoneOnFloor2Id: string;
let roomId: string;
let roomAltId: string;
let roomOnFloor2Id: string;
let lotId: string;
let stakeholderId: string;
let laboratoryId: string;
let documentId: string;
let fixtureVisitId: string;
let fixtureObservationId: string;
let fixtureSnagId: string;
let fixtureQualityCheckId: string;

beforeAll(async () => {
  const owner = await createUser('owner');
  ownerId = owner.id;
  const assignee = await createUser('assignee');
  assigneeId = assignee.id;
  const ownerB = await createUser('owner-b');
  ownerBId = ownerB.id;

  tenant = await createTenant(db, {
    userId: ownerId,
    name: `Field Branches ${runId}`,
    slug: `field-branches-${runId}`,
    defaultLocale: 'fr',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });
  tenantB = await createTenant(db, {
    userId: ownerBId,
    name: `Field Branches Beta ${runId}`,
    slug: `field-branches-beta-${runId}`,
    defaultLocale: 'ar',
    currency: 'EUR',
    timezone: 'Europe/Paris',
  });

  await addMember(db, tenant.id, ownerId, {
    email: assignee.email,
    roleCodes: ['site_engineer'],
    jobTitle: 'Site engineer',
  });

  const project = await createProject(db, tenant.id, ownerId, {
    code: `FB-${runId}`,
    name: 'Field branches project',
    status: 'execution',
    currency: 'MAD',
  });
  projectId = project.id;

  const building = await createBuilding(db, tenant.id, ownerId, projectId, {
    code: 'FB1',
    name: 'Bâtiment principal',
  });
  buildingId = building.id;
  const building2 = await createBuilding(db, tenant.id, ownerId, projectId, {
    code: 'FB2',
    name: 'Bâtiment secondaire',
  });
  building2Id = building2.id;

  const floor = await createFloor(db, tenant.id, ownerId, projectId, {
    buildingId,
    code: 'FF1',
    name: 'Rez-de-chaussée',
    level: 0,
  });
  floorId = floor.id;
  const floor2 = await createFloor(db, tenant.id, ownerId, projectId, {
    buildingId: building2Id,
    code: 'FF2',
    name: 'Premier étage',
    level: 1,
  });
  floor2Id = floor2.id;

  zoneId = (
    await createZone(db, tenant.id, ownerId, projectId, {
      floorId,
      code: 'FZ1',
      name: 'Zone accueil',
    })
  ).id;
  zoneAltId = (
    await createZone(db, tenant.id, ownerId, projectId, {
      floorId,
      code: 'FZ1B',
      name: 'Zone bureaux',
    })
  ).id;
  zoneOnFloor2Id = (
    await createZone(db, tenant.id, ownerId, projectId, {
      floorId: floor2Id,
      code: 'FZ2',
      name: 'Zone technique',
    })
  ).id;

  roomId = (
    await createRoom(db, tenant.id, ownerId, projectId, {
      floorId,
      zoneId,
      code: 'FR1',
      name: 'Accueil',
    })
  ).id;
  roomAltId = (
    await createRoom(db, tenant.id, ownerId, projectId, {
      floorId,
      zoneId: zoneAltId,
      code: 'FR1B',
      name: 'Bureau',
    })
  ).id;
  roomOnFloor2Id = (
    await createRoom(db, tenant.id, ownerId, projectId, {
      floorId: floor2Id,
      zoneId: zoneOnFloor2Id,
      code: 'FR2',
      name: 'Local technique',
    })
  ).id;

  lotId = (
    await createLot(db, tenant.id, ownerId, projectId, {
      code: 'FLOT1',
      name: 'Gros œuvre',
      category: 'structure',
    })
  ).id;

  stakeholderId = (
    await createStakeholder(db, tenant.id, ownerId, {
      code: `FB-SN-${runId}`,
      name: 'Entreprise façades',
      type: 'contractor',
    })
  ).id;
  laboratoryId = (
    await createStakeholder(db, tenant.id, ownerId, {
      code: `FB-LAB-${runId}`,
      name: 'Laboratoire central',
      type: 'laboratory',
    })
  ).id;

  documentId = (
    await createDocument(db, tenant.id, ownerId, projectId, {
      code: `FB-DOC-${runId}`,
      title: 'Rapport de visite fixture',
      type: 'report',
    })
  ).id;

  fixtureVisitId = (
    await createSiteVisit(db, tenant.id, ownerId, projectId, {
      reference: `FB-VIS-${runId}-FIX`,
      title: 'Visite fixture',
      visitDate: new Date(Date.UTC(2026, 8, 10, 9, 0, 0)),
      status: 'completed',
    })
  ).id;

  fixtureObservationId = (
    await createObservation(db, tenant.id, ownerId, projectId, {
      reference: `FB-OBS-${runId}-FIX`,
      title: 'Observation fixture',
      visitId: fixtureVisitId,
      buildingId,
      floorId,
      zoneId,
      roomId,
      lotId,
    })
  ).id;

  fixtureSnagId = (
    await createSnag(db, tenant.id, ownerId, projectId, {
      reference: `FB-SNG-${runId}-FIX`,
      title: 'Réserve fixture',
      stakeholderId,
    })
  ).id;

  fixtureQualityCheckId = (
    await createQualityCheck(db, tenant.id, ownerId, projectId, {
      reference: `FB-QC-${runId}-FIX`,
      title: 'Contrôle fixture',
      buildingId,
      lotId,
    })
  ).id;
});

afterAll(async () => {
  await db.close();
});

describe('assertDailyReportTransition', () => {
  it('allows same-status and valid transitions', () => {
    expect(() => assertDailyReportTransition('draft', 'draft')).not.toThrow();
    expect(() => assertDailyReportTransition('submitted', 'submitted')).not.toThrow();
    expect(() => assertDailyReportTransition('approved', 'approved')).not.toThrow();
    expect(() => assertDailyReportTransition('draft', 'submitted')).not.toThrow();
    expect(() => assertDailyReportTransition('submitted', 'draft')).not.toThrow();
    expect(() => assertDailyReportTransition('submitted', 'approved')).not.toThrow();
  });

  it('rejects every other transition with a 409 domain error', () => {
    expectTransitionError('draft', 'approved');
    expectTransitionError('approved', 'draft');
    expectTransitionError('approved', 'submitted');
  });
});

describe('site visits', () => {
  it('creates full and minimal visits with defaults, then reads them back', async () => {
    const visitDate = new Date(Date.UTC(2026, 9, 5, 8, 30, 0));
    const full = await createSiteVisit(db, tenant.id, ownerId, projectId, {
      reference: `FB-VIS-${runId}-FULL`,
      title: 'Visite gros œuvre TokVis',
      purpose: 'Contrôle hebdomadaire',
      visitDate,
      weather: 'Ensoleillé',
      attendees: [{ name: 'Chef de chantier' }, { name: 'BET' }],
      notes: 'RAS',
      status: 'completed',
    });
    expect(full.status).toBe('completed');
    expect(full.purpose).toBe('Contrôle hebdomadaire');
    expect(full.weather).toBe('Ensoleillé');
    expect(full.attendees).toHaveLength(2);
    expect(full.reportDocumentId).toBeNull();
    expect(full.visitDate).toBe(visitDate.toISOString());

    const fetched = await getSiteVisit(db, tenant.id, ownerId, projectId, full.id);
    expect(fetched.id).toBe(full.id);

    const minimal = await createSiteVisit(db, tenant.id, ownerId, projectId, {
      reference: `FB-VIS-${runId}-MIN`,
      title: 'Visite minimale',
      visitDate: new Date(Date.UTC(2026, 9, 6, 8, 0, 0)),
    });
    expect(minimal.status).toBe('planned');
    expect(minimal.attendees).toEqual([]);
    expect(minimal.purpose).toBeNull();
    expect(minimal.weather).toBeNull();
    expect(minimal.notes).toBeNull();
  });

  it('rejects duplicate references on create and update', async () => {
    await expectDomainError(
      createSiteVisit(db, tenant.id, ownerId, projectId, {
        reference: `FB-VIS-${runId}-MIN`,
        title: 'Doublon',
        visitDate: new Date(Date.UTC(2026, 9, 7)),
      }),
      'SITE_VISIT_REFERENCE_TAKEN',
      409,
    );

    const other = await createSiteVisit(db, tenant.id, ownerId, projectId, {
      reference: `FB-VIS-${runId}-OTHER`,
      title: 'Autre visite',
      visitDate: new Date(Date.UTC(2026, 9, 8)),
    });
    await expectDomainError(
      updateSiteVisit(db, tenant.id, ownerId, projectId, other.id, {
        reference: `FB-VIS-${runId}-MIN`,
      }),
      'SITE_VISIT_REFERENCE_TAKEN',
      409,
    );
  });

  it('updates every field, clears nullable fields and rejects unknown report documents', async () => {
    const visit = await createSiteVisit(db, tenant.id, ownerId, projectId, {
      reference: `FB-VIS-${runId}-UPD`,
      title: 'Visite à modifier',
      visitDate: new Date(Date.UTC(2026, 9, 9)),
    });

    const partial = await updateSiteVisit(db, tenant.id, ownerId, projectId, visit.id, {
      title: 'Visite renommée',
    });
    expect(partial.title).toBe('Visite renommée');
    expect(partial.status).toBe('planned');

    await expectDomainError(
      updateSiteVisit(db, tenant.id, ownerId, projectId, visit.id, {
        reportDocumentId: newId(),
      }),
      'DOCUMENT_NOT_FOUND',
      404,
    );

    const newDate = new Date(Date.UTC(2026, 10, 1, 10, 0, 0));
    const updated = await updateSiteVisit(db, tenant.id, ownerId, projectId, visit.id, {
      reference: `FB-VIS-${runId}-UPD2`,
      purpose: 'Audit sécurité',
      visitDate: newDate,
      weather: 'Pluie',
      attendees: [],
      notes: 'Point bloquant',
      status: 'cancelled',
      reportDocumentId: documentId,
    });
    expect(updated.reference).toBe(`FB-VIS-${runId}-UPD2`);
    expect(updated.visitDate).toBe(newDate.toISOString());
    expect(updated.attendees).toEqual([]);
    expect(updated.status).toBe('cancelled');
    expect(updated.reportDocumentId).toBe(documentId);

    const cleared = await updateSiteVisit(db, tenant.id, ownerId, projectId, visit.id, {
      purpose: null,
      weather: null,
      notes: null,
      reportDocumentId: null,
    });
    expect(cleared.purpose).toBeNull();
    expect(cleared.weather).toBeNull();
    expect(cleared.notes).toBeNull();
    expect(cleared.reportDocumentId).toBeNull();
    expect(cleared.title).toBe('Visite renommée');
  });

  it('reports unknown visits and unknown projects', async () => {
    const missingId = newId();
    await expectDomainError(
      getSiteVisit(db, tenant.id, ownerId, projectId, missingId),
      'SITE_VISIT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateSiteVisit(db, tenant.id, ownerId, projectId, missingId, { title: 'X' }),
      'SITE_VISIT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      listSiteVisits(db, tenant.id, ownerId, newId(), { page: 1, pageSize: 10 }),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      getSiteVisit(db, tenantB.id, ownerBId, projectId, fixtureVisitId),
      'SITE_VISIT_NOT_FOUND',
      404,
    );
  });

  it('filters by status, date range, search and paginates', async () => {
    const planned = await createSiteVisit(db, tenant.id, ownerId, projectId, {
      reference: `FB-VIS-${runId}-FILT1`,
      title: 'Filtrage alpha TokVisFilt',
      visitDate: new Date(Date.UTC(2026, 11, 1, 9, 0, 0)),
      status: 'planned',
    });
    await createSiteVisit(db, tenant.id, ownerId, projectId, {
      reference: `FB-VIS-${runId}-FILT2`,
      title: 'Filtrage beta',
      visitDate: new Date(Date.UTC(2026, 11, 20, 9, 0, 0)),
      status: 'completed',
    });

    const byStatus = await listSiteVisits(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      status: 'planned',
      search: `${runId}-FILT1`,
    });
    expect(byStatus.total).toBe(1);
    expect(byStatus.items[0]?.id).toBe(planned.id);

    const inRange = await listSiteVisits(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      from: new Date(Date.UTC(2026, 10, 30)),
      to: new Date(Date.UTC(2026, 11, 5, 23, 59, 59)),
      search: 'TokVisFilt',
    });
    expect(inRange.total).toBe(1);

    const outOfRange = await listSiteVisits(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      from: new Date(Date.UTC(2026, 11, 2)),
      to: new Date(Date.UTC(2026, 11, 3)),
      search: 'TokVisFilt',
    });
    expect(outOfRange.total).toBe(0);

    const byReference = await listSiteVisits(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      search: `FB-VIS-${runId}-FILT2`,
    });
    expect(byReference.total).toBe(1);
    expect(byReference.items[0]?.status).toBe('completed');

    const pageTwo = await listSiteVisits(db, tenant.id, ownerId, projectId, {
      page: 2,
      pageSize: 1,
      search: 'TokVisFilt',
    });
    expect(pageTwo.page).toBe(2);
    expect(pageTwo.total).toBe(1);
    expect(pageTwo.items).toHaveLength(0);
  });
});

describe('daily reports', () => {
  it('creates full and minimal reports with defaults and duplicate-date guard', async () => {
    const full = await createDailyReport(db, tenant.id, ownerId, projectId, {
      reportDate: '2026-10-10',
      weather: 'Pluie fine rapportFB',
      temperatureCelsius: 21.456,
      workforceCount: 42,
      equipmentCount: 7,
      worksExecuted: 'Bétonnage dalle rapportFB',
      incidents: 'Aucun incident rapportFB',
      deliveries: 'Livraison ciment rapportFB',
      notes: 'Note de journée rapportFB',
    });
    expect(full.status).toBe('draft');
    expect(full.temperatureCelsius).toBe('21.46');
    expect(full.workforceCount).toBe(42);
    expect(full.equipmentCount).toBe(7);
    expect(full.preparedBy).toBe(ownerId);

    const minimal = await createDailyReport(db, tenant.id, ownerId, projectId, {
      reportDate: '2026-10-11',
    });
    expect(minimal.workforceCount).toBe(0);
    expect(minimal.equipmentCount).toBe(0);
    expect(minimal.temperatureCelsius).toBeNull();
    expect(minimal.weather).toBeNull();

    await expectDomainError(
      createDailyReport(db, tenant.id, ownerId, projectId, { reportDate: '2026-10-11' }),
      'DAILY_REPORT_DATE_TAKEN',
      409,
    );

    const fetched = await getDailyReport(db, tenant.id, ownerId, projectId, full.id);
    expect(fetched.id).toBe(full.id);
  });

  it('updates content fields, clears temperature and guards duplicate dates', async () => {
    const first = await createDailyReport(db, tenant.id, ownerId, projectId, {
      reportDate: '2026-10-12',
      weather: 'Sec',
      temperatureCelsius: 30,
    });
    const second = await createDailyReport(db, tenant.id, ownerId, projectId, {
      reportDate: '2026-10-13',
    });

    const partial = await updateDailyReport(db, tenant.id, ownerId, projectId, first.id, {
      notes: 'Mise à jour partielle',
    });
    expect(partial.notes).toBe('Mise à jour partielle');
    expect(partial.weather).toBe('Sec');

    const updated = await updateDailyReport(db, tenant.id, ownerId, projectId, first.id, {
      reportDate: '2026-10-14',
      weather: null,
      temperatureCelsius: null,
      workforceCount: 10,
      equipmentCount: 2,
      worksExecuted: 'Terrassements',
      incidents: null,
      deliveries: 'Sable livré',
      notes: null,
    });
    expect(updated.reportDate).toBe('2026-10-14');
    expect(updated.weather).toBeNull();
    expect(updated.temperatureCelsius).toBeNull();
    expect(updated.workforceCount).toBe(10);
    expect(updated.worksExecuted).toBe('Terrassements');
    expect(updated.deliveries).toBe('Sable livré');

    const warmed = await updateDailyReport(db, tenant.id, ownerId, projectId, first.id, {
      temperatureCelsius: 18.5,
    });
    expect(warmed.temperatureCelsius).toBe('18.50');

    await expectDomainError(
      updateDailyReport(db, tenant.id, ownerId, projectId, second.id, {
        reportDate: '2026-10-14',
      }),
      'DAILY_REPORT_DATE_TAKEN',
      409,
    );

    await expectDomainError(
      getDailyReport(db, tenant.id, ownerId, projectId, newId()),
      'DAILY_REPORT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateDailyReport(db, tenant.id, ownerId, projectId, newId(), { notes: 'X' }),
      'DAILY_REPORT_NOT_FOUND',
      404,
    );
  });

  it('enforces workflow transitions and locks approved reports', async () => {
    const report = await createDailyReport(db, tenant.id, ownerId, projectId, {
      reportDate: '2026-10-15',
    });

    await expectDomainError(
      updateDailyReport(db, tenant.id, ownerId, projectId, report.id, { status: 'approved' }),
      'DAILY_REPORT_STATUS_INVALID',
      409,
    );

    const submitted = await updateDailyReport(db, tenant.id, ownerId, projectId, report.id, {
      status: 'submitted',
    });
    expect(submitted.status).toBe('submitted');

    await expectDomainError(
      deleteDailyReport(db, tenant.id, ownerId, projectId, report.id),
      'DAILY_REPORT_LOCKED',
      409,
    );

    const backToDraft = await updateDailyReport(db, tenant.id, ownerId, projectId, report.id, {
      status: 'draft',
      notes: 'Retour au brouillon',
    });
    expect(backToDraft.status).toBe('draft');

    const resubmitted = await updateDailyReport(db, tenant.id, ownerId, projectId, report.id, {
      status: 'submitted',
    });
    expect(resubmitted.status).toBe('submitted');

    const approved = await updateDailyReport(db, tenant.id, ownerId, projectId, report.id, {
      status: 'approved',
    });
    expect(approved.status).toBe('approved');

    await expectDomainError(
      updateDailyReport(db, tenant.id, ownerId, projectId, report.id, { status: 'draft' }),
      'DAILY_REPORT_STATUS_INVALID',
      409,
    );
    await expectDomainError(
      updateDailyReport(db, tenant.id, ownerId, projectId, report.id, {
        notes: 'Tentative de modification',
      }),
      'DAILY_REPORT_LOCKED',
      409,
    );
    await expectDomainError(
      deleteDailyReport(db, tenant.id, ownerId, projectId, report.id),
      'DAILY_REPORT_LOCKED',
      409,
    );

    const sameStatus = await updateDailyReport(db, tenant.id, ownerId, projectId, report.id, {
      status: 'approved',
    });
    expect(sameStatus.status).toBe('approved');
  });

  it('deletes only draft reports and filters lists', async () => {
    const deletable = await createDailyReport(db, tenant.id, ownerId, projectId, {
      reportDate: '2026-10-16',
      weather: 'Vent rapportFB',
    });
    await deleteDailyReport(db, tenant.id, ownerId, projectId, deletable.id);
    await expectDomainError(
      getDailyReport(db, tenant.id, ownerId, projectId, deletable.id),
      'DAILY_REPORT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      deleteDailyReport(db, tenant.id, ownerId, projectId, newId()),
      'DAILY_REPORT_NOT_FOUND',
      404,
    );

    const byStatus = await listDailyReports(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      status: 'approved',
      search: 'rapportFB',
    });
    // The 2026-10-10 report only matches via weather and is still draft.
    expect(byStatus.total).toBe(0);

    const inRange = await listDailyReports(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      from: '2026-10-09',
      to: '2026-10-11',
    });
    expect(inRange.items.map((item) => item.reportDate)).toEqual(
      expect.arrayContaining(['2026-10-10', '2026-10-11']),
    );

    const fromOnly = await listDailyReports(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      from: '2026-10-15',
      to: '2026-10-15',
    });
    expect(fromOnly.total).toBe(1);

    for (const term of [
      'Pluie fine rapportFB',
      'Bétonnage dalle rapportFB',
      'Aucun incident rapportFB',
      'Livraison ciment rapportFB',
      'Note de journée rapportFB',
    ]) {
      const found = await listDailyReports(db, tenant.id, ownerId, projectId, {
        page: 1,
        pageSize: 50,
        search: term,
      });
      expect(found.total).toBe(1);
      expect(found.items[0]?.reportDate).toBe('2026-10-10');
    }

    const paged = await listDailyReports(db, tenant.id, ownerId, projectId, {
      page: 2,
      pageSize: 2,
      from: '2026-10-09',
      to: '2026-10-16',
    });
    expect(paged.page).toBe(2);
    expect(paged.total).toBeGreaterThanOrEqual(3);
  });
});

describe('observations', () => {
  it('creates full, self-assigned and minimal observations', async () => {
    const dueDate = new Date(Date.UTC(2026, 11, 31));
    const full = await createObservation(db, tenant.id, ownerId, projectId, {
      reference: `FB-OBS-${runId}-FULL`,
      title: 'Fissure façade TokObs',
      description: 'Fissure verticale',
      severity: 'high',
      visitId: fixtureVisitId,
      assignedTo: assigneeId,
      dueDate,
      buildingId,
      floorId,
      zoneId,
      roomId,
      lotId,
    });
    expect(full.status).toBe('open');
    expect(full.severity).toBe('high');
    expect(full.visitId).toBe(fixtureVisitId);
    expect(full.assignedTo).toBe(assigneeId);
    expect(full.dueDate).toBe(dueDate.toISOString());
    expect(full.resolvedAt).toBeNull();

    const selfAssigned = await createObservation(db, tenant.id, ownerId, projectId, {
      reference: `FB-OBS-${runId}-SELF`,
      title: 'Observation auto-assignée',
      assignedTo: ownerId,
    });
    expect(selfAssigned.assignedTo).toBe(ownerId);
    expect(selfAssigned.severity).toBe('medium');

    const minimal = await createObservation(db, tenant.id, ownerId, projectId, {
      reference: `FB-OBS-${runId}-MIN`,
      title: 'Observation minimale',
    });
    expect(minimal.visitId).toBeNull();
    expect(minimal.buildingId).toBeNull();
    expect(minimal.assignedTo).toBeNull();
    expect(minimal.dueDate).toBeNull();
    expect(minimal.description).toBeNull();

    const fetched = await getObservation(db, tenant.id, ownerId, projectId, full.id);
    expect(fetched.id).toBe(full.id);
  });

  it('rejects duplicate references and unknown visits', async () => {
    await expectDomainError(
      createObservation(db, tenant.id, ownerId, projectId, {
        reference: `FB-OBS-${runId}-MIN`,
        title: 'Doublon',
      }),
      'OBSERVATION_REFERENCE_TAKEN',
      409,
    );
    await expectDomainError(
      createObservation(db, tenant.id, ownerId, projectId, {
        reference: `FB-OBS-${runId}-BADVISIT`,
        title: 'Visite inconnue',
        visitId: newId(),
      }),
      'SITE_VISIT_NOT_FOUND',
      404,
    );
  });

  it('validates every hierarchy level and every mismatch branch', async () => {
    const base = { reference: `FB-OBS-${runId}-H`, title: 'Hiérarchie' };
    await expectDomainError(
      createObservation(db, tenant.id, ownerId, projectId, { ...base, buildingId: newId() }),
      'BUILDING_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createObservation(db, tenant.id, ownerId, projectId, { ...base, floorId: newId() }),
      'FLOOR_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createObservation(db, tenant.id, ownerId, projectId, { ...base, zoneId: newId() }),
      'ZONE_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createObservation(db, tenant.id, ownerId, projectId, { ...base, roomId: newId() }),
      'ROOM_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createObservation(db, tenant.id, ownerId, projectId, { ...base, lotId: newId() }),
      'LOT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createObservation(db, tenant.id, ownerId, projectId, {
        ...base,
        buildingId,
        floorId: floor2Id,
      }),
      'HIERARCHY_MISMATCH',
      400,
    );
    await expectDomainError(
      createObservation(db, tenant.id, ownerId, projectId, {
        ...base,
        floorId,
        zoneId: zoneOnFloor2Id,
      }),
      'HIERARCHY_MISMATCH',
      400,
    );
    await expectDomainError(
      createObservation(db, tenant.id, ownerId, projectId, {
        ...base,
        floorId,
        roomId: roomOnFloor2Id,
      }),
      'HIERARCHY_MISMATCH',
      400,
    );
    await expectDomainError(
      createObservation(db, tenant.id, ownerId, projectId, {
        ...base,
        floorId,
        zoneId,
        roomId: roomAltId,
      }),
      'HIERARCHY_MISMATCH',
      400,
    );
  });

  it('updates status timestamps, assignment notifications and clears fields', async () => {
    const observation = await createObservation(db, tenant.id, ownerId, projectId, {
      reference: `FB-OBS-${runId}-UPD`,
      title: 'Observation à modifier TokObsUpd',
      description: 'Avant',
      severity: 'low',
    });

    const partial = await updateObservation(db, tenant.id, ownerId, projectId, observation.id, {
      title: 'Observation renommée TokObsUpd',
    });
    expect(partial.title).toBe('Observation renommée TokObsUpd');
    expect(partial.description).toBe('Avant');

    const resolved = await updateObservation(db, tenant.id, ownerId, projectId, observation.id, {
      status: 'resolved',
    });
    expect(resolved.status).toBe('resolved');
    expect(resolved.resolvedAt).not.toBeNull();
    const resolvedAt = resolved.resolvedAt;

    const closed = await updateObservation(db, tenant.id, ownerId, projectId, observation.id, {
      status: 'closed',
    });
    expect(closed.resolvedAt).toBe(resolvedAt);

    const reopened = await updateObservation(db, tenant.id, ownerId, projectId, observation.id, {
      status: 'in_progress',
    });
    expect(reopened.resolvedAt).toBeNull();

    const dueDate = new Date(Date.UTC(2027, 0, 15));
    const full = await updateObservation(db, tenant.id, ownerId, projectId, observation.id, {
      reference: `FB-OBS-${runId}-UPD2`,
      description: 'Après',
      severity: 'critical',
      status: 'open',
      visitId: fixtureVisitId,
      assignedTo: assigneeId,
      dueDate,
      buildingId,
      floorId,
      zoneId,
      roomId,
      lotId,
    });
    expect(full.reference).toBe(`FB-OBS-${runId}-UPD2`);
    expect(full.severity).toBe('critical');
    expect(full.assignedTo).toBe(assigneeId);
    expect(full.dueDate).toBe(dueDate.toISOString());

    const sameAssignee = await updateObservation(
      db,
      tenant.id,
      ownerId,
      projectId,
      observation.id,
      {
        assignedTo: assigneeId,
        title: 'Toujours assignée au même TokObsUpd',
      },
    );
    expect(sameAssignee.assignedTo).toBe(assigneeId);

    const selfAssigned = await updateObservation(
      db,
      tenant.id,
      ownerId,
      projectId,
      observation.id,
      {
        assignedTo: ownerId,
      },
    );
    expect(selfAssigned.assignedTo).toBe(ownerId);

    const cleared = await updateObservation(db, tenant.id, ownerId, projectId, observation.id, {
      description: null,
      visitId: null,
      assignedTo: null,
      dueDate: null,
      buildingId: null,
      floorId: null,
      zoneId: null,
      roomId: null,
      lotId: null,
    });
    expect(cleared.description).toBeNull();
    expect(cleared.visitId).toBeNull();
    expect(cleared.buildingId).toBeNull();
    expect(cleared.lotId).toBeNull();
  });

  it('rejects unknown updates, duplicate references and mismatched hierarchy on update', async () => {
    await expectDomainError(
      getObservation(db, tenant.id, ownerId, projectId, newId()),
      'OBSERVATION_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateObservation(db, tenant.id, ownerId, projectId, newId(), { title: 'X' }),
      'OBSERVATION_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateObservation(db, tenant.id, ownerId, projectId, fixtureObservationId, {
        visitId: newId(),
      }),
      'SITE_VISIT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateObservation(db, tenant.id, ownerId, projectId, fixtureObservationId, {
        buildingId,
        floorId: floor2Id,
      }),
      'HIERARCHY_MISMATCH',
      400,
    );
    await expectDomainError(
      updateObservation(db, tenant.id, ownerId, projectId, fixtureObservationId, {
        reference: `FB-OBS-${runId}-MIN`,
      }),
      'OBSERVATION_REFERENCE_TAKEN',
      409,
    );
    await expectDomainError(
      getObservation(db, tenantB.id, ownerBId, projectId, fixtureObservationId),
      'OBSERVATION_NOT_FOUND',
      404,
    );
  });

  it('loads rows directly through loadObservationRow', async () => {
    const row = await db.withTenant(tenant.id, ownerId, (tx) =>
      loadObservationRow(tx, tenant.id, projectId, fixtureObservationId),
    );
    expect(row.id).toBe(fixtureObservationId);
    await expectDomainError(
      db.withTenant(tenant.id, ownerId, (tx) =>
        loadObservationRow(tx, tenant.id, projectId, newId()),
      ),
      'OBSERVATION_NOT_FOUND',
      404,
    );
  });

  it('filters by every list option', async () => {
    const bySeverity = await listObservations(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      severity: 'critical',
      search: 'TokObsUpd',
    });
    expect(bySeverity.total).toBe(1);

    const byStatus = await listObservations(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      status: 'open',
      search: 'TokObsUpd',
    });
    expect(byStatus.total).toBe(1);

    const byVisit = await listObservations(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      visitId: fixtureVisitId,
      search: 'TokObs',
    });
    expect(byVisit.total).toBe(1);
    expect(byVisit.items.every((item) => item.visitId === fixtureVisitId)).toBe(true);

    const byAssignee = await listObservations(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      assignedTo: assigneeId,
      search: 'TokObs',
    });
    expect(byAssignee.total).toBeGreaterThanOrEqual(1);

    for (const options of [
      { buildingId },
      { floorId },
      { zoneId },
      { roomId },
      { lotId },
    ] as const) {
      const filtered = await listObservations(db, tenant.id, ownerId, projectId, {
        page: 1,
        pageSize: 50,
        search: 'Fissure façade TokObs',
        ...options,
      });
      expect(filtered.total).toBe(1);
    }

    const byReference = await listObservations(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      search: `FB-OBS-${runId}-FULL`,
    });
    expect(byReference.total).toBe(1);

    const noMatch = await listObservations(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      search: 'TokObs',
      buildingId: building2Id,
    });
    expect(noMatch.total).toBe(0);

    const paged = await listObservations(db, tenant.id, ownerId, projectId, {
      page: 2,
      pageSize: 2,
      search: 'TokObs',
    });
    expect(paged.page).toBe(2);
    expect(paged.total).toBe(2);
    await expectDomainError(
      listObservations(db, tenantB.id, ownerBId, projectId, { page: 1, pageSize: 10 }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });
});

describe('snags', () => {
  it('creates minimal, full and observation-inherited snags', async () => {
    const minimal = await createSnag(db, tenant.id, ownerId, projectId, {
      reference: `FB-SNG-${runId}-MIN`,
      title: 'Réserve minimale TokSnag',
    });
    expect(minimal.status).toBe('open');
    expect(minimal.priority).toBe('medium');
    expect(minimal.observationId).toBeNull();
    expect(minimal.raisedAt).toBeNull();
    expect(minimal.verifiedAt).toBeNull();
    expect(minimal.closedAt).toBeNull();

    const dueDate = new Date(Date.UTC(2026, 0, 1));
    const full = await createSnag(db, tenant.id, ownerId, projectId, {
      reference: `FB-SNG-${runId}-FULL`,
      title: 'Réserve complète TokSnagFull',
      description: 'Peinture à refaire',
      priority: 'critical',
      assignedTo: assigneeId,
      stakeholderId,
      dueDate,
      buildingId,
      floorId,
      zoneId,
      roomId,
      lotId,
    });
    expect(full.priority).toBe('critical');
    expect(full.stakeholderId).toBe(stakeholderId);
    expect(full.assignedTo).toBe(assigneeId);
    expect(full.dueDate).toBe(dueDate.toISOString());

    const inherited = await createSnag(db, tenant.id, ownerId, projectId, {
      reference: `FB-SNG-${runId}-INH`,
      title: 'Réserve héritée',
      observationId: fixtureObservationId,
    });
    expect(inherited.buildingId).toBe(buildingId);
    expect(inherited.floorId).toBe(floorId);
    expect(inherited.zoneId).toBe(zoneId);
    expect(inherited.roomId).toBe(roomId);
    expect(inherited.lotId).toBe(lotId);

    const overridden = await createSnag(db, tenant.id, ownerId, projectId, {
      reference: `FB-SNG-${runId}-OVR`,
      title: 'Réserve avec lot explicite',
      observationId: fixtureObservationId,
      lotId,
      buildingId,
    });
    expect(overridden.lotId).toBe(lotId);

    const selfAssigned = await createSnag(db, tenant.id, ownerId, projectId, {
      reference: `FB-SNG-${runId}-SELF`,
      title: 'Réserve auto-assignée',
      assignedTo: ownerId,
    });
    expect(selfAssigned.assignedTo).toBe(ownerId);
  });

  it('creates snags directly in a transaction with explicit and generated ids', async () => {
    const explicitId = newId();
    const returned = await db.withTenant(tenant.id, ownerId, (tx) =>
      createSnagInTransaction(
        tx,
        tenant.id,
        ownerId,
        projectId,
        {
          reference: `FB-SNG-${runId}-TXID`,
          title: 'Réserve transactionnelle explicite',
          priority: 'low',
        },
        explicitId,
      ),
    );
    expect(returned).toBe(explicitId);
    const fetched = await getSnag(db, tenant.id, ownerId, projectId, explicitId);
    expect(fetched.reference).toBe(`FB-SNG-${runId}-TXID`);

    const generatedId = await db.withTenant(tenant.id, ownerId, (tx) =>
      createSnagInTransaction(tx, tenant.id, ownerId, projectId, {
        reference: `FB-SNG-${runId}-TXGEN`,
        title: 'Réserve transactionnelle générée',
        assignedTo: assigneeId,
      }),
    );
    expect(generatedId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('rejects duplicate references, unknown observations and bad hierarchy', async () => {
    await expectDomainError(
      createSnag(db, tenant.id, ownerId, projectId, {
        reference: `FB-SNG-${runId}-MIN`,
        title: 'Doublon',
      }),
      'SNAG_REFERENCE_TAKEN',
      409,
    );
    await expectDomainError(
      createSnag(db, tenant.id, ownerId, projectId, {
        reference: `FB-SNG-${runId}-BADOBS`,
        title: 'Observation inconnue',
        observationId: newId(),
      }),
      'OBSERVATION_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createSnag(db, tenant.id, ownerId, projectId, {
        reference: `FB-SNG-${runId}-BADLOT`,
        title: 'Lot inconnu',
        lotId: newId(),
      }),
      'LOT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createSnag(db, tenant.id, ownerId, projectId, {
        reference: `FB-SNG-${runId}-MISMATCH`,
        title: 'Hiérarchie incohérente',
        buildingId,
        floorId: floor2Id,
      }),
      'HIERARCHY_MISMATCH',
      400,
    );
    await expectDomainError(
      getSnag(db, tenant.id, ownerId, projectId, newId()),
      'SNAG_NOT_FOUND',
      404,
    );
    await expectDomainError(
      getSnag(db, tenantB.id, ownerBId, projectId, fixtureSnagId),
      'SNAG_NOT_FOUND',
      404,
    );
  });

  it('updates every field, assignment changes and clears nullable fields', async () => {
    const snag = await createSnag(db, tenant.id, ownerId, projectId, {
      reference: `FB-SNG-${runId}-UPD`,
      title: 'Réserve à modifier TokSnagUpd',
      description: 'Avant',
      priority: 'low',
    });

    const partial = await updateSnag(db, tenant.id, ownerId, projectId, snag.id, {
      title: 'Réserve renommée TokSnagUpd',
    });
    expect(partial.title).toBe('Réserve renommée TokSnagUpd');
    expect(partial.description).toBe('Avant');

    const dueDate = new Date(Date.UTC(2027, 5, 1));
    const full = await updateSnag(db, tenant.id, ownerId, projectId, snag.id, {
      reference: `FB-SNG-${runId}-UPD2`,
      description: 'Après',
      priority: 'high',
      observationId: fixtureObservationId,
      assignedTo: assigneeId,
      stakeholderId,
      dueDate,
      buildingId,
      floorId,
      zoneId,
      roomId,
      lotId,
    });
    expect(full.reference).toBe(`FB-SNG-${runId}-UPD2`);
    expect(full.priority).toBe('high');
    expect(full.observationId).toBe(fixtureObservationId);
    expect(full.stakeholderId).toBe(stakeholderId);

    const sameAssignee = await updateSnag(db, tenant.id, ownerId, projectId, snag.id, {
      assignedTo: assigneeId,
    });
    expect(sameAssignee.assignedTo).toBe(assigneeId);

    const selfAssigned = await updateSnag(db, tenant.id, ownerId, projectId, snag.id, {
      assignedTo: ownerId,
    });
    expect(selfAssigned.assignedTo).toBe(ownerId);

    const cleared = await updateSnag(db, tenant.id, ownerId, projectId, snag.id, {
      description: null,
      observationId: null,
      assignedTo: null,
      stakeholderId: null,
      dueDate: null,
      buildingId: null,
      floorId: null,
      zoneId: null,
      roomId: null,
      lotId: null,
    });
    expect(cleared.description).toBeNull();
    expect(cleared.observationId).toBeNull();
    expect(cleared.stakeholderId).toBeNull();
    expect(cleared.lotId).toBeNull();
    expect(cleared.status).toBe('open');
  });

  it('rejects unknown observations, duplicates and hierarchy mismatch on update', async () => {
    await expectDomainError(
      updateSnag(db, tenant.id, ownerId, projectId, newId(), { title: 'X' }),
      'SNAG_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateSnag(db, tenant.id, ownerId, projectId, fixtureSnagId, {
        observationId: newId(),
      }),
      'OBSERVATION_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateSnag(db, tenant.id, ownerId, projectId, fixtureSnagId, {
        reference: `FB-SNG-${runId}-MIN`,
      }),
      'SNAG_REFERENCE_TAKEN',
      409,
    );
    await expectDomainError(
      updateSnag(db, tenant.id, ownerId, projectId, fixtureSnagId, {
        floorId,
        zoneId: zoneOnFloor2Id,
      }),
      'HIERARCHY_MISMATCH',
      400,
    );
  });

  it('walks the full lifecycle, requiring proof before closing and reopening cleanly', async () => {
    const snag = await createSnag(db, tenant.id, ownerId, projectId, {
      reference: `FB-SNG-${runId}-LIFE`,
      title: 'Réserve cycle de vie',
      assignedTo: assigneeId,
    });

    const sameStatus = await transitionSnag(db, tenant.id, ownerId, projectId, snag.id, 'open');
    expect(sameStatus.status).toBe('open');
    expect(sameStatus.raisedAt).toBeNull();

    await expectDomainError(
      transitionSnag(db, tenant.id, ownerId, projectId, snag.id, 'verified'),
      'INVALID_SNAG_TRANSITION',
      409,
    );

    const raised = await transitionSnag(
      db,
      tenant.id,
      ownerId,
      projectId,
      snag.id,
      'raised',
      'Travaux terminés',
    );
    expect(raised.status).toBe('raised');
    expect(raised.raisedAt).not.toBeNull();
    expect(raised.raisedBy).toBe(ownerId);

    await expectDomainError(
      transitionSnag(db, tenant.id, ownerId, projectId, snag.id, 'open'),
      'INVALID_SNAG_TRANSITION',
      409,
    );
    await expectDomainError(
      transitionSnag(db, tenant.id, ownerId, projectId, snag.id, 'closed'),
      'SNAG_PROOF_REQUIRED',
      409,
    );

    const verified = await transitionSnag(db, tenant.id, ownerId, projectId, snag.id, 'verified');
    expect(verified.status).toBe('verified');
    expect(verified.verifiedAt).not.toBeNull();
    expect(verified.verifiedBy).toBe(ownerId);

    await expectDomainError(
      transitionSnag(db, tenant.id, ownerId, projectId, snag.id, 'raised'),
      'INVALID_SNAG_TRANSITION',
      409,
    );
    await expectDomainError(
      transitionSnag(db, tenant.id, ownerId, projectId, snag.id, 'closed'),
      'SNAG_PROOF_REQUIRED',
      409,
    );

    const proofFile = await createCleanFile(tenant.id, ownerId, projectId, 'preuve-fermeture.jpg');
    await createPhoto(db, tenant.id, ownerId, projectId, {
      fileId: proofFile,
      snagId: snag.id,
      role: 'proof',
      caption: 'Après travaux',
    });

    const closed = await transitionSnag(db, tenant.id, ownerId, projectId, snag.id, 'closed');
    expect(closed.status).toBe('closed');
    expect(closed.closedAt).not.toBeNull();
    expect(closed.closedBy).toBe(ownerId);

    await expectDomainError(
      transitionSnag(db, tenant.id, ownerId, projectId, snag.id, 'verified'),
      'INVALID_SNAG_TRANSITION',
      409,
    );

    const reopened = await transitionSnag(db, tenant.id, ownerId, projectId, snag.id, 'open');
    expect(reopened.status).toBe('open');
    expect(reopened.raisedAt).toBeNull();
    expect(reopened.raisedBy).toBeNull();
    expect(reopened.verifiedAt).toBeNull();
    expect(reopened.verifiedBy).toBeNull();
    expect(reopened.closedAt).toBeNull();
    expect(reopened.closedBy).toBeNull();

    const closedAgain = await transitionSnag(db, tenant.id, ownerId, projectId, snag.id, 'closed');
    expect(closedAgain.status).toBe('closed');

    await expectDomainError(
      transitionSnag(db, tenant.id, ownerId, projectId, newId(), 'raised'),
      'SNAG_NOT_FOUND',
      404,
    );
  });

  it('closes directly from open with proof when assigned to the actor', async () => {
    const snag = await createSnag(db, tenant.id, ownerId, projectId, {
      reference: `FB-SNG-${runId}-DIRECT`,
      title: 'Réserve fermeture directe',
      assignedTo: ownerId,
    });
    const proofFile = await createCleanFile(tenant.id, ownerId, projectId, 'preuve-directe.jpg');
    await createPhoto(db, tenant.id, ownerId, projectId, {
      fileId: proofFile,
      snagId: snag.id,
      role: 'proof',
    });
    const closed = await transitionSnag(db, tenant.id, ownerId, projectId, snag.id, 'closed', null);
    expect(closed.status).toBe('closed');
  });

  it('filters by status, priority, assignee, stakeholder, building, lot, overdue and search', async () => {
    const overdueOpen = await createSnag(db, tenant.id, ownerId, projectId, {
      reference: `FB-SNG-${runId}-OVER`,
      title: 'Réserve en retard TokSnagOver',
      priority: 'high',
      assignedTo: assigneeId,
      stakeholderId,
      dueDate: new Date(Date.UTC(2026, 0, 2)),
      buildingId,
      lotId,
    });
    expect(overdueOpen.status).toBe('open');

    const overdueClosed = await createSnag(db, tenant.id, ownerId, projectId, {
      reference: `FB-SNG-${runId}-OVERC`,
      title: 'Réserve retardée fermée',
      dueDate: new Date(Date.UTC(2026, 0, 3)),
    });
    const proofFile = await createCleanFile(tenant.id, ownerId, projectId, 'preuve-retard.jpg');
    await createPhoto(db, tenant.id, ownerId, projectId, {
      fileId: proofFile,
      snagId: overdueClosed.id,
      role: 'proof',
    });
    await transitionSnag(db, tenant.id, ownerId, projectId, overdueClosed.id, 'closed');

    await createSnag(db, tenant.id, ownerId, projectId, {
      reference: `FB-SNG-${runId}-FUTURE`,
      title: 'Réserve à échéance future',
      dueDate: new Date(Date.UTC(2099, 0, 1)),
    });

    const overdue = await listSnags(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      overdue: true,
      search: 'TokSnag',
    });
    expect(overdue.items.map((item) => item.id)).toContain(overdueOpen.id);
    expect(overdue.items.map((item) => item.id)).not.toContain(overdueClosed.id);
    expect(overdue.items.every((item) => item.dueDate !== null)).toBe(true);

    const notOverdueFilter = await listSnags(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      overdue: false,
      search: 'TokSnagOver',
    });
    expect(notOverdueFilter.total).toBe(1);

    const byStatusPriority = await listSnags(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      status: 'open',
      priority: 'high',
      search: 'TokSnagOver',
    });
    expect(byStatusPriority.total).toBe(1);

    const byAssignee = await listSnags(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      assignedTo: assigneeId,
      search: 'TokSnagFull',
    });
    expect(byAssignee.total).toBe(1);

    const byStakeholder = await listSnags(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      stakeholderId,
      search: 'TokSnagFull',
    });
    expect(byStakeholder.total).toBe(1);

    const byBuilding = await listSnags(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      buildingId,
      search: 'TokSnagOver',
    });
    expect(byBuilding.total).toBe(1);

    const byLot = await listSnags(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      lotId,
      search: 'TokSnagFull',
    });
    expect(byLot.total).toBe(1);

    const byReference = await listSnags(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      search: `FB-SNG-${runId}-OVER`,
    });
    expect(byReference.total).toBeGreaterThanOrEqual(1);

    const paged = await listSnags(db, tenant.id, ownerId, projectId, {
      page: 2,
      pageSize: 2,
      search: 'TokSnag',
    });
    expect(paged.page).toBe(2);
    expect(paged.total).toBeGreaterThanOrEqual(4);

    await expectDomainError(
      listSnags(db, tenantB.id, ownerBId, projectId, { page: 1, pageSize: 10 }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });
});

describe('quality checks', () => {
  it('creates minimal, completed-auto-dated, explicitly dated and full checks', async () => {
    const minimal = await createQualityCheck(db, tenant.id, ownerId, projectId, {
      reference: `FB-QC-${runId}-MIN`,
      title: 'Contrôle minimal TokQc',
    });
    expect(minimal.status).toBe('planned');
    expect(minimal.result).toBe('pending');
    expect(minimal.checklist).toEqual([]);
    expect(minimal.checkedAt).toBeNull();
    expect(minimal.inspectorId).toBeNull();

    const autoDated = await createQualityCheck(db, tenant.id, ownerId, projectId, {
      reference: `FB-QC-${runId}-AUTO`,
      title: 'Contrôle terminé',
      status: 'completed',
      result: 'pass',
    });
    expect(autoDated.checkedAt).not.toBeNull();

    const explicitDate = new Date(Date.UTC(2026, 9, 20, 11, 0, 0));
    const explicit = await createQualityCheck(db, tenant.id, ownerId, projectId, {
      reference: `FB-QC-${runId}-EXPL`,
      title: 'Contrôle daté',
      checkedAt: explicitDate,
    });
    expect(explicit.status).toBe('planned');
    expect(explicit.checkedAt).toBe(explicitDate.toISOString());

    const full = await createQualityCheck(db, tenant.id, ownerId, projectId, {
      reference: `FB-QC-${runId}-FULL`,
      title: 'Contrôle complet TokQcFull',
      checklist: [{ label: 'Ferraillage', ok: true }],
      result: 'partial',
      status: 'completed',
      checkedAt: explicitDate,
      inspectorId: assigneeId,
      notes: 'Deux points à revoir',
      buildingId,
      floorId,
      zoneId,
      roomId,
      lotId,
    });
    expect(full.result).toBe('partial');
    expect(full.checklist).toHaveLength(1);
    expect(full.inspectorId).toBe(assigneeId);
    expect(full.notes).toBe('Deux points à revoir');

    const fetched = await getQualityCheck(db, tenant.id, ownerId, projectId, full.id);
    expect(fetched.id).toBe(full.id);
  });

  it('rejects duplicates and bad hierarchy on create', async () => {
    await expectDomainError(
      createQualityCheck(db, tenant.id, ownerId, projectId, {
        reference: `FB-QC-${runId}-MIN`,
        title: 'Doublon',
      }),
      'QUALITY_CHECK_REFERENCE_TAKEN',
      409,
    );
    await expectDomainError(
      createQualityCheck(db, tenant.id, ownerId, projectId, {
        reference: `FB-QC-${runId}-BADROOM`,
        title: 'Local inconnu',
        roomId: newId(),
      }),
      'ROOM_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createQualityCheck(db, tenant.id, ownerId, projectId, {
        reference: `FB-QC-${runId}-MISMATCH`,
        title: 'Zone incohérente',
        floorId,
        zoneId,
        roomId: roomAltId,
      }),
      'HIERARCHY_MISMATCH',
      400,
    );
  });

  it('updates every field including checkedAt interactions and clears fields', async () => {
    const check = await createQualityCheck(db, tenant.id, ownerId, projectId, {
      reference: `FB-QC-${runId}-UPD`,
      title: 'Contrôle à modifier',
    });

    const partial = await updateQualityCheck(db, tenant.id, ownerId, projectId, check.id, {
      title: 'Contrôle renommé',
    });
    expect(partial.title).toBe('Contrôle renommé');
    expect(partial.checkedAt).toBeNull();

    const completed = await updateQualityCheck(db, tenant.id, ownerId, projectId, check.id, {
      status: 'completed',
    });
    expect(completed.status).toBe('completed');
    expect(completed.checkedAt).not.toBeNull();
    const firstCheckedAt = completed.checkedAt;

    const completedAgain = await updateQualityCheck(db, tenant.id, ownerId, projectId, check.id, {
      status: 'completed',
    });
    expect(completedAgain.checkedAt).toBe(firstCheckedAt);

    const explicitDate = new Date(Date.UTC(2026, 10, 5, 12, 0, 0));
    const full = await updateQualityCheck(db, tenant.id, ownerId, projectId, check.id, {
      reference: `FB-QC-${runId}-UPD2`,
      checklist: [],
      result: 'fail',
      status: 'completed',
      checkedAt: explicitDate,
      inspectorId: assigneeId,
      notes: 'Non-conformité relevée',
      buildingId,
      floorId: null,
      zoneId: null,
      roomId: null,
      lotId,
    });
    expect(full.reference).toBe(`FB-QC-${runId}-UPD2`);
    expect(full.result).toBe('fail');
    expect(full.checkedAt).toBe(explicitDate.toISOString());
    expect(full.floorId).toBeNull();

    const cleared = await updateQualityCheck(db, tenant.id, ownerId, projectId, check.id, {
      checkedAt: null,
      inspectorId: null,
      notes: null,
      buildingId: null,
      lotId: null,
      result: 'pass',
      status: 'cancelled',
    });
    expect(cleared.checkedAt).toBeNull();
    expect(cleared.inspectorId).toBeNull();
    expect(cleared.buildingId).toBeNull();
    expect(cleared.status).toBe('cancelled');
  });

  it('rejects unknown updates and duplicate references', async () => {
    await expectDomainError(
      getQualityCheck(db, tenant.id, ownerId, projectId, newId()),
      'QUALITY_CHECK_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateQualityCheck(db, tenant.id, ownerId, projectId, newId(), { title: 'X' }),
      'QUALITY_CHECK_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateQualityCheck(db, tenant.id, ownerId, projectId, fixtureQualityCheckId, {
        reference: `FB-QC-${runId}-MIN`,
      }),
      'QUALITY_CHECK_REFERENCE_TAKEN',
      409,
    );
    await expectDomainError(
      getQualityCheck(db, tenantB.id, ownerBId, projectId, fixtureQualityCheckId),
      'QUALITY_CHECK_NOT_FOUND',
      404,
    );
  });

  it('closes only failed checks and is idempotent once closed', async () => {
    const passing = await createQualityCheck(db, tenant.id, ownerId, projectId, {
      reference: `FB-QC-${runId}-PASS`,
      title: 'Contrôle conforme',
      result: 'pass',
    });
    await expectDomainError(
      closeQualityCheck(db, tenant.id, ownerId, projectId, passing.id),
      'QUALITY_CHECK_NOT_NON_CONFORMITY',
      409,
    );

    const pending = await createQualityCheck(db, tenant.id, ownerId, projectId, {
      reference: `FB-QC-${runId}-PEND`,
      title: 'Contrôle en attente',
    });
    await expectDomainError(
      closeQualityCheck(db, tenant.id, ownerId, projectId, pending.id, 'note'),
      'QUALITY_CHECK_NOT_NON_CONFORMITY',
      409,
    );

    const failing = await createQualityCheck(db, tenant.id, ownerId, projectId, {
      reference: `FB-QC-${runId}-FAIL`,
      title: 'Non-conformité TokQcFail',
      result: 'fail',
    });
    const closed = await closeQualityCheck(
      db,
      tenant.id,
      ownerId,
      projectId,
      failing.id,
      'Action corrective demandée',
    );
    expect(closed.status).toBe('completed');
    expect(closed.closedAt).not.toBeNull();
    expect(closed.closedBy).toBe(ownerId);

    const closedAgain = await closeQualityCheck(db, tenant.id, ownerId, projectId, failing.id);
    expect(closedAgain.closedAt).toBe(closed.closedAt);

    const failingNoNote = await createQualityCheck(db, tenant.id, ownerId, projectId, {
      reference: `FB-QC-${runId}-FAIL2`,
      title: 'Autre non-conformité',
      result: 'fail',
    });
    const closedNoNote = await closeQualityCheck(
      db,
      tenant.id,
      ownerId,
      projectId,
      failingNoNote.id,
    );
    expect(closedNoNote.closedAt).not.toBeNull();

    await expectDomainError(
      closeQualityCheck(db, tenant.id, ownerId, projectId, newId()),
      'QUALITY_CHECK_NOT_FOUND',
      404,
    );
  });

  it('filters by status, result, building, lot and search', async () => {
    const byResult = await listQualityChecks(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      result: 'partial',
      search: 'TokQcFull',
    });
    expect(byResult.total).toBe(1);

    const byStatus = await listQualityChecks(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      status: 'completed',
      search: 'TokQcFull',
    });
    expect(byStatus.total).toBe(1);

    const byBuilding = await listQualityChecks(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      buildingId,
      search: 'TokQcFull',
    });
    expect(byBuilding.total).toBe(1);

    const byLot = await listQualityChecks(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      lotId,
      search: 'TokQcFull',
    });
    expect(byLot.total).toBe(1);

    const byReference = await listQualityChecks(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      search: `FB-QC-${runId}-FULL`,
    });
    expect(byReference.total).toBe(1);

    const none = await listQualityChecks(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      search: 'TokQcFull',
      buildingId: building2Id,
    });
    expect(none.total).toBe(0);

    const paged = await listQualityChecks(db, tenant.id, ownerId, projectId, {
      page: 2,
      pageSize: 2,
      search: 'TokQc',
    });
    expect(paged.page).toBe(2);
    expect(paged.total).toBeGreaterThanOrEqual(3);

    await expectDomainError(
      listQualityChecks(db, tenantB.id, ownerBId, projectId, { page: 1, pageSize: 10 }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });
});

describe('laboratory tests', () => {
  it('creates full and minimal tests with hierarchy and certificate', async () => {
    const sampledAt = new Date(Date.UTC(2026, 9, 1, 9, 0, 0));
    const testedAt = new Date(Date.UTC(2026, 9, 8, 9, 0, 0));
    const full = await createLabTest(db, tenant.id, ownerId, projectId, {
      reference: `FB-LAB-${runId}-FULL`,
      title: 'Essai béton TokLab',
      testType: 'steel',
      sampleReference: `SMP-${runId}-FULL`,
      sampledAt,
      testedAt,
      laboratoryId,
      result: 'pass',
      measurements: [{ label: 'Résistance', value: '32.5', unit: 'MPa' }],
      certificateDocumentId: documentId,
      notes: 'Conforme',
      buildingId,
      floorId,
      zoneId,
      roomId,
      lotId,
    });
    expect(full.testType).toBe('steel');
    expect(full.result).toBe('pass');
    expect(full.laboratoryId).toBe(laboratoryId);
    expect(full.certificateDocumentId).toBe(documentId);
    expect(full.sampledAt).toBe(sampledAt.toISOString());
    expect(full.measurements).toHaveLength(1);

    const minimal = await createLabTest(db, tenant.id, ownerId, projectId, {
      reference: `FB-LAB-${runId}-MIN`,
      title: 'Essai minimal',
    });
    expect(minimal.testType).toBe('concrete');
    expect(minimal.result).toBe('pending');
    expect(minimal.measurements).toEqual([]);
    expect(minimal.sampleReference).toBeNull();
    expect(minimal.laboratoryId).toBeNull();
    expect(minimal.certificateDocumentId).toBeNull();

    const fetched = await getLabTest(db, tenant.id, ownerId, projectId, full.id);
    expect(fetched.id).toBe(full.id);
  });

  it('rejects duplicates and bad hierarchy on create', async () => {
    await expectDomainError(
      createLabTest(db, tenant.id, ownerId, projectId, {
        reference: `FB-LAB-${runId}-MIN`,
        title: 'Doublon',
      }),
      'LAB_TEST_REFERENCE_TAKEN',
      409,
    );
    await expectDomainError(
      createLabTest(db, tenant.id, ownerId, projectId, {
        reference: `FB-LAB-${runId}-BADBLD`,
        title: 'Bâtiment inconnu',
        buildingId: newId(),
      }),
      'BUILDING_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createLabTest(db, tenant.id, ownerId, projectId, {
        reference: `FB-LAB-${runId}-MISMATCH`,
        title: 'Étage incohérent',
        floorId,
        zoneId: zoneOnFloor2Id,
      }),
      'HIERARCHY_MISMATCH',
      400,
    );
  });

  it('updates every field, clears nullable fields and rejects duplicates', async () => {
    const labTest = await createLabTest(db, tenant.id, ownerId, projectId, {
      reference: `FB-LAB-${runId}-UPD`,
      title: 'Essai à modifier',
      testType: 'soil',
      sampleReference: `SMP-${runId}-UPD`,
    });

    const partial = await updateLabTest(db, tenant.id, ownerId, projectId, labTest.id, {
      notes: 'Prélèvement reçu',
    });
    expect(partial.notes).toBe('Prélèvement reçu');
    expect(partial.testType).toBe('soil');

    const sampledAt = new Date(Date.UTC(2026, 10, 1));
    const testedAt = new Date(Date.UTC(2026, 10, 3));
    const full = await updateLabTest(db, tenant.id, ownerId, projectId, labTest.id, {
      reference: `FB-LAB-${runId}-UPD2`,
      title: 'Essai modifié TokLabUpd',
      testType: 'concrete',
      sampleReference: `SMP-${runId}-UPD2`,
      sampledAt,
      testedAt,
      laboratoryId,
      result: 'fail',
      measurements: [],
      certificateDocumentId: documentId,
      notes: 'Résultat négatif',
      buildingId,
      floorId,
      zoneId,
      roomId,
      lotId,
    });
    expect(full.reference).toBe(`FB-LAB-${runId}-UPD2`);
    expect(full.result).toBe('fail');
    expect(full.certificateDocumentId).toBe(documentId);
    expect(full.measurements).toEqual([]);

    const cleared = await updateLabTest(db, tenant.id, ownerId, projectId, labTest.id, {
      sampleReference: null,
      sampledAt: null,
      testedAt: null,
      laboratoryId: null,
      certificateDocumentId: null,
      notes: null,
      buildingId: null,
      floorId: null,
      zoneId: null,
      roomId: null,
      lotId: null,
      result: 'pending',
      testType: 'other',
    });
    expect(cleared.sampleReference).toBeNull();
    expect(cleared.certificateDocumentId).toBeNull();
    expect(cleared.buildingId).toBeNull();
    expect(cleared.testType).toBe('other');

    await expectDomainError(
      updateLabTest(db, tenant.id, ownerId, projectId, labTest.id, {
        reference: `FB-LAB-${runId}-MIN`,
      }),
      'LAB_TEST_REFERENCE_TAKEN',
      409,
    );
    await expectDomainError(
      getLabTest(db, tenant.id, ownerId, projectId, newId()),
      'LAB_TEST_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateLabTest(db, tenant.id, ownerId, projectId, newId(), { title: 'X' }),
      'LAB_TEST_NOT_FOUND',
      404,
    );
    await expectDomainError(
      getLabTest(db, tenantB.id, ownerBId, projectId, labTest.id),
      'LAB_TEST_NOT_FOUND',
      404,
    );
  });

  it('deletes only pending tests', async () => {
    const pending = await createLabTest(db, tenant.id, ownerId, projectId, {
      reference: `FB-LAB-${runId}-DEL`,
      title: 'Essai à supprimer',
    });
    await deleteLabTest(db, tenant.id, ownerId, projectId, pending.id);
    await expectDomainError(
      getLabTest(db, tenant.id, ownerId, projectId, pending.id),
      'LAB_TEST_NOT_FOUND',
      404,
    );

    const passed = await createLabTest(db, tenant.id, ownerId, projectId, {
      reference: `FB-LAB-${runId}-LOCKED`,
      title: 'Essai verrouillé',
      result: 'pass',
    });
    await expectDomainError(
      deleteLabTest(db, tenant.id, ownerId, projectId, passed.id),
      'LAB_TEST_LOCKED',
      409,
    );
    const stillThere = await getLabTest(db, tenant.id, ownerId, projectId, passed.id);
    expect(stillThere.id).toBe(passed.id);

    await expectDomainError(
      deleteLabTest(db, tenant.id, ownerId, projectId, newId()),
      'LAB_TEST_NOT_FOUND',
      404,
    );
  });

  it('filters by result, type, lot and search including sample reference', async () => {
    const byResultType = await listLabTests(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      result: 'pass',
      testType: 'steel',
      search: 'TokLab',
    });
    expect(byResultType.total).toBe(1);

    const byLot = await listLabTests(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      lotId,
      search: 'TokLab',
    });
    expect(byLot.total).toBe(1);

    const bySample = await listLabTests(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      search: `SMP-${runId}-FULL`,
    });
    expect(bySample.total).toBe(1);
    expect(bySample.items[0]?.testType).toBe('steel');

    const byReference = await listLabTests(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      search: `FB-LAB-${runId}-FULL`,
    });
    expect(byReference.total).toBe(1);

    const none = await listLabTests(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      result: 'fail',
      search: 'TokLab',
    });
    expect(none.total).toBe(0);

    const paged = await listLabTests(db, tenant.id, ownerId, projectId, {
      page: 2,
      pageSize: 2,
      search: 'TokLab',
    });
    expect(paged.page).toBe(2);
    expect(paged.total).toBeGreaterThanOrEqual(2);

    await expectDomainError(
      listLabTests(db, tenantB.id, ownerBId, projectId, { page: 1, pageSize: 10 }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });
});

describe('photos', () => {
  it('attaches a photo to a visit with defaults and reads it back', async () => {
    const fileId = await createCleanFile(tenant.id, ownerId, projectId, 'visite.jpg');
    const photo = await createPhoto(db, tenant.id, ownerId, projectId, {
      fileId,
      visitId: fixtureVisitId,
    });
    expect(photo.role).toBe('evidence');
    expect(photo.caption).toBeNull();
    expect(photo.takenAt).toBeNull();
    expect(photo.gpsLatitude).toBeNull();
    expect(photo.visitId).toBe(fixtureVisitId);
    expect(photo.observationId).toBeNull();

    const fetched = await getPhoto(db, tenant.id, ownerId, projectId, photo.id);
    expect(fetched.id).toBe(photo.id);
  });

  it('attaches photos to every target type at once with all optional fields', async () => {
    const fileId = await createCleanFile(tenant.id, ownerId, projectId, 'complet.jpg');
    const takenAt = new Date(Date.UTC(2026, 10, 12, 14, 0, 0));
    const photo = await createPhoto(db, tenant.id, ownerId, projectId, {
      fileId,
      visitId: fixtureVisitId,
      observationId: fixtureObservationId,
      snagId: fixtureSnagId,
      qualityCheckId: fixtureQualityCheckId,
      role: 'proof',
      caption: 'Vue complète du chantier',
      takenAt,
      gpsLatitude: '33.573100',
      gpsLongitude: '-7.589800',
    });
    expect(photo.role).toBe('proof');
    expect(photo.caption).toBe('Vue complète du chantier');
    expect(photo.takenAt).toBe(takenAt.toISOString());
    expect(photo.gpsLatitude).toBe('33.573100');
    expect(photo.gpsLongitude).toBe('-7.589800');
    expect(photo.snagId).toBe(fixtureSnagId);
    expect(photo.qualityCheckId).toBe(fixtureQualityCheckId);
  });

  it('rejects unscanned files, unknown files and already-attached files', async () => {
    const unscanned = await createUnscannedFile(tenant.id, ownerId, projectId, 'brut.jpg');
    await expectDomainError(
      createPhoto(db, tenant.id, ownerId, projectId, {
        fileId: unscanned,
        visitId: fixtureVisitId,
      }),
      'FILE_NOT_CLEAN',
      409,
    );

    await expectDomainError(
      createPhoto(db, tenant.id, ownerId, projectId, {
        fileId: newId(),
        visitId: fixtureVisitId,
      }),
      'FILE_NOT_FOUND',
      404,
    );

    const fileId = await createCleanFile(tenant.id, ownerId, projectId, 'doublon.jpg');
    await createPhoto(db, tenant.id, ownerId, projectId, {
      fileId,
      observationId: fixtureObservationId,
    });
    await expectDomainError(
      createPhoto(db, tenant.id, ownerId, projectId, {
        fileId,
        visitId: fixtureVisitId,
      }),
      'FILE_ALREADY_ATTACHED',
      409,
    );
  });

  it('validates every attachment target', async () => {
    await expectDomainError(
      createPhoto(db, tenant.id, ownerId, projectId, {
        fileId: await createCleanFile(tenant.id, ownerId, projectId, 'bad-visit.jpg'),
        visitId: newId(),
      }),
      'SITE_VISIT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createPhoto(db, tenant.id, ownerId, projectId, {
        fileId: await createCleanFile(tenant.id, ownerId, projectId, 'bad-obs.jpg'),
        observationId: newId(),
      }),
      'OBSERVATION_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createPhoto(db, tenant.id, ownerId, projectId, {
        fileId: await createCleanFile(tenant.id, ownerId, projectId, 'bad-snag.jpg'),
        snagId: newId(),
      }),
      'SNAG_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createPhoto(db, tenant.id, ownerId, projectId, {
        fileId: await createCleanFile(tenant.id, ownerId, projectId, 'bad-qc.jpg'),
        qualityCheckId: newId(),
      }),
      'QUALITY_CHECK_NOT_FOUND',
      404,
    );
  });

  it('requires at least one attachment target', async () => {
    const fileId = await createCleanFile(tenant.id, ownerId, projectId, 'sans-cible.jpg');
    await expect(createPhoto(db, tenant.id, ownerId, projectId, { fileId })).rejects.toThrow();
  });

  it('reports unknown photos and filters by every target', async () => {
    await expectDomainError(
      getPhoto(db, tenant.id, ownerId, projectId, newId()),
      'PHOTO_NOT_FOUND',
      404,
    );
    await expectDomainError(
      getPhoto(db, tenantB.id, ownerBId, projectId, fixtureSnagId),
      'PHOTO_NOT_FOUND',
      404,
    );

    const byVisit = await listPhotos(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      visitId: fixtureVisitId,
    });
    expect(byVisit.total).toBeGreaterThanOrEqual(2);
    expect(byVisit.items.every((item) => item.visitId === fixtureVisitId)).toBe(true);

    const byObservation = await listPhotos(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      observationId: fixtureObservationId,
    });
    expect(byObservation.total).toBeGreaterThanOrEqual(1);

    const bySnag = await listPhotos(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      snagId: fixtureSnagId,
    });
    expect(bySnag.total).toBeGreaterThanOrEqual(1);

    const byQualityCheck = await listPhotos(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      qualityCheckId: fixtureQualityCheckId,
    });
    expect(byQualityCheck.total).toBe(1);

    const none = await listPhotos(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 50,
      qualityCheckId: newId(),
    });
    expect(none.total).toBe(0);

    const paged = await listPhotos(db, tenant.id, ownerId, projectId, {
      page: 2,
      pageSize: 1,
      visitId: fixtureVisitId,
    });
    expect(paged.page).toBe(2);
    expect(paged.total).toBeGreaterThanOrEqual(2);

    await expectDomainError(
      listPhotos(db, tenantB.id, ownerBId, projectId, { page: 1, pageSize: 10 }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });
});
