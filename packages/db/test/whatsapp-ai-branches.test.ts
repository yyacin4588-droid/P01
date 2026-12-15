import { HashingEmbedder } from '@p01/ai';
import { DomainError, newId } from '@p01/shared';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { aiRecommendations, users } from '../src/schema';
import {
  appendAiExchange,
  completeIngestionJob,
  createAiConversation,
  failIngestionJob,
  generateAiRecommendations,
  getAiConversation,
  getAiDashboard,
  getDocumentVersionSource,
  listAiConversations,
  listAiRecommendations,
  searchProjectChunks,
  startIngestionJob,
  updateAiRecommendationStatus,
} from '../src/services/ai';
import { createTask } from '../src/services/collaboration';
import {
  createDocument,
  createDocumentVersion,
  createFileRecord,
  markFileScanResult,
  updateDocument,
} from '../src/services/documents';
import { createSnag } from '../src/services/field';
import {
  createCertification,
  createQuantity,
  transitionCertification,
} from '../src/services/finance';
import { createScheduleActivity } from '../src/services/planning';
import { createProject } from '../src/services/projects';
import { createTenant, type TenantRecord } from '../src/services/tenants';
import {
  deleteWhatsAppConfig,
  findWhatsAppUser,
  getWhatsAppConfig,
  listWhatsAppMessages,
  markOutboundWhatsAppFailed,
  markOutboundWhatsAppSent,
  recordInboundWhatsAppMessage,
  recordOutboundWhatsAppMessage,
  resolveWhatsAppTenant,
  updateWhatsAppMessageStatus,
  upsertWhatsAppConfig,
} from '../src/services/whatsapp';

const appDatabaseUrl = process.env.DATABASE_URL;
const authDatabaseUrl = process.env.AUTH_DATABASE_URL;
if (!appDatabaseUrl || !authDatabaseUrl) {
  throw new Error('DATABASE_URL and AUTH_DATABASE_URL must be configured for tests');
}

const db = new Database({ appDatabaseUrl, authDatabaseUrl, maxConnections: 4 });
const runId = newId().replace(/-/g, '').slice(0, 12);
const embedder = new HashingEmbedder(384);
let seq = 0;
const uniq = (prefix: string): string => `${prefix}-${runId}-${++seq}`;

async function createUser(label: string): Promise<string> {
  const [created] = await db.auth
    .insert(users)
    .values({
      name: `WA-AI branches ${label}`,
      email: `waai-${label}-${runId}@p01.test`,
      emailVerified: true,
    })
    .returning({ id: users.id });
  if (!created) {
    throw new Error(`Failed to create test user ${label}`);
  }
  return created.id;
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
    contentType: 'text/plain',
    sizeBytes: 2048,
  });
  await markFileScanResult(db, tenantId, userId, projectId, file.id, {
    scanStatus: 'clean',
    checksumSha256: 'a'.repeat(64),
    scanMessage: 'Branch test fixture',
  });
  return file.id;
}

