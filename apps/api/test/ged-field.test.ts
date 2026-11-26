import type { INestApplication } from '@nestjs/common';
import { createHash } from 'node:crypto';
import ExcelJS from 'exceljs';
import { chromium } from 'playwright';
import type supertest from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { StorageService } from '../src/storage/storage.service.js';
import { quarantineKeyForCleanKey } from '../src/storage/storage-keys.js';
import {
  registerUserWithTotp,
  startTestApp,
  uniqueRunId,
  type RegisteredUser,
  type TestAgent,
} from './support.js';

const runId = uniqueRunId();

interface TenantFixture {
  readonly agent: TestAgent;
  readonly user: RegisteredUser;
  readonly tenantId: string;
}

let app: INestApplication;
let alpha: TenantFixture;
let beta: TenantFixture;
let projectId: string;
let documentId: string;
let documentVersionId: string;
let snagId: string;
let meetingId: string;
let decisionId: string;

function binaryParser(
  response: supertest.Response,
  callback: (error: Error | null, body?: Buffer) => void,
): void {
  const chunks: Buffer[] = [];
  response.on('data', (chunk: Buffer) => chunks.push(chunk));
  response.on('end', () => callback(null, Buffer.concat(chunks)));
}

async function loadWorkbook(response: { readonly body: unknown }): Promise<ExcelJS.Worksheet> {
  const workbook = new ExcelJS.Workbook();
  const input = response.body as unknown as Parameters<typeof workbook.xlsx.load>[0];
  await workbook.xlsx.load(input);
  const sheet = workbook.worksheets[0];
  if (!sheet) {
    throw new Error('Export workbook has no worksheet');
  }
  return sheet;
}

function sheetText(sheet: ExcelJS.Worksheet): string {
  return sheet
    .getSheetValues()
    .flat()
    .filter((value) => value !== null && value !== undefined)
    .map((value) => String(value))
    .join('\n');
}

async function createTenant(
  agent: TestAgent,
  input: { readonly name: string; readonly slug: string; readonly currency: string },
): Promise<string> {
  const response = await agent
    .post('/api/v1/tenants')
    .send({
      name: input.name,
      slug: input.slug,
      defaultLocale: 'fr',
      currency: input.currency,
      timezone: 'Africa/Casablanca',
    })
    .expect(201);
  return response.body.tenant.id as string;
}

async function createProject(agent: TestAgent, tenantId: string, code: string): Promise<string> {
  const response = await agent
    .post(`/api/v1/tenants/${tenantId}/projects`)
    .send({ code, name: `GED project ${code}`, status: 'execution' })
    .expect(201);
  return response.body.project.id as string;
}

async function uploadCleanFile(
  fixture: TenantFixture,
  project: string,
  input: { readonly name: string; readonly contentType: string; readonly content: Buffer },
): Promise<string> {
  const init = await fixture.agent
    .post(`/api/v1/tenants/${fixture.tenantId}/projects/${project}/files`)
    .send({
      originalName: input.name,
      contentType: input.contentType,
      sizeBytes: input.content.length,
    })
    .expect(201);

  const fileId = init.body.file.id as string;
  const upload = init.body.upload as {
    readonly url: string;
    readonly method: 'PUT';
    readonly headers: Record<string, string>;
  };

  const pushed = await fetch(upload.url, {
    method: upload.method,
    headers: upload.headers,
    body: new Uint8Array(input.content),
  });
  expect(pushed.status).toBe(204);

  const checksum = createHash('sha256').update(input.content).digest('hex');
  const complete = await fixture.agent
    .post(`/api/v1/tenants/${fixture.tenantId}/projects/${project}/files/${fileId}/complete`)
    .send({ checksumSha256: checksum })
    .expect(201);

  expect(complete.body.file.scanStatus).toBe('clean');
  expect(complete.body.file.checksumSha256).toBe(checksum);
  return fileId;
}

