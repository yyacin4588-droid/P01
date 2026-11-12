import { cosineSimilarity, DEFAULT_HYBRID_WEIGHTS, hybridScore } from '@p01/ai';
import type { RetrievedChunk } from '@p01/ai';
import { DomainError, newId } from '@p01/shared';
import { and, desc, eq, inArray, isNotNull, isNull, lt, notInArray, sql } from 'drizzle-orm';
import type { AppTransaction, Database } from '../database';
import {
  aiCitations,
  aiConversations,
  aiDocumentChunks,
  aiIngestionJobs,
  aiMessages,
  aiRecommendations,
  aiToolCalls,
  documentVersions,
  documents,
  files,
  scheduleActivities,
  snags,
  stockItems,
  tasks,
  tenants,
} from '../schema';
import { appendAudit } from './audit';
import { getDocumentDashboard, getFieldDashboard, getFinanceDashboard, getQualityDashboard } from './dashboard';
import { loadProjectRow } from './projects';

export type AiRecommendationType = (typeof aiRecommendations.$inferSelect)['type'];
export type AiRecommendationSeverity = (typeof aiRecommendations.$inferSelect)['severity'];
export type AiRecommendationStatus = (typeof aiRecommendations.$inferSelect)['status'];
export type AiIngestionStatus = (typeof aiIngestionJobs.$inferSelect)['status'];
export type AiMessageRole = (typeof aiMessages.$inferSelect)['role'];
export type AiCitationSourceType = (typeof aiCitations.$inferSelect)['sourceType'];

export interface AiConversationRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string | null;
  readonly userId: string;
  readonly assistantKey: string;
  readonly title: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface AiCitationRecord {
  readonly id: string;
  readonly sourceType: AiCitationSourceType;
  readonly sourceId: string | null;
  readonly label: string;
  readonly snippet: string;
  readonly page: number | null;
  readonly score: number | null;
  readonly metadata: Record<string, unknown>;
}

export interface AiToolCallRecord {
  readonly id: string;
  readonly toolName: string;
  readonly arguments: Record<string, unknown>;
  readonly resultSummary: Record<string, unknown> | null;
  readonly status: 'success' | 'error';
  readonly durationMs: number;
  readonly errorMessage: string | null;
  readonly createdAt: string;
}

export interface AiMessageRecord {
  readonly id: string;
  readonly conversationId: string;
  readonly role: AiMessageRole;
  readonly content: string;
  readonly language: string | null;
  readonly provider: string | null;
  readonly model: string | null;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly latencyMs: number;
  readonly createdAt: string;
  readonly citations: readonly AiCitationRecord[];
}

export interface AiConversationDetail extends AiConversationRecord {
  readonly messages: readonly AiMessageRecord[];
  readonly toolCalls: readonly AiToolCallRecord[];
}

export interface CreateAiConversationInput {
  readonly projectId?: string | null;
  readonly assistantKey?: string;
  readonly title: string;
}

export interface ListAiConversationsOptions {
  readonly projectId?: string | null;
  readonly limit?: number;
}

export interface AiCitationInput {
  readonly sourceType: AiCitationSourceType;
  readonly sourceId?: string | null;
  readonly label: string;
  readonly snippet: string;
  readonly page?: number | null;
  readonly score?: number | null;
  readonly metadata?: Record<string, unknown>;
}

export interface AiToolCallInput {
  readonly toolName: string;
  readonly arguments: Record<string, unknown>;
  readonly resultSummary?: Record<string, unknown> | null;
  readonly status?: 'success' | 'error';
  readonly durationMs?: number;
  readonly errorMessage?: string | null;
}

export interface AppendAiExchangeInput {
  readonly conversationId: string;
  readonly userContent: string;
  readonly assistantContent: string;
  readonly language: string;
  readonly provider: string;
  readonly model: string;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly latencyMs: number;
  readonly citations: readonly AiCitationInput[];
  readonly toolCalls: readonly AiToolCallInput[];
}

export interface AiExchangeRecord {
  readonly userMessage: AiMessageRecord;
  readonly assistantMessage: AiMessageRecord;
}

