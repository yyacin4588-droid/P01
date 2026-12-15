import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AI_ASSISTANTS,
  AiProviderError,
  HashingEmbedder,
  McpToolError,
  OpenAiCompatibleProvider,
  OpenAiEmbeddingProvider,
  ToolRegistry,
  buildContextBlock,
  chunkText,
  citationsFromChunks,
  citationsFromTool,
  collapseWhitespace,
  composeExtractiveAnswer,
  cosineSimilarity,
  detectLanguage,
  estimateTokens,
  getAssistant,
  handleMcpRequest,
  hybridScore,
  isAssistantKey,
  normalizeText,
  selectContext,
  tokenize,
  truncate,
} from '../src/index.js';
import type {
  LlmCompletionRequest,
  McpRequest,
  RegisteredTool,
  RetrievedChunk,
  ToolResult,
} from '../src/index.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

function retrieved(overrides: Partial<RetrievedChunk> = {}): RetrievedChunk {
  return {
    chunkId: 'c1',
    documentId: 'd1',
    versionId: 'v1',
    documentTitle: 'Doc Alpha',
    content: 'Alpha content about concrete testing and curing procedures.',
    score: 0.9,
    lexicalScore: 0.5,
    semanticScore: 0.5,
    page: 2,
    heading: null,
    ...overrides,
  };
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function lastBody(fetchMock: ReturnType<typeof vi.fn>): Record<string, unknown> {
  const init = fetchMock.mock.calls.at(-1)?.[1] as RequestInit;
  return JSON.parse(String(init.body)) as Record<string, unknown>;
}

const echoTool: RegisteredTool = {
  name: 'echo',
  description: 'Echo',
  inputSchema: { type: 'object' },
  readOnly: true,
  handler: async (input) => ({ content: `echo:${String(input.value ?? '')}` }),
};

describe('retrieval branches', () => {
  it('hybridScore returns zero for non-positive total weight and honours custom weights', () => {
    expect(hybridScore(1, 1, { lexical: 0, semantic: 0 })).toBe(0);
    expect(hybridScore(1, 0, { lexical: 1, semantic: 0 })).toBe(1);
    expect(hybridScore(0, 1, { lexical: 1, semantic: 3 })).toBeCloseTo(0.75, 6);
    expect(hybridScore(-5, 0.5)).toBeCloseTo(0.275, 6);
  });

  it('selectContext always keeps the first chunk even when it exceeds the budget', () => {
    const big = retrieved({ chunkId: 'big', content: 'x'.repeat(100) });
    const small = retrieved({ chunkId: 'small', content: 'y'.repeat(10) });
    expect(selectContext([big, small], { maxChars: 50 }).map((c) => c.chunkId)).toEqual(['big']);
  });

  it('selectContext stops at the budget, keeps exact fits and handles empties', () => {
    const a = retrieved({ chunkId: 'a', content: '12345' });
    const b = retrieved({ chunkId: 'b', content: '12345' });
    const c = retrieved({ chunkId: 'c', content: '12345' });
    expect(selectContext([a, b, c], { maxChars: 10 }).map((x) => x.chunkId)).toEqual(['a', 'b']);
    expect(selectContext([])).toEqual([]);
    expect(selectContext([a])).toHaveLength(1);
  });

  it('citationsFromChunks truncates long snippets, rounds scores and keeps page or null', () => {
    const long = retrieved({ content: 'z'.repeat(500), score: 0.123456, page: null });
    const citations = citationsFromChunks([long, retrieved({ chunkId: 'c2' })]);
    expect(citations[0]?.snippet.length).toBeLessThanOrEqual(320);
    expect(citations[0]?.snippet.endsWith('…')).toBe(true);
    expect(citations[0]?.score).toBe(0.1235);
    expect(citations[0]?.page).toBeNull();
    expect(citations[0]?.sourceType).toBe('document');
    expect(citations[1]?.page).toBe(2);
    expect(citationsFromChunks([])).toEqual([]);
  });

  it('citationsFromTool falls back to an empty list', () => {
    expect(citationsFromTool({ content: 'x' })).toEqual([]);
    const result: ToolResult = {
      content: 'x',
      citations: [
        { sourceType: 'snag', sourceId: 's1', label: 'S', snippet: '', page: null, score: null },
      ],
    };
    expect(citationsFromTool(result)).toHaveLength(1);
  });

  it('buildContextBlock renders the empty message and numbered blocks with/without pages', () => {
    expect(buildContextBlock([])).toBe('No document context was retrieved.');
    const block = buildContextBlock([
      retrieved({ documentTitle: 'Alpha', page: 7, content: 'first' }),
      retrieved({ chunkId: 'c2', documentTitle: 'Beta', page: null, content: 'second' }),
    ]);
    expect(block).toContain('[1] Alpha (page 7)\nfirst');
    expect(block).toContain('[2] Beta\nsecond');
    expect(block).toContain('\n\n---\n\n');
  });
});

describe('assistants registry', () => {
  it('exposes unique persona and capability definitions with the citation rule', () => {
    const keys = AI_ASSISTANTS.map((a) => a.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(AI_ASSISTANTS.filter((a) => a.kind === 'persona')).toHaveLength(8);
    expect(AI_ASSISTANTS.filter((a) => a.kind === 'capability')).toHaveLength(5);
    for (const assistant of AI_ASSISTANTS) {
      expect(assistant.systemPrompt).toContain('[n] markers');
      expect(assistant.systemPrompt).toContain(assistant.key);
      expect(assistant.labelKey).toMatch(/^assistants\./);
    }
  });

  it('getAssistant returns known entries and falls back to general for unknown keys', () => {
    expect(getAssistant('site').kind).toBe('persona');
    expect(getAssistant('photo-analysis').kind).toBe('capability');
    expect(getAssistant('does-not-exist').key).toBe('general');
    expect(getAssistant('').key).toBe('general');
    expect(isAssistantKey('vrd')).toBe(true);
    expect(isAssistantKey('nope')).toBe(false);
  });
});

describe('text helpers branches', () => {
  it('normalizeText folds Latin accents and every Arabic variant', () => {
    expect(normalizeText('Café RÉSUMÉ naïve')).toBe('cafe resume naive');
    expect(normalizeText('أإآٱ إبراهيم ؤ ئ')).toBe('اااا ابراهيم و ي');
    expect(normalizeText('')).toBe('');
  });

  it('tokenize drops single characters and punctuation-only input', () => {
    expect(tokenize('')).toEqual([]);
    expect(tokenize('a b 1 ! ?')).toEqual([]);
    expect(tokenize('AB12 x9 cd')).toEqual(['ab12', 'x9', 'cd']);
  });

  it('estimateTokens handles empty, short and long input', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('ab')).toBe(1);
    expect(estimateTokens('a'.repeat(41))).toBe(11);
  });

  it('collapseWhitespace normalizes CRLF, tabs and long blank runs', () => {
    expect(collapseWhitespace('  a\r\n\r\n\r\n b\t\tc  ')).toBe('a\n\n b c');
    expect(collapseWhitespace('single')).toBe('single');
  });

  it('truncate keeps short text and ellipsizes long text including zero budget', () => {
    expect(truncate('short', 10)).toBe('short');
    expect(truncate('exact', 5)).toBe('exact');
    expect(truncate('hello world', 5)).toBe('hell…');
    expect(truncate('trailing   spaces here', 10)).toBe('trailing…');
    expect(truncate('abc', 0)).toBe('…');
  });

  it('cosineSimilarity handles empty, mismatched, zero and orthogonal vectors', () => {
    expect(cosineSimilarity([], [1])).toBe(0);
    expect(cosineSimilarity([1], [])).toBe(0);
    expect(cosineSimilarity([1, 2], [1])).toBe(0);
    expect(cosineSimilarity([0, 0], [1, 2])).toBe(0);
    expect(cosineSimilarity([1, 2], [0, 0])).toBe(0);
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0);
    expect(cosineSimilarity([1, 2], [1, 2])).toBeCloseTo(1, 6);
    expect(cosineSimilarity([1, 0], [-1, 0])).toBeCloseTo(-1, 6);
  });
});

