import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AiProviderError,
  HashingEmbedder,
  McpToolError,
  OpenAiCompatibleProvider,
  ToolRegistry,
  chunkText,
  composeExtractiveAnswer,
  cosineSimilarity,
  detectLanguage,
  handleMcpRequest,
  hybridScore,
  normalizeText,
  tokenize,
} from '../src/index.js';
import type { RetrievedChunk } from '../src/index.js';

function chunk(overrides: Partial<RetrievedChunk> = {}): RetrievedChunk {
  return {
    chunkId: 'chunk-1',
    documentId: 'doc-1',
    versionId: 'version-1',
    documentTitle: 'Rapport de visite',
    content:
      'La réserve R-12 concerne la fissure du voile au niveau 2. Elle doit être levée avant la réception.',
    score: 0.8,
    lexicalScore: 0.7,
    semanticScore: 0.9,
    page: 3,
    heading: 'Réserves',
    ...overrides,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('text normalization', () => {
  it('normalizes Arabic spelling variants and diacritics', () => {
    expect(normalizeText('الأحْمَد')).toBe('الاحمد');
    expect(normalizeText('مستشفى')).toBe('مستشفي');
    expect(normalizeText('مدرسة')).toBe('مدرسه');
  });

  it('tokenizes Arabic and French words', () => {
    expect(tokenize('Réserve R-12: fissure du voile')).toEqual([
      'reserve',
      '12',
      'fissure',
      'du',
      'voile',
    ]);
    expect(tokenize('تحفظة رقم 12 في الطابق الثاني')).toEqual([
      'تحفظه',
      'رقم',
      '12',
      'في',
      'الطابق',
      'الثاني',
    ]);
  });
});

describe('chunkText', () => {
  it('keeps headings with the following content', () => {
    const chunks = chunkText(
      '# Réserves\n\nLa fissure doit être reprise.\n\n# Planning\n\nLa dalle est prévue en mars.',
    );
    expect(chunks).toHaveLength(2);
    expect(chunks[0]?.heading).toBe('Réserves');
    expect(chunks[0]?.content).toContain('fissure');
    expect(chunks[1]?.heading).toBe('Planning');
  });

  it('splits long blocks and keeps an overlap', () => {
    const sentence =
      'Le contrôle du béton confirme une résistance conforme aux exigences du marché. ';
    const chunks = chunkText(sentence.repeat(40), { maxChars: 300, overlapChars: 60 });
    expect(chunks.length).toBeGreaterThan(2);
    for (const item of chunks) {
      expect(item.content.length).toBeLessThanOrEqual(320);
    }
    expect(chunks[1]?.content).toContain('résistance');
  });

  it('returns no chunks for blank input', () => {
    expect(chunkText('   \n\n ')).toEqual([]);
  });

  it('keeps a single short block that looks like a heading', () => {
    const chunks = chunkText('Rapport de chantier\nBéton C25/30 — 350 kg/m³');
    expect(chunks).toHaveLength(1);
    expect(chunks[0]?.content).toContain('350');
  });
});

describe('HashingEmbedder', () => {
  it('is deterministic and normalized', async () => {
    const embedder = new HashingEmbedder(128);
    const [first] = await embedder.embed(['réserve fissure voile']);
    const [second] = await embedder.embed(['réserve fissure voile']);
    expect(first).toEqual(second);
    const norm = Math.sqrt((first ?? []).reduce((sum, value) => sum + value * value, 0));
    expect(norm).toBeCloseTo(1, 6);
  });

  it('ranks related text above unrelated text', async () => {
    const embedder = new HashingEmbedder(256);
    const [query, related, unrelated] = await embedder.embed([
      'réserve fissure voile niveau 2',
      'la fissure du voile au niveau 2 fait objet de la réserve',
      'le planning des travaux de terrassement',
    ]);
    const relatedScore = cosineSimilarity(query ?? [], related ?? []);
    const unrelatedScore = cosineSimilarity(query ?? [], unrelated ?? []);
    expect(relatedScore).toBeGreaterThan(unrelatedScore);
  });
});

describe('hybrid scoring', () => {
  it('clamps and combines lexical and semantic scores', () => {
    expect(hybridScore(1, 1)).toBeCloseTo(1, 6);
    expect(hybridScore(0, 0)).toBe(0);
    expect(hybridScore(1, -1)).toBeCloseTo(0.45, 6);
    expect(hybridScore(2, 2)).toBeCloseTo(1, 6);
  });
});

describe('composeExtractiveAnswer', () => {
  it('detects the answer language', () => {
    expect(detectLanguage('ما هي التحفظات المفتوحة في المشروع؟')).toBe('ar');
    expect(detectLanguage('Quelles sont les réserves ouvertes du projet ?')).toBe('fr');
    expect(detectLanguage('What are the open snags?')).toBe('en');
  });

  it('answers with numbered citations from retrieved chunks', () => {
    const answer = composeExtractiveAnswer({
      query: 'ما هي التحفظة المتعلقة بالفissure؟',
      chunks: [chunk()],
      language: 'ar',
    });
    expect(answer.content).toContain('المصادر');
    expect(answer.content).toContain('[1]');
    expect(answer.usedChunkIds).toEqual(['chunk-1']);
  });

  it('includes explicit platform facts', () => {
    const answer = composeExtractiveAnswer({
      query: 'كم عدد التحفظات المفتوحة؟',
      chunks: [],
      facts: [{ label: 'التحفظات المفتوحة', value: '4' }],
      language: 'ar',
    });
    expect(answer.content).toContain('التحفظات المفتوحة: 4');
    expect(answer.usedChunkIds).toEqual([]);
  });

  it('states when no source supports the question', () => {
    const answer = composeExtractiveAnswer({ query: 'What is the warranty end date?', chunks: [] });
    expect(answer.content).toContain('could not find enough information');
  });
});

describe('MCP tool registry', () => {
  const registry = new ToolRegistry([
    {
      name: 'echo',
      description: 'Echo the input value',
      inputSchema: { type: 'object', properties: { value: { type: 'string' } } },
      readOnly: true,
      parse: (input) => {
        if (typeof input.value !== 'string') {
          throw new McpToolError('value is required');
        }
        return input;
      },
      handler: async (input) => ({ content: String(input.value), data: { echoed: input.value } }),
    },
  ]);

  it('initializes and lists tools', async () => {
    const init = await handleMcpRequest(registry, {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
    });
    expect(init).toMatchObject({ result: { protocolVersion: '2025-06-18' } });

    const list = await handleMcpRequest(registry, { jsonrpc: '2.0', id: 2, method: 'tools/list' });
    expect(list).toMatchObject({ result: { tools: [{ name: 'echo', readOnly: true }] } });
  });

  it('calls a tool and returns structured content', async () => {
    const response = await handleMcpRequest(registry, {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'echo', arguments: { value: 'hello' } },
    });
    expect(response).toMatchObject({
      result: { content: [{ type: 'text', text: 'hello' }], isError: false },
    });
  });

  it('returns tool errors without breaking the protocol', async () => {
    const response = await handleMcpRequest(registry, {
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'echo', arguments: {} },
    });
    expect(response).toMatchObject({ result: { isError: true } });
  });

  it('rejects unknown methods', async () => {
    const response = await handleMcpRequest(registry, {
      jsonrpc: '2.0',
      id: 5,
      method: 'unknown',
    });
    expect(response).toMatchObject({ error: { code: -32601 } });
  });
});