export interface AiIngestionJobRecord {
  readonly id: string;
  readonly documentId: string;
  readonly versionId: string;
  readonly documentTitle: string | null;
  readonly revision: string | null;
  readonly status: AiIngestionStatus;
  readonly chunkCount: number;
  readonly characterCount: number;
  readonly errorMessage: string | null;
  readonly startedAt: string | null;
  readonly completedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface DocumentVersionSource {
  readonly versionId: string;
  readonly documentId: string;
  readonly documentTitle: string;
  readonly fileId: string;
  readonly storageKey: string;
  readonly originalName: string;
  readonly contentType: string;
}

export interface IngestionChunkInput {
  readonly index: number;
  readonly content: string;
  readonly heading: string | null;
  readonly page: number | null;
  readonly tokenCount: number;
  readonly contentHash: string;
  readonly embedding: readonly number[];
}

export interface AiRecommendationRecord {
  readonly id: string;
  readonly type: AiRecommendationType;
  readonly severity: AiRecommendationSeverity;
  readonly status: AiRecommendationStatus;
  readonly title: string;
  readonly body: string;
  readonly source: string;
  readonly evidence: Record<string, unknown>;
  readonly confidence: number | null;
  readonly dueDate: string | null;
  readonly assignedTo: string | null;
  readonly actionUrl: string | null;
  readonly fingerprint: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ListAiRecommendationsOptions {
  readonly status?: AiRecommendationStatus;
  readonly type?: AiRecommendationType;
  readonly limit?: number;
}

export interface GenerateRecommendationsResult {
  readonly generated: number;
  readonly totalOpen: number;
  readonly items: readonly AiRecommendationRecord[];
}

export interface AiDashboard {
  readonly automatedAlerts: number;
  readonly predictedDelays: number;
  readonly photoAnomalies: number;
  readonly documentaryConflicts: number;
  readonly technicalRisks: number;
  readonly financialRisks: number;
  readonly planningRisks: number;
  readonly recommendationsOpen: number;
  readonly priorityActions: number;
  readonly projectHealthIndex: number;
  readonly bySeverity: readonly { readonly severity: AiRecommendationSeverity; readonly count: number }[];
  readonly byType: readonly { readonly type: AiRecommendationType; readonly count: number }[];
  readonly generatedAt: string;
}

function toIso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

function mapConversation(row: typeof aiConversations.$inferSelect): AiConversationRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    userId: row.userId,
    assistantKey: row.assistantKey,
    title: row.title,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapCitation(row: typeof aiCitations.$inferSelect): AiCitationRecord {
  return {
    id: row.id,
    sourceType: row.sourceType,
    sourceId: row.sourceId,
    label: row.label,
    snippet: row.snippet,
    page: row.page,
    score: row.score === null ? null : Number(row.score),
    metadata: (row.metadata ?? {}) as Record<string, unknown>,
  };
}

function mapToolCall(row: typeof aiToolCalls.$inferSelect): AiToolCallRecord {
  return {
    id: row.id,
    toolName: row.toolName,
    arguments: (row.arguments ?? {}) as Record<string, unknown>,
    resultSummary: (row.resultSummary ?? null) as Record<string, unknown> | null,
    status: row.status,
    durationMs: row.durationMs,
    errorMessage: row.errorMessage,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapMessage(
  row: typeof aiMessages.$inferSelect,
  citations: readonly AiCitationRecord[],
): AiMessageRecord {
  return {
    id: row.id,
    conversationId: row.conversationId,
    role: row.role,
    content: row.content,
    language: row.language,
    provider: row.provider,
    model: row.model,
    promptTokens: row.promptTokens,
    completionTokens: row.completionTokens,
    latencyMs: row.latencyMs,
    createdAt: row.createdAt.toISOString(),
    citations,
  };
}

function mapIngestionJob(row: typeof aiIngestionJobs.$inferSelect): AiIngestionJobRecord {
  return {
    id: row.id,
    documentId: row.documentId,
    versionId: row.versionId,
    documentTitle: null,
    revision: null,
    status: row.status,
    chunkCount: row.chunkCount,
    characterCount: row.characterCount,
    errorMessage: row.errorMessage,
    startedAt: toIso(row.startedAt),
    completedAt: toIso(row.completedAt),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapRecommendation(
  row: typeof aiRecommendations.$inferSelect,
): AiRecommendationRecord {
  return {
    id: row.id,
    type: row.type,
    severity: row.severity,
    status: row.status,
    title: row.title,
    body: row.body,
    source: row.source,
    evidence: (row.evidence ?? {}) as Record<string, unknown>,
    confidence: row.confidence === null ? null : Number(row.confidence),
    dueDate: toIso(row.dueDate),
    assignedTo: row.assignedTo,
    actionUrl: row.actionUrl,
    fingerprint: row.fingerprint,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function loadConversationRow(
  tx: AppTransaction,
  tenantId: string,
  userId: string,
  conversationId: string,
): Promise<typeof aiConversations.$inferSelect> {
  const [conversation] = await tx
    .select()
    .from(aiConversations)
    .where(
      and(
        eq(aiConversations.tenantId, tenantId),
        eq(aiConversations.id, conversationId),
        eq(aiConversations.userId, userId),
        isNull(aiConversations.deletedAt),
      ),
    )
    .limit(1);
  if (!conversation) {
    throw new DomainError('AI_CONVERSATION_NOT_FOUND', 'Conversation not found', 404);
  }
  return conversation;
}

export async function createAiConversation(
  db: Database,
  tenantId: string,
  userId: string,
  input: CreateAiConversationInput,
): Promise<AiConversationRecord> {
  const conversationId = newId();
  return db.withTenant(tenantId, userId, async (tx) => {
    if (input.projectId) {
      await loadProjectRow(tx, tenantId, input.projectId);
    }
    const [row] = await tx
      .insert(aiConversations)
      .values({
        id: conversationId,
        tenantId,
        projectId: input.projectId ?? null,
        userId,
        assistantKey: input.assistantKey ?? 'general',
        title: input.title.trim().length > 0 ? input.title.trim() : 'New conversation',
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();
    if (!row) {
      throw new Error('Conversation was not created');
    }
    await appendAudit(tx, {
      tenantId,
      projectId: row.projectId,
      actorUserId: userId,
      action: 'ai.conversation.create',
      resourceType: 'ai_conversation',
      resourceId: row.id,
      after: { title: row.title, assistantKey: row.assistantKey },
    });
    return mapConversation(row);
  });
}

export async function listAiConversations(
  db: Database,
  tenantId: string,
  userId: string,
  options: ListAiConversationsOptions = {},
): Promise<readonly AiConversationRecord[]> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const conditions = [
      eq(aiConversations.tenantId, tenantId),
      eq(aiConversations.userId, userId),
      isNull(aiConversations.deletedAt),
    ];
    if (options.projectId !== undefined) {
      conditions.push(
        options.projectId === null
          ? isNull(aiConversations.projectId)
          : eq(aiConversations.projectId, options.projectId),
      );
    }
    const rows = await tx
      .select()
      .from(aiConversations)
      .where(and(...conditions))
      .orderBy(desc(aiConversations.updatedAt))
      .limit(Math.min(Math.max(options.limit ?? 50, 1), 200));
    return rows.map(mapConversation);
  });
}

export async function getAiConversation(
  db: Database,
  tenantId: string,
  userId: string,
  conversationId: string,
): Promise<AiConversationDetail> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const conversation = await loadConversationRow(tx, tenantId, userId, conversationId);
    const [messageRows, citationRows, toolCallRows] = await Promise.all([
      tx
        .select()
        .from(aiMessages)
        .where(
          and(
            eq(aiMessages.tenantId, tenantId),
            eq(aiMessages.conversationId, conversationId),
          ),
        )
        .orderBy(aiMessages.createdAt, aiMessages.id),
      tx
        .select()
        .from(aiCitations)
        .where(eq(aiCitations.tenantId, tenantId))
        .orderBy(aiCitations.createdAt, aiCitations.id),
      tx
        .select()
        .from(aiToolCalls)
        .where(
          and(eq(aiToolCalls.tenantId, tenantId), eq(aiToolCalls.conversationId, conversationId)),
        )
        .orderBy(aiToolCalls.createdAt, aiToolCalls.id),
    ]);

    const messageIds = new Set(messageRows.map((message) => message.id));
    const citationsByMessage = new Map<string, AiCitationRecord[]>();
    for (const citation of citationRows) {
      if (!messageIds.has(citation.messageId)) {
        continue;
      }
      const list = citationsByMessage.get(citation.messageId) ?? [];
      list.push(mapCitation(citation));
      citationsByMessage.set(citation.messageId, list);
    }

    return {
      ...mapConversation(conversation),
      messages: messageRows.map((message) =>
        mapMessage(message, citationsByMessage.get(message.id) ?? []),
      ),
      toolCalls: toolCallRows.map(mapToolCall),
    };
  });
}

export async function deleteAiConversation(
  db: Database,
  tenantId: string,
  userId: string,
  conversationId: string,
): Promise<void> {
  await db.withTenant(tenantId, userId, async (tx) => {
    const conversation = await loadConversationRow(tx, tenantId, userId, conversationId);
    await tx
      .update(aiConversations)
      .set({ deletedAt: new Date(), updatedBy: userId, updatedAt: new Date() })
      .where(
        and(
          eq(aiConversations.tenantId, tenantId),
          eq(aiConversations.id, conversationId),
          eq(aiConversations.userId, userId),
        ),
      );
    await appendAudit(tx, {
      tenantId,
      projectId: conversation.projectId,
      actorUserId: userId,
      action: 'ai.conversation.delete',
      resourceType: 'ai_conversation',
      resourceId: conversationId,
      before: { title: conversation.title },
    });
  });
}

export async function appendAiExchange(
  db: Database,
  tenantId: string,
  userId: string,
  input: AppendAiExchangeInput,
): Promise<AiExchangeRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const conversation = await loadConversationRow(
      tx,
      tenantId,
      userId,
      input.conversationId,
    );

    const userMessageId = newId();
    const assistantMessageId = newId();
    const [userRow] = await tx
      .insert(aiMessages)
      .values({
        id: userMessageId,
        tenantId,
        projectId: conversation.projectId,
        conversationId: conversation.id,
        role: 'user',
        content: input.userContent,
        language: input.language,
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();
    const [assistantRow] = await tx
      .insert(aiMessages)
      .values({
        id: assistantMessageId,
        tenantId,
        projectId: conversation.projectId,
        conversationId: conversation.id,
        role: 'assistant',
        content: input.assistantContent,
        language: input.language,
        provider: input.provider,
        model: input.model,
        promptTokens: input.promptTokens,
        completionTokens: input.completionTokens,
        latencyMs: input.latencyMs,
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();
    if (!userRow || !assistantRow) {
      throw new Error('AI exchange was not persisted');
    }

    const citations: AiCitationRecord[] = [];
    if (input.citations.length > 0) {
      const citationRows = await tx
        .insert(aiCitations)
        .values(
          input.citations.map((citation) => ({
            id: newId(),
            tenantId,
            projectId: conversation.projectId,
            messageId: assistantMessageId,
            sourceType: citation.sourceType,
            sourceId: citation.sourceId ?? null,
            label: citation.label,
            snippet: citation.snippet,
            page: citation.page ?? null,
            score: citation.score === null || citation.score === undefined ? null : citation.score.toFixed(4),
            metadata: citation.metadata ?? {},
            createdBy: userId,
            updatedBy: userId,
          })),
        )
        .returning();
      citations.push(...citationRows.map(mapCitation));
    }

    if (input.toolCalls.length > 0) {
      await tx.insert(aiToolCalls).values(
        input.toolCalls.map((toolCall) => ({
          id: newId(),
          tenantId,
          projectId: conversation.projectId,
          conversationId: conversation.id,
          messageId: assistantMessageId,
          toolName: toolCall.toolName,
          arguments: toolCall.arguments,
          resultSummary: toolCall.resultSummary ?? null,
          status: toolCall.status ?? 'success',
          durationMs: toolCall.durationMs ?? 0,
          errorMessage: toolCall.errorMessage ?? null,
          createdBy: userId,
          updatedBy: userId,
        })),
      );
    }

    await tx
      .update(aiConversations)
      .set({ updatedAt: new Date(), updatedBy: userId })
      .where(
        and(
          eq(aiConversations.tenantId, tenantId),
          eq(aiConversations.id, conversation.id),
          eq(aiConversations.userId, userId),
        ),
      );

    await appendAudit(tx, {
      tenantId,
      projectId: conversation.projectId,
      actorUserId: userId,
      action: 'ai.message.create',
      resourceType: 'ai_message',
      resourceId: assistantMessageId,
      after: {
        conversationId: conversation.id,
        provider: input.provider,
        model: input.model,
        citationCount: citations.length,
        toolCallCount: input.toolCalls.length,
      },
    });

    return {
      userMessage: mapMessage(userRow, []),
      assistantMessage: mapMessage(assistantRow, citations),
    };
  });
}

export async function getDocumentVersionSource(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  versionId: string,
): Promise<DocumentVersionSource> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const [row] = await tx
      .select({
        versionId: documentVersions.id,
        documentId: documents.id,
        documentTitle: documents.title,
        fileId: files.id,
        storageKey: files.storageKey,
        originalName: files.originalName,
        contentType: files.contentType,
      })
      .from(documentVersions)
      .innerJoin(
        documents,
        and(
          eq(documents.tenantId, documentVersions.tenantId),
          eq(documents.projectId, documentVersions.projectId),
          eq(documents.id, documentVersions.documentId),
        ),
      )
      .innerJoin(
        files,
        and(
          eq(files.tenantId, documentVersions.tenantId),
          eq(files.projectId, documentVersions.projectId),
          eq(files.id, documentVersions.fileId),
        ),
      )
      .where(
        and(
          eq(documentVersions.tenantId, tenantId),
          eq(documentVersions.projectId, projectId),
          eq(documentVersions.id, versionId),
          isNull(documentVersions.deletedAt),
          isNull(documents.deletedAt),
          isNull(files.deletedAt),
        ),
      )
      .limit(1);
    if (!row) {
      throw new DomainError('DOCUMENT_VERSION_NOT_FOUND', 'Document version not found', 404);
    }
    return row;
  });
}

export async function listIngestionJobs(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<readonly AiIngestionJobRecord[]> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const rows = await tx
      .select({
        job: aiIngestionJobs,
        documentTitle: documents.title,
        revision: documentVersions.revision,
      })
      .from(aiIngestionJobs)
      .leftJoin(
        documents,
        and(
          eq(documents.tenantId, aiIngestionJobs.tenantId),
          eq(documents.projectId, aiIngestionJobs.projectId),
          eq(documents.id, aiIngestionJobs.documentId),
        ),
      )
      .leftJoin(
        documentVersions,
        and(
          eq(documentVersions.tenantId, aiIngestionJobs.tenantId),
          eq(documentVersions.projectId, aiIngestionJobs.projectId),
          eq(documentVersions.id, aiIngestionJobs.versionId),
        ),
      )
      .where(
        and(
          eq(aiIngestionJobs.tenantId, tenantId),
          eq(aiIngestionJobs.projectId, projectId),
          isNull(aiIngestionJobs.deletedAt),
        ),
      )
      .orderBy(desc(aiIngestionJobs.updatedAt))
      .limit(200);
    return rows.map((row) => ({
      ...mapIngestionJob(row.job),
      documentTitle: row.documentTitle,
      revision: row.revision,
    }));
  });
}

