import { tokenize } from './text.js';
import type { EmbeddingProvider } from './types.js';

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

function fnv1a(value: string): number {
  let hash = FNV_OFFSET;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, FNV_PRIME);
  }
  return hash >>> 0;
}

/**
 * Deterministic feature-hashing embedder used when no embedding API is
 * configured. It is a real lexical vector space (signed hashing with
 * sub-linear term frequency and L2 normalization), not random data, so hybrid
 * retrieval keeps working offline. See ADR-0013.
 */
export class HashingEmbedder implements EmbeddingProvider {
  readonly name = 'hashing';
  readonly dimensions: number;

  constructor(dimensions = 384) {
    this.dimensions = Math.max(64, Math.floor(dimensions));
  }

  async embed(texts: readonly string[]): Promise<readonly (readonly number[])[]> {
    return texts.map((text) => this.embedOne(text));
  }

  embedOne(text: string): readonly number[] {
    const vector = new Array<number>(this.dimensions).fill(0);
    const counts = new Map<string, number>();
    for (const token of tokenize(text)) {
      counts.set(token, (counts.get(token) ?? 0) + 1);
    }
    for (const [token, count] of counts) {
      const hash = fnv1a(token);
      const index = hash % this.dimensions;
      const sign = (hash >>> 16) & 1 ? 1 : -1;
      vector[index] = (vector[index] ?? 0) + sign * (1 + Math.log(count));
    }
    let norm = 0;
    for (const value of vector) {
      norm += value * value;
    }
    if (norm > 0) {
      const divisor = Math.sqrt(norm);
      for (let index = 0; index < vector.length; index += 1) {
        vector[index] = (vector[index] ?? 0) / divisor;
      }
    }
    return vector;
  }
}