describe('chunkText branches', () => {
  it('hard-slices a single over-long token without sentence boundaries', () => {
    const chunks = chunkText('a'.repeat(2500), { maxChars: 300, overlapChars: 0 });
    expect(chunks.length).toBeGreaterThan(4);
    for (const chunk of chunks) {
      expect(chunk.content.length).toBeLessThanOrEqual(300);
      expect(chunk.content).toMatch(/^a+$/);
    }
  });

  it('does not treat an over-90-char first block as a heading', () => {
    const longBlock = 'x'.repeat(120);
    const chunks = chunkText(`${longBlock}\n\nbody text here now`);
    // 120-char block is content, not a heading; a single merged chunk results.
    expect(chunks[0]?.heading).toBeNull();
    expect(chunks[0]?.content).toContain('x'.repeat(120));
  });

  it('does not treat punctuation-terminated short blocks as headings', () => {
    const chunks = chunkText('Introduction.\n\nLe contenu suit ici en détail.');
    expect(chunks[0]?.heading).toBeNull();
    expect(chunks[0]?.content).toContain('Introduction.');
  });

  it('honours zero overlap when flushing a full chunk', () => {
    const sentence = 'Le contrôle qualité confirme la conformité du béton livré sur chantier. ';
    const chunks = chunkText(sentence.repeat(30), { maxChars: 200, overlapChars: 0 });
    expect(chunks.length).toBeGreaterThan(3);
  });
});

