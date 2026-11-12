import { HashingEmbedder, chunkText } from '@p01/ai';
import { DomainError, newId } from '@p01/shared';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { aiDocumentChunks, users } from '../src/schema';
import {
  appendAiExchange,
  completeIngestionJob,
  createAiConversation,
  deleteAiConversation,
  failIngestionJob,
  generateAiRecommendations,
  getAiConversation,
  getAiDashboard,
  getDocumentVersionSource,
  listAiConversations,
  listAiRecommendations,
  listIngestionJobs,
  searchProjectChunks,
  startIngestionJob,
  updateAiRecommendationStatus,
} from '../src/services/ai';
import { verifyAuditChain } from '../src/services/audit';
import { createTask } from '../src/services/collaboration';
import {
  createDocument,
  createDocumentVersion,
  createFileRecord,
  markFileScanResult,
  updateDocument,
} from '../src/services/documents';
import { createSnag } from '../src/services/field';
import { createScheduleActivity } from '../src/services/planning';
import { createProject } from '../src/services/projects';
import { createMaterial, createStockItem } from '../src/services/resources';
import { createTenant, type TenantRecord } from '../src/services/tenants';
import {
  deleteWhatsAppConfig,
  findWhatsAppUser,
  getWhatsAppConfig,
  listWhatsAppMessages,
  markOutboundWhatsAppFailed,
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

async function createUser(label: string): Promise<string> {
  const [created] = await db.auth
    .insert(users)
    .values({
      name: `P5 ${label}`,
      email: `p5-${label}-${runId}@p01.test`,
      emailVerified: true,
    })
    .returning({ id: users.id });
  if (!created) {
    throw new Error(`Failed to create test user ${label}`);
  }
  return created.id;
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
    checksumSha256: 'b'.repeat(64),
    scanMessage: 'P5 test fixture',
  });
  return file.id;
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

let ownerA: string;
let ownerB: string;
let tenantA: TenantRecord;
let tenantB: TenantRecord;
let projectAId: string;
let documentId: string;
let versionId: string;
let recommendationId: string;
let whatsappPhoneNumberId: string;

beforeAll(async () => {
  ownerA = await createUser('owner-a');
  ownerB = await createUser('owner-b');

  tenantA = await createTenant(db, {
    userId: ownerA,
    name: `P5 Alpha ${runId}`,
    slug: `p5-alpha-${runId}`,
    defaultLocale: 'ar',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });
  tenantB = await createTenant(db, {
    userId: ownerB,
    name: `P5 Beta ${runId}`,
    slug: `p5-beta-${runId}`,
    defaultLocale: 'fr',
    currency: 'EUR',
    timezone: 'Europe/Paris',
  });

  const projectA = await createProject(db, tenantA.id, ownerA, {
    code: `P5-A-${runId}`,
    name: 'P5 Alpha project',
    status: 'execution',
    budget: '1000000.0000',
    currency: 'MAD',
  });
  projectAId = projectA.id;

  await createProject(db, tenantB.id, ownerB, {
    code: `P5-B-${runId}`,
    name: 'P5 Beta project',
    status: 'execution',
    budget: '500000.0000',
    currency: 'EUR',
  });

  await db.auth
    .update(users)
    .set({ phoneNumber: `+21260000${runId.slice(0, 4)}` })
    .where(eq(users.id, ownerA));
});

afterAll(async () => {
  await db.close();
});

