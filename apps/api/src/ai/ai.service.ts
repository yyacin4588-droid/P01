import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  HashingEmbedder,
  OpenAiCompatibleProvider,
  OpenAiEmbeddingProvider,
  ToolRegistry,
  buildContextBlock,
  chunkText,
  citationsFromChunks,
  composeExtractiveAnswer,
  detectLanguage,
  getAssistant,
  handleMcpRequest,
  selectContext,
  truncate,
} from '@p01/ai';
import type {
  Citation,
  EmbeddingProvider,
  ExtractiveFact,
  LlmProvider,
  McpResponse,
  RegisteredTool,
  RetrievedChunk,
  ToolResult,
} from '@p01/ai';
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
  getProject,
  listAiConversations,
  listAiRecommendations,
  listIngestionJobs,
  listProjects,
  listSnags,
  listTasks,
  searchProjectChunks,
  startIngestionJob,
  updateAiRecommendationStatus,
} from '@p01/db';
import type {
  AiConversationRecord,
  AiDashboard,
  AiIngestionJobRecord,
  AiMessageRecord,
  AiRecommendationRecord,
  GenerateRecommendationsResult,
} from '@p01/db';
import { DomainError, type AiAnswerLanguage } from '@p01/shared';
import { createHash } from 'node:crypto';
import type { Readable } from 'node:stream';
import { env } from '../config/env.js';
import { DatabaseService } from '../core/database.service.js';
import { StorageService } from '../storage/storage.service.js';

const TEXT_CONTENT_TYPES = new Set([
  'text/plain',
  'text/markdown',
  'text/csv',
  'text/tab-separated-values',
  'text/html',
  'text/xml',
  'application/json',
  'application/xml',
  'application/xhtml+xml',
]);

const TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'csv',
  'tsv',
  'json',
  'html',
  'htm',
  'xml',
  'log',
  'yaml',
  'yml',
]);