async function createDocVersion(
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<{ readonly documentId: string; readonly versionId: string }> {
  const document = await createDocument(db, tenantId, userId, projectId, {
    code: uniq('BRDOC'),
    title: 'Branch coverage document',
    type: 'report',
  });
  const fileId = await createCleanFile(tenantId, userId, projectId, 'branch.txt');
  const version = await createDocumentVersion(db, tenantId, userId, projectId, document.id, {
    fileId,
    revision: 'A',
    notes: 'Branch fixture',
  });
  return { documentId: document.id, versionId: version.id };
}

async function certifyAmount(
  tenantId: string,
  userId: string,
  projectId: string,
  unitPrice: string,
): Promise<void> {
  const quantity = await createQuantity(db, tenantId, userId, projectId, {
    code: uniq('BRQ'),
    description: 'Branch certification quantity',
    unit: 'unit',
    contractQuantity: '10.0000',
    unitPrice,
    currency: 'MAD',
  });
  const certification = await createCertification(db, tenantId, userId, projectId, {
    reference: uniq('BRCERT'),
    title: 'Branch certification',
    periodStart: new Date(Date.now() - 86_400_000),
    periodEnd: new Date(),
    lines: [{ quantityId: quantity.id, quantity: '1.0000' }],
  });
  await transitionCertification(db, tenantId, userId, projectId, certification.id, 'submitted');
  await transitionCertification(db, tenantId, userId, projectId, certification.id, 'verified');
  await transitionCertification(db, tenantId, userId, projectId, certification.id, 'certified');
}

let ownerA: string;
let ownerB: string;
let ownerPhoneA: string;
let tenantA: TenantRecord;
let tenantB: TenantRecord;
let mainProjectId: string;
let emptyProjectId: string;
let overHighProjectId: string;
let overCriticalProjectId: string;

beforeAll(async () => {
  ownerA = await createUser('owner-a');
  ownerB = await createUser('owner-b');

  tenantA = await createTenant(db, {
    userId: ownerA,
    name: `WA-AI Alpha ${runId}`,
    slug: `waai-alpha-${runId}`,
    defaultLocale: 'ar',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });
  tenantB = await createTenant(db, {
    userId: ownerB,
    name: `WA-AI Beta ${runId}`,
    slug: `waai-beta-${runId}`,
    defaultLocale: 'fr',
    currency: 'EUR',
    timezone: 'Europe/Paris',
  });

  const main = await createProject(db, tenantA.id, ownerA, {
    code: uniq('BRMAIN'),
    name: 'Branch main project',
    status: 'execution',
    budget: '1000000.0000',
    currency: 'MAD',
  });
  mainProjectId = main.id;
  const empty = await createProject(db, tenantA.id, ownerA, {
    code: uniq('BREMPTY'),
    name: 'Branch empty project',
    status: 'execution',
    budget: '0.0000',
    currency: 'MAD',
  });
  emptyProjectId = empty.id;
  const overHigh = await createProject(db, tenantA.id, ownerA, {
    code: uniq('BROHIGH'),
    name: 'Branch overrun high project',
    status: 'execution',
    budget: '1000.0000',
    currency: 'MAD',
  });
  overHighProjectId = overHigh.id;
  const overCritical = await createProject(db, tenantA.id, ownerA, {
    code: uniq('BROCERT'),
    name: 'Branch overrun critical project',
    status: 'execution',
    budget: '1000.0000',
    currency: 'MAD',
  });
  overCriticalProjectId = overCritical.id;

  ownerPhoneA = `+21260000${runId.slice(0, 4)}`;
  await db.auth.update(users).set({ phoneNumber: ownerPhoneA }).where(eq(users.id, ownerA));
});

afterAll(async () => {
  await db.close();
});

describe('AI conversations: fallbacks and project filters', () => {
  it('defaults a whitespace title and filters conversations by project (value, null, undefined)', async () => {
    const noProject = await createAiConversation(db, tenantA.id, ownerA, { title: '   ' });
    expect(noProject.title).toBe('New conversation');
    expect(noProject.assistantKey).toBe('general');
    expect(noProject.projectId).toBeNull();

    const withProject = await createAiConversation(db, tenantA.id, ownerA, {
      projectId: mainProjectId,
      title: '  Branch project chat  ',
    });
    expect(withProject.title).toBe('Branch project chat');

    const byProject = await listAiConversations(db, tenantA.id, ownerA, {
      projectId: mainProjectId,
    });
    expect(byProject.map((item) => item.id)).toContain(withProject.id);
    expect(byProject.map((item) => item.id)).not.toContain(noProject.id);

    const withoutProject = await listAiConversations(db, tenantA.id, ownerA, { projectId: null });
    expect(withoutProject.map((item) => item.id)).toContain(noProject.id);
    expect(withoutProject.map((item) => item.id)).not.toContain(withProject.id);

    const all = await listAiConversations(db, tenantA.id, ownerA);
    expect(all.map((item) => item.id)).toEqual(
      expect.arrayContaining([noProject.id, withProject.id]),
    );
  });

  it('appends an exchange with no citations and no tool calls', async () => {
    const conversation = await createAiConversation(db, tenantA.id, ownerA, {
      title: 'No citations chat',
    });
    const exchange = await appendAiExchange(db, tenantA.id, ownerA, {
      conversationId: conversation.id,
      userContent: 'Question sans sources ?',
      assistantContent: 'Réponse sans sources.',
      language: 'fr',
      provider: 'extractive',
      model: 'extractive-test',
      promptTokens: 5,
      completionTokens: 7,
      latencyMs: 11,
      citations: [],
      toolCalls: [],
    });
    expect(exchange.assistantMessage.citations).toEqual([]);
    const detail = await getAiConversation(db, tenantA.id, ownerA, conversation.id);
    expect(detail.messages).toHaveLength(2);
    expect(detail.messages[1]?.citations).toEqual([]);
    expect(detail.toolCalls).toEqual([]);
  });

  it('maps omitted/null citation fields and omitted tool-call fields', async () => {
    const conversation = await createAiConversation(db, tenantA.id, ownerA, {
      title: 'Minimal citation chat',
    });
    const exchange = await appendAiExchange(db, tenantA.id, ownerA, {
      conversationId: conversation.id,
      userContent: 'Résume ce document',
      assistantContent: 'Résumé.',
      language: 'fr',
      provider: 'extractive',
      model: 'extractive-test',
      promptTokens: 5,
      completionTokens: 7,
      latencyMs: 11,
      citations: [
        { sourceType: 'document', label: 'Sans score', snippet: 'Extrait sans score ni page.' },
        {
          sourceType: 'document',
          sourceId: null,
          label: 'Score null',
          snippet: 'Extrait avec score null.',
          page: null,
          score: null,
          metadata: undefined,
        },
        {
          sourceType: 'snag',
          sourceId: newId(),
          label: 'Score fourni',
          snippet: 'Extrait avec score fourni.',
          page: 2,
          score: 0.5,
          metadata: { chunkIndex: 3 },
        },
      ],
      toolCalls: [{ toolName: 'search_documents', arguments: { query: 'dalle' } }],
    });
    const citations = exchange.assistantMessage.citations;
    expect(citations).toHaveLength(3);
    expect(citations[0]?.score).toBeNull();
    expect(citations[0]?.page).toBeNull();
    expect(citations[0]?.sourceId).toBeNull();
    expect(citations[0]?.metadata).toEqual({});
    expect(citations[1]?.score).toBeNull();
    expect(citations[2]?.score).toBeCloseTo(0.5, 4);
    expect(citations[2]?.page).toBe(2);
    expect(citations[2]?.metadata).toEqual({ chunkIndex: 3 });

    const detail = await getAiConversation(db, tenantA.id, ownerA, conversation.id);
    expect(detail.toolCalls).toHaveLength(1);
    expect(detail.toolCalls[0]?.resultSummary).toBeNull();
    expect(detail.toolCalls[0]?.status).toBe('success');
    expect(detail.toolCalls[0]?.durationMs).toBe(0);
    expect(detail.toolCalls[0]?.errorMessage).toBeNull();
    expect(detail.messages[1]?.citations[0]?.score).toBeNull();
  });

  it('skips citations belonging to other conversations of the tenant', async () => {
    const withCitation = await createAiConversation(db, tenantA.id, ownerA, {
      title: 'Conversation avec citation',
    });
    await appendAiExchange(db, tenantA.id, ownerA, {
      conversationId: withCitation.id,
      userContent: 'Question',
      assistantContent: 'Réponse citée.',
      language: 'fr',
      provider: 'extractive',
      model: 'extractive-test',
      promptTokens: 3,
      completionTokens: 5,
      latencyMs: 9,
      citations: [{ sourceType: 'document', label: 'Doc cité', snippet: 'Extrait cité.' }],
      toolCalls: [],
    });
    const plain = await createAiConversation(db, tenantA.id, ownerA, {
      title: 'Conversation sans citation',
    });
    await appendAiExchange(db, tenantA.id, ownerA, {
      conversationId: plain.id,
      userContent: 'Question',
      assistantContent: 'Réponse non citée.',
      language: 'fr',
      provider: 'extractive',
      model: 'extractive-test',
      promptTokens: 3,
      completionTokens: 5,
      latencyMs: 9,
      citations: [],
      toolCalls: [],
    });

    const plainDetail = await getAiConversation(db, tenantA.id, ownerA, plain.id);
    expect(plainDetail.messages).toHaveLength(2);
    expect(plainDetail.messages.every((message) => message.citations.length === 0)).toBe(true);

    const citedDetail = await getAiConversation(db, tenantA.id, ownerA, withCitation.id);
    expect(citedDetail.messages[1]?.citations).toHaveLength(1);
    expect(citedDetail.messages[1]?.citations[0]?.label).toBe('Doc cité');

    await expectDomainError(
      getAiConversation(db, tenantA.id, ownerA, newId()),
      'AI_CONVERSATION_NOT_FOUND',
      404,
    );
  });
});

describe('AI ingestion edge cases', () => {
  it('rejects document-version lookup and completion without a started job', async () => {
    await expectDomainError(
      getDocumentVersionSource(db, tenantA.id, ownerA, mainProjectId, newId()),
      'DOCUMENT_VERSION_NOT_FOUND',
      404,
    );
    await expectDomainError(
      completeIngestionJob(db, tenantA.id, ownerA, mainProjectId, newId(), []),
      'AI_INGESTION_NOT_STARTED',
      409,
    );
  });

  it('completes with zero chunks, then re-ingests one chunk', async () => {
    const { documentId, versionId } = await createDocVersion(tenantA.id, ownerA, mainProjectId);
    const source = await getDocumentVersionSource(db, tenantA.id, ownerA, mainProjectId, versionId);
    expect(source.documentId).toBe(documentId);

    await startIngestionJob(db, tenantA.id, ownerA, mainProjectId, documentId, versionId);
    const emptyJob = await completeIngestionJob(
      db,
      tenantA.id,
      ownerA,
      mainProjectId,
      versionId,
      [],
    );
    expect(emptyJob.status).toBe('ready');
    expect(emptyJob.chunkCount).toBe(0);
    expect(emptyJob.characterCount).toBe(0);

    await startIngestionJob(db, tenantA.id, ownerA, mainProjectId, documentId, versionId);
    const content = 'La dalle du niveau trois est prévue en mars.';
    const otherContent = 'Le coffrage des voiles commence lundi prochain.';
    const [vector, otherVector] = await embedder.embed([content, otherContent]);
    const job = await completeIngestionJob(db, tenantA.id, ownerA, mainProjectId, versionId, [
      {
        index: 0,
        content,
        heading: 'Planning',
        page: null,
        tokenCount: 9,
        contentHash: 'e'.repeat(64),
        embedding: vector ?? [],
      },
      {
        index: 1,
        content: otherContent,
        heading: 'Coffrage',
        page: null,
        tokenCount: 8,
        contentHash: 'f'.repeat(64),
        embedding: otherVector ?? [],
      },
    ]);
    expect(job.status).toBe('ready');
    expect(job.chunkCount).toBe(2);
  });

  it('fails ingestion without a prior start (insert path) and truncates the message', async () => {
    const { documentId, versionId } = await createDocVersion(tenantA.id, ownerA, mainProjectId);
    const failed = await failIngestionJob(
      db,
      tenantA.id,
      ownerA,
      mainProjectId,
      documentId,
      versionId,
      'x'.repeat(2100),
    );
    expect(failed.status).toBe('failed');
    // Error string is capped in the service before persistence.
    expect(failed.errorMessage).toHaveLength(2000);

    const second = await createDocVersion(tenantA.id, ownerA, mainProjectId);
    await startIngestionJob(
      db,
      tenantA.id,
      ownerA,
      mainProjectId,
      second.documentId,
      second.versionId,
    );
    const failedExisting = await failIngestionJob(
      db,
      tenantA.id,
      ownerA,
      mainProjectId,
      second.documentId,
      second.versionId,
      'Échec après démarrage',
    );
    expect(failedExisting.status).toBe('failed');
    expect(failedExisting.errorMessage).toBe('Échec après démarrage');
  });

  it('returns no chunks for an empty project and scores zero lexical matches', async () => {
    const emptyResults = await searchProjectChunks(
      db,
      tenantA.id,
      ownerA,
      emptyProjectId,
      'dalle',
      new Array<number>(384).fill(0),
      5,
    );
    expect(emptyResults).toEqual([]);

    const [hitVector] = await embedder.embed(['dalle niveau trois mars']);
    const hits = await searchProjectChunks(
      db,
      tenantA.id,
      ownerA,
      mainProjectId,
      'dalle',
      hitVector ?? [],
      5,
    );
    expect(hits.length).toBeGreaterThan(0);
    // The second chunk shares no lexeme with the query: its lexical score is
    // zero while maxLexical > 0, exercising the per-row zero fallback.
    expect(hits.some((hit) => hit.content.includes('dalle'))).toBe(true);

    const noLexical = await searchProjectChunks(
      db,
      tenantA.id,
      ownerA,
      mainProjectId,
      'zzqxwkj nonexistenttoken',
      new Array<number>(384).fill(0),
      5,
    );
    expect(Array.isArray(noLexical)).toBe(true);
    expect(noLexical).toHaveLength(0);
  });
});

describe('AI recommendations generation branches', () => {
  it('covers every priority, past/future delayed activities, ack counting and filters', async () => {
    const yesterday = new Date(Date.now() - 86_400_000);
    const priorities = ['low', 'medium', 'high', 'critical'] as const;
    for (const [index, priority] of priorities.entries()) {
      await createTask(db, tenantA.id, ownerA, mainProjectId, {
        reference: uniq(`BRTASK${index}`),
        title: `Overdue ${priority} task`,
        priority,
        dueDate: yesterday,
      });
    }
    await createSnag(db, tenantA.id, ownerA, mainProjectId, {
      reference: uniq('BRSNAG'),
      title: 'Overdue low snag',
      priority: 'low',
      dueDate: yesterday,
    });
    await createScheduleActivity(db, tenantA.id, ownerA, mainProjectId, {
      code: uniq('BRAPAST'),
      name: 'Retarded activity past end',
      startDate: new Date(Date.now() - 10 * 86_400_000),
      endDate: new Date(Date.now() - 2 * 86_400_000),
      status: 'delayed',
      progress: '10.00',
    });
    await createScheduleActivity(db, tenantA.id, ownerA, mainProjectId, {
      code: uniq('BRAFUT'),
      name: 'Delayed activity future end',
      startDate: new Date(Date.now() - 86_400_000),
      endDate: new Date(Date.now() + 30 * 86_400_000),
      status: 'delayed',
      progress: '20.00',
    });
    const rejected = await createDocument(db, tenantA.id, ownerA, mainProjectId, {
      code: uniq('BRREJ'),
      title: 'Rejected branch plan',
      type: 'plan',
    });
    await updateDocument(db, tenantA.id, ownerA, mainProjectId, rejected.id, {
      status: 'rejected',
    });

    const result = await generateAiRecommendations(db, tenantA.id, ownerA, mainProjectId);
    expect(result.generated).toBeGreaterThanOrEqual(7);
    expect(result.items.some((item) => item.severity === 'low')).toBe(true);
    expect(result.items.some((item) => item.severity === 'medium')).toBe(true);
    expect(result.items.some((item) => item.severity === 'high')).toBe(true);
    expect(result.items.some((item) => item.severity === 'critical')).toBe(true);
    expect(result.items.some((item) => item.source === 'planning')).toBe(true);
    expect(result.items.some((item) => item.source === 'finance')).toBe(false);

    const target = result.items.find((item) => item.fingerprint.startsWith('task-overdue:'));
    if (!target) {
      throw new Error('Expected a task-overdue recommendation');
    }
    await expectDomainError(
      updateAiRecommendationStatus(db, tenantA.id, ownerA, mainProjectId, newId(), 'dismissed'),
      'AI_RECOMMENDATION_NOT_FOUND',
      404,
    );
    const acknowledged = await updateAiRecommendationStatus(
      db,
      tenantA.id,
      ownerA,
      mainProjectId,
      target.id,
      'acknowledged',
    );
    expect(acknowledged.status).toBe('acknowledged');

    const second = await generateAiRecommendations(db, tenantA.id, ownerA, mainProjectId);
    expect(second.generated).toBe(0);
    // totalOpen must count the acknowledged item (new || acknowledged).
    expect(second.totalOpen).toBeGreaterThanOrEqual(1);

    const alerts = await listAiRecommendations(db, tenantA.id, ownerA, mainProjectId, {
      type: 'alert',
    });
    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts.every((item) => item.type === 'alert')).toBe(true);
    const predictions = await listAiRecommendations(db, tenantA.id, ownerA, mainProjectId, {
      type: 'prediction',
      status: 'new',
    });
    expect(predictions.length).toBeGreaterThan(0);
    expect(predictions.every((item) => item.type === 'prediction')).toBe(true);

    // Null confidence is a legitimate stored value (column is nullable):
    // listing must map it to null rather than Number(null).
    await db.withTenant(tenantA.id, ownerA, async (tx) => {
      await tx
        .update(aiRecommendations)
        .set({ confidence: null, updatedBy: ownerA, updatedAt: new Date() })
        .where(
          and(eq(aiRecommendations.tenantId, tenantA.id), eq(aiRecommendations.id, target.id)),
        );
    });
    const listed = await listAiRecommendations(db, tenantA.id, ownerA, mainProjectId, {
      status: 'acknowledged',
    });
    expect(listed.find((item) => item.id === target.id)?.confidence).toBeNull();
  });

  it('generates a high-severity overrun at +5% and a critical one at +20%', async () => {
    await certifyAmount(tenantA.id, ownerA, overHighProjectId, '1050.0000');
    const high = await generateAiRecommendations(db, tenantA.id, ownerA, overHighProjectId);
    const highItem = high.items.find((item) => item.source === 'finance');
    expect(highItem?.severity).toBe('high');

    await certifyAmount(tenantA.id, ownerA, overCriticalProjectId, '1200.0000');
    const critical = await generateAiRecommendations(db, tenantA.id, ownerA, overCriticalProjectId);
    const criticalItem = critical.items.find((item) => item.source === 'finance');
    expect(criticalItem?.severity).toBe('critical');

    const empty = await generateAiRecommendations(db, tenantA.id, ownerA, emptyProjectId);
    expect(empty.generated).toBe(0);
    expect(empty.items.some((item) => item.source === 'finance')).toBe(false);
  });
});