describe('OpenAiCompatibleProvider', () => {
  it('parses tool calls and usage', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            model: 'test-model',
            choices: [
              {
                message: {
                  content: 'Checking the data',
                  tool_calls: [
                    {
                      id: 'call-1',
                      function: { name: 'list_snags', arguments: '{"status":"open"}' },
                    },
                  ],
                },
              },
            ],
            usage: { prompt_tokens: 10, completion_tokens: 5 },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = new OpenAiCompatibleProvider({
      baseUrl: 'https://llm.example/v1/',
      apiKey: 'secret',
      model: 'test-model',
    });
    const completion = await provider.complete({
      messages: [{ role: 'user', content: 'open snags?' }],
      maxOutputTokens: 100,
    });

    expect(completion.content).toBe('Checking the data');
    expect(completion.toolCalls).toEqual([
      { id: 'call-1', name: 'list_snags', arguments: { status: 'open' } },
    ]);
    expect(completion.usage).toEqual({ promptTokens: 10, completionTokens: 5 });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://llm.example/v1/chat/completions',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('marks rate limits as retryable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: { message: 'slow down' } }), { status: 429 }),
      ),
    );
    const provider = new OpenAiCompatibleProvider({
      baseUrl: 'https://llm.example/v1',
      apiKey: 'secret',
      model: 'test-model',
    });
    await expect(
      provider.complete({ messages: [{ role: 'user', content: 'hi' }], maxOutputTokens: 10 }),
    ).rejects.toMatchObject({ status: 429, retryable: true });
    await expect(
      provider.complete({ messages: [{ role: 'user', content: 'hi' }], maxOutputTokens: 10 }),
    ).rejects.toBeInstanceOf(AiProviderError);
  });
});