beforeAll(async () => {
  app = await startTestApp();

  const alphaUser = await registerUserWithTotp(app, {
    email: `ged-alpha-${runId}@p01.test`,
    name: 'GED Alpha Owner',
    ip: '10.40.0.1',
  });
  alpha = {
    agent: alphaUser.agent,
    user: alphaUser.user,
    tenantId: await createTenant(alphaUser.agent, {
      name: `GED Alpha ${runId}`,
      slug: `ged-alpha-${runId}`,
      currency: 'MAD',
    }),
  };
  projectId = await createProject(alpha.agent, alpha.tenantId, `GED-${runId}`);

  const betaUser = await registerUserWithTotp(app, {
    email: `ged-beta-${runId}@p01.test`,
    name: 'GED Beta Owner',
    ip: '10.40.0.2',
  });
  beta = {
    agent: betaUser.agent,
    user: betaUser.user,
    tenantId: await createTenant(betaUser.agent, {
      name: `GED Beta ${runId}`,
      slug: `ged-beta-${runId}`,
      currency: 'EUR',
    }),
  };
  await createProject(beta.agent, beta.tenantId, `GED-B-${runId}`);
});

afterAll(async () => {
  await app.close();
});

describe('document GED lifecycle', () => {
  it('keeps an upload in quarantine until the scan promotes it to the clean prefix', async () => {
    const storage = app.get(StorageService);
    const content = Buffer.from(`%PDF-1.7 quarantine ${runId}\n`, 'utf8');

    const init = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/files`)
      .send({
        originalName: 'quarantine.pdf',
        contentType: 'application/pdf',
        sizeBytes: content.length,
      })
      .expect(201);

    const fileId = init.body.file.id as string;
    const cleanKey = init.body.file.storageKey as string;
    const quarantineKey = quarantineKeyForCleanKey(cleanKey);
    expect(cleanKey).toContain(`/project/${projectId}/files/`);
    expect(quarantineKey).toContain(`/quarantine/${projectId}/files/`);

    const upload = init.body.upload as {
      readonly url: string;
      readonly method: 'PUT';
      readonly headers: Record<string, string>;
    };
    const pushed = await fetch(upload.url, {
      method: upload.method,
      headers: upload.headers,
      body: new Uint8Array(content),
    });
    expect(pushed.status).toBe(204);

    expect(await storage.headObject(quarantineKey)).not.toBeNull();
    expect(await storage.headObject(cleanKey)).toBeNull();

    const checksum = createHash('sha256').update(content).digest('hex');
    const complete = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/files/${fileId}/complete`)
      .send({ checksumSha256: checksum })
      .expect(201);
    expect(complete.body.file.scanStatus).toBe('clean');

    expect(await storage.headObject(quarantineKey)).toBeNull();
    expect(await storage.headObject(cleanKey)).not.toBeNull();

    const download = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/files/${fileId}/download`)
      .expect(200);
    const fetched = await fetch(download.body.download.url as string);
    expect(fetched.status).toBe(200);
    expect(Buffer.from(await fetched.arrayBuffer()).equals(content)).toBe(true);
  });

  it('uploads, scans, versions, visas and archives a document with audit entries', async () => {
    const fileId = await uploadCleanFile(alpha, projectId, {
      name: 'plan-rdc.pdf',
      contentType: 'application/pdf',
      content: Buffer.from(`%PDF-1.7 plan ${runId}\n`, 'utf8'),
    });

    const created = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/documents`)
      .send({
        code: `PLAN-${runId}`,
        title: 'Plan rez-de-chaussée',
        type: 'plan',
        discipline: 'architecture',
        planType: 'floor_plan',
      })
      .expect(201);

    documentId = created.body.document.id as string;
    expect(created.body.document.status).toBe('draft');
    expect(created.body.document.currentVersionId).toBeNull();

    const version = await alpha.agent
      .post(
        `/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/documents/${documentId}/versions`,
      )
      .send({ fileId, revision: 'A', notes: 'First issue' })
      .expect(201);

    documentVersionId = version.body.version.id as string;
    expect(version.body.version.fileId).toBe(fileId);

    const fileRecord = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/files/${fileId}`)
      .expect(200);
    const checksumSha256 = fileRecord.body.file.checksumSha256 as string;
    expect(checksumSha256).toHaveLength(64);

    const withVersion = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/documents/${documentId}`)
      .expect(200);
    expect(withVersion.body.document.currentVersionId).toBe(documentVersionId);
    expect(withVersion.body.document.status).toBe('in_review');
    expect(withVersion.body.document.versions).toHaveLength(1);

    const visa = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/documents/${documentId}/visas`)
      .send({ documentVersionId, decision: 'approved', comment: 'Bonne exécution' })
      .expect(201);
    expect(visa.body.visa.decision).toBe('approved');
    expect(visa.body.visa.fileChecksumSha256).toBe(checksumSha256);

    const duplicateVisa = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/documents/${documentId}/visas`)
      .send({ documentVersionId, decision: 'rejected' })
      .expect(409);
    expect(duplicateVisa.body.error.code).toBe('VISA_ALREADY_RECORDED');

    const approved = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/documents/${documentId}`)
      .expect(200);
    expect(approved.body.document.status).toBe('approved');

    const archived = await alpha.agent
      .delete(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/documents/${documentId}`)
      .send({ reason: 'Superseded by revision B' })
      .expect(200);
    expect(archived.body.document.status).toBe('archived');

    const audit = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/audit`)
      .query({ page: 1, pageSize: 100 })
      .expect(200);
    const actions = (audit.body.items as ReadonlyArray<{ action: string }>).map(
      (entry) => entry.action,
    );
    expect(actions).toContain('document.created');
    expect(actions).toContain('document.version_created');
    expect(actions).toContain('document.visa_recorded');
    expect(actions).toContain('document.archived');
  });

  it('rejects a file whose content does not match its declared type', async () => {
    const content = Buffer.from('This is not a PDF payload', 'utf8');
    const init = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/files`)
      .send({
        originalName: 'fake.pdf',
        contentType: 'application/pdf',
        sizeBytes: content.length,
      })
      .expect(201);

    const fileId = init.body.file.id as string;
    const upload = init.body.upload as {
      readonly url: string;
      readonly method: 'PUT';
      readonly headers: Record<string, string>;
    };
    const pushed = await fetch(upload.url, {
      method: upload.method,
      headers: upload.headers,
      body: new Uint8Array(content),
    });
    expect(pushed.status).toBe(204);

    const rejected = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/files/${fileId}/complete`)
      .send({})
      .expect(415);
    expect(rejected.body.error.code).toBe('FILE_TYPE_MISMATCH');

    const record = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/files/${fileId}`)
      .expect(200);
    expect(record.body.file.scanStatus).toBe('failed');
    expect(record.body.file.scanMessage).toContain('File signature rejected');
  });

  it('rejects a document version built from an unscanned file', async () => {
    const init = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/files`)
      .send({ originalName: 'unscanned.pdf', contentType: 'application/pdf', sizeBytes: 10 })
      .expect(201);

    const created = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/documents`)
      .send({ code: `PLAN-UNSCANNED-${runId}`, title: 'Unscanned plan', type: 'plan' })
      .expect(201);

    const response = await alpha.agent
      .post(
        `/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/documents/${
          created.body.document.id as string
        }/versions`,
      )
      .send({ fileId: init.body.file.id as string, revision: 'A' })
      .expect(409);
    expect(response.body.error.code).toBe('FILE_NOT_CLEAN');
  });

  it('keeps documents isolated between tenants', async () => {
    const forbidden = await beta.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/documents`)
      .expect(403);
    expect(forbidden.body.error.code).toBe('MEMBERSHIP_NOT_FOUND');

    const hidden = await beta.agent
      .get(`/api/v1/tenants/${beta.tenantId}/projects/${projectId}/documents`)
      .expect(404);
    expect(hidden.body.error.code).toBe('PROJECT_NOT_FOUND');
  });
});

describe('field quality workflow', () => {
  it('requires a proof photo before closing a réserve', async () => {
    const created = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/snags`)
      .send({
        reference: `RES-${runId}`,
        title: 'Fissure sur voile axe B',
        description: 'Fissure non traversante détectée lors de la visite',
        priority: 'high',
        dueDate: new Date(Date.now() + 7 * 86_400_000).toISOString(),
      })
      .expect(201);
    snagId = created.body.snag.id as string;
    expect(created.body.snag.status).toBe('open');

    const raised = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/snags/${snagId}/transition`)
      .send({ status: 'raised', note: 'Transmise à l’entreprise' })
      .expect(201);
    expect(raised.body.snag.status).toBe('raised');

    const prematureClose = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/snags/${snagId}/transition`)
      .send({ status: 'closed' })
      .expect(409);
    expect(prematureClose.body.error.code).toBe('SNAG_PROOF_REQUIRED');

    const proofFileId = await uploadCleanFile(alpha, projectId, {
      name: 'preuve-levée.jpg',
      contentType: 'image/jpeg',
      content: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]),
    });

    const photo = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/photos`)
      .send({
        fileId: proofFileId,
        snagId,
        role: 'proof',
        caption: 'Réserve levée et contrôlée',
      })
      .expect(201);
    expect(photo.body.photo.role).toBe('proof');

    const closed = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/snags/${snagId}/transition`)
      .send({ status: 'closed', note: 'Levée vérifiée sur site' })
      .expect(201);
    expect(closed.body.snag.status).toBe('closed');
    expect(closed.body.snag.closedAt).not.toBeNull();
  });

  it('tracks quality checks and closes non-conformities', async () => {
    const check = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/quality-checks`)
      .send({
        reference: `QC-${runId}`,
        title: 'Contrôle ferraillage semelle S1',
        status: 'completed',
        result: 'fail',
        checkedAt: new Date().toISOString(),
        checklist: [
          { label: 'Enrobage conforme', result: 'fail', comment: 'Enrobage insuffisant' },
          { label: 'Espacement conforme', result: 'pass' },
        ],
      })
      .expect(201);
    const qualityCheckId = check.body.qualityCheck.id as string;
    expect(check.body.qualityCheck.result).toBe('fail');
    expect(check.body.qualityCheck.closedAt).toBeNull();

    const closed = await alpha.agent
      .post(
        `/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/quality-checks/${qualityCheckId}/close`,
      )
      .expect(201);
    expect(closed.body.qualityCheck.closedAt).not.toBeNull();

    const dashboard = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/dashboard/quality`)
      .expect(200);
    const quality = dashboard.body.dashboard as {
      checksTotal: number;
      checksCompleted: number;
      nonConformitiesClosed: number;
      snagsTotal: number;
      snagsClosed: number;
      snagClosureRate: number;
      qualityIndex: number;
      snagsByLot: ReadonlyArray<{ name: string }>;
    };
    expect(quality.checksTotal).toBeGreaterThanOrEqual(1);
    expect(quality.checksCompleted).toBeGreaterThanOrEqual(1);
    expect(quality.nonConformitiesClosed).toBeGreaterThanOrEqual(1);
    expect(quality.snagsTotal).toBeGreaterThanOrEqual(1);
    expect(quality.snagsClosed).toBeGreaterThanOrEqual(1);
    expect(quality.snagClosureRate).toBeGreaterThan(0);
    expect(quality.qualityIndex).toBeGreaterThanOrEqual(0);
    expect(quality.qualityIndex).toBeLessThanOrEqual(100);
    expect(Array.isArray(quality.snagsByLot)).toBe(true);
  });

  it('records laboratory tests, locks completed results and keeps them tenant-scoped', async () => {
    const created = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/lab-tests`)
      .send({
        reference: `LAB-${runId}`,
        title: 'Concrete cube compressive strength',
        testType: 'concrete',
        sampleReference: 'S-01',
        sampledAt: '2026-02-01',
        testedAt: '2026-02-03',
        result: 'pending',
        measurements: [
          {
            label: 'Compressive strength',
            value: '32.5',
            unit: 'MPa',
            requirement: '>= 25 MPa',
            compliant: true,
          },
        ],
      })
      .expect(201);
    const labTestId = created.body.labTest.id as string;
    expect(created.body.labTest.testType).toBe('concrete');
    expect(created.body.labTest.measurements[0].value).toBe('32.5');

    const listed = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/lab-tests`)
      .query({ testType: 'concrete', search: `LAB-${runId}` })
      .expect(200);
    expect(listed.body.total).toBe(1);
    expect(listed.body.items[0].id).toBe(labTestId);

    const updated = await alpha.agent
      .patch(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/lab-tests/${labTestId}`)
      .send({ result: 'pass' })
      .expect(200);
    expect(updated.body.labTest.result).toBe('pass');

    const locked = await alpha.agent
      .delete(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/lab-tests/${labTestId}`)
      .expect(409);
    expect(locked.body.error.code).toBe('LAB_TEST_LOCKED');

    const pending = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/lab-tests`)
      .send({
        reference: `LAB-PENDING-${runId}`,
        title: 'Soil compaction sample',
        testType: 'soil',
        result: 'pending',
      })
      .expect(201);
    await alpha.agent
      .delete(
        `/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/lab-tests/${
          pending.body.labTest.id as string
        }`,
      )
      .expect(200);

    const forbidden = await beta.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/lab-tests`)
      .expect(403);
    expect(forbidden.body.error.code).toBe('MEMBERSHIP_NOT_FOUND');
  });

  it('groups réserves by responsible company', async () => {
    const companyProjectId = await createProject(alpha.agent, alpha.tenantId, `GED-COMP-${runId}`);
    const stakeholder = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/stakeholders`)
      .send({
        code: `SN-COMP-${runId}`,
        name: 'Alpha façades',
        type: 'subcontractor',
      })
      .expect(201);
    const stakeholderId = stakeholder.body.stakeholder.id as string;

    const created = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${companyProjectId}/snags`)
      .send({
        reference: `RES-COMP-${runId}`,
        title: 'Enduit façade nord',
        priority: 'medium',
        stakeholderId,
      })
      .expect(201);
    expect(created.body.snag.stakeholderId).toBe(stakeholderId);

    const filtered = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${companyProjectId}/snags`)
      .query({ stakeholderId })
      .expect(200);
    expect(filtered.body.total).toBe(1);
    expect(filtered.body.items[0].id).toBe(created.body.snag.id);

    const dashboard = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${companyProjectId}/dashboard/quality`)
      .expect(200);
    const groups = dashboard.body.dashboard.snagsByCompany as ReadonlyArray<{
      id: string;
      name: string;
      count: number;
    }>;
    expect(groups.some((group) => group.id === stakeholderId && group.count >= 1)).toBe(true);
  });
});