export async function startIngestionJob(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  documentId: string,
  versionId: string,
): Promise<AiIngestionJobRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const [existing] = await tx
      .select()
      .from(aiIngestionJobs)
      .where(
        and(
          eq(aiIngestionJobs.tenantId, tenantId),
          eq(aiIngestionJobs.versionId, versionId),
        ),
      )
      .limit(1);

    const now = new Date();
    if (existing) {
      const [row] = await tx
        .update(aiIngestionJobs)
        .set({
          status: 'processing',
          documentId,
          errorMessage: null,
          startedAt: now,
          completedAt: null,
          updatedBy: userId,
          updatedAt: now,
        })
        .where(
          and(
            eq(aiIngestionJobs.tenantId, tenantId),
            eq(aiIngestionJobs.id, existing.id),
          ),
        )
        .returning();
      if (!row) {
        throw new Error('Ingestion job was not updated');
      }
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'ai.ingestion.start',
        resourceType: 'ai_ingestion_job',
        resourceId: row.id,
        after: { versionId, status: 'processing' },
      });
      return mapIngestionJob(row);
    }

    const [row] = await tx
      .insert(aiIngestionJobs)
      .values({
        id: newId(),
        tenantId,
        projectId,
        documentId,
        versionId,
        status: 'processing',
        startedAt: now,
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();
    if (!row) {
      throw new Error('Ingestion job was not created');
    }
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'ai.ingestion.start',
      resourceType: 'ai_ingestion_job',
      resourceId: row.id,
      after: { versionId, status: 'processing' },
    });
    return mapIngestionJob(row);
  });
}