describe('AI conversations and citations', () => {
  it('creates a conversation and appends an exchange with citations', async () => {
    const conversation = await createAiConversation(db, tenantA.id, ownerA, {
      projectId: projectAId,
      assistantKey: 'site',
      title: 'Open snags review',
    });
    expect(conversation.projectId).toBe(projectAId);

    const exchange = await appendAiExchange(db, tenantA.id, ownerA, {
      conversationId: conversation.id,
      userContent: 'ما هي التحفظات المفتوحة في المشروع؟',
      assistantContent: 'توجد تحفظة واحدة مفتوحة تتعلق بفissure في الطابق الثاني. [1]',
      language: 'ar',
      provider: 'hashing',
      model: 'extractive',
      promptTokens: 12,
      completionTokens: 24,
      latencyMs: 35,
      citations: [
        {
          sourceType: 'document',
          sourceId: null,
          label: 'Rapport de visite',
          snippet: 'La fissure du voile au niveau 2 fait objet de la réserve R-12.',
          page: 3,
          score: 0.91,
          metadata: { chunkIndex: 0 },
        },
      ],
      toolCalls: [
        {
          toolName: 'list_snags',
          arguments: { status: 'open' },
          resultSummary: { count: 1 },
          status: 'success',
          durationMs: 18,
        },
      ],
    });

    expect(exchange.assistantMessage.citations).toHaveLength(1);
    expect(exchange.assistantMessage.citations[0]?.label).toBe('Rapport de visite');

    const detail = await getAiConversation(db, tenantA.id, ownerA, conversation.id);
    expect(detail.messages).toHaveLength(2);
    expect(detail.messages[0]?.role).toBe('user');
    expect(detail.messages[1]?.citations[0]?.score).toBeCloseTo(0.91, 4);
    expect(detail.toolCalls[0]?.toolName).toBe('list_snags');
  });

  it('lists only the current user conversations', async () => {
    const other = await createAiConversation(db, tenantA.id, ownerA, {
      title: 'Another conversation',
    });
    const list = await listAiConversations(db, tenantA.id, ownerA);
    expect(list.map((item) => item.id)).toContain(other.id);
  });

  it('isolates conversations across tenants', async () => {
    const conversationB = await createAiConversation(db, tenantB.id, ownerB, {
      title: 'Tenant B conversation',
    });

    await expectDomainError(
      getAiConversation(db, tenantA.id, ownerA, conversationB.id),
      'AI_CONVERSATION_NOT_FOUND',
      404,
    );

    const listB = await listAiConversations(db, tenantB.id, ownerB);
    expect(listB.map((item) => item.id)).toEqual([conversationB.id]);
  });

  it('soft deletes a conversation with an audit entry', async () => {
    const conversation = await createAiConversation(db, tenantA.id, ownerA, {
      title: 'Temporary conversation',
    });
    await deleteAiConversation(db, tenantA.id, ownerA, conversation.id);
    await expectDomainError(
      getAiConversation(db, tenantA.id, ownerA, conversation.id),
      'AI_CONVERSATION_NOT_FOUND',
      404,
    );
  });
});

describe('document ingestion and hybrid retrieval', () => {
  it('ingests document chunks and retrieves them with hybrid scores', async () => {
    const document = await createDocument(db, tenantA.id, ownerA, projectAId, {
      code: `DOC-${runId}`,
      title: 'Rapport de visite chantier',
      type: 'report',
    });
    documentId = document.id;
    const fileId = await createCleanFile(
      tenantA.id,
      ownerA,
      projectAId,
      'rapport-visite.txt',
    );
    const version = await createDocumentVersion(db, tenantA.id, ownerA, projectAId, documentId, {
      fileId,
      revision: 'A',
      notes: 'Initial issue',
    });
    versionId = version.id;

    const source = await getDocumentVersionSource(db, tenantA.id, ownerA, projectAId, versionId);
    expect(source.documentTitle).toBe('Rapport de visite chantier');
    expect(source.originalName).toBe('rapport-visite.txt');

    await startIngestionJob(db, tenantA.id, ownerA, projectAId, documentId, versionId);
    const content =
      '# Réserves\n\nLa fissure du voile au niveau 2 fait objet de la réserve R-12. Elle doit être levée avant la réception.\n\n# Planning\n\nLa dalle du niveau 3 est prévue en mars 2027.';
    const chunks = chunkText(content, { maxChars: 400 });
    const vectors = await embedder.embed(chunks.map((chunk) => chunk.content));
    const job = await completeIngestionJob(
      db,
      tenantA.id,
      ownerA,
      projectAId,
      versionId,
      chunks.map((chunk, index) => ({
        index: chunk.index,
        content: chunk.content,
        heading: chunk.heading,
        page: null,
        tokenCount: chunk.tokenCount,
        contentHash: 'c'.repeat(64),
        embedding: vectors[index] ?? [],
      })),
    );
    expect(job.status).toBe('ready');
    expect(job.chunkCount).toBe(chunks.length);

    const jobs = await listIngestionJobs(db, tenantA.id, ownerA, projectAId);
    expect(jobs[0]?.versionId).toBe(versionId);

    const [queryVector] = await embedder.embed(['réserve fissure voile niveau 2']);
    const results = await searchProjectChunks(
      db,
      tenantA.id,
      ownerA,
      projectAId,
      'réserve fissure voile niveau 2',
      queryVector ?? [],
      5,
    );
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]?.documentId).toBe(documentId);
    expect(results[0]?.content).toContain('fissure');
    expect(results[0]?.score).toBeGreaterThan(0);
  });

  it('replaces chunks on re-ingestion instead of duplicating them', async () => {
    await startIngestionJob(db, tenantA.id, ownerA, projectAId, documentId, versionId);
    const [vector] = await embedder.embed(['planning dalle niveau 3 mars 2027']);
    await completeIngestionJob(db, tenantA.id, ownerA, projectAId, versionId, [
      {
        index: 0,
        content: 'La dalle du niveau 3 est prévue en mars 2027.',
        heading: 'Planning',
        page: null,
        tokenCount: 12,
        contentHash: 'd'.repeat(64),
        embedding: vector ?? [],
      },
    ]);
    const rows = await db.withTenant(tenantA.id, ownerA, async (tx) =>
      tx
        .select({ id: aiDocumentChunks.id })
        .from(aiDocumentChunks)
        .where(
          and(
            eq(aiDocumentChunks.tenantId, tenantA.id),
            eq(aiDocumentChunks.versionId, versionId),
          ),
        ),
    );
    expect(rows).toHaveLength(1);
  });

  it('records a failed ingestion job with an error message', async () => {
    const document = await createDocument(db, tenantA.id, ownerA, projectAId, {
      code: `DOC-FAIL-${runId}`,
      title: 'Unsupported scan',
      type: 'report',
    });
    const fileId = await createCleanFile(tenantA.id, ownerA, projectAId, 'scan.bin');
    const version = await createDocumentVersion(db, tenantA.id, ownerA, projectAId, document.id, {
      fileId,
      revision: 'A',
    });
    await startIngestionJob(db, tenantA.id, ownerA, projectAId, document.id, version.id);
    const failed = await failIngestionJob(
      db,
      tenantA.id,
      ownerA,
      projectAId,
      document.id,
      version.id,
      'Unsupported file type',
    );
    expect(failed.status).toBe('failed');
    expect(failed.errorMessage).toBe('Unsupported file type');
  });

  it('does not expose chunks across tenants', async () => {
    await expectDomainError(
      searchProjectChunks(
        db,
        tenantB.id,
        ownerB,
        projectAId,
        'réserve',
        new Array(384).fill(0),
        5,
      ),
      'PROJECT_NOT_FOUND',
      404,
    );
  });
});

