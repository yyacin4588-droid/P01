/**
 * Content-type validation based on file signatures (magic bytes).
 *
 * ClamAV catches known malware, but it does not prove that a payload matches
 * the type declared at upload time. This module rejects executables and
 * mismatched binary families before a file can be marked as scanned or clean.
 */

export type DetectedFileKind =
  | 'pdf'
  | 'png'
  | 'jpeg'
  | 'gif'
  | 'webp'
  | 'bmp'
  | 'tiff'
  | 'zip'
  | 'ole'
  | 'rar'
  | '7z'
  | 'gzip'
  | 'bzip2'
  | 'xz'
  | 'isobmff'
  | 'matroska'
  | 'ogg'
  | 'wav'
  | 'avi'
  | 'mpeg_audio'
  | 'flac'
  | 'sqlite'
  | 'step'
  | 'windows_executable'
  | 'elf_executable'
  | 'mach_o'
  | 'shell_script'
  | 'unknown';

export interface FileSignatureInput {
  readonly contentType: string;
  readonly originalName: string;
}

export type FileSignatureVerdict =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly detected: DetectedFileKind;
      readonly reason: string;
    };

const EXECUTABLE_KINDS: ReadonlySet<DetectedFileKind> = new Set([
  'windows_executable',
  'elf_executable',
  'mach_o',
  'shell_script',
]);

const TEXTUAL_KINDS: ReadonlySet<DetectedFileKind> = new Set(['step']);

const TEXTUAL_CONTENT_TYPES: ReadonlySet<string> = new Set([
  'application/json',
  'application/ld+json',
  'application/xml',
  'application/xhtml+xml',
  'application/yaml',
  'application/x-yaml',
  'application/x-step',
  'application/step',
  'application/ifc',
  'model/ifc',
  'image/svg+xml',
]);