describe('HashingEmbedder branches', () => {
  it('clamps tiny dimensions, floors fractional ones and embeds empty text as zeros', async () => {
    expect(new HashingEmbedder(10).dimensions).toBe(64);
    expect(new HashingEmbedder(100.9).dimensions).toBe(100);
    expect(new HashingEmbedder().dimensions).toBe(384);
    const [vector] = await new HashingEmbedder(64).embed(['']);
    expect(vector).toHaveLength(64);
    expect(vector?.every((value) => value === 0)).toBe(true);
  });

  it('weights repeated tokens sub-linearly', async () => {
    const embedder = new HashingEmbedder(128);
    const [once, many] = await embedder.embed(['beton', 'beton beton beton beton']);
    // Same direction: repeated tokens only change magnitude pre-normalization.
    expect(cosineSimilarity(once ?? [], many ?? [])).toBeCloseTo(1, 6);
  });
});

describe('extractive branches', () => {
  it('detectLanguage handles empty, digits-only and mixed scripts', () => {
    expect(detectLanguage('')).toBe('en');
    expect(detectLanguage('12345')).toBe('en');
    expect(detectLanguage('Quelles sont les réserves du projet ?')).toBe('fr');
    // Arabic-heavy text wins even with French hints present.
    expect(detectLanguage('ما هي التحفظات المفتوحة في المشروع اليوم؟ projet')).toBe('ar');
    // Minority Arabic with French hints resolves to French.
    expect(detectLanguage('les réserves du projet à vérifier')).toBe('fr');
  });

  it('composeExtractiveAnswer speaks French when nothing is found', () => {
    const answer = composeExtractiveAnswer({ query: 'Quelles sont les réserves ?', chunks: [] });
    expect(answer.language).toBe('fr');
    expect(answer.content).toContain('Je ne trouve pas');
    const arabic = composeExtractiveAnswer({ query: 'x', chunks: [], language: 'ar' });
    expect(arabic.content).toContain('لا أجد معلومات كافية');
  });

  it('falls back to the first long sentence when no token overlaps the query', () => {
    const answer = composeExtractiveAnswer({
      query: 'plumbing',
      language: 'en',
      chunks: [
        retrieved({
          content: 'The concrete curing report looks complete for this week period.',
        }),
      ],
    });
    expect(answer.content).toContain('concrete curing report');
    expect(answer.usedChunkIds).toEqual(['c1']);
  });

  it('renders English/French headers, facts and sources without page suffixes', () => {
    const chunk = retrieved({
      content: 'The snag about cracks must be fixed before the final acceptance visit happens.',
      page: null,
    });
    const english = composeExtractiveAnswer({
      query: 'snag cracks acceptance',
      chunks: [chunk],
      facts: [{ label: 'Open snags', value: '3' }],
      language: 'en',
    });
    expect(english.content).toContain('Answer extracted from the available sources:');
    expect(english.content).toContain('Direct platform data:');
    expect(english.content).toContain('- Open snags: 3');
    expect(english.content).toContain('Sources:');
    expect(english.content).not.toContain('— p.');

    const french = composeExtractiveAnswer({
      query: 'snag cracks acceptance',
      chunks: [chunk],
      facts: [{ label: 'Réserves ouvertes', value: '2' }],
      language: 'fr',
    });
    expect(french.content).toContain('Réponse extraite des sources');
    expect(french.content).toContain('Données directes de la plateforme');
    expect(french.content).toContain('Sources :');
  });

  it('skips token-less sentences and de-duplicates source listings', () => {
    const tokenless = retrieved({
      chunkId: 'symbols',
      content: '— — — — — — — — — — — — —',
    });
    const rich = retrieved({
      chunkId: 'rich',
      content:
        'The crack repair on level two must finish before acceptance of the concrete slab works.',
    });
    const answer = composeExtractiveAnswer({
      query: 'crack acceptance concrete',
      language: 'en',
      chunks: [tokenless, rich],
    });
    expect(answer.usedChunkIds).toEqual(['rich']);
    // Two sentences from the same chunk list that chunk once under Sources.
    const twoSentences = composeExtractiveAnswer({
      query: 'crack acceptance concrete',
      language: 'en',
      chunks: [
        retrieved({
          content:
            'The crack repair must finish before acceptance. The concrete slab needs curing time today.',
        }),
      ],
    });
    const sourceLines = twoSentences.content.split('\n').filter((l) => l.startsWith('[1]'));
    expect(sourceLines).toHaveLength(1);
  });
});