describe('AI recommendations and G09 dashboard', () => {
  it('generates deterministic recommendations from project signals', async () => {
    const yesterday = new Date(Date.now() - 86_400_000);
    await createTask(db, tenantA.id, ownerA, projectAId, {
      reference: `T-OVERDUE-${runId}`,
      title: 'Close the facade snag',
      priority: 'high',
      dueDate: yesterday,
    });
    await createSnag(db, tenantA.id, ownerA, projectAId, {
      reference: `S-OVERDUE-${runId}`,
      title: 'Fissure voile niveau 2',
      priority: 'critical',
      dueDate: yesterday,
    });
    await createScheduleActivity(db, tenantA.id, ownerA, projectAId, {
      code: `A-DELAY-${runId}`,
      name: 'Dalle niveau 3',
      startDate: new Date(Date.now() - 10 * 86_400_000),
      endDate: new Date(Date.now() - 2 * 86_400_000),
      status: 'delayed',
      progress: '35.00',
    });
    const rejected = await createDocument(db, tenantA.id, ownerA, projectAId, {
      code: `DOC-REJ-${runId}`,
      title: 'Rejected plan',
      type: 'plan',
    });
    await updateDocument(db, tenantA.id, ownerA, projectAId, rejected.id, {
      status: 'rejected',
    });
    const material = await createMaterial(db, tenantA.id, ownerA, projectAId, {
      code: `M-${runId}`,
      name: 'Ciment CPJ 45',
      unit: 'kg',
      currency: 'MAD',
    });
    await createStockItem(db, tenantA.id, ownerA, projectAId, {
      materialId: material.id,
      quantity: '10.0000',
      minQuantity: '100.0000',
    });

    const result = await generateAiRecommendations(db, tenantA.id, ownerA, projectAId);
    expect(result.generated).toBeGreaterThanOrEqual(5);
    expect(result.totalOpen).toBeGreaterThanOrEqual(5);
    expect(result.items.some((item) => item.source === 'snag')).toBe(true);
    expect(result.items.some((item) => item.source === 'planning')).toBe(true);
    expect(result.items.some((item) => item.source === 'finance')).toBe(false);
    recommendationId = result.items[0]?.id ?? '';

    const second = await generateAiRecommendations(db, tenantA.id, ownerA, projectAId);
    expect(second.generated).toBe(0);
  });

  it('updates recommendation status and filters by status', async () => {
    const updated = await updateAiRecommendationStatus(
      db,
      tenantA.id,
      ownerA,
      projectAId,
      recommendationId,
      'acknowledged',
    );
    expect(updated.status).toBe('acknowledged');

    const acknowledged = await listAiRecommendations(db, tenantA.id, ownerA, projectAId, {
      status: 'acknowledged',
    });
    expect(acknowledged.map((item) => item.id)).toContain(recommendationId);

    const newItems = await listAiRecommendations(db, tenantA.id, ownerA, projectAId, {
      status: 'new',
    });
    expect(newItems.map((item) => item.id)).not.toContain(recommendationId);
  });

  it('computes the G09 dashboard from real project data', async () => {
    const dashboard = await getAiDashboard(db, tenantA.id, ownerA, projectAId);
    expect(dashboard.automatedAlerts).toBeGreaterThanOrEqual(2);
    expect(dashboard.predictedDelays).toBe(1);
    expect(dashboard.recommendationsOpen).toBeGreaterThanOrEqual(5);
    expect(dashboard.priorityActions).toBeGreaterThanOrEqual(1);
    expect(dashboard.projectHealthIndex).toBeGreaterThanOrEqual(0);
    expect(dashboard.projectHealthIndex).toBeLessThanOrEqual(100);
    expect(dashboard.byType.length).toBeGreaterThan(0);
  });
});

