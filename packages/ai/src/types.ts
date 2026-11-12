export type LlmRole = 'system' | 'user' | 'assistant' | 'tool';

export interface LlmMessage {
  readonly role: LlmRole;
  readonly content: string;
  readonly toolCallId?: string;
  readonly toolName?: string;
  readonly toolCalls?: readonly LlmToolCall[];
}

export interface LlmToolCall {
  readonly id: string;
  readonly name: string;
  readonly arguments: Record<string, unknown>;
}

export interface LlmToolDefinition {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
}

export interface LlmUsage {
  readonly promptTokens: number;
  readonly completionTokens: number;
}

export interface LlmCompletionRequest {
  readonly messages: readonly LlmMessage[];
  readonly tools?: readonly LlmToolDefinition[];
  readonly maxOutputTokens: number;
  readonly temperature?: number;
}

export interface LlmCompletion {
  readonly content: string;
  readonly toolCalls: readonly LlmToolCall[];
  readonly usage: LlmUsage;
  readonly model: string;
  readonly provider: string;
}

export interface LlmProvider {
  readonly name: string;
  readonly model: string;
  complete(request: LlmCompletionRequest): Promise<LlmCompletion>;
}

export interface EmbeddingProvider {
  readonly name: string;
  readonly dimensions: number;
  embed(texts: readonly string[]): Promise<readonly (readonly number[])[]>;
}

export interface RetrievedChunk {
  readonly chunkId: string;
  readonly documentId: string;
  readonly versionId: string;
  readonly documentTitle: string;
  readonly content: string;
  readonly score: number;
  readonly lexicalScore: number;
  readonly semanticScore: number;
  readonly page: number | null;
  readonly heading: string | null;
}

export type CitationSourceType =
  | 'document'
  | 'snag'
  | 'task'
  | 'meeting'
  | 'kpi'
  | 'bim_element'
  | 'photo'
  | 'recommendation'
  | 'tool';

export interface Citation {
  readonly sourceType: CitationSourceType;
  readonly sourceId: string | null;
  readonly label: string;
  readonly snippet: string;
  readonly page: number | null;
  readonly score: number | null;
}

export interface ToolResult {
  readonly content: string;
  readonly data?: unknown;
  readonly citations?: readonly Citation[];
}

export interface RegisteredTool {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
  readonly readOnly: boolean;
  readonly parse?: (input: Record<string, unknown>) => Record<string, unknown>;
  readonly handler: (input: Record<string, unknown>) => Promise<ToolResult>;
}

export interface ToolDescriptor {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
  readonly readOnly: boolean;
}

export interface McpRequest {
  readonly jsonrpc: '2.0';
  readonly id?: string | number | null;
  readonly method: string;
  readonly params?: Record<string, unknown>;
}

export interface McpSuccess {
  readonly jsonrpc: '2.0';
  readonly id: string | number | null;
  readonly result: unknown;
}

export interface McpFailure {
  readonly jsonrpc: '2.0';
  readonly id: string | number | null;
  readonly error: { readonly code: number; readonly message: string; readonly data?: unknown };
}

export type McpResponse = McpSuccess | McpFailure;

export interface Chunk {
  readonly index: number;
  readonly content: string;
  readonly heading: string | null;
  readonly tokenCount: number;
}

export interface AssistantDefinition {
  readonly key: string;
  readonly kind: 'persona' | 'capability';
  readonly labelKey: string;
  readonly systemPrompt: string;
}