describe('ToolRegistry and MCP branches', () => {
  const boomTool: RegisteredTool = {
    name: 'boom',
    description: 'Always fails',
    inputSchema: { type: 'object' },
    readOnly: false,
    handler: async () => {
      throw 'plain string failure';
    },
  };

  it('rejects duplicate tool names and reports membership', () => {
    expect(() => new ToolRegistry([echoTool, echoTool])).toThrow('Duplicate AI tool name: echo');
    const registry = new ToolRegistry([]);
    expect(registry.list()).toEqual([]);
    expect(registry.has('echo')).toBe(false);
    expect(new ToolRegistry([echoTool]).has('echo')).toBe(true);
  });

  it('call() parses when a parser exists, passes raw input otherwise, and rejects unknowns', async () => {
    const withParser = new ToolRegistry([
      {
        ...echoTool,
        parse: (input) => ({ value: String(input.value ?? '').toUpperCase() }),
      },
    ]);
    await expect(withParser.call('echo', { value: 'ok' })).resolves.toMatchObject({
      content: 'echo:OK',
    });
    await expect(
      new ToolRegistry([echoTool]).call('echo', { value: 'raw' }),
    ).resolves.toMatchObject({
      content: 'echo:raw',
    });
    await expect(new ToolRegistry([echoTool]).call('missing', {})).rejects.toMatchObject({
      code: -32601,
    });
    await expect(new ToolRegistry([echoTool]).call('missing', {})).rejects.toBeInstanceOf(
      McpToolError,
    );
  });

  it('McpToolError defaults to the invalid-params code', () => {
    expect(new McpToolError('bad')).toMatchObject({ code: -32602, name: 'McpToolError' });
    expect(new McpToolError('gone', -32601).code).toBe(-32601);
  });

  it('handleMcpRequest validates the envelope and assigns a null id', async () => {
    const registry = new ToolRegistry([echoTool]);
    const badVersion = await handleMcpRequest(registry, {
      jsonrpc: '1.0',
      id: 9,
      method: 'ping',
    } as unknown as McpRequest);
    expect(badVersion).toMatchObject({ id: 9, error: { code: -32600 } });

    const badMethod = await handleMcpRequest(registry, {
      jsonrpc: '2.0',
      method: 42,
    } as unknown as McpRequest);
    expect(badMethod).toMatchObject({ id: null, error: { code: -32600 } });

    const ping = await handleMcpRequest(registry, { jsonrpc: '2.0', id: 'p1', method: 'ping' });
    expect(ping).toMatchObject({ id: 'p1', result: {} });
  });

  it('tools/call validates the name, defaults arguments and surfaces errors', async () => {
    const registry = new ToolRegistry([echoTool, boomTool]);

    const noName = await handleMcpRequest(registry, {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { arguments: { value: 'x' } },
    });
    expect(noName).toMatchObject({ error: { code: -32602 } });

    const numericName = await handleMcpRequest(registry, {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 5, arguments: {} } as unknown as Record<string, unknown>,
    });
    expect(numericName).toMatchObject({ error: { code: -32602 } });

    // Missing params entirely -> name '' -> invalid params, not a crash.
    const noParams = await handleMcpRequest(registry, {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
    });
    expect(noParams).toMatchObject({ error: { code: -32602 } });

    const failed = await handleMcpRequest(registry, {
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: {
        name: 'boom',
        arguments: ['not', 'a', 'record'] as unknown as Record<string, unknown>,
      },
    });
    expect(failed).toMatchObject({ result: { isError: true } });
    if (failed && 'result' in failed) {
      const result = failed.result as { content: { text: string }[] };
      expect(result.content[0]?.text).toBe('Tool execution failed');
    }

    const ok = await handleMcpRequest(registry, {
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'echo' },
    });
    expect(ok).toMatchObject({ result: { content: [{ text: 'echo:' }], isError: false } });
    if (ok && 'result' in ok) {
      expect(ok.result).not.toHaveProperty('structuredContent');
    }
  });
});

