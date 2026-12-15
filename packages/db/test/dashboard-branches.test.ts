import { newId } from '@p01/shared';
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
  detectAndStoreClashes,
  failBimModelImport,
  failBimProgressRender,
  linkBimElementToActivity,
  listBimClashes,
  listBimElements,
  updateBimClash,
} from '../src/services/bim';
import {
  getArchitectureDashboard,
  getBimDashboard,
  getDocumentDashboard,
  getFieldDashboard,
  getFinanceDashboard,
  getGeneralDashboard,
  getQualityDashboard,
  getResourcesDashboard,
  getTechnicalDashboard,
} from '../src/services/dashboard';
import {
  createDocument,
  createDocumentVersion,
  createDocumentVisa,
  createFileRecord,
  markFileScanResult,
  updateDocument,
} from '../src/services/documents';
import {
  closeQualityCheck,
  createPhoto,
  createQualityCheck,
  createSnag,
  transitionSnag,
} from '../src/services/field';
import {
  createCertification,
  createInvoice,
  createPayment,
  createQuantity,
  createStatement,
  transitionCertification,
  transitionStatement,
} from '../src/services/finance';
import { createContract, createStakeholder } from '../src/services/parties';
import { createScheduleActivity } from '../src/services/planning';
import {
  createBuilding,
  createFloor,
  createLot,
  createRoom,
  createZone,
} from '../src/services/project-structure';
import { createProject } from '../src/services/projects';
import {
  createEquipment,
  createMaterial,
  createStockItem,
  createStockMovement,
  createWorkforce,
} from '../src/services/resources';
import { createTenant, type TenantRecord } from '../src/services/tenants';

const appDatabaseUrl = process.env.DATABASE_URL;
const authDatabaseUrl = process.env.AUTH_DATABASE_URL;
if (!appDatabaseUrl || !authDatabaseUrl) {
  throw new Error('DATABASE_URL and AUTH_DATABASE_URL must be configured for tests');
}

const db = new Database({ appDatabaseUrl, authDatabaseUrl, maxConnections: 4 });
const runId = newId().replace(/-/g, '').slice(0, 12);
const DAY_MS = 86_400_000;

function jan(day: number): Date {
  return new Date(Date.UTC(2026, 0, day));
}

function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * DAY_MS);
}

function must<T>(value: T | undefined, label: string): T {
  if (value === undefined) {
    throw new Error(`Missing fixture: ${label}`);
  }
  return value;
}