export async function completeIngestionJob(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  versionId: string,
  chunks: readonly IngestionChunkInput[],
): Promise<AiIngestionJobRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const [job] = await tx
      .select()
      .from(aiIngestionJobs)
      .where(
        and(
          eq(aiIngestionJobs.tenantId, tenantId),
          eq(aiIngestionJobs.projectId, projectId),
          eq(aiIngestionJobs.versionId, versionId),
        ),
      )
      .limit(1);
    if (!job) {
      throw new DomainError('AI_INGESTION_NOT_STARTED', 'Ingestion job was not started', 409);
    }

    await tx
      .delete(aiDocumentChunks)
      .where(
        and(
          eq(aiDocumentChunks.tenantId, tenantId),
          eq(aiDocumentChunks.projectId, projectId),
          eq(aiDocumentChunks.versionId, versionId),
        ),
      );

    if (chunks.length > 0) {
      await tx.insert(aiDocumentChunks).values(
        chunks.map((chunk) => ({
          id: newId(),
          tenantId,
          projectId,
          documentId: job.documentId,
          versionId,
          chunkIndex: chunk.index,
          heading: chunk.heading,
          page: chunk.page,
          content: chunk.content,
          contentHash: chunk.contentHash,
          tokenCount: chunk.tokenCount,
          embedding: [...chunk.embedding],
          createdBy: userId,
          updatedBy: userId,
        })),
      );
    }

    const characterCount = chunks.reduce((total, chunk) => total + chunk.content.length, 0);
    const now = new Date();
    const [row] = await tx
      .update(aiIngestionJobs)
      .set({
        status: 'ready',
        chunkCount: chunks.length,
        characterCount,
        errorMessage: null,
        completedAt: now,
        updatedBy: userId,
        updatedAt: now,
      })
      .where(
        and(eq(aiIngestionJobs.tenantId, tenantId), eq(aiIngestionJobs.id, job.id)),
      )
      .returning();
    if (!row) {
      throw new Error('Ingestion job was not completed');
    }

    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'ai.ingestion.complete',
      resourceType: 'ai_ingestion_job',
      resourceId: row.id,
      after: { versionId, chunkCount: chunks.length, characterCount },
    });
    return mapIngestionJob(row);
  });
}