describe('AI dashboard empty vs populated project', () => {
  it('computes health fallbacks on an empty project and real ratios on a populated one', async () => {
    const empty = await getAiDashboard(db, tenantA.id, ownerA, emptyProjectId);
    expect(empty.recommendationsOpen).toBe(0);
    expect(empty.predictedDelays).toBe(0);
    expect(empty.bySeverity).toEqual([]);
    expect(empty.projectHealthIndex).toBeGreaterThanOrEqual(0);
    expect(empty.projectHealthIndex).toBeLessThanOrEqual(100);

    const populated = await getAiDashboard(db, tenantA.id, ownerA, mainProjectId);
    expect(populated.predictedDelays).toBeGreaterThanOrEqual(2);
    expect(populated.recommendationsOpen).toBeGreaterThanOrEqual(1);
    expect(populated.projectHealthIndex).toBeGreaterThanOrEqual(0);
    expect(populated.projectHealthIndex).toBeLessThanOrEqual(100);
  });
});

describe('WhatsApp configuration update and missing-config paths', () => {
  it('creates with explicit fields, updates with omitted fields, rejects delete without config', async () => {
    await expectDomainError(
      deleteWhatsAppConfig(db, tenantB.id, ownerB),
      'WHATSAPP_CONFIG_NOT_FOUND',
      404,
    );
    const phoneNumberId = `phone-br-${runId}`;
    const created = await upsertWhatsAppConfig(db, tenantA.id, ownerA, {
      phoneNumberId,
      businessAccountId: `business-br-${runId}`,
      displayPhone: '+212522000000',
      accessTokenCiphertext: 'v1:first-token',
      templateNamespace: 'branch-ns',
      isActive: true,
    });
    expect(created.templateNamespace).toBe('branch-ns');
    expect(created.isActive).toBe(true);
    await expect(resolveWhatsAppTenant(db, phoneNumberId)).resolves.toBe(tenantA.id);
    await expect(resolveWhatsAppTenant(db, `missing-br-${runId}`)).resolves.toBeNull();

    const updated = await upsertWhatsAppConfig(db, tenantA.id, ownerA, {
      phoneNumberId,
      businessAccountId: `business-br-${runId}`,
      displayPhone: '+212522000001',
      accessTokenCiphertext: 'v1:second-token',
    });
    expect(updated.id).toBe(created.id);
    expect(updated.displayPhone).toBe('+212522000001');
    expect(updated.templateNamespace).toBeNull();
    expect(updated.isActive).toBe(true);

    const loaded = await getWhatsAppConfig(db, tenantA.id, ownerA);
    expect(loaded?.id).toBe(created.id);

    // Insert path with omitted optional fields falls back to null/true.
    const tenantBConfig = await upsertWhatsAppConfig(db, tenantB.id, ownerB, {
      phoneNumberId: `phone-br-b-${runId}`,
      businessAccountId: `business-br-b-${runId}`,
      displayPhone: '+212522000002',
      accessTokenCiphertext: 'v1:b-token',
    });
    expect(tenantBConfig.templateNamespace).toBeNull();
    expect(tenantBConfig.isActive).toBe(true);

    const identity = await findWhatsAppUser(db, tenantA.id, ownerPhoneA);
    expect(identity?.userId).toBe(ownerA);
    await expect(findWhatsAppUser(db, tenantA.id, '+212699999998')).resolves.toBeNull();

    await deleteWhatsAppConfig(db, tenantA.id, ownerA);
    await expect(getWhatsAppConfig(db, tenantA.id, ownerA)).resolves.toBeNull();
    await expectDomainError(
      deleteWhatsAppConfig(db, tenantA.id, ownerA),
      'WHATSAPP_CONFIG_NOT_FOUND',
      404,
    );
  });
});