async function createUser(label: string): Promise<string> {
  const [created] = await db.auth
    .insert(users)
    .values({
      name: `Dashboard branches ${label}`,
      email: `dashboard-branches-${label}-${runId}@p01.test`,
      emailVerified: true,
    })
    .returning({ id: users.id });
  return must(created, `user ${label}`).id;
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
    contentType: 'application/pdf',
    sizeBytes: 2048,
  });
  await markFileScanResult(db, tenantId, userId, projectId, file.id, {
    scanStatus: 'clean',
    checksumSha256: 'b'.repeat(64),
    scanMessage: 'Dashboard branches test fixture',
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

async function createCertifiedCertification(
  tenantId: string,
  userId: string,
  projectId: string,
  prefix: string,
  unitPrice: string,
): Promise<string> {
  const quantity = await createQuantity(db, tenantId, userId, projectId, {
    code: `${prefix}-Q`,
    description: 'Dashboard branches certified work',
    unit: 'm3',
    contractQuantity: '10.0000',
    unitPrice,
    currency: 'MAD',
  });
  const certification = await createCertification(db, tenantId, userId, projectId, {
    reference: `${prefix}-CERT`,
    title: 'Dashboard branches certification',
    periodStart: jan(1),
    periodEnd: jan(31),
    lines: [{ quantityId: quantity.id, quantity: '1.0000' }],
  });
  await transitionCertification(db, tenantId, userId, projectId, certification.id, 'submitted');
  await transitionCertification(db, tenantId, userId, projectId, certification.id, 'verified');
  const certified = await transitionCertification(
    db,
    tenantId,
    userId,
    projectId,
    certification.id,
    'certified',
  );
  expect(certified.totalAmount).toBe(unitPrice);
  return certification.id;
}

let ownerMain: string;
let ownerEmpty: string;
let ownerFin: string;
let ownerOver: string;
let tenantMain: TenantRecord;
let tenantEmpty: TenantRecord;
let tenantFin: TenantRecord;
let tenantOver: TenantRecord;
let emptyProjectId: string;
let mainProjectId: string;
let finProjectId: string;
let building1Id: string;
let building2Id: string;
let floor1Id: string;
let floor2Id: string;
let room1Id: string;
let room2Id: string;
let lotCivil1Id: string;
let lotCivil2Id: string;
let lotElectricalId: string;
let lotHvacId: string;
let lotPlumbingId: string;
let lotVrdId: string;
let lotEquipmentId: string;
let lotOtherId: string;
let stakeholderId: string;

beforeAll(async () => {
  ownerMain = await createUser('main');
  ownerEmpty = await createUser('empty');
  ownerFin = await createUser('fin');
  ownerOver = await createUser('over');

  tenantMain = await createTenant(db, {
    userId: ownerMain,
    name: `Dashboard Branches Main ${runId}`,
    slug: `dashboard-branches-main-${runId}`,
    defaultLocale: 'fr',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });
  tenantEmpty = await createTenant(db, {
    userId: ownerEmpty,
    name: `Dashboard Branches Empty ${runId}`,
    slug: `dashboard-branches-empty-${runId}`,
    defaultLocale: 'fr',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });
  tenantFin = await createTenant(db, {
    userId: ownerFin,
    name: `Dashboard Branches Fin ${runId}`,
    slug: `dashboard-branches-fin-${runId}`,
    defaultLocale: 'fr',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });
  tenantOver = await createTenant(db, {
    userId: ownerOver,
    name: `Dashboard Branches Over ${runId}`,
    slug: `dashboard-branches-over-${runId}`,
    defaultLocale: 'fr',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });

  // Main tenant: an untouched project (zero denominators / null budget) plus a rich project.
  const emptyProject = await createProject(db, tenantMain.id, ownerMain, {
    code: `DB-EMPTY-${runId}`,
    name: 'Dashboard branches empty project',
    status: 'execution',
    currency: 'MAD',
  });
  emptyProjectId = emptyProject.id;
  expect(emptyProject.budget).toBeNull();

  const mainProject = await createProject(db, tenantMain.id, ownerMain, {
    code: `DB-MAIN-${runId}`,
    name: 'Dashboard branches main project',
    status: 'execution',
    budget: '1000000.0000',
    currency: 'MAD',
  });
  mainProjectId = mainProject.id;

  await createProject(db, tenantMain.id, ownerMain, {
    code: `DB-DESIGN-${runId}`,
    name: 'Dashboard branches design project',
    status: 'design',
    currency: 'MAD',
  });

  const stakeholder = await createStakeholder(db, tenantMain.id, ownerMain, {
    code: `STK-${runId}`,
    name: 'Facade contractor',
    type: 'subcontractor',
  });
  stakeholderId = stakeholder.id;

  const building1 = await createBuilding(db, tenantMain.id, ownerMain, mainProjectId, {
    code: 'B1',
    name: 'Main building',
    sortOrder: 1,
  });
  building1Id = building1.id;
  const building2 = await createBuilding(db, tenantMain.id, ownerMain, mainProjectId, {
    code: 'B2',
    name: 'Annex building',
    sortOrder: 2,
  });
  building2Id = building2.id;

  const floor1 = await createFloor(db, tenantMain.id, ownerMain, mainProjectId, {
    buildingId: building1Id,
    code: 'RDC',
    name: 'Ground floor',
    level: 0,
    sortOrder: 1,
  });
  floor1Id = floor1.id;
  const floor2 = await createFloor(db, tenantMain.id, ownerMain, mainProjectId, {
    buildingId: building2Id,
    code: 'R1',
    name: 'First floor',
    level: 1,
    sortOrder: 2,
  });
  floor2Id = floor2.id;

  const zone = await createZone(db, tenantMain.id, ownerMain, mainProjectId, {
    floorId: floor1Id,
    code: 'Z1',
    name: 'North zone',
  });

  const room1 = await createRoom(db, tenantMain.id, ownerMain, mainProjectId, {
    floorId: floor1Id,
    zoneId: zone.id,
    code: 'L01',
    name: 'Hall',
    area: '125.5000',
    sortOrder: 1,
  });
  room1Id = room1.id;
  const room2 = await createRoom(db, tenantMain.id, ownerMain, mainProjectId, {
    floorId: floor2Id,
    code: 'L02',
    name: 'Office',
    area: '40.0000',
    sortOrder: 2,
  });
  room2Id = room2.id;

  // Lots covering every technical-bucket regex, a duplicate civil bucket, an
  // other bucket, a bucket with a lot but no activity, and null categories.
  lotCivil1Id = (
    await createLot(db, tenantMain.id, ownerMain, mainProjectId, {
      code: 'LOT01',
      name: 'Gros oeuvre beton',
      category: 'structure',
      sortOrder: 1,
    })
  ).id;
  lotCivil2Id = (
    await createLot(db, tenantMain.id, ownerMain, mainProjectId, {
      code: 'LOT02',
      name: 'Ferraillage des poteaux',
      category: null,
      sortOrder: 2,
    })
  ).id;
  lotElectricalId = (
    await createLot(db, tenantMain.id, ownerMain, mainProjectId, {
      code: 'LOT03',
      name: 'Electricite du batiment',
      category: 'CFO courant',
      sortOrder: 3,
    })
  ).id;
  lotHvacId = (
    await createLot(db, tenantMain.id, ownerMain, mainProjectId, {
      code: 'LOT04',
      name: 'Chauffage et ventilation',
      category: 'HVAC',
      sortOrder: 4,
    })
  ).id;
  lotPlumbingId = (
    await createLot(db, tenantMain.id, ownerMain, mainProjectId, {
      code: 'LOT05',
      name: 'Sanitaire et gaz',
      category: 'Plomberie',
      sortOrder: 5,
    })
  ).id;
  lotVrdId = (
    await createLot(db, tenantMain.id, ownerMain, mainProjectId, {
      code: 'LOT06',
      name: 'Voirie et terrassement',
      category: 'VRD',
      sortOrder: 6,
    })
  ).id;
  lotEquipmentId = (
    await createLot(db, tenantMain.id, ownerMain, mainProjectId, {
      code: 'LOT07',
      name: 'Ascenseurs et menuiserie',
      category: 'Equipements',
      sortOrder: 7,
    })
  ).id;
  lotOtherId = (
    await createLot(db, tenantMain.id, ownerMain, mainProjectId, {
      code: 'LOT08',
      name: 'Peinture et decoration',
      category: null,
      sortOrder: 8,
    })
  ).id;

  const actCivil = await createScheduleActivity(db, tenantMain.id, ownerMain, mainProjectId, {
    code: 'A01',
    name: 'Civil works',
    lotId: lotCivil1Id,
    buildingId: building1Id,
    floorId: floor1Id,
    roomId: room1Id,
    startDate: jan(5),
    endDate: jan(9),
    progress: '100.0000',
    status: 'completed',
  });
  const actElectrical = await createScheduleActivity(db, tenantMain.id, ownerMain, mainProjectId, {
    code: 'A02',
    name: 'Electrical works',
    lotId: lotElectricalId,
    buildingId: building1Id,
    floorId: floor1Id,
    roomId: room1Id,
    startDate: jan(12),
    endDate: jan(14),
    progress: '50.0000',
    status: 'in_progress',
  });
  await createScheduleActivity(db, tenantMain.id, ownerMain, mainProjectId, {
    code: 'A03',
    name: 'Plumbing works',
    lotId: lotPlumbingId,
    buildingId: building1Id,
    floorId: floor1Id,
    startDate: jan(12),
    endDate: jan(13),
    progress: '100.0000',
    status: 'completed',
  });
  await createScheduleActivity(db, tenantMain.id, ownerMain, mainProjectId, {
    code: 'A04',
    name: 'VRD works',
    lotId: lotVrdId,
    buildingId: building1Id,
    startDate: jan(10),
    endDate: jan(11),
    progress: '25.0000',
    status: 'delayed',
  });
  await createScheduleActivity(db, tenantMain.id, ownerMain, mainProjectId, {
    code: 'A05',
    name: 'Painting works',
    lotId: lotOtherId,
    buildingId: building2Id,
    floorId: floor2Id,
    roomId: room2Id,
    startDate: jan(10),
    endDate: jan(10),
    progress: '0.0000',
    status: 'delayed',
  });
  const actEquipment = await createScheduleActivity(db, tenantMain.id, ownerMain, mainProjectId, {
    code: 'A06',
    name: 'Equipment installation',
    lotId: lotEquipmentId,
    buildingId: building2Id,
    floorId: floor2Id,
    roomId: room2Id,
    startDate: daysFromNow(2),
    endDate: daysFromNow(5),
    progress: '0.0000',
    status: 'not_started',
  });

  // Snags: open/overdue, raised, verified, closed (with proof photo), bare open,
  // plus a clash snag added by the BIM fixtures below (open, no hierarchy).
  await createSnag(db, tenantMain.id, ownerMain, mainProjectId, {
    reference: `DB-S1-${runId}`,
    title: 'Crack on north wall',
    priority: 'high',
    stakeholderId,
    dueDate: daysFromNow(-1),
    buildingId: building1Id,
    zoneId: zone.id,
    lotId: lotCivil1Id,
  });
  const snag2 = await createSnag(db, tenantMain.id, ownerMain, mainProjectId, {
    reference: `DB-S2-${runId}`,
    title: 'Exposed cable',
    dueDate: daysFromNow(10),
    buildingId: building1Id,
    zoneId: zone.id,
    lotId: lotElectricalId,
  });
  await transitionSnag(db, tenantMain.id, ownerMain, mainProjectId, snag2.id, 'raised');
  const snag3 = await createSnag(db, tenantMain.id, ownerMain, mainProjectId, {
    reference: `DB-S3-${runId}`,
    title: 'Column alignment',
    dueDate: daysFromNow(-1),
    buildingId: building2Id,
    lotId: lotCivil1Id,
  });
  await transitionSnag(db, tenantMain.id, ownerMain, mainProjectId, snag3.id, 'raised');
  await transitionSnag(db, tenantMain.id, ownerMain, mainProjectId, snag3.id, 'verified');
  const snag4 = await createSnag(db, tenantMain.id, ownerMain, mainProjectId, {
    reference: `DB-S4-${runId}`,
    title: 'Leaking pipe',
    dueDate: daysFromNow(-1),
    buildingId: building1Id,
    lotId: lotPlumbingId,
  });
  const proofFile = await createCleanFile(tenantMain.id, ownerMain, mainProjectId, 'proof.jpg');
  await createPhoto(db, tenantMain.id, ownerMain, mainProjectId, {
    fileId: proofFile,
    snagId: snag4.id,
    role: 'proof',
    caption: 'Repair proof',
  });
  await transitionSnag(db, tenantMain.id, ownerMain, mainProjectId, snag4.id, 'closed');
  await createSnag(db, tenantMain.id, ownerMain, mainProjectId, {
    reference: `DB-S5-${runId}`,
    title: 'Unlocated remark',
  });

  await createQualityCheck(db, tenantMain.id, ownerMain, mainProjectId, {
    reference: `DB-QC1-${runId}`,
    title: 'Wall flatness pass',
    result: 'pass',
    status: 'completed',
  });
  await createQualityCheck(db, tenantMain.id, ownerMain, mainProjectId, {
    reference: `DB-QC2-${runId}`,
    title: 'Open non-conformity',
    result: 'fail',
    status: 'completed',
  });
  const qcClosed = await createQualityCheck(db, tenantMain.id, ownerMain, mainProjectId, {
    reference: `DB-QC3-${runId}`,
    title: 'Closed non-conformity',
    result: 'fail',
    status: 'completed',
  });
  await closeQualityCheck(db, tenantMain.id, ownerMain, mainProjectId, qcClosed.id);
  await createQualityCheck(db, tenantMain.id, ownerMain, mainProjectId, {
    reference: `DB-QC4-${runId}`,
    title: 'Planned check',
  });

  // Documents: approved plan, rejected plan, draft plan, superseded plan,
  // report, minutes, both correspondence directions, in-review report and notice.
  const approvedFile = await createCleanFile(
    tenantMain.id,
    ownerMain,
    mainProjectId,
    'plan-approved.pdf',
  );
  const approvedDoc = await createDocument(db, tenantMain.id, ownerMain, mainProjectId, {
    code: `DB-D01-${runId}`,
    title: 'Approved floor plan',
    type: 'plan',
    planType: 'floor_plan',
    buildingId: building1Id,
  });
  const approvedVersion = await createDocumentVersion(
    db,
    tenantMain.id,
    ownerMain,
    mainProjectId,
    approvedDoc.id,
    { fileId: approvedFile, revision: 'A' },
  );
  await createDocumentVisa(db, tenantMain.id, ownerMain, mainProjectId, approvedDoc.id, {
    documentVersionId: approvedVersion.id,
    decision: 'approved',
  });

  const rejectedFile = await createCleanFile(
    tenantMain.id,
    ownerMain,
    mainProjectId,
    'plan-rejected.pdf',
  );
  const rejectedDoc = await createDocument(db, tenantMain.id, ownerMain, mainProjectId, {
    code: `DB-D02-${runId}`,
    title: 'Rejected floor plan',
    type: 'plan',
    planType: 'floor_plan',
  });
  const rejectedVersion = await createDocumentVersion(
    db,
    tenantMain.id,
    ownerMain,
    mainProjectId,
    rejectedDoc.id,
    { fileId: rejectedFile, revision: 'A' },
  );
  await createDocumentVisa(db, tenantMain.id, ownerMain, mainProjectId, rejectedDoc.id, {
    documentVersionId: rejectedVersion.id,
    decision: 'rejected',
  });

  await createDocument(db, tenantMain.id, ownerMain, mainProjectId, {
    code: `DB-D03-${runId}`,
    title: 'Draft plan without version',
    type: 'plan',
    planType: 'floor_plan',
  });
  const supersededDoc = await createDocument(db, tenantMain.id, ownerMain, mainProjectId, {
    code: `DB-D04-${runId}`,
    title: 'Superseded plan',
    type: 'plan',
    planType: 'floor_plan',
  });
  await updateDocument(db, tenantMain.id, ownerMain, mainProjectId, supersededDoc.id, {
    status: 'superseded',
  });
  await createDocument(db, tenantMain.id, ownerMain, mainProjectId, {
    code: `DB-D05-${runId}`,
    title: 'Site report',
    type: 'report',
  });
  await createDocument(db, tenantMain.id, ownerMain, mainProjectId, {
    code: `DB-D06-${runId}`,
    title: 'Meeting minutes',
    type: 'minutes',
  });
  await createDocument(db, tenantMain.id, ownerMain, mainProjectId, {
    code: `DB-D07-${runId}`,
    title: 'Incoming letter',
    type: 'correspondence',
    direction: 'incoming',
  });
  await createDocument(db, tenantMain.id, ownerMain, mainProjectId, {
    code: `DB-D08-${runId}`,
    title: 'Outgoing letter',
    type: 'correspondence',
    direction: 'outgoing',
  });

  const reportFile = await createCleanFile(
    tenantMain.id,
    ownerMain,
    mainProjectId,
    'report-v1.pdf',
  );
  const reportDoc = await createDocument(db, tenantMain.id, ownerMain, mainProjectId, {
    code: `DB-D09-${runId}`,
    title: 'Report under review',
    type: 'report',
  });
  await createDocumentVersion(db, tenantMain.id, ownerMain, mainProjectId, reportDoc.id, {
    fileId: reportFile,
    revision: 'A',
  });

  const noticeFile = await createCleanFile(
    tenantMain.id,
    ownerMain,
    mainProjectId,
    'notice-v1.pdf',
  );
  const noticeDoc = await createDocument(db, tenantMain.id, ownerMain, mainProjectId, {
    code: `DB-D10-${runId}`,
    title: 'Technical notice under review',
    type: 'notice',
  });
  await createDocumentVersion(db, tenantMain.id, ownerMain, mainProjectId, noticeDoc.id, {
    fileId: noticeFile,
    revision: 'A',
  });

  // Resources: present/expected/future workforce, equipment mix, stock levels.
  await createWorkforce(db, tenantMain.id, ownerMain, mainProjectId, {
    stakeholderId,
    name: 'Site team',
    role: 'Masons',
    headcount: 4,
    startDate: daysFromNow(-2),
    status: 'active',
  });
  await createWorkforce(db, tenantMain.id, ownerMain, mainProjectId, {
    stakeholderId,
    name: 'Finishing team',
    role: 'Painters',
    headcount: 6,
    startDate: daysFromNow(2),
    status: 'planned',
  });
  await createWorkforce(db, tenantMain.id, ownerMain, mainProjectId, {
    name: 'Future team',
    role: 'Roofers',
    headcount: 3,
    startDate: daysFromNow(14),
    status: 'planned',
  });
  await createEquipment(db, tenantMain.id, ownerMain, mainProjectId, {
    code: 'EQ-01',
    name: 'Tower crane',
    status: 'available',
    ownership: 'owned',
    dailyCost: '1500.0000',
    currency: 'MAD',
  });
  await createEquipment(db, tenantMain.id, ownerMain, mainProjectId, {
    code: 'EQ-02',
    name: 'Concrete pump',
    status: 'in_use',
    ownership: 'rented',
    dailyCost: '900.0000',
    currency: 'MAD',
  });
  await createEquipment(db, tenantMain.id, ownerMain, mainProjectId, {
    code: 'EQ-03',
    name: 'Scaffolding',
    status: 'maintenance',
    ownership: 'owned',
    dailyCost: '100.0000',
    currency: 'MAD',
  });
  const materialMissing = await createMaterial(db, tenantMain.id, ownerMain, mainProjectId, {
    code: 'MAT-01',
    name: 'Cement',
    unit: 'bag',
    unitCost: '75.5000',
    currency: 'MAD',
  });
  await createStockItem(db, tenantMain.id, ownerMain, mainProjectId, {
    materialId: materialMissing.id,
    quantity: '0.0000',
    minQuantity: '2.0000',
  });
  const materialOk = await createMaterial(db, tenantMain.id, ownerMain, mainProjectId, {
    code: 'MAT-02',
    name: 'Rebar',
    unit: 't',
    unitCost: '8000.0000',
    currency: 'MAD',
  });
  const stockOk = await createStockItem(db, tenantMain.id, ownerMain, mainProjectId, {
    materialId: materialOk.id,
    quantity: '10.0000',
    minQuantity: '5.0000',
  });
  await createStockMovement(db, tenantMain.id, ownerMain, mainProjectId, stockOk.id, {
    type: 'in',
    quantity: '5.0000',
    occurredAt: daysFromNow(0),
  });
  await createStockMovement(db, tenantMain.id, ownerMain, mainProjectId, stockOk.id, {
    type: 'in',
    quantity: '1.0000',
    occurredAt: daysFromNow(-40),
  });

  // BIM: two ready models (overlapping pairs), one processing, one failed;
  // three linked elements, two clashes (one critical+snag, one resolved).
  const fileA = await createCleanFile(tenantMain.id, ownerMain, mainProjectId, 'architecture.ifc');
  const fileB = await createCleanFile(tenantMain.id, ownerMain, mainProjectId, 'structure.ifc');
  const fileC = await createCleanFile(tenantMain.id, ownerMain, mainProjectId, 'mep.ifc');
  const fileD = await createCleanFile(tenantMain.id, ownerMain, mainProjectId, 'broken.ifc');

  const modelA = await createBimModel(db, tenantMain.id, ownerMain, mainProjectId, {
    fileId: fileA,
    name: 'Architecture',
    discipline: 'architecture',
  });
  await completeBimModelImport(db, tenantMain.id, ownerMain, mainProjectId, modelA.id, {
    schema: 'IFC4',
    projectName: 'Dashboard branches',
    storeyCount: 1,
    bounds: { min: [0, 0, 0], max: [15, 0.2, 3] },
    elements: [
      wall(11, 'Wall A1', `${runId}-a1`, [0, 0, 0], [5, 0.2, 3]),
      wall(12, 'Wall A2', `${runId}-a2`, [10, 0, 0], [15, 0.2, 3]),
    ],
  });
  const modelB = await createBimModel(db, tenantMain.id, ownerMain, mainProjectId, {
    fileId: fileB,
    name: 'Structure',
    discipline: 'structure',
  });
  await completeBimModelImport(db, tenantMain.id, ownerMain, mainProjectId, modelB.id, {
    schema: 'IFC4',
    projectName: 'Dashboard branches',
    storeyCount: 1,
    bounds: { min: [4, 0, 0], max: [19, 0.2, 3] },
    elements: [
      wall(21, 'Wall B1', `${runId}-b1`, [4, 0, 0], [9, 0.2, 3]),
      wall(22, 'Wall B2', `${runId}-b2`, [14, 0, 0], [19, 0.2, 3]),
    ],
  });
  await createBimModel(db, tenantMain.id, ownerMain, mainProjectId, {
    fileId: fileC,
    name: 'MEP processing',
    discipline: 'mep',
  });
  const modelFailed = await createBimModel(db, tenantMain.id, ownerMain, mainProjectId, {
    fileId: fileD,
    name: 'Broken model',
    discipline: 'other',
  });
  await failBimModelImport(
    db,
    tenantMain.id,
    ownerMain,
    mainProjectId,
    modelFailed.id,
    'Corrupt IFC fixture',
  );

  const elementsA = await listBimElements(db, tenantMain.id, ownerMain, mainProjectId, {
    page: 1,
    pageSize: 20,
    modelId: modelA.id,
  });
  const elementsB = await listBimElements(db, tenantMain.id, ownerMain, mainProjectId, {
    page: 1,
    pageSize: 20,
    modelId: modelB.id,
  });
  const elementA1 = must(
    elementsA.items.find((element) => element.name === 'Wall A1'),
    'Wall A1',
  );
  const elementA2 = must(
    elementsA.items.find((element) => element.name === 'Wall A2'),
    'Wall A2',
  );
  const elementB1 = must(
    elementsB.items.find((element) => element.name === 'Wall B1'),
    'Wall B1',
  );

  await linkBimElementToActivity(
    db,
    tenantMain.id,
    ownerMain,
    mainProjectId,
    elementA1.id,
    actCivil.id,
  );
  await linkBimElementToActivity(
    db,
    tenantMain.id,
    ownerMain,
    mainProjectId,
    elementA2.id,
    actElectrical.id,
  );
  await linkBimElementToActivity(
    db,
    tenantMain.id,
    ownerMain,
    mainProjectId,
    elementB1.id,
    actEquipment.id,
  );

  const detected = await detectAndStoreClashes(
    db,
    tenantMain.id,
    ownerMain,
    mainProjectId,
    modelA.id,
    modelB.id,
  );
  expect(detected).toEqual({ modelAId: modelA.id, modelBId: modelB.id, detected: 2, inserted: 2 });

  const clashes = await listBimClashes(db, tenantMain.id, ownerMain, mainProjectId, {
    page: 1,
    pageSize: 20,
  });
  expect(clashes.total).toBe(2);
  const clashA = must(
    clashes.items.find((clash) => clash.elementAName === 'Wall A1'),
    'clash A1/B1',
  );
  const clashB = must(
    clashes.items.find((clash) => clash.elementAName === 'Wall A2'),
    'clash A2/B2',
  );
  await updateBimClash(db, tenantMain.id, ownerMain, mainProjectId, clashA.id, {
    severity: 'critical',
  });
  await updateBimClash(db, tenantMain.id, ownerMain, mainProjectId, clashB.id, {
    status: 'resolved',
  });
  await createSnagFromClash(db, tenantMain.id, ownerMain, mainProjectId, clashA.id, {
    reference: `DB-CLASH-${runId}`,
    title: 'Critical clash Wall A1 / Wall B1',
    priority: 'high',
  });

  const cloudReadyFile = await createCleanFile(
    tenantMain.id,
    ownerMain,
    mainProjectId,
    'scan-ready.xyz',
  );
  const cloudReady = await createBimPointCloud(db, tenantMain.id, ownerMain, mainProjectId, {
    fileId: cloudReadyFile,
    name: 'Topographic scan ready',
  });
  await completeBimPointCloud(db, tenantMain.id, ownerMain, mainProjectId, cloudReady.id, {
    format: 'xyz',
    pointCount: 3,
    bounds: { min: [-1, 0, 0], max: [1, 2, 5] },
    truncated: false,
  });
  const cloudPendingFile = await createCleanFile(
    tenantMain.id,
    ownerMain,
    mainProjectId,
    'scan-pending.xyz',
  );
  await createBimPointCloud(db, tenantMain.id, ownerMain, mainProjectId, {
    fileId: cloudPendingFile,
    name: 'Topographic scan pending',
  });

  const renderReady = await createBimProgressRender(db, tenantMain.id, ownerMain, mainProjectId, {
    name: 'January progress',
    startDate: jan(1),
    endDate: jan(31),
    frameCount: 8,
  });
  const renderReadyFile = await createCleanFile(
    tenantMain.id,
    ownerMain,
    mainProjectId,
    'render-ready.gif',
  );
  await completeBimProgressRender(
    db,
    tenantMain.id,
    ownerMain,
    mainProjectId,
    renderReady.id,
    renderReadyFile,
  );
  const renderFailed = await createBimProgressRender(db, tenantMain.id, ownerMain, mainProjectId, {
    name: 'February progress',
    startDate: jan(1),
    endDate: jan(28),
    frameCount: 4,
  });
  await failBimProgressRender(
    db,
    tenantMain.id,
    ownerMain,
    mainProjectId,
    renderFailed.id,
    'Render fixture failure',
  );
  await createBimProgressRender(db, tenantMain.id, ownerMain, mainProjectId, {
    name: 'March progress',
    startDate: jan(1),
    endDate: jan(31),
    frameCount: 2,
  });

  // Finance tenant: committed > executed > paid, negative variance/position,
  // plus an EUR project with no certified work (missing executed currency).
  const finStakeholder = await createStakeholder(db, tenantFin.id, ownerFin, {
    code: `FSTK-${runId}`,
    name: 'Fin contractor',
    type: 'contractor',
  });
  const finProject = await createProject(db, tenantFin.id, ownerFin, {
    code: `DB-FIN-${runId}`,
    name: 'Dashboard branches finance project',
    status: 'execution',
    budget: '100.0000',
    currency: 'MAD',
    plannedEndDate: daysFromNow(365),
  });
  finProjectId = finProject.id;
  await createProject(db, tenantFin.id, ownerFin, {
    code: `DB-FINEUR-${runId}`,
    name: 'Dashboard branches EUR project',
    status: 'execution',
    budget: '500.0000',
    currency: 'EUR',
    plannedEndDate: daysFromNow(365),
  });
  await createContract(db, tenantFin.id, ownerFin, finProjectId, {
    stakeholderId: finStakeholder.id,
    reference: `DB-CT-${runId}`,
    title: 'Finance works contract',
    type: 'works',
    amount: '300.0000',
    currency: 'MAD',
    startDate: jan(1),
    status: 'active',
  });
  const finCertId = await createCertifiedCertification(
    tenantFin.id,
    ownerFin,
    finProjectId,
    `DBFIN-${runId}`,
    '250.0000',
  );
  const finStatement = await createStatement(db, tenantFin.id, ownerFin, finProjectId, {
    reference: `DB-ST-${runId}`,
    periodStart: jan(1),
    periodEnd: jan(31),
    retentionRate: '0',
    discountAmount: '0',
    certificationIds: [finCertId],
  });
  await transitionStatement(db, tenantFin.id, ownerFin, finProjectId, finStatement.id, 'submitted');
  const finInvoice = await createInvoice(db, tenantFin.id, ownerFin, finProjectId, {
    stakeholderId: finStakeholder.id,
    statementId: finStatement.id,
    reference: `DB-INV-${runId}`,
    title: 'Finance invoice',
    invoiceDate: jan(31),
    amount: '250.0000',
    currency: 'MAD',
  });
  await createPayment(db, tenantFin.id, ownerFin, finProjectId, {
    invoiceId: finInvoice.id,
    reference: `DB-PAY-${runId}`,
    paymentDate: jan(31),
    amount: '100.0000',
    currency: 'MAD',
    method: 'bank_transfer',
  });

  // Overrun tenant: certified work (250) exceeds the whole budget (100).
  const overProject = await createProject(db, tenantOver.id, ownerOver, {
    code: `DB-OVER-${runId}`,
    name: 'Dashboard branches overrun project',
    status: 'execution',
    budget: '100.0000',
    currency: 'MAD',
    plannedEndDate: daysFromNow(365),
  });
  await createCertifiedCertification(
    tenantOver.id,
    ownerOver,
    overProject.id,
    `DBOVER-${runId}`,
    '250.0000',
  );
});

afterAll(async () => {
  await db.close();
});

describe('dashboard branches on an empty project', () => {
  it('returns zeroed quality and document dashboards with empty groups', async () => {
    const quality = await getQualityDashboard(db, tenantMain.id, ownerMain, emptyProjectId);
    expect(quality).toMatchObject({
      checksTotal: 0,
      checksCompleted: 0,
      checksPending: 0,
      checksFailed: 0,
      checksPassed: 0,
      nonConformitiesOpen: 0,
      nonConformitiesClosed: 0,
      snagsTotal: 0,
      snagsOpen: 0,
      snagsRaised: 0,
      snagsVerified: 0,
      snagsClosed: 0,
      snagsOverdue: 0,
      snagClosureRate: 0,
      qualityIndex: 0,
    });
    expect(quality.snagsByLot).toEqual([]);
    expect(quality.snagsByBuilding).toEqual([]);
    expect(quality.snagsByCompany).toEqual([]);

    const documents = await getDocumentDashboard(db, tenantMain.id, ownerMain, emptyProjectId);
    expect(documents).toMatchObject({
      documentsTotal: 0,
      plansTotal: 0,
      plansApproved: 0,
      plansObsolete: 0,
      documentsInReview: 0,
      documentsMissingVersion: 0,
      reportsProduced: 0,
      minutesRecorded: 0,
      correspondenceIncoming: 0,
      correspondenceOutgoing: 0,
    });
    expect(documents.byType).toEqual([]);
    expect(documents.byStatus).toEqual([]);
  });

  it('returns zeroed architecture, field and resources dashboards', async () => {
    const architecture = await getArchitectureDashboard(
      db,
      tenantMain.id,
      ownerMain,
      emptyProjectId,
    );
    expect(architecture).toMatchObject({
      projectsInDesign: 1,
      plansTotal: 0,
      plansInProduction: 0,
      plansSubmittedForReview: 0,
      plansApproved: 0,
      plansRejected: 0,
      plansAwaitingRevision: 0,
      revisionsCount: 0,
      designedArea: 0,
      designProgress: 0,
      coordinationAlerts: 0,
    });

    const field = await getFieldDashboard(db, tenantMain.id, ownerMain, emptyProjectId);
    expect(field).toMatchObject({
      physicalProgress: 0,
      activitiesTotal: 0,
      activitiesInProgress: 0,
      activitiesStopped: 0,
      activitiesNotStarted: 0,
      activitiesCompleted: 0,
      zonesRequiringInspection: 0,
    });
    expect(field.progressByBuilding).toEqual([]);
    expect(field.progressByFloor).toEqual([]);
    expect(field.progressByRoom).toEqual([]);
    expect(field.progressByLot).toEqual([]);

    const resources = await getResourcesDashboard(db, tenantMain.id, ownerMain, emptyProjectId);
    expect(resources).toMatchObject({
      workforcePresent: 0,
      workforceExpected: 0,
      companiesMobilized: 0,
      equipmentTotal: 0,
      equipmentAvailable: 0,
      equipmentReadiness: 0,
      deliveriesIncoming: 0,
      deliveriesExpected: 0,
      materialsMissing: 0,
      teamProductivity: 0,
      futureResourceNeeds: 0,
    });
  });

  it('returns zeroed finance (null budget), technical and BIM dashboards', async () => {
    const finance = await getFinanceDashboard(db, tenantMain.id, ownerMain, emptyProjectId);
    expect(finance).toEqual({
      budget: '0.0000',
      committedAmount: '0.0000',
      executedAmount: '0.0000',
      paidAmount: '0.0000',
      variance: '0.0000',
      forecastExpenses: '0.0000',
      financialPosition: '0.0000',
      statementsSubmitted: 0,
      certificationsVerified: 0,
      certificationsPending: 0,
      certificationsRejected: 0,
      currency: 'MAD',
      generatedAt: expect.any(String),
    });

    const technical = await getTechnicalDashboard(db, tenantMain.id, ownerMain, emptyProjectId);
    expect(technical.progressByBucket).toEqual([
      { key: 'civil', label: 'Civil engineering', progress: 0, activities: 0, lots: 0 },
      { key: 'electrical', label: 'Electrical', progress: 0, activities: 0, lots: 0 },
      { key: 'hvac', label: 'HVAC', progress: 0, activities: 0, lots: 0 },
      { key: 'plumbing', label: 'Plumbing', progress: 0, activities: 0, lots: 0 },
      { key: 'vrd', label: 'VRD', progress: 0, activities: 0, lots: 0 },
      { key: 'equipment', label: 'Equipment', progress: 0, activities: 0, lots: 0 },
      { key: 'other', label: 'Other', progress: 0, activities: 0, lots: 0 },
    ]);
    expect(technical).toMatchObject({
      civilProgress: 0,
      electricalProgress: 0,
      hvacProgress: 0,
      plumbingProgress: 0,
      vrdProgress: 0,
      equipmentProgress: 0,
      technicalClashes: 0,
      criticalClashes: 0,
      missingTechnicalDocuments: 0,
      visasPending: 0,
      coordinationAlerts: 0,
      delayedTechnicalActivities: 0,
    });
    expect(technical.progressByLot).toEqual([]);

    const bim = await getBimDashboard(db, tenantMain.id, ownerMain, emptyProjectId);
    expect(bim).toMatchObject({
      modelsTotal: 0,
      modelsReady: 0,
      modelsProcessing: 0,
      modelsFailed: 0,
      elementsTotal: 0,
      elementsLinked: 0,
      linkRate: 0,
      fourDProgress: 0,
      elementsNotExecuted: 0,
      upcomingElements: 0,
      pointCloudsTotal: 0,
      pointCloudsReady: 0,
      progressRendersReady: 0,
      progressRendersProcessing: 0,
      progressRendersFailed: 0,
      clashesTotal: 0,
      clashesOpen: 0,
      clashesWithSnags: 0,
      clashResolutionRate: 0,
      digitalTwinIndex: 0,
    });
  });
});

describe('dashboard branches on a populated project', () => {
  it('aggregates quality counts and every snag grouping axis', async () => {
    const dashboard = await getQualityDashboard(db, tenantMain.id, ownerMain, mainProjectId);
    expect(dashboard).toMatchObject({
      checksTotal: 4,
      checksCompleted: 3,
      checksPending: 1,
      checksFailed: 2,
      checksPassed: 1,
      nonConformitiesOpen: 1,
      nonConformitiesClosed: 1,
      // 5 manual snags + 1 clash snag from the BIM fixtures.
      snagsTotal: 6,
      snagsOpen: 3,
      snagsRaised: 1,
      snagsVerified: 1,
      snagsClosed: 1,
      snagsOverdue: 1,
      snagClosureRate: 16.67,
      qualityIndex: 25,
    });
    expect(dashboard.snagsByLot.find((group) => group.id === lotCivil1Id)).toEqual({
      id: lotCivil1Id,
      name: 'Gros oeuvre beton',
      count: 2,
    });
    expect(dashboard.snagsByLot.find((group) => group.id === lotElectricalId)?.count).toBe(1);
    expect(dashboard.snagsByLot.find((group) => group.id === lotPlumbingId)?.count).toBe(1);
    expect(dashboard.snagsByLot.find((group) => group.id === lotHvacId)?.count).toBe(0);
    expect(dashboard.snagsByBuilding.find((group) => group.id === building1Id)).toEqual({
      id: building1Id,
      name: 'Main building',
      count: 3,
    });
    expect(dashboard.snagsByBuilding.find((group) => group.id === building2Id)?.count).toBe(1);
    expect(dashboard.snagsByCompany).toEqual([
      { id: stakeholderId, name: 'Facade contractor', count: 1 },
    ]);
  });

  it('aggregates duration-weighted field progress by building, floor, room and lot', async () => {
    const dashboard = await getFieldDashboard(db, tenantMain.id, ownerMain, mainProjectId);
    expect(dashboard).toMatchObject({
      physicalProgress: 52.94,
      activitiesTotal: 6,
      activitiesInProgress: 1,
      activitiesStopped: 2,
      activitiesNotStarted: 1,
      activitiesCompleted: 2,
      zonesRequiringInspection: 1,
    });
    const byId = (groups: typeof dashboard.progressByBuilding, id: string) =>
      groups.find((group) => group.id === id);
    expect(byId(dashboard.progressByBuilding, building1Id)).toMatchObject({
      progress: 75,
      activities: 4,
    });
    expect(byId(dashboard.progressByBuilding, building2Id)).toMatchObject({
      progress: 0,
      activities: 2,
    });
    expect(byId(dashboard.progressByFloor, floor1Id)).toMatchObject({
      progress: 85,
      activities: 3,
    });
    expect(byId(dashboard.progressByFloor, floor2Id)).toMatchObject({ progress: 0, activities: 2 });
    expect(byId(dashboard.progressByRoom, room1Id)).toMatchObject({
      progress: 81.25,
      activities: 2,
    });
    expect(byId(dashboard.progressByRoom, room2Id)).toMatchObject({ progress: 0, activities: 2 });
    expect(byId(dashboard.progressByLot, lotCivil1Id)).toMatchObject({
      progress: 100,
      activities: 1,
    });
    expect(byId(dashboard.progressByLot, lotCivil2Id)).toMatchObject({
      progress: 0,
      activities: 0,
    });
    expect(byId(dashboard.progressByLot, lotElectricalId)).toMatchObject({
      progress: 50,
      activities: 1,
    });
    expect(byId(dashboard.progressByLot, lotHvacId)).toMatchObject({ progress: 0, activities: 0 });
    expect(byId(dashboard.progressByLot, lotPlumbingId)).toMatchObject({
      progress: 100,
      activities: 1,
    });
    expect(byId(dashboard.progressByLot, lotVrdId)).toMatchObject({ progress: 25, activities: 1 });
    expect(byId(dashboard.progressByLot, lotEquipmentId)).toMatchObject({
      progress: 0,
      activities: 1,
    });
    expect(byId(dashboard.progressByLot, lotOtherId)).toMatchObject({ progress: 0, activities: 1 });
    expect(dashboard.progressByLot).toHaveLength(8);
  });

  it('aggregates the architecture dashboard from plans, visas, versions and rooms', async () => {
    const dashboard = await getArchitectureDashboard(db, tenantMain.id, ownerMain, mainProjectId);
    expect(dashboard).toMatchObject({
      projectsInDesign: 1,
      plansTotal: 4,
      plansInProduction: 1,
      plansSubmittedForReview: 0,
      plansApproved: 1,
      plansRejected: 1,
      plansAwaitingRevision: 1,
      revisionsCount: 2,
      designedArea: 125.5,
      designProgress: 25,
      coordinationAlerts: 1,
    });
  });

  it('aggregates the document dashboard by type and status', async () => {
    const dashboard = await getDocumentDashboard(db, tenantMain.id, ownerMain, mainProjectId);
    expect(dashboard).toMatchObject({
      documentsTotal: 10,
      plansTotal: 4,
      plansApproved: 1,
      plansObsolete: 1,
      documentsInReview: 2,
      documentsMissingVersion: 6,
      reportsProduced: 2,
      minutesRecorded: 1,
      correspondenceIncoming: 1,
      correspondenceOutgoing: 1,
    });
    const byId = new Map(dashboard.byType.map((group) => [group.id, group.count]));
    expect(byId.get('plan')).toBe(4);
    expect(byId.get('report')).toBe(2);
    expect(byId.get('correspondence')).toBe(2);
    expect(byId.get('minutes')).toBe(1);
    expect(byId.get('notice')).toBe(1);
    const byStatus = new Map(dashboard.byStatus.map((group) => [group.id, group.count]));
    expect(byStatus.get('draft')).toBe(5);
    expect(byStatus.get('approved')).toBe(1);
    expect(byStatus.get('rejected')).toBe(1);
    expect(byStatus.get('superseded')).toBe(1);
    expect(byStatus.get('in_review')).toBe(2);
  });

  it('aggregates resources across workforce windows, equipment and stock', async () => {
    const dashboard = await getResourcesDashboard(db, tenantMain.id, ownerMain, mainProjectId);
    expect(dashboard).toMatchObject({
      workforcePresent: 4,
      workforceExpected: 6,
      companiesMobilized: 1,
      equipmentTotal: 3,
      equipmentAvailable: 1,
      equipmentReadiness: 66.67,
      // Only the recent 'in' movement counts; the 40-day-old one is outside the window.
      deliveriesIncoming: 1,
      deliveriesExpected: 1,
      materialsMissing: 1,
      teamProductivity: 52.94,
      futureResourceNeeds: 3,
    });
  });

  it('classifies lots into every technical bucket and counts delayed technical work', async () => {
    const dashboard = await getTechnicalDashboard(db, tenantMain.id, ownerMain, mainProjectId);
    expect(dashboard).toMatchObject({
      civilProgress: 100,
      electricalProgress: 50,
      hvacProgress: 0,
      plumbingProgress: 100,
      vrdProgress: 25,
      equipmentProgress: 0,
      technicalClashes: 1,
      criticalClashes: 1,
      missingTechnicalDocuments: 2,
      visasPending: 1,
      // 1 critical clash + 1 delayed activity on a technical lot; the delayed
      // activity on the 'other' lot is excluded here (but counted as stopped in G04).
      coordinationAlerts: 2,
      delayedTechnicalActivities: 1,
    });
    const bucket = (key: string) => dashboard.progressByBucket.find((entry) => entry.key === key);
    expect(bucket('civil')).toMatchObject({ progress: 100, activities: 1, lots: 2 });
    expect(bucket('electrical')).toMatchObject({ progress: 50, activities: 1, lots: 1 });
    expect(bucket('hvac')).toMatchObject({ progress: 0, activities: 0, lots: 1 });
    expect(bucket('plumbing')).toMatchObject({ progress: 100, activities: 1, lots: 1 });
    expect(bucket('vrd')).toMatchObject({ progress: 25, activities: 1, lots: 1 });
    expect(bucket('equipment')).toMatchObject({ progress: 0, activities: 1, lots: 1 });
    expect(bucket('other')).toMatchObject({ progress: 0, activities: 1, lots: 1 });
    expect(dashboard.progressByLot).toHaveLength(8);
    expect(dashboard.progressByLot.find((lot) => lot.id === lotCivil1Id)).toMatchObject({
      progress: 100,
      activities: 1,
    });
    expect(dashboard.progressByLot.find((lot) => lot.id === lotCivil2Id)).toMatchObject({
      progress: 0,
      activities: 0,
    });
  });

  it('aggregates the BIM dashboard across models, links, clashes, clouds and renders', async () => {
    const dashboard = await getBimDashboard(db, tenantMain.id, ownerMain, mainProjectId);
    expect(dashboard).toMatchObject({
      modelsTotal: 4,
      modelsReady: 2,
      modelsProcessing: 1,
      modelsFailed: 1,
      elementsTotal: 4,
      elementsLinked: 3,
      linkRate: 75,
      fourDProgress: 50,
      elementsNotExecuted: 3,
      upcomingElements: 1,
      pointCloudsTotal: 2,
      pointCloudsReady: 1,
      progressRendersReady: 1,
      progressRendersProcessing: 1,
      progressRendersFailed: 1,
      clashesTotal: 2,
      clashesOpen: 1,
      clashesWithSnags: 1,
      clashResolutionRate: 50,
      digitalTwinIndex: 60,
    });
  });
});

describe('dashboard branches for finance and general money handling', () => {
  it('renders negative variance and position when committed and executed exceed budget', async () => {
    const dashboard = await getFinanceDashboard(db, tenantFin.id, ownerFin, finProjectId);
    expect(dashboard).toEqual({
      budget: '100.0000',
      committedAmount: '300.0000',
      executedAmount: '250.0000',
      paidAmount: '100.0000',
      variance: '-200.0000',
      forecastExpenses: '300.0000',
      financialPosition: '-150.0000',
      statementsSubmitted: 1,
      certificationsVerified: 1,
      certificationsPending: 0,
      certificationsRejected: 0,
      currency: 'MAD',
      generatedAt: expect.any(String),
    });
  });

  it('treats a currency without certified work as zero executed in the general dashboard', async () => {
    const dashboard = await getGeneralDashboard(db, tenantFin.id, ownerFin);
    expect(dashboard).toMatchObject({
      projectsTotal: 2,
      activeProjects: 2,
      suspendedProjects: 0,
      completedProjects: 0,
      averageProgress: 0,
      lateProjects: 0,
      stakeholdersCount: 1,
      openSnags: 0,
      snagClosureRate: 0,
      performanceIndex: 40,
    });
    expect(dashboard.financialByCurrency).toEqual([
      { currency: 'EUR', budget: '500.0000', executed: '0.0000', position: '500.0000' },
      { currency: 'MAD', budget: '100.0000', executed: '250.0000', position: '-150.0000' },
    ]);
  });

  it('drops financial health to zero when executed work overruns the budget', async () => {
    const dashboard = await getGeneralDashboard(db, tenantOver.id, ownerOver);
    expect(dashboard).toMatchObject({
      projectsTotal: 1,
      activeProjects: 1,
      suspendedProjects: 0,
      completedProjects: 0,
      averageProgress: 0,
      lateProjects: 0,
      stakeholdersCount: 0,
      openSnags: 0,
      snagClosureRate: 0,
      // deadlineHealth 100 contributes 20; every other component is 0.
      performanceIndex: 20,
    });
    expect(dashboard.financialByCurrency).toEqual([
      { currency: 'MAD', budget: '100.0000', executed: '250.0000', position: '-150.0000' },
    ]);
  });

  it('defaults deadline and financial health to 100 for a tenant without projects', async () => {
    const dashboard = await getGeneralDashboard(db, tenantEmpty.id, ownerEmpty);
    expect(dashboard).toMatchObject({
      projectsTotal: 0,
      activeProjects: 0,
      suspendedProjects: 0,
      completedProjects: 0,
      averageProgress: 0,
      lateProjects: 0,
      stakeholdersCount: 0,
      openSnags: 0,
      snagClosureRate: 0,
      // deadlineHealth (100) and financialHealth (100) each contribute 20.
      performanceIndex: 40,
    });
    expect(dashboard.financialByCurrency).toEqual([]);
    expect(dashboard.generatedAt).toBeTruthy();
  });
});
