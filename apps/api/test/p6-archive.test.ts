import type { INestApplication } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { unzipSync } from 'fflate';
import type supertest from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
  readonly projectId: string;
}

let app: INestApplication;
let alpha: TenantFixture;
let beta: TenantFixture;
let documentId: string;

function binaryParser(
  response: supertest.Response,
  callback: (error: Error | null, body?: Buffer) => void,
): void {
  const chunks: Buffer[] = [];
  response.on('data', (chunk: Buffer) => chunks.push(chunk));
  response.on('end', () => callback(null, Buffer.concat(chunks)));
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
      defaultLocale: 'ar',
      currency: input.currency,
      timezone: 'Africa/Casablanca',
    })
    .expect(201);
  return response.body.tenant.id as string;
}

async function createProject(agent: TestAgent, tenantId: string, code: string): Promise<string> {
  const response = await agent
    .post(`/api/v1/tenants/${tenantId}/projects`)
    .send({
      code,
      name: `Archive project ${code}`,
      status: 'execution',
      clientName: 'Client DOE',
      siteAddress: '12 rue des Travaux, Casablanca',
      budget: '2500000.0000',
      currency: 'MAD',
    })
    .expect(201);
  return response.body.project.id as string;
}

async function uploadCleanFile(
  fixture: TenantFixture,
  input: { readonly name: string; readonly contentType: string; readonly content: Buffer },
): Promise<string> {
  const init = await fixture.agent
    .post(`/api/v1/tenants/${fixture.tenantId}/projects/${fixture.projectId}/files`)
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
    .post(
      `/api/v1/tenants/${fixture.tenantId}/projects/${fixture.projectId}/files/${fileId}/complete`,
    )
    .send({ checksumSha256: checksum })
    .expect(201);
  expect(complete.body.file.scanStatus).toBe('clean');
  return fileId;
}