describe('WhatsApp configuration and messages', () => {
  it('stores an encrypted configuration and resolves the tenant by phone number id', async () => {
    whatsappPhoneNumberId = `phone-${runId}`;
    const config = await upsertWhatsAppConfig(db, tenantA.id, ownerA, {
      phoneNumberId: whatsappPhoneNumberId,
      businessAccountId: `business-${runId}`,
      displayPhone: '+212522000000',
      accessTokenCiphertext: 'v1:encrypted-token',
    });
    expect(config.isActive).toBe(true);
    expect(config.accessTokenCiphertext).toBe('v1:encrypted-token');

    const loaded = await getWhatsAppConfig(db, tenantA.id, ownerA);
    expect(loaded?.phoneNumberId).toBe(whatsappPhoneNumberId);

    await expect(resolveWhatsAppTenant(db, whatsappPhoneNumberId)).resolves.toBe(tenantA.id);
    await expect(resolveWhatsAppTenant(db, `missing-${runId}`)).resolves.toBeNull();
  });

  it('finds a verified tenant user by phone number', async () => {
    const identity = await findWhatsAppUser(db, tenantA.id, `+21260000${runId.slice(0, 4)}`);
    expect(identity?.userId).toBe(ownerA);
    await expect(findWhatsAppUser(db, tenantB.id, `+21260000${runId.slice(0, 4)}`)).resolves.toBeNull();
  });

  it('records inbound messages idempotently and outbound messages with status updates', async () => {
    const waMessageId = `wamid-in-${runId}`;
    const first = await recordInboundWhatsAppMessage(db, tenantA.id, ownerA, {
      waMessageId,
      fromPhone: `+21260000${runId.slice(0, 4)}`,
      toPhone: '+212522000000',
      messageType: 'text',
      body: 'ما حالة التحفظات؟',
      payload: { type: 'text' },
      receivedAt: new Date(),
    });
    expect(first.created).toBe(true);

    const duplicate = await recordInboundWhatsAppMessage(db, tenantA.id, ownerA, {
      waMessageId,
      fromPhone: `+21260000${runId.slice(0, 4)}`,
      toPhone: '+212522000000',
      messageType: 'text',
      body: 'ما حالة التحفظات؟',
      receivedAt: new Date(),
    });
    expect(duplicate.created).toBe(false);
    expect(duplicate.message.id).toBe(first.message.id);

    const outbound = await recordOutboundWhatsAppMessage(db, tenantA.id, ownerA, {
      waMessageId: `wamid-out-${runId}`,
      fromPhone: '+212522000000',
      toPhone: `+21260000${runId.slice(0, 4)}`,
      messageType: 'template',
      templateName: 'snag_update',
      body: 'Réserve R-12 levée',
      status: 'sent',
    });
    const delivered = await updateWhatsAppMessageStatus(
      db,
      tenantA.id,
      `wamid-out-${runId}`,
      'delivered',
    );
    expect(delivered?.status).toBe('delivered');

    const failed = await markOutboundWhatsAppFailed(
      db,
      tenantA.id,
      ownerA,
      outbound.id,
      'Template rejected',
    );
    expect(failed.status).toBe('failed');

    const messages = await listWhatsAppMessages(db, tenantA.id, ownerA);
    expect(messages).toHaveLength(2);

    const messagesB = await listWhatsAppMessages(db, tenantB.id, ownerB);
    expect(messagesB).toHaveLength(0);
  });

  it('deletes the configuration and keeps the audit chain valid', async () => {
    await deleteWhatsAppConfig(db, tenantA.id, ownerA);
    await expect(getWhatsAppConfig(db, tenantA.id, ownerA)).resolves.toBeNull();
    await expect(resolveWhatsAppTenant(db, whatsappPhoneNumberId)).resolves.toBeNull();

    const chain = await verifyAuditChain(db, tenantA.id, ownerA);
    expect(chain.valid).toBe(true);
  });
});