export async function failIngestionJob(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  documentId: string,
  versionId: string,
  message: string,
): Promise<AiIngestionJobRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const [existing] = await tx
      .select()
      .from(aiIngestionJobs)
      .where(
        and(
          eq(aiIngestionJobs.tenantId, tenantId),
          eq(aiIngestionJobs.versionId, versionId),
        ),
      )
      .limit(1);
    const now = new Date();
    if (existing) {
      const [row] = await tx
        .update(aiIngestionJobs)
        .set({
          status: 'failed',
          errorMessage: message.slice(0, 2_000),
          completedAt: now,
          updatedBy: userId,
          updatedAt: now,
        })
        .where(
          and(
            eq(aiIngestionJobs.tenantId, tenantId),
            eq(aiIngestionJobs.id, existing.id),
          ),
        )
        .returning();
      if (!row) {
        throw new Error('Ingestion job was not updated');
      }
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'ai.ingestion.fail',
        resourceType: 'ai_ingestion_job',
        resourceId: row.id,
        after: { versionId, status: 'failed', message },
      });
      return mapIngestionJob(row);
    }

    const [row] = await tx
      .insert(aiIngestionJobs)
      .values({
        id: newId(),
        tenantId,
        projectId,
        documentId,
        versionId,
        status: 'failed',
        errorMessage: message.slice(0, 2_000),
        startedAt: now,
        completedAt: now,
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();
    if (!row) {
      throw new Error('Ingestion job was not created');
    }
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'ai.ingestion.fail',
      resourceType: 'ai_ingestion_job',
      resourceId: row.id,
      after: { versionId, status: 'failed', message },
    });
    return mapIngestionJob(row);
  });
}

interface ChunkSearchRow {
  readonly id: string;
  readonly document_id: string;
  readonly version_id: string;
  readonly chunk_index: number;
  readonly heading: string | null;
  readonly page: number | null;
  readonly content: string;
  readonly embedding: readonly number[] | null;
  readonly document_title: string;
  readonly lexical: number;
}

const MAX_CHUNK_CANDIDATES = 400;

export async function searchProjectChunks(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  query: string,
  queryEmbedding: readonly number[],
  limit = 8,
): Promise<readonly RetrievedChunk[]> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const result = await tx.execute(sql`
      select
        c.id,
        c.document_id,
        c.version_id,
        c.chunk_index,
        c.heading,
        c.page,
        c.content,
        c.embedding,
        d.title as document_title,
        ts_rank_cd(to_tsvector('simple', c.content), plainto_tsquery('simple', ${query})) as lexical
      from ai_document_chunks c
      join documents d
        on d.tenant_id = c.tenant_id
       and d.project_id = c.project_id
       and d.id = c.document_id
       and d.deleted_at is null
      where c.tenant_id = ${tenantId}::uuid
        and c.project_id = ${projectId}::uuid
        and c.deleted_at is null
      order by lexical desc, c.created_at desc
      limit ${MAX_CHUNK_CANDIDATES}
    `);
    const rows = result.rows as unknown as readonly ChunkSearchRow[];
    if (rows.length === 0) {
      return [];
    }
    const maxLexical = rows.reduce((max, row) => Math.max(max, Number(row.lexical) || 0), 0);
    const scored = rows
      .map((row) => {
        const lexicalScore = maxLexical > 0 ? (Number(row.lexical) || 0) / maxLexical : 0;
        const semanticScore = cosineSimilarity(queryEmbedding, row.embedding ?? []);
        return {
          chunkId: row.id,
          documentId: row.document_id,
          versionId: row.version_id,
          documentTitle: row.document_title,
          content: row.content,
          page: row.page,
          heading: row.heading,
          lexicalScore,
          semanticScore,
          score: hybridScore(lexicalScore, semanticScore, DEFAULT_HYBRID_WEIGHTS),
        };
      })
      .filter((chunk) => chunk.score >= 0.05)
      .sort((left, right) => right.score - left.score)
      .slice(0, Math.min(Math.max(limit, 1), 50));
    return scored;
  });
}

