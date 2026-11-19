import type { INestApplication } from '@nestjs/common';
import { createHash, createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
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
const WHATSAPP_PHONE_NUMBER_ID = `phone-${runId}`;
const WHATSAPP_BUSINESS_ACCOUNT_ID = `business-${runId}`;
const WHATSAPP_APP_SECRET = 'p01-test-whatsapp-app-secret';
const WHATSAPP_VERIFY_TOKEN = 'p01-test-whatsapp-verify-token';
const MOCK_GRAPH_PORT = 4199;

interface TenantFixture {
  readonly agent: TestAgent;
  readonly user: RegisteredUser;
  readonly tenantId: string;
}

interface MockGraphRequest {
  readonly url: string;
  readonly body: Record<string, unknown>;
}

let app: INestApplication;
let alpha: TenantFixture;
let beta: TenantFixture;
let alphaProjectId: string;
let betaProjectId: string;
let documentId: string;
let documentVersionId: string;
let conversationId: string;
let outboundMessageId: string;
let outboundWaMessageId: string;
let recommendationId: string;

let graphServer: Server;
let graphMode: 'ok' | 'fail' = 'ok';
const graphRequests: MockGraphRequest[] = [];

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

function signWebhook(raw: string): string {
  return `sha256=${createHmac('sha256', WHATSAPP_APP_SECRET).update(raw).digest('hex')}`;
}

async function startMockGraph(): Promise<void> {
  graphServer = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      let body: Record<string, unknown>;
      try {
        body = raw.length > 0 ? (JSON.parse(raw) as Record<string, unknown>) : {};
      } catch {
        body = {};
      }
      graphRequests.push({ url: request.url ?? '', body });
      if (graphMode === 'fail') {
        response.writeHead(500, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ error: { message: 'Mock Graph API failure' } }));
        return;
      }
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(
        JSON.stringify({
          messaging_product: 'whatsapp',
          contacts: [{ wa_id: String(body.to ?? '') }],
          messages: [{ id: `wamid.mock.${runId}.${graphRequests.length}` }],
        }),
      );
    });
  });
  await new Promise<void>((resolve, reject) => {
    graphServer.once('error', reject);
    graphServer.listen(MOCK_GRAPH_PORT, '127.0.0.1', () => resolve());
  });
}

async function stopMockGraph(): Promise<void> {
  await new Promise<void>((resolve) => {
    graphServer.close(() => resolve());
  });
}

