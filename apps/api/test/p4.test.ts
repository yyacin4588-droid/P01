import type { INestApplication } from '@nestjs/common';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  registerUserWithTotp,
  startTestApp,
  uniqueRunId,
  type RegisteredUser,
  type TestAgent,
} from './support.js';

const runId = uniqueRunId();
const currentDirectory = dirname(fileURLToPath(import.meta.url));
const ifcFixture = readFileSync(
  resolve(currentDirectory, '../../../packages/bim/test/fixtures/minimal.ifc'),
);
const ffmpegAvailable = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0;

interface TenantFixture {
  readonly agent: TestAgent;
  readonly user: RegisteredUser;
  readonly tenantId: string;
}

let app: INestApplication;
let alpha: TenantFixture;
let beta: TenantFixture;
let alphaProjectId: string;
let betaProjectId: string;
let readOnlyAgent: TestAgent;
let architectureModelId: string;
let structureModelId: string;
let elementAId: string;
let elementBId: string;
let clashId: string;
let pointCloudId: string;
let renderId: string;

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

  const tenantId = response.body.tenant.id as unknown;
  if (typeof tenantId !== 'string') {
    throw new Error('Tenant creation response did not contain an id');
  }
  return tenantId;
}

async function createProject(agent: TestAgent, tenantId: string, code: string): Promise<string> {
  const response = await agent
    .post(`/api/v1/tenants/${tenantId}/projects`)
    .send({
      code,
      name: `Project ${code}`,
      status: 'execution',
      budget: '1000000.0000',
      currency: 'MAD',
    })
    .expect(201);

  const projectId = response.body.project.id as unknown;
  if (typeof projectId !== 'string') {
    throw new Error('Project creation response did not contain an id');
  }
  return projectId;
}

async function uploadCleanFile(
  fixture: TenantFixture,
  projectId: string,
  input: { readonly name: string; readonly contentType: string; readonly content: Buffer },
): Promise<string> {
  const init = await fixture.agent
    .post(`/api/v1/tenants/${fixture.tenantId}/projects/${projectId}/files`)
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
    .post(`/api/v1/tenants/${fixture.tenantId}/projects/${projectId}/files/${fileId}/complete`)
    .send({ checksumSha256: checksum })
    .expect(201);

  expect(complete.body.file.scanStatus).toBe('clean');
  return fileId;
}

async function importIfcModel(
  fixture: TenantFixture,
  projectId: string,
  input: { readonly name: string; readonly discipline: string; readonly fileName: string },
): Promise<string> {
  const fileId = await uploadCleanFile(fixture, projectId, {
    name: input.fileName,
    contentType: 'application/x-step',
    content: ifcFixture,
  });

  const created = await fixture.agent
    .post(`/api/v1/tenants/${fixture.tenantId}/projects/${projectId}/bim/models`)
    .send({ fileId, name: input.name, discipline: input.discipline })
    .expect(201);

  expect(created.body.model.status).toBe('ready');
  expect(created.body.model.elementCount).toBe(1);
  return created.body.model.id as string;
}