describe('WhatsApp messages: minimal fields, sent/failed marks, unknown sender', () => {
  it('records queued/delivered/sent outbound variants and marks sent or failed', async () => {
    const queued = await recordOutboundWhatsAppMessage(db, tenantA.id, ownerA, {
      fromPhone: '+212522000000',
      toPhone: '+212600000000',
      messageType: 'text',
      status: 'queued',
    });
    expect(queued.waMessageId).toBeNull();
    expect(queued.templateName).toBeNull();
    expect(queued.body).toBeNull();
    expect(queued.payload).toEqual({});
    expect(queued.errorMessage).toBeNull();
    expect(queued.sentAt).toBeNull();

    const delivered = await recordOutboundWhatsAppMessage(db, tenantA.id, ownerA, {
      projectId: mainProjectId,
      waMessageId: `wamid-br-delivered-${runId}`,
      fromPhone: '+212522000000',
      toPhone: '+212600000000',
      messageType: 'template',
      templateName: 'snag_update',
      body: 'Réserve levée',
      status: 'delivered',
      payload: { kind: 'template' },
    });
    expect(delivered.sentAt).not.toBeNull();
    expect(delivered.payload).toEqual({ kind: 'template' });

    const sent = await recordOutboundWhatsAppMessage(db, tenantA.id, ownerA, {
      waMessageId: `wamid-br-sent-${runId}`,
      fromPhone: '+212522000000',
      toPhone: '+212600000000',
      messageType: 'text',
      body: 'Envoyé',
      status: 'sent',
    });
    expect(sent.sentAt).not.toBeNull();

    const sentAt = new Date('2026-01-15T10:30:00.000Z');
    const marked = await markOutboundWhatsAppSent(
      db,
      tenantA.id,
      ownerA,
      queued.id,
      `wamid-br-queued-${runId}`,
      sentAt,
    );
    expect(marked.status).toBe('sent');
    expect(marked.waMessageId).toBe(`wamid-br-queued-${runId}`);
    expect(marked.sentAt).toBe(sentAt.toISOString());
    expect(marked.errorMessage).toBeNull();

    await expectDomainError(
      markOutboundWhatsAppSent(db, tenantA.id, ownerA, newId(), 'wamid-br-missing', new Date()),
      'WHATSAPP_MESSAGE_NOT_FOUND',
      404,
    );
    await expectDomainError(
      markOutboundWhatsAppFailed(db, tenantA.id, ownerA, newId(), 'boom'),
      'WHATSAPP_MESSAGE_NOT_FOUND',
      404,
    );

    const failed = await markOutboundWhatsAppFailed(
      db,
      tenantA.id,
      ownerA,
      delivered.id,
      'y'.repeat(2100),
    );
    expect(failed.status).toBe('failed');
    expect(failed.errorMessage).toHaveLength(2000);
  });

  it('records verified and unknown-sender inbound messages and filters by direction', async () => {
    const verified = await recordInboundWhatsAppMessage(db, tenantA.id, ownerA, {
      waMessageId: `wamid-br-in-ok-${runId}`,
      fromPhone: '+212600000000',
      toPhone: '+212522000000',
      messageType: 'text',
      body: 'Bonjour',
      payload: { type: 'text' },
      receivedAt: new Date(),
    });
    expect(verified.created).toBe(true);
    expect(verified.message.userId).toBe(ownerA);
    expect(verified.message.body).toBe('Bonjour');

    const duplicate = await recordInboundWhatsAppMessage(db, tenantA.id, ownerA, {
      waMessageId: `wamid-br-in-ok-${runId}`,
      fromPhone: '+212600000000',
      toPhone: '+212522000000',
      messageType: 'text',
      body: 'Bonjour (doublon webhook)',
      receivedAt: new Date(),
    });
    expect(duplicate.created).toBe(false);
    expect(duplicate.message.id).toBe(verified.message.id);

    const unknown = await recordInboundWhatsAppMessage(db, tenantA.id, null, {
      waMessageId: `wamid-br-in-unknown-${runId}`,
      fromPhone: '+212699999999',
      toPhone: '+212522000000',
      messageType: 'text',
      receivedAt: new Date(),
    });
    expect(unknown.created).toBe(true);
    expect(unknown.message.userId).toBeNull();
    expect(unknown.message.body).toBeNull();
    expect(unknown.message.payload).toEqual({});

    const unfiltered = await listWhatsAppMessages(db, tenantA.id, ownerA);
    expect(unfiltered.map((item) => item.id)).toEqual(
      expect.arrayContaining([verified.message.id, unknown.message.id]),
    );

    const inbound = await listWhatsAppMessages(db, tenantA.id, ownerA, {
      direction: 'inbound',
    });
    expect(inbound.map((item) => item.waMessageId)).toEqual(
      expect.arrayContaining([verified.message.waMessageId, unknown.message.waMessageId]),
    );
    expect(inbound.every((item) => item.direction === 'inbound')).toBe(true);

    const outbound = await listWhatsAppMessages(db, tenantA.id, ownerA, {
      direction: 'outbound',
      limit: 50,
    });
    expect(outbound.length).toBeGreaterThan(0);
    expect(outbound.every((item) => item.direction === 'outbound')).toBe(true);
  });
});