describe('OpenAiCompatibleProvider branches', () => {
  const base = { baseUrl: 'https://llm.example/v1/', apiKey: 'secret', model: 'm1' };

  it('validates configuration and applies defaults', () => {
    expect(() => new OpenAiCompatibleProvider({ ...base, baseUrl: '  ' })).toThrow(/AI_BASE_URL/);
    expect(() => new OpenAiCompatibleProvider({ ...base, apiKey: '' })).toThrow(/AI_API_KEY/);
    const provider = new OpenAiCompatibleProvider(base);
    expect(provider.name).toBe('openai-compatible');
    expect(new OpenAiCompatibleProvider({ ...base, providerName: 'vllm' }).name).toBe('vllm');
  });

  it('maps system/user/tool/assistant messages and tool definitions into the request body', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ choices: [{ message: { content: 'done' } }] }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const provider = new OpenAiCompatibleProvider({ ...base, timeoutMs: 1234 });

    const completion = await provider.complete({
      messages: [
        { role: 'system', content: 'rules' },
        { role: 'user', content: 'list snags' },
        {
          role: 'assistant',
          content: '',
          toolCalls: [{ id: 'c1', name: 'list_snags', arguments: { status: 'open' } }],
        },
        { role: 'tool', content: 'tool output', toolCallId: 'c1' },
        { role: 'tool', content: 'second tool output' },
      ],
      tools: [{ name: 'list_snags', description: 'List', inputSchema: { type: 'object' } }],
      maxOutputTokens: 50,
    } satisfies LlmCompletionRequest);

    expect(completion.content).toBe('done');
    const body = lastBody(fetchMock);
    expect(body.model).toBe('m1');
    expect(body.max_tokens).toBe(50);
    expect(body.temperature).toBe(0.2);
    expect(body.tool_choice).toBe('auto');
    const messages = body.messages as Record<string, unknown>[];
    expect(messages[2]).toMatchObject({ role: 'assistant', content: null });
    expect(messages[3]).toMatchObject({ role: 'tool', tool_call_id: 'c1' });
    expect(messages[4]).toMatchObject({ role: 'tool', tool_call_id: '' });
    const tools = body.tools as Record<string, unknown>[];
    expect(tools[0]).toMatchObject({ type: 'function' });
  });

  it('keeps assistant content when tool calls accompany text and omits tools when absent', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ choices: [{ message: { content: 'with text' } }] }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const provider = new OpenAiCompatibleProvider(base);

    await provider.complete({
      messages: [
        {
          role: 'assistant',
          content: 'checking now',
          toolCalls: [{ id: 'c9', name: 'get_kpis', arguments: {} }],
        },
      ],
      maxOutputTokens: 10,
      temperature: 0.7,
    });

    const body = lastBody(fetchMock);
    expect(body.temperature).toBe(0.7);
    expect(body).not.toHaveProperty('tools');
    const messages = body.messages as Record<string, unknown>[];
    expect(messages[0]).toMatchObject({ role: 'assistant', content: 'checking now' });
  });

  it('parses every tool-call argument shape and missing usage/model/content fallbacks', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          choices: [
            {
              message: {
                content: null,
                tool_calls: [
                  { function: { name: 'no_id', arguments: '{"a":1}' } },
                  { id: 'x2', function: { name: 'array_args', arguments: '[1,2]' } },
                  { id: 'x3', function: { name: 'scalar_args', arguments: '42' } },
                  { id: 'x4', function: { name: 'broken', arguments: '{not json' } },
                  { id: 'x5', function: { name: 'empty_args' } },
                  { id: 'x6' },
                ],
              },
            },
          ],
        }),
      ),
    );
    const provider = new OpenAiCompatibleProvider(base);
    const completion = await provider.complete({
      messages: [{ role: 'user', content: 'go' }],
      maxOutputTokens: 5,
    });

    expect(completion.content).toBe('');
    expect(completion.model).toBe('m1');
    expect(completion.usage).toEqual({ promptTokens: 0, completionTokens: 0 });
    expect(completion.toolCalls).toEqual([
      { id: 'tool-0', name: 'no_id', arguments: { a: 1 } },
      { id: 'x2', name: 'array_args', arguments: { value: [1, 2] } },
      { id: 'x3', name: 'scalar_args', arguments: { value: 42 } },
      { id: 'x4', name: 'broken', arguments: { raw: '{not json' } },
      { id: 'x5', name: 'empty_args', arguments: {} },
      { id: 'x6', name: 'unknown', arguments: {} },
    ]);
  });

  it('fails clearly when the provider returns no choices (with and without an error payload)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ error: { message: 'model overloaded' } })),
    );
    const provider = new OpenAiCompatibleProvider(base);
    await expect(
      provider.complete({ messages: [{ role: 'user', content: 'hi' }], maxOutputTokens: 5 }),
    ).rejects.toMatchObject({ status: 502, retryable: true, message: 'model overloaded' });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ choices: [] })),
    );
    await expect(
      provider.complete({ messages: [{ role: 'user', content: 'hi' }], maxOutputTokens: 5 }),
    ).rejects.toMatchObject({ message: 'Provider returned no completion choices' });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 200 })),
    );
    await expect(
      provider.complete({ messages: [{ role: 'user', content: 'hi' }], maxOutputTokens: 5 }),
    ).rejects.toBeInstanceOf(AiProviderError);
  });

  it('classifies HTTP failures by retryability and falls back to a status message', async () => {
    const provider = new OpenAiCompatibleProvider(base);
    const run = () =>
      provider.complete({ messages: [{ role: 'user', content: 'hi' }], maxOutputTokens: 5 });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('oops', { status: 400 })),
    );
    await expect(run()).rejects.toMatchObject({
      status: 400,
      retryable: false,
      message: 'Provider returned HTTP 400',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ error: { message: 'boom' } }, 500)),
    );
    await expect(run()).rejects.toMatchObject({ status: 500, retryable: true, message: 'boom' });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({}, 408)),
    );
    await expect(run()).rejects.toMatchObject({ status: 408, retryable: true });
  });

  it('wraps network failures as retryable status-0 errors for Error and non-Error throws', async () => {
    const provider = new OpenAiCompatibleProvider(base);
    const run = () =>
      provider.complete({ messages: [{ role: 'user', content: 'hi' }], maxOutputTokens: 5 });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('socket hang up');
      }),
    );
    await expect(run()).rejects.toMatchObject({
      status: 0,
      retryable: true,
      message: 'socket hang up',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject('plain failure')),
    );
    await expect(run()).rejects.toMatchObject({ status: 0, message: 'Network request failed' });
  });
});

