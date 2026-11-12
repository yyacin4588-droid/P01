import type {
  EmbeddingProvider,
  LlmCompletion,
  LlmCompletionRequest,
  LlmMessage,
  LlmProvider,
  LlmToolCall,
} from './types.js';

export class AiProviderError extends Error {
  readonly status: number;
  readonly retryable: boolean;

  constructor(message: string, status: number, retryable = false) {
    super(message);
    this.name = 'AiProviderError';
    this.status = status;
    this.retryable = retryable;
  }
}

export interface OpenAiCompatibleOptions {
  readonly baseUrl: string;
  readonly apiKey: string;
  readonly model: string;
  readonly timeoutMs?: number;
  readonly providerName?: string;
}

interface OpenAiToolCallPayload {
  readonly id?: string;
  readonly function?: { readonly name?: string; readonly arguments?: string };
}

interface OpenAiMessagePayload {
  readonly content?: string | null;
  readonly tool_calls?: readonly OpenAiToolCallPayload[];
}

interface OpenAiChoicePayload {
  readonly message?: OpenAiMessagePayload;
  readonly finish_reason?: string;
}

interface OpenAiUsagePayload {
  readonly prompt_tokens?: number;
  readonly completion_tokens?: number;
}

interface OpenAiCompletionPayload {
  readonly model?: string;
  readonly choices?: readonly OpenAiChoicePayload[];
  readonly usage?: OpenAiUsagePayload;
  readonly error?: { readonly message?: string };
}

interface OpenAiEmbeddingPayload {
  readonly data?: readonly { readonly embedding?: readonly number[]; readonly index?: number }[];
  readonly error?: { readonly message?: string };
}

function parseArguments(raw: string | undefined): Record<string, unknown> {
  if (!raw) {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return { value: parsed };
  } catch {
    return { raw };
  }
}

function toOpenAiMessage(message: LlmMessage): Record<string, unknown> {
  if (message.role === 'tool') {
    return {
      role: 'tool',
      content: message.content,
      tool_call_id: message.toolCallId ?? '',
    };
  }
  if (message.role === 'assistant' && message.toolCalls && message.toolCalls.length > 0) {
    return {
      role: 'assistant',
      content: message.content.length > 0 ? message.content : null,
      tool_calls: message.toolCalls.map((call) => ({
        id: call.id,
        type: 'function',
        function: { name: call.name, arguments: JSON.stringify(call.arguments) },
      })),
    };
  }
  return { role: message.role, content: message.content };
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '');
}

async function requestJson(
  url: string,
  apiKey: string,
  body: unknown,
  timeoutMs: number,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Network request failed';
    throw new AiProviderError(message, 0, true);
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text.length > 0) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }
  if (!response.ok) {
    const message =
      (payload as { error?: { message?: string } } | null)?.error?.message ??
      `Provider returned HTTP ${response.status}`;
    throw new AiProviderError(
      message,
      response.status,
      response.status === 408 || response.status === 429 || response.status >= 500,
    );
  }
  return payload;
}

/**
 * Provider for any OpenAI-compatible chat completions API (OpenAI, Azure
 * OpenAI gateway, vLLM, Ollama). The platform never imports a vendor SDK; the
 * base URL and model are configuration, which keeps self-hosted deployments
 * possible (AGENTS.md 13.4).
 */
export class OpenAiCompatibleProvider implements LlmProvider {
  readonly name: string;
  readonly model: string;
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;

  constructor(options: OpenAiCompatibleOptions) {
    if (options.baseUrl.trim().length === 0) {
      throw new Error('AI_BASE_URL is required for the OpenAI-compatible provider');
    }
    if (options.apiKey.trim().length === 0) {
      throw new Error('AI_API_KEY is required for the OpenAI-compatible provider');
    }
    this.baseUrl = normalizeBaseUrl(options.baseUrl);
    this.apiKey = options.apiKey;
    this.model = options.model;
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.name = options.providerName ?? 'openai-compatible';
  }

  async complete(request: LlmCompletionRequest): Promise<LlmCompletion> {
    const body: Record<string, unknown> = {
      model: this.model,
      messages: request.messages.map(toOpenAiMessage),
      max_tokens: request.maxOutputTokens,
      temperature: request.temperature ?? 0.2,
    };
    if (request.tools && request.tools.length > 0) {
      body.tools = request.tools.map((tool) => ({
        type: 'function',
        function: {
          name: tool.name,
          description: tool.description,
          parameters: tool.inputSchema,
        },
      }));
      body.tool_choice = 'auto';
    }

    const payload = (await requestJson(
      `${this.baseUrl}/chat/completions`,
      this.apiKey,
      body,
      this.timeoutMs,
    )) as OpenAiCompletionPayload | null;
    const choice = payload?.choices?.[0];
    if (!choice) {
      throw new AiProviderError(
        payload?.error?.message ?? 'Provider returned no completion choices',
        502,
        true,
      );
    }
    const toolCalls: LlmToolCall[] = (choice.message?.tool_calls ?? []).map((call, index) => ({
      id: call.id ?? `tool-${index}`,
      name: call.function?.name ?? 'unknown',
      arguments: parseArguments(call.function?.arguments),
    }));
    return {
      content: choice.message?.content ?? '',
      toolCalls,
      usage: {
        promptTokens: payload?.usage?.prompt_tokens ?? 0,
        completionTokens: payload?.usage?.completion_tokens ?? 0,
      },
      model: payload?.model ?? this.model,
      provider: this.name,
    };
  }
}

export interface OpenAiEmbeddingOptions {
  readonly baseUrl: string;
  readonly apiKey: string;
  readonly model: string;
  readonly dimensions?: number;
  readonly timeoutMs?: number;
}

export class OpenAiEmbeddingProvider implements EmbeddingProvider {
  readonly name: string;
  readonly dimensions: number;
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly model: string;
  private readonly timeoutMs: number;

  constructor(options: OpenAiEmbeddingOptions) {
    if (options.baseUrl.trim().length === 0 || options.apiKey.trim().length === 0) {
      throw new Error('AI_BASE_URL and AI_API_KEY are required for OpenAI embeddings');
    }
    this.baseUrl = normalizeBaseUrl(options.baseUrl);
    this.apiKey = options.apiKey;
    this.model = options.model;
    this.dimensions = options.dimensions ?? 1_536;
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.name = `openai-embeddings:${this.model}`;
  }

  async embed(texts: readonly string[]): Promise<readonly (readonly number[])[]> {
    const results: number[][] = [];
    const batchSize = 64;
    for (let offset = 0; offset < texts.length; offset += batchSize) {
      const batch = texts.slice(offset, offset + batchSize);
      const payload = (await requestJson(
        `${this.baseUrl}/embeddings`,
        this.apiKey,
        { model: this.model, input: batch },
        this.timeoutMs,
      )) as OpenAiEmbeddingPayload | null;
      const data = payload?.data ?? [];
      if (data.length !== batch.length) {
        throw new AiProviderError(
          payload?.error?.message ?? 'Embedding provider returned an unexpected payload',
          502,
          true,
        );
      }
      const ordered = [...data].sort((left, right) => (left.index ?? 0) - (right.index ?? 0));
      for (const item of ordered) {
        if (!item.embedding || item.embedding.length === 0) {
          throw new AiProviderError('Embedding provider returned an empty vector', 502, true);
        }
        results.push([...item.embedding]);
      }
    }
    return results;
  }
}