function keywordPattern(source: string): RegExp {
  // `\b` only understands ASCII word characters, so Arabic keywords never
  // matched with it. Unicode-aware lookarounds keep the same whole-word
  // behaviour for Latin and Arabic scripts alike.
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${source})(?![\\p{L}\\p{N}])`, 'iu');
}

const SNAG_HINT = keywordPattern('snags?|r[ée]serves?|(?:ال)?تحفظ(?:ات)?|(?:ال)?ملاحظ(?:ة|ات)');
const TASK_HINT = keywordPattern('tasks?|t[âa]ches?|(?:ال)?مهم(?:ة|ات)|(?:ال)?مهام');
const RECOMMENDATION_HINT = keywordPattern('recommendations?|(?:ال)?توصي(?:ة|ات)');

interface ProjectToolContext {
  readonly tenantId: string;
  readonly userId: string;
  readonly projectId: string;
}

export interface AskAiCommand {
  readonly question: string;
  readonly conversationId?: string;
  readonly assistantKey?: string;
  readonly limit?: number;
}

export interface AskAiResult {
  readonly conversationId: string;
  readonly userMessage: AiMessageRecord;
  readonly assistantMessage: AiMessageRecord;
  readonly citations: readonly Citation[];
  readonly provider: string;
  readonly model: string;
  readonly fallbackUsed: boolean;
  readonly toolCalls: readonly {
    readonly name: string;
    readonly status: 'success' | 'error';
    readonly durationMs: number;
  }[];
}

function extensionOf(name: string): string {
  const index = name.lastIndexOf('.');
  return index >= 0 ? name.slice(index + 1).toLowerCase() : '';
}

function stripHtml(value: string): string {
  return value
    .replace(/<script[\s\S]*?<\/script>/giu, ' ')
    .replace(/<style[\s\S]*?<\/style>/giu, ' ')
    .replace(/<[^>]+>/gu, ' ')
    .replace(/&nbsp;/giu, ' ')
    .replace(/&amp;/giu, '&')
    .replace(/&lt;/giu, '<')
    .replace(/&gt;/giu, '>')
    .replace(/&quot;/giu, '"')
    .replace(/&#39;/giu, "'");
}

function extractText(buffer: Buffer, contentType: string, originalName: string): string {
  const normalizedType = contentType.split(';')[0]?.trim().toLowerCase() ?? '';
  const extension = extensionOf(originalName);
  const supported = TEXT_CONTENT_TYPES.has(normalizedType) || TEXT_EXTENSIONS.has(extension);
  if (!supported) {
    throw new DomainError(
      'AI_EXTRACTION_UNSUPPORTED',
      `Text extraction is not available for "${contentType || extension || 'unknown'}". ` +
        'Index text, Markdown, CSV, JSON, HTML or XML documents; PDF and Office extraction ' +
        'is handled by the document worker pipeline.',
      422,
    );
  }
  const decoded = buffer.toString('utf8').replace(/^\uFEFF/u, '');
  if (normalizedType === 'text/html' || extension === 'html' || extension === 'htm') {
    return stripHtml(decoded);
  }
  return decoded;
}

function readStream(stream: Readable, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    stream.on('data', (chunk: Buffer | string) => {
      const buffer = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
      total += buffer.length;
      if (total > maxBytes) {
        stream.destroy();
        reject(
          new DomainError(
            'AI_CONTENT_EMPTY',
            `Document exceeds the ${Math.floor(maxBytes / 1_048_576)} MB indexing limit`,
            413,
          ),
        );
        return;
      }
      chunks.push(buffer);
    });
    stream.on('error', (error) => {
      reject(error);
    });
    stream.on('end', () => {
      resolve(Buffer.concat(chunks));
    });
  });
}

function contentHash(content: string): string {
  return createHash('sha256').update(content, 'utf8').digest('hex');
}

function dedupeCitations(citations: readonly Citation[]): readonly Citation[] {
  const seen = new Set<string>();
  const result: Citation[] = [];
  for (const citation of citations) {
    const key = [
      citation.sourceType,
      citation.sourceId ?? '',
      citation.label,
      citation.page ?? '',
    ].join('|');
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(citation);
    if (result.length >= 20) {
      break;
    }
  }
  return result;
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly embedder: EmbeddingProvider;
  private readonly llm: LlmProvider | null;

  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(StorageService) private readonly storage: StorageService,
  ) {
    if (env.ai.embeddingProvider === 'openai') {
      this.embedder = new OpenAiEmbeddingProvider({
        baseUrl: env.ai.baseUrl,
        apiKey: env.ai.apiKey,
        model: env.ai.embeddingModel,
        dimensions: env.ai.embeddingDimensions,
        timeoutMs: env.ai.requestTimeoutMs,
      });
    } else {
      this.embedder = new HashingEmbedder(env.ai.embeddingDimensions);
    }

    if (env.ai.provider === 'openai-compatible') {
      this.llm = new OpenAiCompatibleProvider({
        baseUrl: env.ai.baseUrl,
        apiKey: env.ai.apiKey,
        model: env.ai.chatModel,
        timeoutMs: env.ai.requestTimeoutMs,
      });
    } else {
      this.llm = null;
    }
  }

  get providerLabel(): string {
    return this.llm?.name ?? 'extractive';
  }

  get modelLabel(): string {
    return this.llm?.model ?? 'deterministic';
  }

  private buildRegistry(context: ProjectToolContext): ToolRegistry {
    const { tenantId, userId, projectId } = context;

    const searchDocuments: RegisteredTool = {
      name: 'search_documents',
      description:
        'Search indexed project documents with hybrid lexical and semantic retrieval. Returns cited excerpts.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Natural language search query' },
          limit: { type: 'integer', minimum: 1, maximum: 20 },
        },
        required: ['query'],
        additionalProperties: false,
      },
      readOnly: true,
      handler: async (input) => {
        const query = typeof input.query === 'string' ? input.query.trim() : '';
        if (query.length === 0) {
          throw new DomainError('VALIDATION_FAILED', 'A search query is required', 400);
        }
        const limit = typeof input.limit === 'number' ? input.limit : 8;
        const [vector] = await this.embedder.embed([query]);
        const chunks = await searchProjectChunks(
          this.db,
          tenantId,
          userId,
          projectId,
          query,
          vector ?? [],
          limit,
        );
        const citations = citationsFromChunks(chunks);
        const content =
          chunks.length === 0
            ? 'No indexed document matches the query.'
            : chunks
                .map(
                  (chunk, index) =>
                    `[${index + 1}] ${chunk.documentTitle}${chunk.page ? ` (page ${chunk.page})` : ''}\n${truncate(chunk.content, 600)}`,
                )
                .join('\n\n');
        return {
          content,
          data: { count: chunks.length, chunks: chunks.map((chunk) => chunk.chunkId) },
          citations,
        };
      },
    };

    const getKpis: RegisteredTool = {
      name: 'get_kpis',
      description:
        'Return the G09 AI dashboard indicators for the active project: health index, alerts, delays, risks and recommendations.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      readOnly: true,
      handler: async () => {
        const dashboard = await getAiDashboard(this.db, tenantId, userId, projectId);
        const facts: ExtractiveFact[] = [
          { label: 'Project health index (0-100)', value: String(dashboard.projectHealthIndex) },
          { label: 'Automated alerts', value: String(dashboard.automatedAlerts) },
          { label: 'Predicted delays', value: String(dashboard.predictedDelays) },
          { label: 'Documentary conflicts', value: String(dashboard.documentaryConflicts) },
          { label: 'Open recommendations', value: String(dashboard.recommendationsOpen) },
          { label: 'Priority actions', value: String(dashboard.priorityActions) },
        ];
        const content = facts.map((fact) => `${fact.label}: ${fact.value}`).join('\n');
        return {
          content,
          data: { facts, dashboard },
          citations: [
            {
              sourceType: 'kpi',
              sourceId: null,
              label: 'G09 AI dashboard',
              snippet: content,
              page: null,
              score: 1,
            },
          ],
        };
      },
    };

    const listSnagsTool: RegisteredTool = {
      name: 'list_snags',
      description: 'List project réserves/snags with status, priority and due date.',
      inputSchema: {
        type: 'object',
        properties: {
          status: {
            type: 'string',
            enum: ['open', 'raised', 'verified', 'closed'],
          },
          limit: { type: 'integer', minimum: 1, maximum: 20 },
        },
        additionalProperties: false,
      },
      readOnly: true,
      handler: async (input) => {
        const status =
          input.status === 'open' ||
          input.status === 'raised' ||
          input.status === 'verified' ||
          input.status === 'closed'
            ? input.status
            : undefined;
        const limit = typeof input.limit === 'number' ? input.limit : 10;
        const page = await listSnags(this.db, tenantId, userId, projectId, {
          page: 1,
          pageSize: limit,
          ...(status ? { status } : {}),
        });
        const facts: ExtractiveFact[] = page.items.map((snag) => ({
          label: `${snag.reference} (${snag.status}, ${snag.priority})`,
          value: snag.dueDate ? `${snag.title} — due ${snag.dueDate.slice(0, 10)}` : snag.title,
        }));
        const content =
          page.items.length === 0
            ? 'No réserves match the requested filters.'
            : page.items
                .map(
                  (snag) =>
                    `- ${snag.reference} [${snag.status}/${snag.priority}] ${snag.title}` +
                    (snag.dueDate ? ` (due ${snag.dueDate.slice(0, 10)})` : ''),
                )
                .join('\n');
        return {
          content,
          data: { total: page.total, facts },
          citations: page.items.slice(0, 5).map((snag) => ({
            sourceType: 'snag' as const,
            sourceId: snag.id,
            label: `${snag.reference} — ${snag.title}`,
            snippet: truncate(snag.description ?? snag.title, 240),
            page: null,
            score: 1,
          })),
        };
      },
    };

    const listTasksTool: RegisteredTool = {
      name: 'list_tasks',
      description: 'List project tasks with status, priority, assignee and due date.',
      inputSchema: {
        type: 'object',
        properties: {
          status: {
            type: 'string',
            enum: ['todo', 'in_progress', 'blocked', 'done', 'cancelled'],
          },
          overdue: { type: 'boolean' },
          limit: { type: 'integer', minimum: 1, maximum: 20 },
        },
        additionalProperties: false,
      },
      readOnly: true,
      handler: async (input) => {
        const status =
          input.status === 'todo' ||
          input.status === 'in_progress' ||
          input.status === 'blocked' ||
          input.status === 'done' ||
          input.status === 'cancelled'
            ? input.status
            : undefined;
        const limit = typeof input.limit === 'number' ? input.limit : 10;
        const page = await listTasks(this.db, tenantId, userId, projectId, {
          page: 1,
          pageSize: limit,
          overdue: input.overdue === true,
          ...(status ? { status } : {}),
        });
        const facts: ExtractiveFact[] = page.items.map((task) => ({
          label: `${task.reference} (${task.status}, ${task.priority})`,
          value: task.dueDate ? `${task.title} — due ${task.dueDate.slice(0, 10)}` : task.title,
        }));
        const content =
          page.items.length === 0
            ? 'No tasks match the requested filters.'
            : page.items
                .map(
                  (task) =>
                    `- ${task.reference} [${task.status}/${task.priority}] ${task.title}` +
                    (task.dueDate ? ` (due ${task.dueDate.slice(0, 10)})` : ''),
                )
                .join('\n');
        return {
          content,
          data: { total: page.total, facts },
          citations: page.items.slice(0, 5).map((task) => ({
            sourceType: 'task' as const,
            sourceId: task.id,
            label: `${task.reference} — ${task.title}`,
            snippet: truncate(task.description ?? task.title, 240),
            page: null,
            score: 1,
          })),
        };
      },
    };

    const listRecommendationsTool: RegisteredTool = {
      name: 'list_recommendations',
      description: 'List open AI recommendations and risks for the active project.',
      inputSchema: {
        type: 'object',
        properties: {
          status: {
            type: 'string',
            enum: ['new', 'acknowledged', 'dismissed', 'actioned'],
          },
          limit: { type: 'integer', minimum: 1, maximum: 50 },
        },
        additionalProperties: false,
      },
      readOnly: true,
      handler: async (input) => {
        const status =
          input.status === 'new' ||
          input.status === 'acknowledged' ||
          input.status === 'dismissed' ||
          input.status === 'actioned'
            ? input.status
            : undefined;
        const limit = typeof input.limit === 'number' ? input.limit : 20;
        const items = await listAiRecommendations(this.db, tenantId, userId, projectId, {
          limit,
          ...(status ? { status } : {}),
        });
        const facts: ExtractiveFact[] = items.map((item) => ({
          label: `${item.severity.toUpperCase()} ${item.type}`,
          value: item.title,
        }));
        const content =
          items.length === 0
            ? 'No AI recommendations match the requested filters.'
            : items.map((item) => `- [${item.severity}] ${item.title}: ${item.body}`).join('\n');
        return {
          content,
          data: { total: items.length, facts },
          citations: items.slice(0, 5).map((item) => ({
            sourceType: 'recommendation' as const,
            sourceId: item.id,
            label: item.title,
            snippet: truncate(item.body, 240),
            page: null,
            score: item.confidence ?? 1,
          })),
        };
      },
    };

    return new ToolRegistry([
      searchDocuments,
      getKpis,
      listSnagsTool,
      listTasksTool,
      listRecommendationsTool,
    ]);
  }

  private async runTool(
    registry: ToolRegistry,
    name: string,
    args: Record<string, unknown>,
  ): Promise<{
    readonly result: ToolResult | null;
    readonly toolCall: {
      readonly toolName: string;
      readonly arguments: Record<string, unknown>;
      readonly resultSummary: Record<string, unknown> | null;
      readonly status: 'success' | 'error';
      readonly durationMs: number;
      readonly errorMessage: string | null;
    };
  }> {
    const started = Date.now();
    try {
      const result = await registry.call(name, args);
      return {
        result,
        toolCall: {
          toolName: name,
          arguments: args,
          resultSummary: {
            citationCount: result.citations?.length ?? 0,
            ...(result.data && typeof result.data === 'object'
              ? { data: result.data as Record<string, unknown> }
              : {}),
          },
          status: 'success',
          durationMs: Date.now() - started,
          errorMessage: null,
        },
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Tool execution failed';
      this.logger.warn(`AI tool ${name} failed: ${message}`);
      return {
        result: null,
        toolCall: {
          toolName: name,
          arguments: args,
          resultSummary: null,
          status: 'error',
          durationMs: Date.now() - started,
          errorMessage: message,
        },
      };
    }
  }

  async ask(
    tenantId: string,
    userId: string,
    projectId: string,
    command: AskAiCommand,
  ): Promise<AskAiResult> {
    const project = await getProject(this.db, tenantId, userId, projectId);
    const language = detectLanguage(command.question);
    const assistantKey = command.assistantKey ?? 'general';
    const assistant = getAssistant(assistantKey);

    let conversation: AiConversationRecord;
    if (command.conversationId) {
      const detail = await getAiConversation(this.db, tenantId, userId, command.conversationId);
      if (detail.projectId !== null && detail.projectId !== projectId) {
        throw new DomainError(
          'VALIDATION_FAILED',
          'The conversation belongs to another project',
          400,
        );
      }
      conversation = detail;
    } else {
      conversation = await createAiConversation(this.db, tenantId, userId, {
        projectId,
        assistantKey,
        title: truncate(command.question, 120),
      });
    }

    const history = await getAiConversation(this.db, tenantId, userId, conversation.id);
    const [queryVector] = await this.embedder.embed([command.question]);
    const chunks = await searchProjectChunks(
      this.db,
      tenantId,
      userId,
      projectId,
      command.question,
      queryVector ?? [],
      command.limit ?? 8,
    );
    const contextChunks = selectContext(chunks, { maxChars: 8_000 });
    const documentCitations = citationsFromChunks(contextChunks);

    const registry = this.buildRegistry({ tenantId, userId, projectId });
    const toolCalls: {
      toolName: string;
      arguments: Record<string, unknown>;
      resultSummary: Record<string, unknown> | null;
      status: 'success' | 'error';
      durationMs: number;
      errorMessage: string | null;
    }[] = [];
    const toolCitations: Citation[] = [];
    const facts: ExtractiveFact[] = [];

    const toolsToRun: { name: string; args: Record<string, unknown> }[] = [
      { name: 'get_kpis', args: {} },
    ];
    if (SNAG_HINT.test(command.question)) {
      toolsToRun.push({ name: 'list_snags', args: { limit: 10 } });
    }
    if (TASK_HINT.test(command.question)) {
      toolsToRun.push({ name: 'list_tasks', args: { limit: 10 } });
    }
    if (RECOMMENDATION_HINT.test(command.question)) {
      toolsToRun.push({ name: 'list_recommendations', args: { limit: 20 } });
    }
    for (const tool of toolsToRun) {
      const outcome = await this.runTool(registry, tool.name, tool.args);
      toolCalls.push(outcome.toolCall);
      if (outcome.result) {
        toolCitations.push(...(outcome.result.citations ?? []));
        const data = outcome.result.data;
        if (data && typeof data === 'object' && 'facts' in data) {
          const toolFacts = (data as { facts?: unknown }).facts;
          if (Array.isArray(toolFacts)) {
            for (const fact of toolFacts) {
              if (
                fact &&
                typeof fact === 'object' &&
                typeof (fact as ExtractiveFact).label === 'string' &&
                typeof (fact as ExtractiveFact).value === 'string'
              ) {
                facts.push(fact as ExtractiveFact);
              }
            }
          }
        }
      }
    }

    const citations = dedupeCitations([...documentCitations, ...toolCitations]);
    const contextBlock = buildContextBlock(contextChunks);
    const factsBlock =
      facts.length > 0
        ? facts.map((fact) => `- ${fact.label}: ${fact.value}`).join('\n')
        : 'No platform metrics were requested.';

    const startedAt = Date.now();
    let answer = '';
    let provider = 'extractive';
    let model = 'deterministic';
    let promptTokens = 0;
    let completionTokens = 0;
    let fallbackUsed = false;

    if (this.llm) {
      try {
        const completion = await this.llm.complete({
          messages: [
            {
              role: 'system',
              content:
                `${assistant.systemPrompt}\n\n` +
                `Active project: ${project.name} (${project.code}).\n` +
                `Answer language: ${language}.\n\n` +
                `Retrieved document context:\n${contextBlock}\n\n` +
                `Verified platform data:\n${factsBlock}\n\n` +
                'Cite document excerpts with [n] markers matching the context numbering. ' +
                'Cite platform data as "Platform data". If the context does not support the answer, say so.',
            },
            ...history.messages
              .filter((message) => message.role === 'user' || message.role === 'assistant')
              .slice(-8)
              .map((message) => ({
                role: message.role as 'user' | 'assistant',
                content: message.content,
              })),
            { role: 'user', content: command.question },
          ],
          maxOutputTokens: env.ai.maxOutputTokens,
          temperature: 0.2,
        });
        answer = completion.content.trim();
        provider = completion.provider;
        model = completion.model;
        promptTokens = completion.usage.promptTokens;
        completionTokens = completion.usage.completionTokens;
        if (answer.length === 0) {
          fallbackUsed = true;
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'AI provider request failed';
        this.logger.warn(`AI completion failed, using extractive fallback: ${message}`);
        toolCalls.push({
          toolName: 'llm.complete',
          arguments: { provider: this.llm.name, model: this.llm.model },
          resultSummary: null,
          status: 'error',
          durationMs: Date.now() - startedAt,
          errorMessage: message,
        });
        fallbackUsed = true;
      }
    }

    if (answer.length === 0) {
      const extractive = composeExtractiveAnswer({
        query: command.question,
        chunks: contextChunks,
        facts,
        language: language as AiAnswerLanguage,
      });
      answer = extractive.content;
      provider = 'extractive';
      model = 'deterministic';
      fallbackUsed = this.llm !== null;
    }

    const exchange = await appendAiExchange(this.db, tenantId, userId, {
      conversationId: conversation.id,
      userContent: command.question,
      assistantContent: answer,
      language,
      provider,
      model,
      promptTokens,
      completionTokens,
      latencyMs: Date.now() - startedAt,
      citations: citations.map((citation) => ({
        sourceType: citation.sourceType,
        sourceId: citation.sourceId,
        label: citation.label,
        snippet: citation.snippet,
        page: citation.page,
        score: citation.score,
        metadata: {},
      })),
      toolCalls,
    });

    return {
      conversationId: conversation.id,
      userMessage: exchange.userMessage,
      assistantMessage: exchange.assistantMessage,
      citations,
      provider,
      model,
      fallbackUsed,
      toolCalls: toolCalls.map((toolCall) => ({
        name: toolCall.toolName,
        status: toolCall.status,
        durationMs: toolCall.durationMs,
      })),
    };
  }

  async ingestDocument(
    tenantId: string,
    userId: string,
    projectId: string,
    documentId: string,
    versionId: string,
  ): Promise<AiIngestionJobRecord> {
    await startIngestionJob(this.db, tenantId, userId, projectId, documentId, versionId);
    try {
      const source = await getDocumentVersionSource(
        this.db,
        tenantId,
        userId,
        projectId,
        versionId,
      );
      const stream = await this.storage.getObject(source.storageKey);
      const buffer = await readStream(stream, env.ai.ingestionMaxBytes);
      const text = extractText(buffer, source.contentType, source.originalName).trim();
      if (text.length === 0) {
        throw new DomainError(
          'AI_CONTENT_EMPTY',
          'The document contains no extractable text',
          422,
        );
      }
      const chunks = chunkText(text, { maxChars: 1_200, overlapChars: 150 });
      const vectors = await this.embedder.embed(chunks.map((chunk) => chunk.content));
      return await completeIngestionJob(
        this.db,
        tenantId,
        userId,
        projectId,
        versionId,
        chunks.map((chunk, index) => ({
          index: chunk.index,
          content: chunk.content,
          heading: chunk.heading,
          page: null,
          tokenCount: chunk.tokenCount,
          contentHash: contentHash(chunk.content),
          embedding: vectors[index] ?? [],
        })),
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Document ingestion failed';
      await failIngestionJob(
        this.db,
        tenantId,
        userId,
        projectId,
        documentId,
        versionId,
        message,
      ).catch((failure: unknown) => {
        this.logger.error(
          `Failed to record ingestion failure: ${
            failure instanceof Error ? failure.message : String(failure)
          }`,
        );
      });
      if (error instanceof DomainError) {
        throw error;
      }
      throw new DomainError(
        'AI_PROVIDER_UNAVAILABLE',
        `Document ingestion failed: ${message}`,
        502,
      );
    }
  }

  listConversations(
    tenantId: string,
    userId: string,
    projectId?: string,
    limit?: number,
  ): Promise<readonly AiConversationRecord[]> {
    return listAiConversations(this.db, tenantId, userId, {
      ...(projectId ? { projectId } : {}),
      limit,
    });
  }

  getConversation(tenantId: string, userId: string, conversationId: string) {
    return getAiConversation(this.db, tenantId, userId, conversationId);
  }

  deleteConversation(tenantId: string, userId: string, conversationId: string): Promise<void> {
    return deleteAiConversation(this.db, tenantId, userId, conversationId);
  }

  listRecommendations(
    tenantId: string,
    userId: string,
    projectId: string,
    options: { status?: string; type?: string; limit?: number },
  ): Promise<readonly AiRecommendationRecord[]> {    return listAiRecommendations(this.db, tenantId, userId, projectId, {
      ...(options.status ? { status: options.status as AiRecommendationRecord['status'] } : {}),
      ...(options.type ? { type: options.type as AiRecommendationRecord['type'] } : {}),
      limit: options.limit,
    });
  }

  generateRecommendations(
    tenantId: string,
    userId: string,
    projectId: string,
  ): Promise<GenerateRecommendationsResult> {
    return generateAiRecommendations(this.db, tenantId, userId, projectId);
  }

  updateRecommendation(
    tenantId: string,
    userId: string,
    projectId: string,
    recommendationId: string,
    status: AiRecommendationRecord['status'],
  ): Promise<AiRecommendationRecord> {
    return updateAiRecommendationStatus(
      this.db,
      tenantId,
      userId,
      projectId,
      recommendationId,
      status,
    );
  }

  getDashboard(tenantId: string, userId: string, projectId: string): Promise<AiDashboard> {
    return getAiDashboard(this.db, tenantId, userId, projectId);
  }

  listIngestionJobs(
    tenantId: string,
    userId: string,
    projectId: string,
  ): Promise<readonly AiIngestionJobRecord[]> {
    return listIngestionJobs(this.db, tenantId, userId, projectId);
  }

  async mcp(
    tenantId: string,
    userId: string,
    projectId: string,
    request: Parameters<typeof handleMcpRequest>[1],
  ): Promise<McpResponse | null> {
    const registry = this.buildRegistry({ tenantId, userId, projectId });
    return handleMcpRequest(registry, request);
  }

  async findWhatsAppProject(tenantId: string, userId: string): Promise<string | null> {
    const execution = await listProjects(this.db, tenantId, userId, {
      page: 1,
      pageSize: 1,
      status: 'execution',
    });
    if (execution.items[0]) {
      return execution.items[0].id;
    }
    const anyProject = await listProjects(this.db, tenantId, userId, { page: 1, pageSize: 1 });
    return anyProject.items[0]?.id ?? null;
  }

  async findWhatsAppConversation(
    tenantId: string,
    userId: string,
    projectId: string,
  ): Promise<string> {
    const conversations = await listAiConversations(this.db, tenantId, userId, {
      projectId,
      limit: 50,
    });
    const existing = conversations.find((conversation) => conversation.title === 'WhatsApp');
    if (existing) {
      return existing.id;
    }
    const created = await createAiConversation(this.db, tenantId, userId, {
      projectId,
      assistantKey: 'general',
      title: 'WhatsApp',
    });
    return created.id;
  }

  searchChunks(
    tenantId: string,
    userId: string,
    projectId: string,
    query: string,
    limit = 8,
  ): Promise<readonly RetrievedChunk[]> {
    return this.embedder
      .embed([query])
      .then(([vector]) =>
        searchProjectChunks(
          this.db,
          tenantId,
          userId,
          projectId,
          query,
          vector ?? [],
          limit,
        ),
      );
  }
}