describe('collaboration workflow', () => {
  it('creates a meeting, records a decision and generates an assigned task', async () => {
    const meeting = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/meetings`)
      .send({
        reference: `REU-${runId}`,
        title: 'Réunion de coordination hebdomadaire',
        type: 'site',
        status: 'held',
        scheduledAt: new Date().toISOString(),
        location: 'Base vie',
        agenda: 'Avancement, réserves et planning',
      })
      .expect(201);
    meetingId = meeting.body.meeting.id as string;
    expect(meeting.body.meeting.status).toBe('held');

    const decision = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/decisions`)
      .send({
        reference: `DEC-${runId}`,
        title: 'Reprendre le ferraillage de la semelle S1',
        description: 'Reprise conformément à la note de calcul',
        meetingId,
        ownerId: alpha.user.id,
        dueDate: new Date(Date.now() + 3 * 86_400_000).toISOString(),
        task: {
          assigneeId: alpha.user.id,
          dueDate: new Date(Date.now() + 3 * 86_400_000).toISOString(),
          priority: 'high',
        },
      })
      .expect(201);

    decisionId = decision.body.decision.id as string;
    const tasks = decision.body.decision.tasks as ReadonlyArray<{
      id: string;
      status: string;
      source: string;
      assigneeId: string;
    }>;
    expect(tasks).toHaveLength(1);
    expect(tasks[0]?.status).toBe('todo');
    expect(tasks[0]?.source).toBe('decision');
    expect(tasks[0]?.assigneeId).toBe(alpha.user.id);

    const detail = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/decisions/${decisionId}`)
      .expect(200);
    expect(detail.body.decision.tasks).toHaveLength(1);

    const taskList = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/tasks`)
      .query({ page: 1, pageSize: 10, assigneeId: alpha.user.id, status: 'todo' })
      .expect(200);
    expect(taskList.body.total).toBeGreaterThanOrEqual(1);

    const completed = await alpha.agent
      .post(
        `/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/tasks/${
          tasks[0]?.id as string
        }/complete`,
      )
      .expect(201);
    expect(completed.body.task.status).toBe('done');
    expect(completed.body.task.completedAt).not.toBeNull();
  });

  it('exposes the G06 documentary dashboard from real aggregates', async () => {
    const approvedFileId = await uploadCleanFile(alpha, projectId, {
      name: 'plan-etage.pdf',
      contentType: 'application/pdf',
      content: Buffer.from(`%PDF-1.7 approved plan ${runId}\n`, 'utf8'),
    });
    const created = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/documents`)
      .send({
        code: `PLAN-APPROVED-${runId}`,
        title: 'Plan étage courant',
        type: 'plan',
        planType: 'floor_plan',
      })
      .expect(201);
    const approvedDocumentId = created.body.document.id as string;
    const version = await alpha.agent
      .post(
        `/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/documents/${approvedDocumentId}/versions`,
      )
      .send({ fileId: approvedFileId, revision: 'A' })
      .expect(201);
    await alpha.agent
      .post(
        `/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/documents/${approvedDocumentId}/visas`,
      )
      .send({ documentVersionId: version.body.version.id, decision: 'approved' })
      .expect(201);

    const dashboard = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/dashboard/documents`)
      .expect(200);
    const documents = dashboard.body.dashboard as {
      documentsTotal: number;
      plansTotal: number;
      plansApproved: number;
      minutesRecorded: number;
      byType: ReadonlyArray<{ id: string; count: number }>;
    };
    expect(documents.documentsTotal).toBeGreaterThanOrEqual(2);
    expect(documents.plansTotal).toBeGreaterThanOrEqual(2);
    expect(documents.plansApproved).toBeGreaterThanOrEqual(1);
    expect(documents.byType.some((group) => group.id === 'plan' && group.count >= 2)).toBe(true);
  });

  it('exposes the G02 architecture dashboard from plan versions and visas', async () => {
    const approvedFileId = await uploadCleanFile(alpha, projectId, {
      name: 'plan-g02-approved.pdf',
      contentType: 'application/pdf',
      content: Buffer.from(`%PDF-1.7 G02 approved plan ${runId}\n`, 'utf8'),
    });
    const approved = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/documents`)
      .send({
        code: `PLAN-G02-A-${runId}`,
        title: 'Plan architectural niveau 1',
        type: 'plan',
        planType: 'floor_plan',
      })
      .expect(201);
    const approvedId = approved.body.document.id as string;
    const approvedVersion = await alpha.agent
      .post(
        `/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/documents/${approvedId}/versions`,
      )
      .send({ fileId: approvedFileId, revision: 'A' })
      .expect(201);
    await alpha.agent
      .post(
        `/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/documents/${approvedId}/visas`,
      )
      .send({ documentVersionId: approvedVersion.body.version.id, decision: 'approved' })
      .expect(201);

    const rejectedFileId = await uploadCleanFile(alpha, projectId, {
      name: 'plan-g02-rejected.pdf',
      contentType: 'application/pdf',
      content: Buffer.from(`%PDF-1.7 G02 rejected plan ${runId}\n`, 'utf8'),
    });
    const rejected = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/documents`)
      .send({
        code: `PLAN-G02-R-${runId}`,
        title: 'Plan architectural niveau 2',
        type: 'plan',
        planType: 'floor_plan',
      })
      .expect(201);
    const rejectedId = rejected.body.document.id as string;
    const rejectedVersion = await alpha.agent
      .post(
        `/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/documents/${rejectedId}/versions`,
      )
      .send({ fileId: rejectedFileId, revision: 'A' })
      .expect(201);
    await alpha.agent
      .post(
        `/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/documents/${rejectedId}/visas`,
      )
      .send({ documentVersionId: rejectedVersion.body.version.id, decision: 'rejected' })
      .expect(201);

    const response = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/dashboard/architecture`)
      .expect(200);
    const dashboard = response.body.dashboard as {
      plansTotal: number;
      plansApproved: number;
      plansRejected: number;
      plansAwaitingRevision: number;
      revisionsCount: number;
      designProgress: number;
      coordinationAlerts: number;
    };
    expect(dashboard.plansTotal).toBeGreaterThanOrEqual(2);
    expect(dashboard.plansApproved).toBeGreaterThanOrEqual(1);
    expect(dashboard.plansRejected).toBeGreaterThanOrEqual(1);
    expect(dashboard.plansAwaitingRevision).toBeGreaterThanOrEqual(1);
    expect(dashboard.revisionsCount).toBeGreaterThanOrEqual(2);
    expect(dashboard.designProgress).toBeGreaterThan(0);
    expect(dashboard.coordinationAlerts).toBeGreaterThanOrEqual(1);

    const forbidden = await beta.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/dashboard/architecture`)
      .expect(403);
    expect(forbidden.body.error.code).toBe('MEMBERSHIP_NOT_FOUND');
  });
});