beforeAll(async () => {
  app = await startTestApp();

  const alphaUser = await registerUserWithTotp(app, {
    email: `p4-alpha-${runId}@p01.test`,
    name: 'P4 Alpha Owner',
    ip: '10.60.0.1',
  });
  alpha = {
    agent: alphaUser.agent,
    user: alphaUser.user,
    tenantId: await createTenant(alphaUser.agent, {
      name: `P4 Alpha ${runId}`,
      slug: `p4-alpha-${runId}`,
      currency: 'MAD',
    }),
  };
  alphaProjectId = await createProject(alpha.agent, alpha.tenantId, `P4A-${runId}`);

  const betaUser = await registerUserWithTotp(app, {
    email: `p4-beta-${runId}@p01.test`,
    name: 'P4 Beta Owner',
    ip: '10.60.0.2',
  });
  beta = {
    agent: betaUser.agent,
    user: betaUser.user,
    tenantId: await createTenant(betaUser.agent, {
      name: `P4 Beta ${runId}`,
      slug: `p4-beta-${runId}`,
      currency: 'EUR',
    }),
  };
  betaProjectId = await createProject(beta.agent, beta.tenantId, `P4B-${runId}`);

  const readerUser = await registerUserWithTotp(app, {
    email: `p4-reader-${runId}@p01.test`,
    name: 'P4 Site Engineer',
    ip: '10.60.0.3',
  });
  readOnlyAgent = readerUser.agent;
  const member = await alpha.agent
    .post(`/api/v1/tenants/${alpha.tenantId}/members`)
    .send({
      email: readerUser.user.email,
      roleCodes: ['site_engineer'],
      departmentCode: 'suivi_chantier',
    })
    .expect(201);
  await alpha.agent
    .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/members`)
    .send({ membershipId: member.body.member.id as string, projectRole: 'viewer' })
    .expect(201);
});

afterAll(async () => {
  await app.close();
});

describe('P4 BIM HTTP workflow', () => {
  it('imports IFC models and lists the catalogue with filters', async () => {
    architectureModelId = await importIfcModel(alpha, alphaProjectId, {
      name: 'Architecture',
      discipline: 'architecture',
      fileName: 'architecture.ifc',
    });
    structureModelId = await importIfcModel(alpha, alphaProjectId, {
      name: 'Structure',
      discipline: 'structure',
      fileName: 'structure.ifc',
    });

    const list = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/models`)
      .query({ page: 1, pageSize: 20 })
      .expect(200);
    expect(list.body.total).toBe(2);
    const names = (list.body.items as { name: string }[]).map((model) => model.name).sort();
    expect(names).toEqual(['Architecture', 'Structure']);

    const filtered = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/models`)
      .query({ page: 1, pageSize: 20, search: 'Arch', discipline: 'architecture' })
      .expect(200);
    expect(filtered.body.total).toBe(1);
    expect(filtered.body.items[0].id).toBe(architectureModelId);

    const single = await alpha.agent
      .get(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/models/${architectureModelId}`,
      )
      .expect(200);
    expect(single.body.model.schema).toBe('IFC4');
    expect(single.body.model.elementCount).toBe(1);

    const updated = await alpha.agent
      .patch(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/models/${structureModelId}`,
      )
      .send({ name: 'Structure revised' })
      .expect(200);
    expect(updated.body.model.name).toBe('Structure revised');
  });

  it('downloads the original IFC file and exposes elements with quantities', async () => {
    const download = await alpha.agent
      .get(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/models/${architectureModelId}/file`,
      )
      .expect(200);
    const url = download.body.download.url as string;
    const response = await fetch(url);
    expect(response.status).toBe(200);
    const body = Buffer.from(await response.arrayBuffer());
    expect(body.equals(ifcFixture)).toBe(true);

    const elements = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/elements`)
      .query({ page: 1, pageSize: 20, modelId: architectureModelId })
      .expect(200);
    expect(elements.body.total).toBe(1);
    const element = elements.body.items[0] as {
      id: string;
      ifcType: string;
      storeyName: string | null;
      quantities: Record<string, number>;
    };
    expect(element.ifcType).toBe('IFCWALL');
    expect(element.storeyName).toBe('Level 1');
    expect(element.quantities.Volume).toBeCloseTo(0.6, 5);
    elementAId = element.id;

    const structureElements = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/elements`)
      .query({ page: 1, pageSize: 20, modelId: structureModelId })
      .expect(200);
    elementBId = structureElements.body.items[0].id as string;
    expect(elementBId).not.toBe(elementAId);

    const single = await alpha.agent
      .get(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/elements/${elementAId}`,
      )
      .expect(200);
    expect(single.body.element.id).toBe(elementAId);

    const quantities = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/quantities`)
      .query({ modelId: architectureModelId })
      .expect(200);
    expect(quantities.body.summary.modelCount).toBe(1);
    expect(quantities.body.summary.elementCount).toBe(1);
    expect(quantities.body.summary.totals.Volume).toBeCloseTo(0.6, 5);
  });

  it('links elements to schedule activities and builds the 4D timeline', async () => {
    const activity = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/schedule/activities`)
      .send({
        code: `BIM-${runId}`,
        name: 'Walls level 1',
        startDate: '2026-01-05',
        endDate: '2026-01-09',
        progress: '50.00',
        status: 'in_progress',
      })
      .expect(201);
    const activityId = activity.body.activity.id as string;

    const link = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/element-links`)
      .send({ elementId: elementAId, activityId })
      .expect(201);
    expect(link.body.link.activityId).toBe(activityId);

    const links = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/element-links`)
      .query({ elementId: elementAId })
      .expect(200);
    expect(links.body.links).toHaveLength(1);

    const timeline = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/4d/timeline`)
      .expect(200);
    expect(timeline.body.elements).toHaveLength(2);
    const linked = (
      timeline.body.elements as { id: string; status: string; progress: number }[]
    ).find((element) => element.id === elementAId);
    expect(linked?.status).toBe('in_progress');
    expect(linked?.progress).toBeCloseTo(50, 5);
    const unlinked = (timeline.body.elements as { status: string }[]).filter(
      (element) => element.status === 'unlinked',
    );
    expect(unlinked).toHaveLength(1);
  });

  it('compares planned and actual 4D progress by date, model and tolerance', async () => {
    const onTrack = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/4d/planned-actual`)
      .query({ date: '2026-01-07' })
      .expect(200);
    expect(onTrack.body).toMatchObject({
      date: '2026-01-07',
      tolerance: 5,
      modelId: null,
      summary: {
        total: 2,
        linked: 1,
        unlinked: 1,
        ahead: 0,
        onTrack: 1,
        behind: 0,
        late: 0,
        plannedProgress: 50,
        actualProgress: 50,
        variance: 0,
      },
    });
    interface ComparisonElement {
      readonly id: string;
      readonly plannedStartDate: string | null;
      readonly plannedEndDate: string | null;
      readonly plannedProgress: number;
      readonly actualProgress: number;
      readonly variance: number;
      readonly verdict: string;
      readonly late: boolean;
      readonly status: string;
      readonly activities: readonly unknown[];
    }
    const linked = (onTrack.body as { elements: ComparisonElement[] }).elements.find(
      (element) => element.id === elementAId,
    );
    expect(linked).toMatchObject({
      plannedStartDate: '2026-01-05T00:00:00.000Z',
      plannedEndDate: '2026-01-09T00:00:00.000Z',
      plannedProgress: 50,
      actualProgress: 50,
      variance: 0,
      verdict: 'on_track',
      late: false,
      status: 'in_progress',
    });
    expect(linked?.activities).toHaveLength(1);

    const behind = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/4d/planned-actual`)
      .query({ date: '2026-01-09' })
      .expect(200);
    const behindElement = (behind.body as { elements: ComparisonElement[] }).elements.find(
      (element) => element.id === elementAId,
    );
    expect(behindElement).toMatchObject({
      plannedProgress: 100,
      actualProgress: 50,
      verdict: 'behind',
      late: false,
    });
    expect(behind.body.summary.behind).toBe(1);
    expect(behind.body.summary.variance).toBe(-50);

    const late = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/4d/planned-actual`)
      .query({ date: '2026-01-10' })
      .expect(200);
    const lateElement = (late.body as { elements: ComparisonElement[] }).elements.find(
      (element) => element.id === elementAId,
    );
    expect(lateElement).toMatchObject({ late: true, verdict: 'behind' });
    expect(late.body.summary.late).toBe(1);

    const tolerant = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/4d/planned-actual`)
      .query({ date: '2026-01-09', tolerance: 50 })
      .expect(200);
    const tolerantElement = (tolerant.body as { elements: ComparisonElement[] }).elements.find(
      (element) => element.id === elementAId,
    );
    expect(tolerant.body.tolerance).toBe(50);
    expect(tolerantElement?.verdict).toBe('on_track');

    const byModel = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/4d/planned-actual`)
      .query({ date: '2026-01-07', modelId: structureModelId })
      .expect(200);
    expect(byModel.body.modelId).toBe(structureModelId);
    expect(byModel.body.summary.total).toBe(1);
    expect(byModel.body.summary.unlinked).toBe(1);
    expect(byModel.body.elements[0].id).toBe(elementBId);
    expect(byModel.body.elements[0].verdict).toBe('unlinked');

    await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/4d/planned-actual`)
      .query({ tolerance: 51 })
      .expect(400);
    await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/4d/planned-actual`)
      .query({ date: 'not-a-date' })
      .expect(400);
  });

  it('detects clashes, updates their status and creates a snag', async () => {
    const detection = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/clashes/detect`)
      .send({ modelAId: architectureModelId, modelBId: structureModelId })
      .expect(201);
    expect(detection.body.result.detected).toBe(1);
    expect(detection.body.result.inserted).toBe(1);

    const repeated = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/clashes/detect`)
      .send({ modelAId: architectureModelId, modelBId: structureModelId })
      .expect(201);
    expect(repeated.body.result.inserted).toBe(0);

    const clashes = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/clashes`)
      .query({ page: 1, pageSize: 20 })
      .expect(200);
    expect(clashes.body.total).toBe(1);
    clashId = clashes.body.items[0].id as string;
    expect(clashes.body.items[0].status).toBe('open');

    const updated = await alpha.agent
      .patch(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/clashes/${clashId}`)
      .send({ status: 'reviewed', notes: 'Checked on site' })
      .expect(200);
    expect(updated.body.clash.status).toBe('reviewed');
    expect(updated.body.clash.notes).toBe('Checked on site');

    const snag = await alpha.agent
      .post(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/clashes/${clashId}/snag`,
      )
      .send({ reference: `P4-${runId}-SNAG`, title: 'Clash to fix', priority: 'high' })
      .expect(201);
    expect(snag.body.clashId).toBe(clashId);
    expect(snag.body.snagId).toBeTruthy();

    const linked = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/clashes/${clashId}`)
      .expect(200);
    expect(linked.body.clash.snagId).toBe(snag.body.snagId);

    const duplicate = await alpha.agent
      .post(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/clashes/${clashId}/snag`,
      )
      .send({ priority: 'low' })
      .expect(409);
    expect(duplicate.body.error.code).toBe('BIM_CLASH_ALREADY_LINKED');
  });

  it('imports point clouds and renders a 4D progress animation', async () => {
    const xyz = Buffer.from('0 0 0\n1 2 3\n-1 0 2\n', 'utf8');
    const cloudFileId = await uploadCleanFile(alpha, alphaProjectId, {
      name: 'scan.xyz',
      contentType: 'text/plain',
      content: xyz,
    });

    const created = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/point-clouds`)
      .send({ fileId: cloudFileId, name: 'Topographic scan' })
      .expect(201);
    expect(created.body.pointCloud.status).toBe('ready');
    expect(created.body.pointCloud.pointCount).toBe(3);
    pointCloudId = created.body.pointCloud.id as string;

    const clouds = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/point-clouds`)
      .expect(200);
    expect(clouds.body.pointClouds).toHaveLength(1);

    const cloudDownload = await alpha.agent
      .get(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/point-clouds/${pointCloudId}/file`,
      )
      .expect(200);
    const cloudResponse = await fetch(cloudDownload.body.download.url as string);
    expect(cloudResponse.status).toBe(200);
    expect(Buffer.from(await cloudResponse.arrayBuffer()).equals(xyz)).toBe(true);

    const render = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/progress-renders`)
      .send({
        name: `January progress ${runId}`,
        startDate: '2026-01-01',
        endDate: '2026-01-31',
        frameCount: 4,
        width: 320,
        height: 180,
      })
      .expect(201);
    expect(render.body.render.status).toBe('ready');
    renderId = render.body.render.id as string;

    const renders = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/progress-renders`)
      .expect(200);
    expect(renders.body.renders).toHaveLength(1);

    const single = await alpha.agent
      .get(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/progress-renders/${renderId}`,
      )
      .expect(200);
    expect(single.body.render.id).toBe(renderId);

    const renderDownload = await alpha.agent
      .get(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/progress-renders/${renderId}/download`,
      )
      .expect(200);
    const renderFile = await fetch(renderDownload.body.download.url as string);
    expect(renderFile.status).toBe(200);
    const bytes = Buffer.from(await renderFile.arrayBuffer());
    if (ffmpegAvailable) {
      expect(bytes.subarray(4, 8).toString('ascii')).toBe('ftyp');
    } else {
      expect(bytes.subarray(0, 6).toString('ascii')).toBe('GIF89a');
    }
  });

  it('computes the G03 and G10 dashboards', async () => {
    const bim = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/dashboard/bim`)
      .expect(200);
    expect(bim.body.dashboard.modelsTotal).toBe(2);
    expect(bim.body.dashboard.modelsReady).toBe(2);
    expect(bim.body.dashboard.elementsTotal).toBe(2);
    expect(bim.body.dashboard.elementsLinked).toBe(1);
    expect(bim.body.dashboard.clashesTotal).toBe(1);
    expect(bim.body.dashboard.pointCloudsReady).toBe(1);
    expect(bim.body.dashboard.progressRendersReady).toBe(1);

    const technical = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/dashboard/technical`)
      .expect(200);
    expect(technical.body.dashboard.progressByBucket).toHaveLength(7);
    expect(technical.body.dashboard.technicalClashes).toBe(1);
    expect(technical.body.dashboard.generatedAt).toBeTruthy();
  });

  it('enforces BIM permissions and tenant isolation', async () => {
    const allowed = await readOnlyAgent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/models`)
      .query({ page: 1, pageSize: 10 })
      .expect(200);
    expect(allowed.body.total).toBe(2);

    const deniedUpload = await readOnlyAgent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/models`)
      .send({ fileId: architectureModelId, name: 'Denied', discipline: 'other' })
      .expect(403);
    expect(deniedUpload.body.error.code).toBe('FORBIDDEN');

    const deniedDelete = await readOnlyAgent
      .delete(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/models/${architectureModelId}`,
      )
      .expect(403);
    expect(deniedDelete.body.error.code).toBe('FORBIDDEN');

    const crossTenant = await beta.agent
      .get(`/api/v1/tenants/${beta.tenantId}/projects/${alphaProjectId}/bim/models`)
      .query({ page: 1, pageSize: 10 })
      .expect(404);
    expect(crossTenant.body.error.code).toBe('PROJECT_NOT_FOUND');

    const ownModels = await beta.agent
      .get(`/api/v1/tenants/${beta.tenantId}/projects/${betaProjectId}/bim/models`)
      .query({ page: 1, pageSize: 10 })
      .expect(200);
    expect(ownModels.body.total).toBe(0);

    const crossModel = await beta.agent
      .get(
        `/api/v1/tenants/${beta.tenantId}/projects/${betaProjectId}/bim/models/${architectureModelId}`,
      )
      .expect(404);
    expect(crossModel.body.error.code).toBe('BIM_MODEL_NOT_FOUND');
  });

  it('soft deletes models and point clouds from the catalogue', async () => {
    await alpha.agent
      .delete(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/point-clouds/${pointCloudId}`,
      )
      .expect(204);
    const clouds = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/point-clouds`)
      .expect(200);
    expect(clouds.body.pointClouds).toHaveLength(0);

    await alpha.agent
      .delete(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/models/${structureModelId}`,
      )
      .expect(204);
    const models = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/bim/models`)
      .query({ page: 1, pageSize: 10 })
      .expect(200);
    expect(models.body.total).toBe(1);
    expect(models.body.items[0].id).toBe(architectureModelId);
  });
});
