import { tokenize } from './text.js';
import type { RetrievedChunk } from './types.js';

export type AnswerLanguage = 'ar' | 'fr' | 'en';

const ARABIC_PATTERN = /[\u0600-\u06ff]/g;
const FRENCH_HINTS =
  /\b(le|la|les|des|du|un|une|est|sont|pour|dans|avec|sur|quel|quelle|quels|quelles|combien|comment|pourquoi|projet|chantier|réserves?|documents?)\b/iu;

export function detectLanguage(input: string): AnswerLanguage {
  const arabicMatches = input.match(ARABIC_PATTERN)?.length ?? 0;
  const letters = input.replace(/[^\p{L}]/gu, '').length;
  if (letters > 0 && arabicMatches / letters >= 0.25) {
    return 'ar';
  }
  if (FRENCH_HINTS.test(input)) {
    return 'fr';
  }
  return 'en';
}

interface ScoredSentence {
  readonly sentence: string;
  readonly chunkIndex: number;
  readonly score: number;
}

function splitSentences(content: string): readonly string[] {
  return content
    .split(/(?<=[.!?؟])\s+|\n+/u)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length >= 20);
}

function scoreSentences(
  query: string,
  chunks: readonly RetrievedChunk[],
): readonly ScoredSentence[] {
  const queryTokens = new Set(tokenize(query));
  const scored: ScoredSentence[] = [];
  chunks.forEach((chunk, chunkIndex) => {
    for (const sentence of splitSentences(chunk.content)) {
      const tokens = tokenize(sentence);
      if (tokens.length === 0) {
        continue;
      }
      let overlap = 0;
      for (const token of new Set(tokens)) {
        if (queryTokens.has(token)) {
          overlap += 1;
        }
      }
      const lexical = overlap / Math.sqrt(tokens.length);
      const score = lexical + chunk.score * 0.35;
      if (lexical > 0) {
        scored.push({ sentence, chunkIndex, score });
      }
    }
  });
  return scored.sort((left, right) => right.score - left.score);
}

export interface ExtractiveFact {
  readonly label: string;
  readonly value: string;
}

export interface ExtractiveAnswer {
  readonly content: string;
  readonly language: AnswerLanguage;
  readonly usedChunkIds: readonly string[];
}

export interface ExtractiveInput {
  readonly query: string;
  readonly chunks: readonly RetrievedChunk[];
  readonly facts?: readonly ExtractiveFact[];
  readonly language?: AnswerLanguage;
}

/**
 * Deterministic fallback used when no LLM credentials are configured. It only
 * quotes retrieved material and explicit facts, adds numbered references and
 * never invents content. This is a degraded, honest mode rather than a mock.
 */
export function composeExtractiveAnswer(input: ExtractiveInput): ExtractiveAnswer {
  const language = input.language ?? detectLanguage(input.query);
  const facts = input.facts ?? [];
  const scored = scoreSentences(input.query, input.chunks).slice(0, 6);
  const selected: ScoredSentence[] =
    scored.length > 0
      ? scored
      : input.chunks.length > 0
        ? [
            {
              sentence: splitSentences(input.chunks[0]?.content ?? '')[0] ?? '',
              chunkIndex: 0,
              score: input.chunks[0]?.score ?? 0,
            },
          ].filter((item) => item.sentence.length > 0)
        : [];

  const usedChunkIds = [
    ...new Set(selected.map((item) => input.chunks[item.chunkIndex]?.chunkId)),
  ].filter((value): value is string => typeof value === 'string');

  if (selected.length === 0 && facts.length === 0) {
    const content =
      language === 'ar'
        ? 'لا أجد معلومات كافية في المصادر المفهرسة للإجابة على هذا السؤال. ارفع الوثائق ذات الصلة ثم أعد فهرستها، أو اسأل عن مؤشرات المشروع أو التحفظات أو المهام.'
        : language === 'fr'
          ? "Je ne trouve pas assez d'informations dans les sources indexées. Importez et indexez les documents concernés, ou interrogez les indicateurs, réserves et tâches du projet."
          : 'I could not find enough information in the indexed sources. Upload and index the relevant documents, or ask about project KPIs, snags and tasks.';
    return { content, language, usedChunkIds };
  }

  const lines: string[] = [];
  if (language === 'ar') {
    lines.push('استخرجت الإجابة من المصادر المتاحة:');
  } else if (language === 'fr') {
    lines.push('Réponse extraite des sources disponibles :');
  } else {
    lines.push('Answer extracted from the available sources:');
  }

  if (facts.length > 0) {
    lines.push('');
    lines.push(
      language === 'ar'
        ? 'بيانات مباشرة من المنصة:'
        : language === 'fr'
          ? 'Données directes de la plateforme :'
          : 'Direct platform data:',
    );
    for (const fact of facts) {
      lines.push(`- ${fact.label}: ${fact.value}`);
    }
  }

  if (selected.length > 0) {
    lines.push('');
    for (const item of selected) {
      lines.push(`- ${item.sentence} [${item.chunkIndex + 1}]`);
    }
    lines.push('');
    lines.push(language === 'ar' ? 'المصادر:' : language === 'fr' ? 'Sources :' : 'Sources:');
    const seen = new Set<number>();
    for (const item of selected) {
      if (seen.has(item.chunkIndex)) {
        continue;
      }
      seen.add(item.chunkIndex);
      const chunk = input.chunks[item.chunkIndex];
      if (chunk) {
        lines.push(
          `[${item.chunkIndex + 1}] ${chunk.documentTitle}${chunk.page ? ` — p. ${chunk.page}` : ''}`,
        );
      }
    }
  }

  return { content: lines.join('\n'), language, usedChunkIds };
}