describe('data exports', () => {
  let pdfAvailable = false;

  beforeAll(async () => {
    try {
      const browser = await chromium.launch({ headless: true });
      await browser.close();
      pdfAvailable = true;
    } catch {
      pdfAvailable = false;
    }
  });

  it('exports documents to a localized Excel workbook and records an audit entry', async () => {
    const response = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/exports/documents`)
      .query({ format: 'xlsx', locale: 'fr' })
      .buffer(true)
      .parse(binaryParser)
      .expect(200);

    expect(response.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(response.headers['content-disposition']).toContain('attachment; filename="documents-');
    expect(Number(response.headers['x-export-rows'])).toBeGreaterThanOrEqual(2);

    const sheet = await loadWorkbook(response);
    const text = sheetText(sheet);
    expect(text).toContain('Documents et GED');
    expect(text).toContain('Référence');
    expect(text).toContain('Plan rez-de-chaussée');
    expect(text).toContain('Approuvé');

    const filtered = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/exports/documents`)
      .query({ format: 'xlsx', locale: 'en', type: 'minutes' })
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    expect(filtered.headers['x-export-rows']).toBe('0');
    expect(sheetText(await loadWorkbook(filtered))).toContain('No rows for this export.');

    const audit = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/audit`)
      .query({ page: 1, pageSize: 20 })
      .expect(200);
    const entries = audit.body.items as ReadonlyArray<{ action: string; resourceType: string }>;
    expect(
      entries.some(
        (entry) => entry.action === 'export.generated' && entry.resourceType === 'export',
      ),
    ).toBe(true);
  });

  it('exports réserves with Arabic headers and right-to-left layout', async () => {
    const response = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/exports/snags`)
      .query({ format: 'xlsx', locale: 'ar' })
      .buffer(true)
      .parse(binaryParser)
      .expect(200);

    expect(response.headers['x-export-rows']).toBe('1');
    const sheet = await loadWorkbook(response);
    expect((sheet.views[0] as { rightToLeft?: boolean } | undefined)?.rightToLeft).toBe(true);
    const text = sheetText(sheet);
    expect(text).toContain('التحفظات');
    expect(text).toContain('Fissure sur voile axe B');
    expect(text).toContain('مغلقة');
  });

  it('exports quality checks and tasks with English labels', async () => {
    for (const [resource, expected, header] of [
      ['quality-checks', 'Contrôle ferraillage semelle S1', 'Checklist items'],
      ['tasks', 'Reprendre le ferraillage de la semelle S1', 'Source'],
    ] as const) {
      const response = await alpha.agent
        .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/exports/${resource}`)
        .query({ format: 'xlsx', locale: 'en' })
        .buffer(true)
        .parse(binaryParser)
        .expect(200);
      expect(Number(response.headers['x-export-rows'])).toBeGreaterThanOrEqual(1);
      const text = sheetText(await loadWorkbook(response));
      expect(text).toContain(expected);
      expect(text).toContain(header);
    }
  });

  it('renders an Arabic PDF export', async (context) => {
    if (!pdfAvailable) {
      context.skip();
      return;
    }
    const response = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/exports/snags`)
      .query({ format: 'pdf', locale: 'ar' })
      .buffer(true)
      .parse(binaryParser)
      .expect(200);

    expect(response.headers['content-type']).toContain('application/pdf');
    expect(response.headers['content-disposition']).toContain('attachment; filename="snags-');
    const buffer = response.body as Buffer;
    expect(buffer.subarray(0, 4).toString('utf8')).toBe('%PDF');
    expect(buffer.length).toBeGreaterThan(1000);
  });

  it('denies cross-tenant exports', async () => {
    const forbidden = await beta.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${projectId}/exports/documents`)
      .expect(403);
    expect(forbidden.body.error.code).toBe('MEMBERSHIP_NOT_FOUND');

    const hidden = await beta.agent
      .get(`/api/v1/tenants/${beta.tenantId}/projects/${projectId}/exports/documents`)
      .expect(404);
    expect(hidden.body.error.code).toBe('PROJECT_NOT_FOUND');
  });
});