beforeAll(async () => {
  await startMockGraph();
  app = await startTestApp();

  const alphaUser = await registerUserWithTotp(app, {
    email: `p5-alpha-${runId}@p01.test`,
    name: 'P5 Alpha Owner',
    ip: '10.70.0.1',
  });
  alpha = {
    agent: alphaUser.agent,
    user: alphaUser.user,
    tenantId: await createTenant(alphaUser.agent, {
      name: `P5 Alpha ${runId}`,
      slug: `p5-alpha-${runId}`,
      currency: 'MAD',
    }),
  };
  alphaProjectId = await createProject(alpha.agent, alpha.tenantId, `P5A-${runId}`);

  const betaUser = await registerUserWithTotp(app, {
    email: `p5-beta-${runId}@p01.test`,
    name: 'P5 Beta Owner',
    ip: '10.70.0.2',
  });
  beta = {
    agent: betaUser.agent,
    user: betaUser.user,
    tenantId: await createTenant(betaUser.agent, {
      name: `P5 Beta ${runId}`,
      slug: `p5-beta-${runId}`,
      currency: 'EUR',
    }),
  };
  betaProjectId = await createProject(beta.agent, beta.tenantId, `P5B-${runId}`);

  const fileId = await uploadCleanFile(alpha, alphaProjectId, {
    name: `rapport-beton-${runId}.txt`,
    contentType: 'text/plain',
    content: Buffer.from(
      [
        'Rapport de controle du beton',
        'Le dosage du beton pour la dalle du niveau 2 est de 350 kg par metre cube.',
        "La resistance attendue est C25/30 et le controle a ete realise le 10 novembre 2026.",
        'Les resultats des eprouvettes sont conformes aux exigences du marche.',
      ].join('\n'),
      'utf8',
    ),
  });

  const document = await alpha.agent
    .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/documents`)
    .send({
      code: `RPT-${runId}`,
      title: 'Rapport de controle beton',
      type: 'report',
      discipline: 'structure',
    })
    .expect(201);
  documentId = document.body.document.id as string;

  const version = await alpha.agent
    .post(
      `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/documents/${documentId}/versions`,
    )
    .send({ fileId, revision: 'A', notes: 'P5 retrieval fixture' })
    .expect(201);
  documentVersionId = version.body.version.id as string;
});

afterAll(async () => {
  await app.close();
  await stopMockGraph();
});

describe('P5 AI assistant and WhatsApp integration', () => {
  it('indexes a clean document and answers with citations', async () => {
    const ingestion = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/ai/ingest`)
      .send({ documentId, versionId: documentVersionId })
      .expect(201);

    expect(ingestion.body.job.status).toBe('ready');
    expect(ingestion.body.job.chunkCount).toBeGreaterThan(0);

    const answer = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/ai/ask`)
      .send({ question: 'Quel est le dosage du beton pour la dalle ?' })
      .expect(201);

    conversationId = answer.body.conversationId as string;
    expect(answer.body.provider).toBe('extractive');
    expect(answer.body.fallbackUsed).toBe(false);
    expect(answer.body.assistantMessage.content).toContain('350');
    const citations = answer.body.citations as ReadonlyArray<{
      sourceType: string;
      label: string;
      snippet: string;
    }>;
    expect(citations.length).toBeGreaterThan(0);
    expect(citations.some((citation) => citation.sourceType === 'document')).toBe(true);
    expect(citations.some((citation) => citation.label === 'Rapport de controle beton')).toBe(
      true,
    );

    const detail = await alpha.agent
      .get(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/ai/conversations/${conversationId}`,
      )
      .expect(200);
    const messages = detail.body.conversation.messages as ReadonlyArray<{
      role: string;
      citations: readonly unknown[];
    }>;
    expect(messages).toHaveLength(2);
    expect(messages[0]?.role).toBe('user');
    expect(messages[1]?.role).toBe('assistant');
    expect(messages[1]?.citations.length).toBeGreaterThan(0);

    const conversations = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/ai/conversations`)
      .expect(200);
    expect(conversations.body.conversations).toHaveLength(1);

    const toolNames = (
      answer.body.toolCalls as ReadonlyArray<{ name: string; status: string }>
    ).map((tool) => tool.name);
    expect(toolNames).toContain('get_kpis');
    expect(
      (answer.body.toolCalls as ReadonlyArray<{ status: string }>).every(
        (tool) => tool.status === 'success',
      ),
    ).toBe(true);
  });

  it('isolates conversations and AI endpoints across tenants', async () => {
    const foreignConversation = await beta.agent
      .get(
        `/api/v1/tenants/${beta.tenantId}/projects/${betaProjectId}/ai/conversations/${conversationId}`,
      )
      .expect(404);
    expect(foreignConversation.body.error.code).toBe('AI_CONVERSATION_NOT_FOUND');

    const foreignAsk = await beta.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/ai/ask`)
      .send({ question: 'Donne-moi les reserves ouvertes' })
      .expect(403);
    expect(foreignAsk.body.error.code).toBe('MEMBERSHIP_NOT_FOUND');

    const missingProject = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${betaProjectId}/ai/ask`)
      .send({ question: 'Donne-moi les reserves ouvertes' })
      .expect(404);
    expect(missingProject.body.error.code).toBe('PROJECT_NOT_FOUND');
  });

  it('generates recommendations from project signals and tracks their status', async () => {
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1_000).toISOString();

    await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/snags`)
      .send({
        reference: `SNG-${runId}`,
        title: 'Fissure au niveau 2',
        description: 'Fissure active sur le voile du niveau 2.',
        priority: 'high',
        dueDate: yesterday,
      })
      .expect(201);

    const generated = await alpha.agent
      .post(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/ai/recommendations/generate`,
      )
      .expect(200);
    expect(generated.body.generated).toBeGreaterThan(0);

    const list = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/ai/recommendations`)
      .query({ status: 'new', limit: 50 })
      .expect(200);
    const recommendations = list.body.recommendations as ReadonlyArray<{
      id: string;
      type: string;
      severity: string;
      status: string;
    }>;
    expect(recommendations.length).toBeGreaterThan(0);
    const overdue = recommendations.find((item) => item.type === 'alert');
    expect(overdue).toBeDefined();
    recommendationId = overdue?.id ?? recommendations[0]!.id;

    const updated = await alpha.agent
      .patch(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/ai/recommendations/${recommendationId}`,
      )
      .send({ status: 'acknowledged' })
      .expect(200);
    expect(updated.body.recommendation.status).toBe('acknowledged');

    const dashboard = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/ai/dashboard`)
      .expect(200);
    expect(typeof dashboard.body.dashboard.projectHealthIndex).toBe('number');
    expect(dashboard.body.dashboard.projectHealthIndex).toBeGreaterThanOrEqual(0);
    expect(dashboard.body.dashboard.projectHealthIndex).toBeLessThanOrEqual(100);
    expect(dashboard.body.dashboard.recommendationsOpen).toBeGreaterThanOrEqual(1);
  });

  it('answers Arabic questions about snags with tool citations', async () => {
    const reference = `SNG-AR-${runId}`;
    await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/snags`)
      .send({
        reference,
        title: 'Fissure au niveau 3',
        description: 'Fissure active sur le voile du niveau 3.',
        priority: 'medium',
      })
      .expect(201);

    const answer = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/ai/ask`)
      .send({ question: 'ما هي التحفظات المفتوحة في المشروع؟' })
      .expect(201);

    const toolNames = (
      answer.body.toolCalls as ReadonlyArray<{ name: string; status: string }>
    ).map((tool) => tool.name);
    expect(toolNames).toContain('list_snags');
    const citations = answer.body.citations as ReadonlyArray<{
      sourceType: string;
      label: string;
    }>;
    expect(citations.some((citation) => citation.sourceType === 'snag')).toBe(true);
    expect(citations.some((citation) => citation.label.includes(reference))).toBe(true);
    expect(answer.body.assistantMessage.content).toContain(reference);
  });

  it('exposes read-only MCP tools scoped to the active project', async () => {
    const initialize = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/ai/mcp`)
      .send({ jsonrpc: '2.0', id: 1, method: 'initialize' })
      .expect(200);
    expect(initialize.body.result.protocolVersion).toBe('2025-06-18');

    const tools = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/ai/mcp`)
      .send({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
      .expect(200);
    const names = (tools.body.result.tools as ReadonlyArray<{ name: string }>).map(
      (tool) => tool.name,
    );
    expect(names).toContain('search_documents');
    expect(names).toContain('get_kpis');

    const call = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/ai/mcp`)
      .send({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'get_kpis', arguments: {} },
      })
      .expect(200);
    expect(call.body.result.isError).toBe(false);
    expect(call.body.result.content[0].type).toBe('text');
    expect(call.body.result.structuredContent.facts.length).toBeGreaterThan(0);

    const search = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/ai/mcp`)
      .send({
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: { name: 'search_documents', arguments: { query: 'dosage beton' } },
      })
      .expect(200);
    expect(search.body.result.isError).toBe(false);
    expect(search.body.result.content[0].text).toContain('Rapport de controle beton');
  });

  it('stores WhatsApp configuration without exposing the access token', async () => {
    const upsert = await alpha.agent
      .put(`/api/v1/tenants/${alpha.tenantId}/whatsapp/config`)
      .send({
        phoneNumberId: WHATSAPP_PHONE_NUMBER_ID,
        businessAccountId: WHATSAPP_BUSINESS_ACCOUNT_ID,
        displayPhone: '+212600000000',
        accessToken: `EAAG-test-access-token-${runId}`,
        isActive: true,
      })
      .expect(200);

    expect(upsert.body.config.phoneNumberId).toBe(WHATSAPP_PHONE_NUMBER_ID);
    expect(upsert.body.config.hasAccessToken).toBe(true);
    expect(JSON.stringify(upsert.body)).not.toContain('EAAG-test-access-token');

    const read = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/whatsapp/config`)
      .expect(200);
    expect(read.body.config.hasAccessToken).toBe(true);
    expect(JSON.stringify(read.body)).not.toContain('EAAG-test-access-token');
  });

  it('sends text messages through the Graph API and records failures', async () => {
    const sent = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/whatsapp/send`)
      .send({
        toPhone: '+212611111111',
        projectId: alphaProjectId,
        messageType: 'text',
        body: 'Bonjour, la reserve R-12 est levee.',
      })
      .expect(201);

    expect(sent.body.message.status).toBe('sent');
    expect(sent.body.message.waMessageId).toMatch(/^wamid\.mock\./);
    outboundMessageId = sent.body.message.id as string;
    outboundWaMessageId = sent.body.message.waMessageId as string;
    expect(graphRequests).toHaveLength(1);
    expect(graphRequests[0]?.url).toBe(
      `/v23.0/${WHATSAPP_PHONE_NUMBER_ID}/messages`,
    );
    const payload = graphRequests[0]?.body as {
      messaging_product?: string;
      type?: string;
      text?: { body?: string };
    };
    expect(payload.messaging_product).toBe('whatsapp');
    expect(payload.type).toBe('text');
    expect(payload.text?.body).toBe('Bonjour, la reserve R-12 est levee.');

    graphMode = 'fail';
    const failed = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/whatsapp/send`)
      .send({
        toPhone: '+212611111112',
        messageType: 'text',
        body: 'Ce message echoue volontairement.',
      })
      .expect(502);
    expect(failed.body.error.code).toBe('WHATSAPP_SEND_FAILED');

    const messages = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/whatsapp/messages`)
      .query({ direction: 'outbound', limit: 50 })
      .expect(200);
    const statuses = (messages.body.messages as ReadonlyArray<{ status: string }>).map(
      (message) => message.status,
    );
    expect(statuses).toContain('sent');
    expect(statuses).toContain('failed');
    graphMode = 'ok';
  });

  it('verifies the webhook, rejects invalid signatures and processes inbound idempotently', async () => {
    const challenge = 'challenge-value';
    const verification = await alpha.agent
      .get('/api/v1/webhooks/whatsapp')
      .query({
        'hub.mode': 'subscribe',
        'hub.verify_token': WHATSAPP_VERIFY_TOKEN,
        'hub.challenge': challenge,
      })
      .expect(200);
    expect(verification.text).toBe(challenge);

    await alpha.agent
      .get('/api/v1/webhooks/whatsapp')
      .query({
        'hub.mode': 'subscribe',
        'hub.verify_token': 'wrong-token',
        'hub.challenge': challenge,
      })
      .expect(403);

    const inboundPayload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          id: WHATSAPP_BUSINESS_ACCOUNT_ID,
          changes: [
            {
              field: 'messages',
              value: {
                metadata: {
                  phone_number_id: WHATSAPP_PHONE_NUMBER_ID,
                  display_phone_number: '212600000000',
                },
                messages: [
                  {
                    id: `wamid.inbound.${runId}`,
                    from: '212622222222',
                    timestamp: String(Math.floor(Date.now() / 1_000)),
                    type: 'text',
                    text: { body: 'Quel est l etat des reserves ?' },
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    const rawInbound = JSON.stringify(inboundPayload);

    await alpha.agent
      .post('/api/v1/webhooks/whatsapp')
      .set('content-type', 'application/json')
      .set('x-hub-signature-256', 'sha256=deadbeef')
      .send(rawInbound)
      .expect(403);

    const accepted = await alpha.agent
      .post('/api/v1/webhooks/whatsapp')
      .set('content-type', 'application/json')
      .set('x-hub-signature-256', signWebhook(rawInbound))
      .send(rawInbound)
      .expect(200);
    expect(accepted.body.processed).toBe(1);

    const duplicate = await alpha.agent
      .post('/api/v1/webhooks/whatsapp')
      .set('content-type', 'application/json')
      .set('x-hub-signature-256', signWebhook(rawInbound))
      .send(rawInbound)
      .expect(200);
    expect(duplicate.body.processed).toBe(1);

    const inbound = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/whatsapp/messages`)
      .query({ direction: 'inbound', limit: 50 })
      .expect(200);
    const inboundMessages = inbound.body.messages as ReadonlyArray<{
      id: string;
      waMessageId: string;
      userId: string | null;
      status: string;
    }>;
    expect(inboundMessages.filter((message) => message.waMessageId === `wamid.inbound.${runId}`))
      .toHaveLength(1);
    expect(
      inboundMessages.find((message) => message.waMessageId === `wamid.inbound.${runId}`)?.userId,
    ).toBeNull();

    const statusPayload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          id: WHATSAPP_BUSINESS_ACCOUNT_ID,
          changes: [
            {
              field: 'messages',
              value: {
                metadata: { phone_number_id: WHATSAPP_PHONE_NUMBER_ID },
                statuses: [
                  {
                    id: outboundWaMessageId,
                    status: 'delivered',
                    timestamp: String(Math.floor(Date.now() / 1_000)),
                    recipient_id: '212611111111',
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    const rawStatus = JSON.stringify(statusPayload);
    await alpha.agent
      .post('/api/v1/webhooks/whatsapp')
      .set('content-type', 'application/json')
      .set('x-hub-signature-256', signWebhook(rawStatus))
      .send(rawStatus)
      .expect(200);

    const outbound = await alpha.agent
      .get(`/api/v1/tenants/${alpha.tenantId}/whatsapp/messages`)
      .query({ direction: 'outbound', limit: 50 })
      .expect(200);
    const delivered = (
      outbound.body.messages as ReadonlyArray<{ id: string; status: string }>
    ).find((message) => message.id === outboundMessageId);
    expect(delivered?.status).toBe('delivered');
  });

  it('indexes a PDF with page-aware extraction', async () => {
    const pdf = readFileSync(fileURLToPath(new URL('./fixtures/chantier.pdf', import.meta.url)));
    const fileId = await uploadCleanFile(alpha, alphaProjectId, {
      name: `pv-chantier-${runId}.pdf`,
      contentType: 'application/pdf',
      content: pdf,
    });

    const document = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/documents`)
      .send({
        code: `PDF-${runId}`,
        title: 'PV de chantier PDF',
        type: 'report',
        discipline: 'structure',
      })
      .expect(201);
    const pdfDocumentId = document.body.document.id as string;

    const version = await alpha.agent
      .post(
        `/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/documents/${pdfDocumentId}/versions`,
      )
      .send({ fileId, revision: 'A', notes: 'PDF extraction fixture' })
      .expect(201);

    const ingestion = await alpha.agent
      .post(`/api/v1/tenants/${alpha.tenantId}/projects/${alphaProjectId}/ai/ingest`)
      .send({ documentId: pdfDocumentId, versionId: version.body.version.id })
      .expect(201);

    expect(ingestion.body.job.status).toBe('ready');
    expect(ingestion.body.job.chunkCount).toBeGreaterThan(0);
  });
});