describe('OpenAiEmbeddingProvider branches', () => {
  const base = { baseUrl: 'https://embed.example/v1///', apiKey: 'secret', model: 'embed-1' };

  it('validates configuration and applies dimension defaults', () => {
    expect(() => new OpenAiEmbeddingProvider({ ...base, baseUrl: '' })).toThrow(/AI_BASE_URL/);
    expect(() => new OpenAiEmbeddingProvider({ ...base, apiKey: ' ' })).toThrow(/AI_BASE_URL/);
    expect(new OpenAiEmbeddingProvider(base).dimensions).toBe(1536);
    expect(new OpenAiEmbeddingProvider({ ...base, dimensions: 384 }).dimensions).toBe(384);
    expect(new OpenAiEmbeddingProvider(base).name).toBe('openai-embeddings:embed-1');
  });

  it('orders out-of-order results by index and copies vectors', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        data: [
          { index: 1, embedding: [0, 1] },
          { index: 0, embedding: [1, 0] },
        ],
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const provider = new OpenAiEmbeddingProvider(base);

    const vectors = await provider.embed(['one', 'two']);
    expect(vectors).toEqual([
      [1, 0],
      [0, 1],
    ]);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://embed.example/v1/embeddings',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('batches inputs in groups of 64', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { input: string[] };
      return jsonResponse({
        data: body.input.map((text, index) => ({ index, embedding: [text.length] })),
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const provider = new OpenAiEmbeddingProvider(base);

    const texts = Array.from({ length: 65 }, (_, i) => `text-${i}`);
    const vectors = await provider.embed(texts);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(vectors).toHaveLength(65);
    expect(vectors[64]).toEqual([7]);
  });

  it('returns an empty result without calling fetch for empty input', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ data: [] }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(new OpenAiEmbeddingProvider(base).embed([])).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects mismatched payloads and empty vectors with provider messages', async () => {
    const provider = new OpenAiEmbeddingProvider(base);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ error: { message: 'quota exceeded' }, data: [] })),
    );
    await expect(provider.embed(['a', 'b'])).rejects.toMatchObject({
      status: 502,
      message: 'quota exceeded',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ data: [{ embedding: [1] }] })),
    );
    await expect(provider.embed(['a', 'b'])).rejects.toMatchObject({
      message: 'Embedding provider returned an unexpected payload',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ data: [{ index: 0, embedding: [] }] })),
    );
    await expect(provider.embed(['a'])).rejects.toMatchObject({
      message: 'Embedding provider returned an empty vector',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ data: [{ index: 0 }] })),
    );
    await expect(provider.embed(['a'])).rejects.toMatchObject({
      message: 'Embedding provider returned an empty vector',
    });
  });
});
