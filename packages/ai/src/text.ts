const ARABIC_DIACRITICS = /[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed]/g;
const LATIN_DIACRITICS = /[\u0300-\u036f]/g;

/**
 * Normalizes Arabic and Latin text so lexical search matches common spelling
 * variants (alef/hamza forms, ya/alef maqsura, ta marbuta, accents).
 */
export function normalizeText(input: string): string {
  return input
    .normalize('NFKD')
    .replace(LATIN_DIACRITICS, '')
    .replace(ARABIC_DIACRITICS, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase();
}

export function tokenize(input: string): readonly string[] {
  const normalized = normalizeText(input);
  return normalized.match(/[\p{L}\p{N}]{2,}/gu) ?? [];
}

export function estimateTokens(input: string): number {
  if (input.length === 0) {
    return 0;
  }
  return Math.max(1, Math.ceil(input.length / 4));
}

export function collapseWhitespace(input: string): string {
  return input
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function truncate(input: string, maxChars: number): string {
  if (input.length <= maxChars) {
    return input;
  }
  return `${input.slice(0, Math.max(0, maxChars - 1)).trimEnd()}…`;
}

export function cosineSimilarity(left: readonly number[], right: readonly number[]): number {
  if (left.length === 0 || right.length === 0 || left.length !== right.length) {
    return 0;
  }
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  for (let index = 0; index < left.length; index += 1) {
    const a = left[index] ?? 0;
    const b = right[index] ?? 0;
    dot += a * b;
    leftNorm += a * a;
    rightNorm += b * b;
  }
  if (leftNorm === 0 || rightNorm === 0) {
    return 0;
  }
  return dot / (Math.sqrt(leftNorm) * Math.sqrt(rightNorm));
}