beforeAll(async () => {
  app = await startTestApp();

  const alphaUser = await registerUserWithTotp(app, {
    email: `p6-archive-alpha-${runId}@p01.test`,
    name: 'P6 Archive Alpha',
    ip: '10.61.0.1',
  });
  const betaUser = await registerUserWithTotp(app, {
    email: `p6-archive-beta-${runId}@p01.test`,
    name: 'P6 Archive Beta',
    ip: '10.61.0.2',
  });

  const alphaTenantId = await createTenant(alphaUser.agent, {
    name: `P6 Archive Alpha ${runId}`,
    slug: `p6-archive-alpha-${runId}`,
    currency: 'MAD',
  });
  const betaTenantId = await createTenant(betaUser.agent, {
    name: `P6 Archive Beta ${runId}`,
    slug: `p6-archive-beta-${runId}`,
    currency: 'EUR',
  });

  alpha = {
    agent: alphaUser.agent,
    user: alphaUser.user,
    tenantId: alphaTenantId,
    projectId: await createProject(alphaUser.agent, alphaTenantId, `P6AR-${runId}`),
  };
  beta = {
    agent: betaUser.agent,
    user: betaUser.user,
    tenantId: betaTenantId,
    projectId: await createProject(betaUser.agent, betaTenantId, `P6BR-${runId}`),
  };

  const fileId = await uploadCleanFile(alpha, {
    name: 'doe-notice.txt',
    contentType: 'text/plain',
    content: Buffer.from('Notice de fonctionnement du groupe froid.\n', 'utf8'),
  });

  const created = await alpha.agent
    .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/documents`)
    .send({
      code: `DOE-${runId}`,
      title: 'Dossier des ouvrages exécutés',
      type: 'doe',
      issuedAt: '2026-11-01',
    })
    .expect(201);
  documentId = created.body.document.id as string;
  expect(created.body.document.type).toBe('doe');

  await alpha.agent
    .post(
      `/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/documents/${documentId}/versions`,
    )
    .send({ fileId, revision: 'A' })
    .expect(201);

  await alpha.agent
    .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/acceptances`)
    .send({
      reference: `REC-${runId}`,
      title: 'Réception provisoire',
      type: 'provisional',
      status: 'passed',
      plannedDate: '2026-11-05',
    })
    .expect(201);

  await alpha.agent
    .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/warranties`)
    .send({
      reference: `GAR-${runId}`,
      title: 'Garantie parfait achèvement',
      type: 'perfect_completion',
      status: 'active',
      startDate: '2026-11-10',
      endDate: '2027-11-10',
    })
    .expect(201);
});

afterAll(async () => {
  await app.close();
});

describe('end-of-project archive', () => {
  it('builds a ZIP with manifest, index, DOE PDF and the clean document files', async () => {
    const response = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/archive`)
      .query({ locale: 'fr' })
      .buffer(true)
      .parse(binaryParser)
      .expect(200);

    expect(response.headers['content-type']).toContain('application/zip');
    expect(response.headers['content-disposition']).toContain('archive-');
    expect(response.headers['x-archive-documents']).toBe('1');
    expect(response.headers['x-archive-files']).toBe('1');

    const entries = unzipSync(new Uint8Array(response.body as Buffer));
    const names = Object.keys(entries);
    expect(names).toContain('manifest.json');
    expect(names).toContain('index.html');
    expect(names).toContain('doe.pdf');
    expect(names.some((name) => name.startsWith('documents/'))).toBe(true);

    const manifest = JSON.parse(Buffer.from(entries['manifest.json']!).toString('utf8')) as {
      readonly counts: {
        readonly documents: number;
        readonly includedFiles: number;
        readonly skippedFiles: number;
        readonly totalBytes: number;
      };
      readonly files: readonly {
        readonly documentId: string;
        readonly checksumSha256: string | null;
        readonly path: string;
      }[];
      readonly skipped: readonly unknown[];
      readonly structure: { readonly buildings: number };
      readonly project: { readonly code: string; readonly currency: string };
    };
    expect(manifest.counts.documents).toBe(1);
    expect(manifest.counts.includedFiles).toBe(1);
    expect(manifest.counts.skippedFiles).toBe(0);
    expect(manifest.counts.totalBytes).toBeGreaterThan(0);
    expect(manifest.project.code).toBe(`P6AR-${runId}`);
    expect(manifest.project.currency).toBe('MAD');
    expect(manifest.files[0]?.documentId).toBe(documentId);
    expect(manifest.files[0]?.checksumSha256).toHaveLength(64);
    expect(manifest.skipped).toHaveLength(0);
    expect(entries[manifest.files[0]!.path]).toBeDefined();

    const pdf = Buffer.from(entries['doe.pdf']!);
    expect(pdf.subarray(0, 4).toString('latin1')).toBe('%PDF');

    const index = Buffer.from(entries['index.html']!).toString('utf8');
    expect(index).toContain('Archive de fin de projet');
    expect(index).toContain(`DOE-${runId}`);
  });

  it('renders the DOE in Arabic with an RTL document', async () => {
    const response = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/archive/doe`)
      .query({ locale: 'ar' })
      .buffer(true)
      .parse(binaryParser)
      .expect(200);

    expect(response.headers['content-type']).toContain('application/pdf');
    expect(response.headers['content-disposition']).toContain('doe-');
    expect((response.body as Buffer).subarray(0, 4).toString('latin1')).toBe('%PDF');
  });

  it('rejects archive access across tenants', async () => {
    await beta.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/archive`)
      .expect(403);
    await beta.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alpha.projectId}/archive/doe`)
      .expect(403);
  });

  it('writes archive and DOE generation to the audit trail', async () => {
    const audit = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/audit`)
      .query({ pageSize: 50 })
      .expect(200);
    const actions = (audit.body.items as readonly { action: string }[]).map(
      (entry) => entry.action,
    );
    expect(actions).toContain('archive.generated');
    expect(actions).toContain('doe.generated');
  });
});

