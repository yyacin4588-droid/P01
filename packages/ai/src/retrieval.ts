import { truncate } from './text.js';
import type { Citation, RetrievedChunk, ToolResult } from './types.js';

export interface HybridWeights {
  readonly lexical: number;
  readonly semantic: number;
}

export const DEFAULT_HYBRID_WEIGHTS: HybridWeights = { lexical: 0.45, semantic: 0.55 };

/**
 * Combines PostgreSQL full-text rank (lexical) and cosine similarity
 * (semantic) into a single 0..1 score. Negative cosine values are clamped so
 * unrelated chunks cannot outrank lexical matches.
 */
export function hybridScore(
  lexicalScore: number,
  semanticScore: number,
  weights: HybridWeights = DEFAULT_HYBRID_WEIGHTS,
): number {
  const lexical = Math.max(0, Math.min(1, lexicalScore));
  const semantic = Math.max(0, Math.min(1, semanticScore));
  const total = weights.lexical + weights.semantic;
  if (total <= 0) {
    return 0;
  }
  return (lexical * weights.lexical + semantic * weights.semantic) / total;
}

export interface ContextBudget {
  readonly maxChars: number;
}

export function selectContext(
  chunks: readonly RetrievedChunk[],
  budget: ContextBudget = { maxChars: 8_000 },
): readonly RetrievedChunk[] {
  const selected: RetrievedChunk[] = [];
  let used = 0;
  for (const chunk of chunks) {
    if (used + chunk.content.length > budget.maxChars && selected.length > 0) {
      break;
    }
    selected.push(chunk);
    used += chunk.content.length;
  }
  return selected;
}

export function citationsFromChunks(chunks: readonly RetrievedChunk[]): readonly Citation[] {
  return chunks.map((chunk) => ({
    sourceType: 'document',
    sourceId: chunk.documentId,
    label: chunk.documentTitle,
    snippet: truncate(chunk.content, 320),
    page: chunk.page,
    score: Number(chunk.score.toFixed(4)),
  }));
}

export function citationsFromTool(result: ToolResult): readonly Citation[] {
  return result.citations ?? [];
}

export function buildContextBlock(chunks: readonly RetrievedChunk[]): string {
  if (chunks.length === 0) {
    return 'No document context was retrieved.';
  }
  return chunks
    .map(
      (chunk, index) =>
        `[${index + 1}] ${chunk.documentTitle}${chunk.page ? ` (page ${chunk.page})` : ''}\n${chunk.content}`,
    )
    .join('\n\n---\n\n');
}