describe('WhatsApp status updates: error text, sentAt backfill and unknown ids', () => {
  it('sequences queued -> delivered -> read -> failed on one waMessageId', async () => {
    const waMessageId = `wamid-br-seq-${runId}`;
    await recordOutboundWhatsAppMessage(db, tenantA.id, ownerA, {
      waMessageId,
      fromPhone: '+212522000000',
      toPhone: '+212600000000',
      messageType: 'text',
      body: 'Suivi',
      status: 'queued',
    });

    const delivered = await updateWhatsAppMessageStatus(
      db,
      tenantA.id,
      waMessageId,
      'delivered',
      'webhook accusé partiel',
    );
    expect(delivered?.status).toBe('delivered');
    expect(delivered?.errorMessage).toBe('webhook accusé partiel');
    // Existing sentAt is null, so the service must backfill it.
    expect(delivered?.sentAt).not.toBeNull();
    const firstSentAt = delivered?.sentAt;

    const read = await updateWhatsAppMessageStatus(db, tenantA.id, waMessageId, 'read');
    expect(read?.status).toBe('read');
    // No error message supplied: previous value is preserved.
    expect(read?.errorMessage).toBe('webhook accusé partiel');
    expect(read?.sentAt).toBe(firstSentAt);

    const failed = await updateWhatsAppMessageStatus(db, tenantA.id, waMessageId, 'failed');
    expect(failed?.status).toBe('failed');
    expect(failed?.errorMessage).toBe('webhook accusé partiel');
    expect(failed?.sentAt).toBe(firstSentAt);

    await expect(
      updateWhatsAppMessageStatus(db, tenantA.id, `wamid-br-missing-${runId}`, 'sent'),
    ).resolves.toBeNull();
  });
});