export async function listAiRecommendations(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: ListAiRecommendationsOptions = {},
): Promise<readonly AiRecommendationRecord[]> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(aiRecommendations.tenantId, tenantId),
      eq(aiRecommendations.projectId, projectId),
      isNull(aiRecommendations.deletedAt),
    ];
    if (options.status) {
      conditions.push(eq(aiRecommendations.status, options.status));
    }
    if (options.type) {
      conditions.push(eq(aiRecommendations.type, options.type));
    }
    const rows = await tx
      .select()
      .from(aiRecommendations)
      .where(and(...conditions))
      .orderBy(desc(aiRecommendations.createdAt))
      .limit(Math.min(Math.max(options.limit ?? 100, 1), 300));
    return rows.map(mapRecommendation);
  });
}

export async function updateAiRecommendationStatus(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  recommendationId: string,
  status: AiRecommendationStatus,
): Promise<AiRecommendationRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const [existing] = await tx
      .select()
      .from(aiRecommendations)
      .where(
        and(
          eq(aiRecommendations.tenantId, tenantId),
          eq(aiRecommendations.projectId, projectId),
          eq(aiRecommendations.id, recommendationId),
          isNull(aiRecommendations.deletedAt),
        ),
      )
      .limit(1);
    if (!existing) {
      throw new DomainError('AI_RECOMMENDATION_NOT_FOUND', 'Recommendation not found', 404);
    }
    const [row] = await tx
      .update(aiRecommendations)
      .set({ status, updatedBy: userId, updatedAt: new Date() })
      .where(
        and(
          eq(aiRecommendations.tenantId, tenantId),
          eq(aiRecommendations.id, recommendationId),
        ),
      )
      .returning();
    if (!row) {
      throw new Error('Recommendation was not updated');
    }
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'ai.recommendation.status',
      resourceType: 'ai_recommendation',
      resourceId: recommendationId,
      before: { status: existing.status },
      after: { status },
    });
    return mapRecommendation(row);
  });
}

interface RecommendationCandidate {
  readonly type: AiRecommendationType;
  readonly severity: AiRecommendationSeverity;
  readonly title: string;
  readonly body: string;
  readonly source: string;
  readonly fingerprint: string;
  readonly evidence: Record<string, unknown>;
  readonly confidence: number;
  readonly dueDate: Date | null;
  readonly assignedTo: string | null;
  readonly actionUrl: string;
}

function severityForPriority(priority: string): AiRecommendationSeverity {
  if (priority === 'critical') {
    return 'critical';
  }
  if (priority === 'high') {
    return 'high';
  }
  if (priority === 'low') {
    return 'low';
  }
  return 'medium';
}

