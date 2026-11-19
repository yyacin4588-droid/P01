import ExcelJS from 'exceljs';
import { strFromU8, unzipSync } from 'fflate';
import { extractText as extractPdfText } from 'unpdf';

export type DocumentExtractionKind = 'text' | 'pdf' | 'docx' | 'xlsx' | 'pptx';

export type DocumentExtractionErrorCode =
  | 'AI_EXTRACTION_UNSUPPORTED'
  | 'AI_EXTRACTION_FAILED';

export interface ExtractedDocumentPage {
  /** 1-based page or slide number, or null when the format has no pages. */
  readonly page: number | null;
  readonly text: string;
}

export interface ExtractedDocument {
  readonly kind: DocumentExtractionKind;
  readonly pages: readonly ExtractedDocumentPage[];
  readonly pageCount: number | null;
}

export class DocumentExtractionError extends Error {
  constructor(
    readonly code: DocumentExtractionErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'DocumentExtractionError';
  }
}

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

const WORD_CONTENT_TYPES = new Set([
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-word.document.macroenabled.12',
]);

const SHEET_CONTENT_TYPES = new Set([
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel.sheet.macroenabled.12',
]);

const SLIDE_CONTENT_TYPES = new Set([
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-powerpoint.presentation.macroenabled.12',
]);

const LEGACY_OFFICE_EXTENSIONS = new Set(['doc', 'xls', 'ppt']);

/**
 * Chromium/Skia PDF writers emit shaped Arabic glyphs as presentation forms
 * (U+FB50–U+FDFF, U+FE70–U+FEFF) in visual order. Word and most desktop
 * producers map glyphs back to base letters in logical order instead, so the
 * presence of presentation forms is the signal that a line needs repair.
 */
const ARABIC_PRESENTATION_FORM = /[\uFB50-\uFDFF\uFE70-\uFEFF]/u;
// The combining-mark ranges are intentional: they must be classified as Arabic
// so diacritics stay attached to their base letters during reordering.
const ARABIC_SCRIPT =
  // eslint-disable-next-line no-misleading-character-class
  /[\u0610-\u061A\u0621-\u065F\u066E-\u06D3\u06D6-\u06ED\u06FA-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/u;
const LATIN_OR_DIGIT = /[A-Za-z0-9\u00C0-\u024F\u0660-\u0669\u06F0-\u06F9]/u;

function reverseCharacters(value: string): string {
  return Array.from(value).reverse().join('');
}

/**
 * Reverses visual-order Arabic lines back to logical order while keeping
 * embedded Latin words, numbers and dates readable. A visual line with base
 * direction RTL is the mirrored logical line, so reversing it restores the
 * word order; Latin and numeric stretches are then reversed again because the
 * mirroring had reversed them character by character too.
 */
function restoreLogicalOrder(line: string): string {
  if (!ARABIC_PRESENTATION_FORM.test(line)) {
    return line;
  }
  const chars = Array.from(reverseCharacters(line));
  let output = '';
  let index = 0;
  while (index < chars.length) {
    if (ARABIC_SCRIPT.test(chars[index]!)) {
      output += chars[index];
      index += 1;
      continue;
    }
    let end = index;
    while (end < chars.length && !ARABIC_SCRIPT.test(chars[end]!)) {
      end += 1;
    }
    const stretch = chars.slice(index, end);
    const first = stretch.findIndex((char) => LATIN_OR_DIGIT.test(char));
    let last = -1;
    for (let cursor = stretch.length - 1; cursor >= 0; cursor -= 1) {
      if (LATIN_OR_DIGIT.test(stretch[cursor]!)) {
        last = cursor;
        break;
      }
    }
    if (first < 0 || last < first) {
      output += stretch.join('');
    } else {
      output += stretch.slice(0, first).join('');
      output += reverseCharacters(stretch.slice(first, last + 1).join(''));
      output += stretch.slice(last + 1).join('');
    }
    index = end;
  }
  return output.normalize('NFKC');
}

function repairVisualOrder(text: string): string {
  if (!ARABIC_PRESENTATION_FORM.test(text)) {
    return text;
  }
  return text.split('\n').map(restoreLogicalOrder).join('\n');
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

function decodeXmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/giu, (match, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower === 'amp') return '&';
    if (lower === 'lt') return '<';
    if (lower === 'gt') return '>';
    if (lower === 'quot') return '"';
    if (lower === 'apos') return "'";
    if (lower === 'nbsp') return ' ';
    try {
      if (lower.startsWith('#x')) {
        return String.fromCodePoint(Number.parseInt(lower.slice(2), 16));
      }
      if (lower.startsWith('#')) {
        return String.fromCodePoint(Number.parseInt(lower.slice(1), 10));
      }
    } catch {
      return match;
    }
    return match;
  });
}