const EXPECTED_KINDS: Readonly<Record<string, readonly DetectedFileKind[]>> = {
  'application/pdf': ['pdf'],
  'image/png': ['png'],
  'image/jpeg': ['jpeg'],
  'image/jpg': ['jpeg'],
  'image/gif': ['gif'],
  'image/webp': ['webp'],
  'image/bmp': ['bmp'],
  'image/tiff': ['tiff'],
  'application/zip': ['zip'],
  'application/x-zip-compressed': ['zip'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['zip'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['zip'],
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['zip'],
  'application/vnd.oasis.opendocument.text': ['zip'],
  'application/vnd.oasis.opendocument.spreadsheet': ['zip'],
  'application/vnd.oasis.opendocument.presentation': ['zip'],
  'application/msword': ['ole'],
  'application/vnd.ms-excel': ['ole'],
  'application/vnd.ms-powerpoint': ['ole'],
  'video/mp4': ['isobmff'],
  'video/quicktime': ['isobmff'],
  'video/webm': ['matroska'],
  'video/x-matroska': ['matroska'],
  'video/ogg': ['ogg'],
  'audio/mpeg': ['mpeg_audio'],
  'audio/ogg': ['ogg'],
  'audio/wav': ['wav'],
  'audio/x-wav': ['wav'],
  'audio/flac': ['flac'],
  'application/gzip': ['gzip'],
  'application/x-gzip': ['gzip'],
  'application/x-7z-compressed': ['7z'],
  'application/vnd.rar': ['rar'],
  'application/x-rar-compressed': ['rar'],
  'application/x-bzip2': ['bzip2'],
  'application/x-xz': ['xz'],
  'application/x-step': ['step'],
  'application/step': ['step'],
  'application/ifc': ['step'],
  'model/ifc': ['step'],
};

const EXPECTED_KINDS_BY_EXTENSION: Readonly<Record<string, readonly DetectedFileKind[]>> = {
  pdf: ['pdf'],
  png: ['png'],
  jpg: ['jpeg'],
  jpeg: ['jpeg'],
  gif: ['gif'],
  webp: ['webp'],
  bmp: ['bmp'],
  tif: ['tiff'],
  tiff: ['tiff'],
  zip: ['zip'],
  docx: ['zip'],
  xlsx: ['zip'],
  pptx: ['zip'],
  odt: ['zip'],
  ods: ['zip'],
  odp: ['zip'],
  doc: ['ole'],
  xls: ['ole'],
  ppt: ['ole'],
  rar: ['rar'],
  '7z': ['7z'],
  gz: ['gzip'],
  bz2: ['bzip2'],
  xz: ['xz'],
  mp4: ['isobmff'],
  m4v: ['isobmff'],
  mov: ['isobmff'],
  webm: ['matroska'],
  mkv: ['matroska'],
  ogg: ['ogg'],
  oga: ['ogg'],
  wav: ['wav'],
  avi: ['avi'],
  mp3: ['mpeg_audio'],
  flac: ['flac'],
  sqlite: ['sqlite'],
  db: ['sqlite'],
  ifc: ['step'],
};

function normalizeContentType(contentType: string): string {
  return contentType.split(';')[0]?.trim().toLowerCase() ?? '';
}

function extensionOf(originalName: string): string {
  const base = originalName.replace(/\\/g, '/').split('/').pop() ?? '';
  const dot = base.lastIndexOf('.');
  return dot === -1 ? '' : base.slice(dot + 1).toLowerCase();
}

function hasBytes(prefix: Buffer, offset: number, bytes: readonly number[]): boolean {
  if (prefix.length < offset + bytes.length) {
    return false;
  }
  return bytes.every((byte, index) => prefix[offset + index] === byte);
}

function hasAscii(prefix: Buffer, offset: number, value: string): boolean {
  if (prefix.length < offset + value.length) {
    return false;
  }
  return prefix.toString('latin1', offset, offset + value.length) === value;
}

function isProbablyText(prefix: Buffer): boolean {
  if (prefix.length === 0) {
    return true;
  }
  let controlBytes = 0;
  for (const byte of prefix) {
    if (byte === 0) {
      return false;
    }
    if (byte < 7 || (byte > 13 && byte < 32)) {
      controlBytes += 1;
    }
  }
  return controlBytes / prefix.length < 0.05;
}

export function detectFileKind(prefix: Buffer): DetectedFileKind {
  if (hasBytes(prefix, 0, [0x4d, 0x5a])) {
    return 'windows_executable';
  }
  if (hasBytes(prefix, 0, [0x7f, 0x45, 0x4c, 0x46])) {
    return 'elf_executable';
  }
  if (
    hasBytes(prefix, 0, [0xfe, 0xed, 0xfa, 0xce]) ||
    hasBytes(prefix, 0, [0xce, 0xfa, 0xed, 0xfe]) ||
    hasBytes(prefix, 0, [0xfe, 0xed, 0xfa, 0xcf]) ||
    hasBytes(prefix, 0, [0xcf, 0xfa, 0xed, 0xfe]) ||
    hasBytes(prefix, 0, [0xca, 0xfe, 0xba, 0xbe])
  ) {
    return 'mach_o';
  }
  if (hasAscii(prefix, 0, '#!')) {
    return 'shell_script';
  }
  if (hasAscii(prefix, 0, '%PDF-')) {
    return 'pdf';
  }
  if (hasBytes(prefix, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return 'png';
  }
  if (hasBytes(prefix, 0, [0xff, 0xd8, 0xff])) {
    return 'jpeg';
  }
  if (hasAscii(prefix, 0, 'GIF87a') || hasAscii(prefix, 0, 'GIF89a')) {
    return 'gif';
  }
  if (hasAscii(prefix, 0, 'RIFF')) {
    if (hasAscii(prefix, 8, 'WEBP')) {
      return 'webp';
    }
    if (hasAscii(prefix, 8, 'WAVE')) {
      return 'wav';
    }
    if (hasAscii(prefix, 8, 'AVI ')) {
      return 'avi';
    }
    return 'unknown';
  }
  if (hasAscii(prefix, 0, 'BM')) {
    return 'bmp';
  }
  if (
    hasBytes(prefix, 0, [0x49, 0x49, 0x2a, 0x00]) ||
    hasBytes(prefix, 0, [0x4d, 0x4d, 0x00, 0x2a])
  ) {
    return 'tiff';
  }
  if (
    hasBytes(prefix, 0, [0x50, 0x4b, 0x03, 0x04]) ||
    hasBytes(prefix, 0, [0x50, 0x4b, 0x05, 0x06]) ||
    hasBytes(prefix, 0, [0x50, 0x4b, 0x07, 0x08])
  ) {
    return 'zip';
  }
  if (hasBytes(prefix, 0, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
    return 'ole';
  }
  if (hasAscii(prefix, 0, 'Rar!')) {
    return 'rar';
  }
  if (hasBytes(prefix, 0, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) {
    return '7z';
  }
  if (hasBytes(prefix, 0, [0x1f, 0x8b])) {
    return 'gzip';
  }
  if (hasAscii(prefix, 0, 'BZh')) {
    return 'bzip2';
  }
  if (hasBytes(prefix, 0, [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00])) {
    return 'xz';
  }
  if (hasAscii(prefix, 4, 'ftyp') || hasAscii(prefix, 4, 'moov') || hasAscii(prefix, 4, 'mdat')) {
    return 'isobmff';
  }
  if (hasBytes(prefix, 0, [0x1a, 0x45, 0xdf, 0xa3])) {
    return 'matroska';
  }
  if (hasAscii(prefix, 0, 'OggS')) {
    return 'ogg';
  }
  if (
    hasAscii(prefix, 0, 'ID3') ||
    (prefix.length >= 2 && prefix[0] === 0xff && (prefix[1]! & 0xe0) === 0xe0)
  ) {
    return 'mpeg_audio';
  }
  if (hasAscii(prefix, 0, 'fLaC')) {
    return 'flac';
  }
  if (hasAscii(prefix, 0, 'SQLite format 3\u0000')) {
    return 'sqlite';
  }
  const textPrefix = prefix
    .toString('utf8')
    .replace(/^\uFEFF/, '')
    .trimStart();
  if (textPrefix.startsWith('ISO-10303-21')) {
    return 'step';
  }
  return 'unknown';
}

function expectedKinds(input: FileSignatureInput): readonly DetectedFileKind[] | undefined {
  const contentType = normalizeContentType(input.contentType);
  const byContentType = EXPECTED_KINDS[contentType];
  if (byContentType) {
    return byContentType;
  }
  if (contentType === 'application/octet-stream' || contentType === '') {
    return EXPECTED_KINDS_BY_EXTENSION[extensionOf(input.originalName)];
  }
  return undefined;
}

function isTextual(contentType: string): boolean {
  return contentType.startsWith('text/') || TEXTUAL_CONTENT_TYPES.has(contentType);
}

function reject(detected: DetectedFileKind, reason: string): FileSignatureVerdict {
  return { ok: false, detected, reason };
}

export function inspectFileSignature(
  prefix: Buffer,
  input: FileSignatureInput,
): FileSignatureVerdict {
  const contentType = normalizeContentType(input.contentType);
  const detected = detectFileKind(prefix);

  if (EXECUTABLE_KINDS.has(detected)) {
    return reject(detected, 'Executable content is not allowed');
  }

  const expected = expectedKinds(input);
  if (expected) {
    if (detected === 'unknown') {
      return reject(
        detected,
        `The file content does not match the declared type (${contentType || 'unknown'})`,
      );
    }
    if (!expected.includes(detected)) {
      return reject(
        detected,
        `The file content is ${detected}, which does not match the declared type (${contentType})`,
      );
    }
    return { ok: true };
  }

  if (isTextual(contentType)) {
    if (detected !== 'unknown' && !TEXTUAL_KINDS.has(detected)) {
      return reject(detected, `Binary ${detected} content cannot be declared as ${contentType}`);
    }
    if (detected === 'unknown' && !isProbablyText(prefix)) {
      return reject(detected, `Binary content cannot be declared as ${contentType}`);
    }
  }

  return { ok: true };
}