export async function generateAiRecommendations(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<GenerateRecommendationsResult> {
  const candidates = await db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const [tenant] = await tx
      .select({ slug: tenants.slug })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1);
    const slug = tenant?.slug ?? '';
    const base = `/t/${slug}/p/${projectId}`;
    const now = new Date();
    const collected: RecommendationCandidate[] = [];

    const overdueTasks = await tx
      .select({
        id: tasks.id,
        reference: tasks.reference,
        title: tasks.title,
        priority: tasks.priority,
        dueDate: tasks.dueDate,
        assigneeId: tasks.assigneeId,
      })
      .from(tasks)
      .where(
        and(
          eq(tasks.tenantId, tenantId),
          eq(tasks.projectId, projectId),
          isNull(tasks.deletedAt),
          isNotNull(tasks.dueDate),
          lt(tasks.dueDate, now),
          notInArray(tasks.status, ['done', 'cancelled']),
        ),
      )
      .limit(100);
    for (const task of overdueTasks) {
      collected.push({
        type: 'alert',
        severity: severityForPriority(task.priority),
        title: `Task overdue: ${task.reference}`,
        body: `Task "${task.title}" was due on ${task.dueDate?.toISOString().slice(0, 10) ?? 'an earlier date'} and is still open.`,
        source: 'task',
        fingerprint: `task-overdue:${task.id}`,
        evidence: {
          taskId: task.id,
          reference: task.reference,
          dueDate: task.dueDate?.toISOString() ?? null,
          priority: task.priority,
        },
        confidence: 1,
        dueDate: task.dueDate,
        assignedTo: task.assigneeId,
        actionUrl: `${base}/meetings`,
      });
    }

    const overdueSnags = await tx
      .select({
        id: snags.id,
        reference: snags.reference,
        title: snags.title,
        priority: snags.priority,
        status: snags.status,
        dueDate: snags.dueDate,
        assignedTo: snags.assignedTo,
      })
      .from(snags)
      .where(
        and(
          eq(snags.tenantId, tenantId),
          eq(snags.projectId, projectId),
          isNull(snags.deletedAt),
          isNotNull(snags.dueDate),
          lt(snags.dueDate, now),
          inArray(snags.status, ['open', 'raised']),
        ),
      )
      .limit(100);
    for (const snag of overdueSnags) {
      collected.push({
        type: 'alert',
        severity: severityForPriority(snag.priority),
        title: `Réserve overdue: ${snag.reference}`,
        body: `Réserve "${snag.title}" is still ${snag.status} after its due date.`,
        source: 'snag',
        fingerprint: `snag-overdue:${snag.id}`,
        evidence: {
          snagId: snag.id,
          reference: snag.reference,
          status: snag.status,
          dueDate: snag.dueDate?.toISOString() ?? null,
          priority: snag.priority,
        },
        confidence: 1,
        dueDate: snag.dueDate,
        assignedTo: snag.assignedTo,
        actionUrl: `${base}/observations`,
      });
    }

    const delayedActivities = await tx
      .select({
        id: scheduleActivities.id,
        code: scheduleActivities.code,
        name: scheduleActivities.name,
        progress: scheduleActivities.progress,
        startDate: scheduleActivities.startDate,
        endDate: scheduleActivities.endDate,
      })
      .from(scheduleActivities)
      .where(
        and(
          eq(scheduleActivities.tenantId, tenantId),
          eq(scheduleActivities.projectId, projectId),
          isNull(scheduleActivities.deletedAt),
          eq(scheduleActivities.status, 'delayed'),
        ),
      )
      .limit(100);
    for (const activity of delayedActivities) {
      collected.push({
        type: 'prediction',
        severity: activity.endDate < now ? 'high' : 'medium',
        title: `Schedule delay risk: ${activity.code}`,
        body: `Activity "${activity.name}" is marked delayed with ${Number(activity.progress).toFixed(1)}% progress. Completion is at risk unless recovery actions are planned.`,
        source: 'planning',
        fingerprint: `activity-delayed:${activity.id}`,
        evidence: {
          activityId: activity.id,
          code: activity.code,
          progress: Number(activity.progress),
          endDate: activity.endDate.toISOString(),
        },
        confidence: 0.85,
        dueDate: activity.endDate,
        assignedTo: null,
        actionUrl: `${base}/planning`,
      });
    }

    const finance = await getFinanceDashboard(db, tenantId, userId, projectId);
    const budget = Number(finance.budget);
    const executed = Number(finance.executedAmount);
    if (budget > 0 && executed > budget) {
      const overrun = executed - budget;
      collected.push({
        type: 'risk',
        severity: executed > budget * 1.1 ? 'critical' : 'high',
        title: 'Budget overrun detected',
        body: `Executed amount exceeds the initial budget by ${overrun.toFixed(2)} ${finance.currency}.`,
        source: 'finance',
        fingerprint: 'budget-overrun',
        evidence: {
          budget: finance.budget,
          executed: finance.executedAmount,
          committed: finance.committedAmount,
          currency: finance.currency,
        },
        confidence: 0.95,
        dueDate: null,
        assignedTo: null,
        actionUrl: `${base}/quantities`,
      });
    }

    const lowStock = await tx
      .select({
        id: stockItems.id,
        materialId: stockItems.materialId,
        quantity: stockItems.quantity,
        minQuantity: stockItems.minQuantity,
      })
      .from(stockItems)
      .where(
        and(
          eq(stockItems.tenantId, tenantId),
          eq(stockItems.projectId, projectId),
          isNull(stockItems.deletedAt),
          sql`${stockItems.quantity} < ${stockItems.minQuantity}`,
        ),
      )
      .limit(100);
    for (const item of lowStock) {
      collected.push({
        type: 'alert',
        severity: 'medium',
        title: 'Material below minimum stock',
        body: `Stock item ${item.materialId} is at ${Number(item.quantity)} below the minimum of ${Number(item.minQuantity)}.`,
        source: 'resources',
        fingerprint: `stock-low:${item.id}`,
        evidence: {
          stockItemId: item.id,
          materialId: item.materialId,
          quantity: Number(item.quantity),
          minQuantity: Number(item.minQuantity),
        },
        confidence: 1,
        dueDate: null,
        assignedTo: null,
        actionUrl: `${base}/quantities`,
      });
    }

    const rejectedDocuments = await tx
      .select({
        id: documents.id,
        code: documents.code,
        title: documents.title,
        updatedAt: documents.updatedAt,
      })
      .from(documents)
      .where(
        and(
          eq(documents.tenantId, tenantId),
          eq(documents.projectId, projectId),
          isNull(documents.deletedAt),
          eq(documents.status, 'rejected'),
        ),
      )
      .limit(100);
    for (const document of rejectedDocuments) {
      collected.push({
        type: 'risk',
        severity: 'medium',
        title: `Document rejected: ${document.code}`,
        body: `Document "${document.title}" was rejected and needs correction before it can be approved.`,
        source: 'document',
        fingerprint: `document-rejected:${document.id}`,
        evidence: {
          documentId: document.id,
          code: document.code,
          updatedAt: document.updatedAt.toISOString(),
        },
        confidence: 1,
        dueDate: null,
        assignedTo: null,
        actionUrl: `${base}/documents`,
      });
    }

    return collected;
  });

  const existing = await listAiRecommendations(db, tenantId, userId, projectId, { limit: 300 });
  const existingFingerprints = new Set(existing.map((item) => item.fingerprint));
  const pending = candidates.filter((candidate) => !existingFingerprints.has(candidate.fingerprint));

  if (pending.length > 0) {
    await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      await tx.insert(aiRecommendations).values(
        pending.map((candidate) => ({
          id: newId(),
          tenantId,
          projectId,
          type: candidate.type,
          severity: candidate.severity,
          status: 'new' as const,
          title: candidate.title,
          body: candidate.body,
          source: candidate.source,
          evidence: candidate.evidence,
          confidence: candidate.confidence.toFixed(4),
          dueDate: candidate.dueDate,
          assignedTo: candidate.assignedTo,
          actionUrl: candidate.actionUrl,
          fingerprint: candidate.fingerprint,
          createdBy: userId,
          updatedBy: userId,
        })),
      );
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'ai.recommendations.generate',
        resourceType: 'ai_recommendation',
        resourceId: projectId,
        after: { generated: pending.length, fingerprints: pending.map((item) => item.fingerprint) },
      });
    });
  }

  const items = await listAiRecommendations(db, tenantId, userId, projectId, { limit: 300 });
  const totalOpen = items.filter(
    (item) => item.status === 'new' || item.status === 'acknowledged',
  ).length;
  return { generated: pending.length, totalOpen, items };
}