function readZipPackage(buffer: Buffer, format: string): Record<string, Uint8Array> {
  try {
    return unzipSync(new Uint8Array(buffer));
  } catch (error) {
    throw new DocumentExtractionError(
      'AI_EXTRACTION_FAILED',
      `The ${format} file is not a readable Office Open XML package: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

function readZipText(files: Record<string, Uint8Array>, path: string): string | null {
  const data = files[path];
  return data ? strFromU8(data) : null;
}

function extractWordXml(xml: string): string {
  const token = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab[^>]*\/>|<w:(?:br|cr)[^>]*\/>|<\/w:p>/gu;
  let output = '';
  for (const match of xml.matchAll(token)) {
    const raw = match[0];
    const text = match[1];
    if (text !== undefined) {
      output += decodeXmlEntities(text);
    } else if (raw.startsWith('<w:tab')) {
      output += '\t';
    } else {
      output += '\n';
    }
  }
  return output;
}

function extractSlideXml(xml: string): string {
  const token = /<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>|<\/a:p>/gu;
  let output = '';
  for (const match of xml.matchAll(token)) {
    const text = match[1];
    if (text !== undefined) {
      output += decodeXmlEntities(text);
    } else {
      output += '\n';
    }
  }
  return output;
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (Array.isArray(record.richText)) {
      return record.richText
        .map((part) =>
          part && typeof part === 'object' ? String((part as { text?: unknown }).text ?? '') : '',
        )
        .join('');
    }
    if ('text' in record) {
      return String(record.text ?? '');
    }
    if ('result' in record) {
      return cellText(record.result);
    }
    if ('error' in record) {
      return '';
    }
  }
  return String(value);
}

async function extractWorkbook(buffer: Buffer): Promise<readonly ExtractedDocumentPage[]> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch (error) {
    throw new DocumentExtractionError(
      'AI_EXTRACTION_FAILED',
      `The spreadsheet could not be read: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const pages: ExtractedDocumentPage[] = [];
  workbook.eachSheet((sheet) => {
    const lines: string[] = [];
    sheet.eachRow({ includeEmpty: false }, (row) => {
      const values = row.values;
      const cells = Array.isArray(values) ? values.slice(1).map(cellText) : [];
      const line = cells.join('\t').trimEnd();
      if (line.trim().length > 0) {
        lines.push(line);
      }
    });
    if (lines.length > 0) {
      pages.push({ page: null, text: `[${sheet.name}]\n${lines.join('\n')}` });
    }
  });
  return pages;
}

function extractDocx(buffer: Buffer): readonly ExtractedDocumentPage[] {
  const files = readZipPackage(buffer, 'Word');
  const documentXml = readZipText(files, 'word/document.xml');
  if (!documentXml) {
    throw new DocumentExtractionError(
      'AI_EXTRACTION_FAILED',
      'The Word document has no word/document.xml part',
    );
  }
  return [{ page: null, text: extractWordXml(documentXml) }];
}

function extractPptx(buffer: Buffer): readonly ExtractedDocumentPage[] {
  const files = readZipPackage(buffer, 'PowerPoint');
  const slides = Object.keys(files)
    .map((path) => {
      const match = /^ppt\/slides\/slide(\d+)\.xml$/u.exec(path);
      return match ? { path, number: Number(match[1]) } : null;
    })
    .filter((entry): entry is { path: string; number: number } => entry !== null)
    .sort((left, right) => left.number - right.number);

  if (slides.length === 0) {
    throw new DocumentExtractionError(
      'AI_EXTRACTION_FAILED',
      'The presentation has no slides',
    );
  }

  return slides.map((slide, index) => ({
    page: index + 1,
    text: extractSlideXml(readZipText(files, slide.path) ?? ''),
  }));
}

async function extractPdf(buffer: Buffer): Promise<readonly ExtractedDocumentPage[]> {
  try {
    const result = await extractPdfText(new Uint8Array(buffer), { mergePages: false });
    const pages = Array.isArray(result.text) ? result.text : [result.text];
    return pages.map((text, index) => ({ page: index + 1, text: repairVisualOrder(text) }));
  } catch (error) {
    throw new DocumentExtractionError(
      'AI_EXTRACTION_FAILED',
      `The PDF could not be read: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/**
 * Extracts plain text from a document buffer for AI indexing. Text formats are
 * decoded directly, PDFs through the PDF.js-based `unpdf` reader, and Office
 * Open XML packages (DOCX/XLSX/PPTX) through their ZIP parts. Legacy binary
 * Office formats (DOC/XLS/PPT) and scanned PDFs are reported as unsupported or
 * empty rather than being indexed as binary noise.
 */
export async function extractDocumentText(
  buffer: Buffer,
  options: { readonly contentType: string; readonly fileName: string },
): Promise<ExtractedDocument> {
  const contentType = options.contentType.split(';')[0]?.trim().toLowerCase() ?? '';
  const extension = extensionOf(options.fileName);

  if (TEXT_CONTENT_TYPES.has(contentType) || TEXT_EXTENSIONS.has(extension)) {
    const decoded = buffer.toString('utf8').replace(/^\uFEFF/u, '');
    const text =
      contentType === 'text/html' || extension === 'html' || extension === 'htm'
        ? stripHtml(decoded)
        : decoded;
    return { kind: 'text', pages: [{ page: null, text }], pageCount: null };
  }

  if (contentType === 'application/pdf' || extension === 'pdf') {
    const pages = await extractPdf(buffer);
    return { kind: 'pdf', pages, pageCount: pages.length };
  }

  if (WORD_CONTENT_TYPES.has(contentType) || extension === 'docx' || extension === 'docm') {
    return { kind: 'docx', pages: extractDocx(buffer), pageCount: null };
  }

  if (SHEET_CONTENT_TYPES.has(contentType) || extension === 'xlsx' || extension === 'xlsm') {
    return { kind: 'xlsx', pages: await extractWorkbook(buffer), pageCount: null };
  }

  if (SLIDE_CONTENT_TYPES.has(contentType) || extension === 'pptx' || extension === 'pptm') {
    const pages = extractPptx(buffer);
    return { kind: 'pptx', pages, pageCount: pages.length };
  }

  if (LEGACY_OFFICE_EXTENSIONS.has(extension)) {
    throw new DocumentExtractionError(
      'AI_EXTRACTION_UNSUPPORTED',
      `Legacy binary Office files (.${extension}) cannot be indexed. ` +
        'Save the document as DOCX, XLSX or PPTX and upload it again.',
    );
  }

  throw new DocumentExtractionError(
    'AI_EXTRACTION_UNSUPPORTED',
    `Text extraction is not available for "${options.contentType || extension || 'unknown'}". ` +
      'Index text, Markdown, CSV, JSON, HTML, XML, PDF, DOCX, XLSX or PPTX documents.',
  );
}
