import { collapseWhitespace, estimateTokens } from './text.js';
import type { Chunk } from './types.js';

export interface ChunkOptions {
  readonly maxChars?: number;
  readonly overlapChars?: number;
}

const HEADING_MAX_CHARS = 90;
const SENTENCE_BOUNDARY = /(?<=[.!?؟])\s+|\n+/u;

function looksLikeHeading(block: string): boolean {
  const trimmed = block.trim();
  if (trimmed.length === 0 || trimmed.length > HEADING_MAX_CHARS) {
    return false;
  }
  if (/^#{1,6}\s+/.test(trimmed)) {
    return true;
  }
  if (/[.!?؟:;,]$/.test(trimmed)) {
    return false;
  }
  return true;
}

function splitLongBlock(block: string, maxChars: number): readonly string[] {
  if (block.length <= maxChars) {
    return [block];
  }
  const sentences = block.split(SENTENCE_BOUNDARY).filter((sentence) => sentence.trim().length > 0);
  if (sentences.length <= 1) {
    const pieces: string[] = [];
    for (let offset = 0; offset < block.length; offset += maxChars) {
      pieces.push(block.slice(offset, offset + maxChars));
    }
    return pieces;
  }
  const parts: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    if (current.length > 0 && current.length + sentence.length + 1 > maxChars) {
      parts.push(current);
      current = '';
    }
    current = current.length === 0 ? sentence : `${current} ${sentence}`;
  }
  if (current.length > 0) {
    parts.push(current);
  }
  return parts;
}

/**
 * Splits extracted document text into overlapping chunks suitable for hybrid
 * retrieval. Headings are kept with the following block so citations carry
 * structural context.
 */
export function chunkText(input: string, options: ChunkOptions = {}): readonly Chunk[] {
  const maxChars = Math.max(200, options.maxChars ?? 1_200);
  const overlapChars = Math.max(0, Math.min(options.overlapChars ?? 150, maxChars / 2));
  const normalized = collapseWhitespace(input);
  if (normalized.length === 0) {
    return [];
  }

  const blocks = normalized.split(/\n{2,}/).filter((block) => block.trim().length > 0);
  const chunks: Chunk[] = [];
  let current = '';
  let heading: string | null = null;
  let pendingHeading: string | null = null;

  const push = (content: string) => {
    const trimmed = content.trim();
    if (trimmed.length === 0) {
      return;
    }
    chunks.push({
      index: chunks.length,
      content: trimmed,
      heading: heading ?? pendingHeading,
      tokenCount: estimateTokens(trimmed),
    });
  };

  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index]!.trim();
    if (block.length === 0) {
      continue;
    }
    // The final block cannot introduce a heading: without following content it
    // would be dropped, which emptied single-line documents such as PDFs whose
    // only text has no terminating punctuation.
    if (index < blocks.length - 1 && looksLikeHeading(block)) {
      pendingHeading = block.replace(/^#{1,6}\s+/, '');
      if (current.length > 0) {
        push(current);
        current = '';
      }
      heading = pendingHeading;
      continue;
    }

    for (const piece of splitLongBlock(block, maxChars)) {
      if (current.length > 0 && current.length + piece.length + 2 > maxChars) {
        push(current);
        const tail = overlapChars > 0 ? current.slice(-overlapChars) : '';
        current = tail.length > 0 ? `${tail}\n\n${piece}` : piece;
        heading = pendingHeading;
      } else {
        current = current.length === 0 ? piece : `${current}\n\n${piece}`;
      }
    }
  }

  if (current.length > 0) {
    push(current);
  }

  return chunks;
}