export async function getAiDashboard(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
): Promise<AiDashboard> {
  const [field, quality, document, finance] = await Promise.all([
    getFieldDashboard(db, tenantId, userId, projectId),
    getQualityDashboard(db, tenantId, userId, projectId),
    getDocumentDashboard(db, tenantId, userId, projectId),
    getFinanceDashboard(db, tenantId, userId, projectId),
  ]);

  const recommendationCounts = await db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const rows = await tx
      .select({
        type: aiRecommendations.type,
        severity: aiRecommendations.severity,
        source: aiRecommendations.source,
        count: sql<number>`count(*)::int`,
      })
      .from(aiRecommendations)
      .where(
        and(
          eq(aiRecommendations.tenantId, tenantId),
          eq(aiRecommendations.projectId, projectId),
          isNull(aiRecommendations.deletedAt),
          inArray(aiRecommendations.status, ['new', 'acknowledged']),
        ),
      )
      .groupBy(aiRecommendations.type, aiRecommendations.severity, aiRecommendations.source);
    return rows;
  });

  const countByType = (type: AiRecommendationType): number =>
    recommendationCounts
      .filter((row) => row.type === type)
      .reduce((total, row) => total + row.count, 0);
  const openTotal = recommendationCounts.reduce((total, row) => total + row.count, 0);
  const priorityActions = recommendationCounts
    .filter((row) => row.severity === 'high' || row.severity === 'critical')
    .reduce((total, row) => total + row.count, 0);

  const bySeverityMap = new Map<AiRecommendationSeverity, number>();
  const byTypeMap = new Map<AiRecommendationType, number>();
  for (const row of recommendationCounts) {
    bySeverityMap.set(row.severity, (bySeverityMap.get(row.severity) ?? 0) + row.count);
    byTypeMap.set(row.type, (byTypeMap.get(row.type) ?? 0) + row.count);
  }

  const delayedRatio =
    field.activitiesTotal > 0 ? field.activitiesStopped / field.activitiesTotal : 0;
  const scheduleScore = Math.max(
    0,
    Math.min(100, field.physicalProgress - delayedRatio * 25),
  );
  const qualityScore =
    quality.snagsTotal > 0
      ? Math.max(0, 100 - (quality.snagsOpen + quality.snagsRaised) / quality.snagsTotal * 100)
      : 100;
  const budgetValue = Number(finance.budget);
  const executedValue = Number(finance.executedAmount);
  const financeScore =
    budgetValue > 0
      ? Math.max(0, Math.min(100, 100 - Math.max(0, (executedValue - budgetValue) / budgetValue) * 100))
      : 100;
  const documentIssues = document.documentsInReview + document.documentsMissingVersion;
  const documentScore =
    document.documentsTotal > 0
      ? Math.max(0, 100 - (documentIssues / document.documentsTotal) * 100)
      : 100;
  const health = Math.round(
    scheduleScore * 0.35 + qualityScore * 0.25 + financeScore * 0.2 + documentScore * 0.2,
  );

  return {
    automatedAlerts: countByType('alert'),
    predictedDelays: field.activitiesStopped,
    photoAnomalies: countByType('anomaly'),
    documentaryConflicts: document.plansObsolete + document.documentsMissingVersion,
    technicalRisks: recommendationCounts
      .filter(
        (row) =>
          row.type === 'risk' && (row.source === 'technical' || row.source === 'snag'),
      )
      .reduce((total, row) => total + row.count, 0),
    financialRisks: recommendationCounts
      .filter((row) => row.type === 'risk' && row.source === 'finance')
      .reduce((total, row) => total + row.count, 0),
    planningRisks: recommendationCounts
      .filter((row) => row.type === 'prediction' || row.source === 'planning')
      .reduce((total, row) => total + row.count, 0),
    recommendationsOpen: openTotal,
    priorityActions,
    projectHealthIndex: Math.max(0, Math.min(100, health)),
    bySeverity: [...bySeverityMap.entries()]
      .map(([severity, count]) => ({ severity, count }))
      .sort((left, right) => right.count - left.count),
    byType: [...byTypeMap.entries()]
      .map(([type, count]) => ({ type, count }))
      .sort((left, right) => right.count - left.count),
    generatedAt: new Date().toISOString(),
  };
}