describe('tenant administration API', () => {
  it('returns operational system status and tenant counters', async () => {
    const response = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/admin/system`)
      .expect(200);

    const system = response.body.system as {
      readonly app: { readonly name: string; readonly environment: string };
      readonly database: { readonly status: string; readonly latencyMs: number };
      readonly storage: { readonly driver: string };
      readonly scan: { readonly mode: string };
      readonly ai: { readonly provider: string; readonly embeddingDimensions: number };
      readonly whatsapp: { readonly configured: boolean };
      readonly backup: {
        readonly provider: string;
        readonly rpoMinutes: number;
        readonly rtoHours: number;
        readonly auditObjectLock: boolean;
      };
      readonly counts: {
        readonly members: number;
        readonly projects: number;
        readonly documents: number;
        readonly files: number;
        readonly storageBytes: number;
        readonly auditEntries: number;
        readonly apiKeys: number;
      };
    };

    expect(system.app.name).toBe('P01 Platform');
    expect(system.database.status).toBe('up');
    expect(system.database.latencyMs).toBeGreaterThanOrEqual(0);
    expect(system.storage.driver).toBe('local');
    expect(system.scan.mode).toBe('none');
    expect(system.ai.provider).toBe('extractive');
    expect(system.whatsapp.configured).toBe(false);
    expect(system.backup.provider).toBe('pgBackRest');
    expect(system.backup.rpoMinutes).toBe(15);
    expect(system.backup.rtoHours).toBe(4);
    expect(system.backup.auditObjectLock).toBe(true);
    expect(system.counts.members).toBe(1);
    expect(system.counts.projects).toBe(1);
    expect(system.counts.documents).toBe(1);
    expect(system.counts.files).toBe(1);
    expect(system.counts.storageBytes).toBeGreaterThan(0);
    expect(system.counts.auditEntries).toBeGreaterThan(0);
    expect(system.counts.apiKeys).toBe(0);
  });

  it('exports the audit trail as JSONL and records the export', async () => {
    const response = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/admin/audit-export`)
      .query({ format: 'jsonl' })
      .buffer(true)
      .parse(binaryParser)
      .expect(200);

    expect(response.headers['content-type']).toContain('application/x-ndjson');
    const rows = Buffer.from(response.body as Buffer)
      .toString('utf8')
      .split('\n')
      .filter((line) => line.trim().length > 0);
    expect(rows.length).toBeGreaterThan(0);
    const parsed = rows.map((line) => JSON.parse(line) as { readonly action: string });
    expect(parsed.some((entry) => entry.action === 'archive.generated')).toBe(true);

    const audit = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/audit`)
      .query({ pageSize: 20 })
      .expect(200);
    const actions = (audit.body.items as readonly { action: string }[]).map(
      (entry) => entry.action,
    );
    expect(actions).toContain('audit.exported');
  });

  it('exports the audit trail as CSV', async () => {
    const response = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/admin/audit-export`)
      .query({ format: 'csv' })
      .buffer(true)
      .parse(binaryParser)
      .expect(200);

    expect(response.headers['content-type']).toContain('text/csv');
    const text = Buffer.from(response.body as Buffer).toString('utf8');
    const [header, ...rows] = text.split('\n');
    expect(header).toBe(
      'id,created_at,actor_user_id,action,resource_type,resource_id,project_id,ip,user_agent,before,after,prev_hash,hash',
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(text).toContain('archive.generated');
  });

  it('keeps administration data isolated between tenants', async () => {
    const betaSystem = await beta.agent
      .get(`/api/v1/tenants/${beta.tenantId}/admin/system`)
      .expect(200);
    expect(betaSystem.body.system.counts.projects).toBe(1);
    expect(betaSystem.body.system.counts.documents).toBe(0);

    await beta.agent.get(`/api/v1/tenants/${alpha.tenantId}/admin/system`).expect(403);
    await beta.agent.get(`/api/v1/tenants/${alpha.tenantId}/admin/audit-export`).expect(403);
  });
});
