import { describe, expect, it } from 'vitest';
import {
  detectFileKind,
  inspectFileSignature,
  type DetectedFileKind,
  type FileSignatureVerdict,
} from '../src/documents/file-signature.js';

function ascii(value: string): Buffer {
  return Buffer.from(value, 'latin1');
}

function riff(formType: string): Buffer {
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'latin1');
  header.write(formType, 8, 'latin1');
  return header;
}

function atOffset4(marker: string): Buffer {
  const buffer = Buffer.alloc(12);
  buffer.write(marker, 4, 'latin1');
  return buffer;
}

const KIND_CASES: readonly (readonly [Buffer, DetectedFileKind])[] = [
  [Buffer.from([0x4d, 0x5a, 0x90, 0x00]), 'windows_executable'],
  [Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x02]), 'elf_executable'],
  [Buffer.from([0xfe, 0xed, 0xfa, 0xce]), 'mach_o'],
  [Buffer.from([0xce, 0xfa, 0xed, 0xfe]), 'mach_o'],
  [Buffer.from([0xfe, 0xed, 0xfa, 0xcf]), 'mach_o'],
  [Buffer.from([0xcf, 0xfa, 0xed, 0xfe]), 'mach_o'],
  [Buffer.from([0xca, 0xfe, 0xba, 0xbe]), 'mach_o'],
  [ascii('#!/bin/sh\n'), 'shell_script'],
  [ascii('%PDF-2.0\n'), 'pdf'],
  [Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'png'],
  [Buffer.from([0xff, 0xd8, 0xff, 0xe1]), 'jpeg'],
  [ascii('GIF87a'), 'gif'],
  [ascii('GIF89a'), 'gif'],
  [riff('WEBP'), 'webp'],
  [riff('WAVE'), 'wav'],
  [riff('AVI '), 'avi'],
  [riff('CDDA'), 'unknown'],
  [ascii('BM'), 'bmp'],
  [Buffer.from([0x49, 0x49, 0x2a, 0x00]), 'tiff'],
  [Buffer.from([0x4d, 0x4d, 0x00, 0x2a]), 'tiff'],
  [Buffer.from([0x50, 0x4b, 0x03, 0x04]), 'zip'],
  [Buffer.from([0x50, 0x4b, 0x05, 0x06]), 'zip'],
  [Buffer.from([0x50, 0x4b, 0x07, 0x08]), 'zip'],
  [Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), 'ole'],
  [ascii('Rar!\x1a\x07\x00'), 'rar'],
  [Buffer.from([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]), '7z'],
  [Buffer.from([0x1f, 0x8b, 0x08]), 'gzip'],
  [ascii('BZh9'), 'bzip2'],
  [Buffer.from([0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00]), 'xz'],
  [atOffset4('ftyp'), 'isobmff'],
  [atOffset4('moov'), 'isobmff'],
  [atOffset4('mdat'), 'isobmff'],
  [Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), 'matroska'],
  [ascii('OggS'), 'ogg'],
  [ascii('ID3\x04\x00'), 'mpeg_audio'],
  [Buffer.from([0xff, 0xfb, 0x90]), 'mpeg_audio'],
  [ascii('fLaC'), 'flac'],
  [ascii('SQLite format 3\x00'), 'sqlite'],
  [ascii('ISO-10303-21;'), 'step'],
  [Buffer.from('\uFEFF  ISO-10303-21;', 'utf8'), 'step'],
  [ascii('plain report text'), 'unknown'],
  [Buffer.alloc(0), 'unknown'],
  [Buffer.from([0x4d]), 'unknown'],
];

describe('detectFileKind magic signatures', () => {
  for (const [prefix, expected] of KIND_CASES) {
    it(`detects ${expected}`, () => {
      expect(detectFileKind(prefix)).toBe(expected);
    });
  }
});

function verdict(
  prefix: Buffer,
  contentType: string,
  originalName = 'file.bin',
): FileSignatureVerdict {
  return inspectFileSignature(prefix, { contentType, originalName });
}

describe('inspectFileSignature branches', () => {
  it('rejects every executable kind regardless of declaration', () => {
    const executables: readonly (readonly [Buffer, DetectedFileKind])[] = [
      [Buffer.from([0x7f, 0x45, 0x4c, 0x46]), 'elf_executable'],
      [Buffer.from([0xca, 0xfe, 0xba, 0xbe]), 'mach_o'],
      [ascii('#!/usr/bin/env node\n'), 'shell_script'],
    ];
    for (const [prefix, kind] of executables) {
      const result = verdict(prefix, 'application/pdf');
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.detected).toBe(kind);
        expect(result.reason).toContain('Executable');
      }
    }
  });

  it('accepts each declared media kind from its magic bytes', () => {
    const accepted: readonly (readonly [Buffer, string])[] = [
      [ascii('GIF89a'), 'image/gif'],
      [riff('WEBP'), 'image/webp'],
      [ascii('BM'), 'image/bmp'],
      [Buffer.from([0x49, 0x49, 0x2a, 0x00]), 'image/tiff'],
      [Buffer.from([0x50, 0x4b, 0x03, 0x04]), 'application/x-zip-compressed'],
      [Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), 'application/msword'],
      [atOffset4('ftyp'), 'video/mp4'],
      [atOffset4('moov'), 'video/quicktime'],
      [Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), 'video/webm'],
      [ascii('OggS'), 'video/ogg'],
      [ascii('ID3\x04'), 'audio/mpeg'],
      [riff('WAVE'), 'audio/wav'],
      [ascii('fLaC'), 'audio/flac'],
      [Buffer.from([0x1f, 0x8b]), 'application/gzip'],
      [Buffer.from([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]), 'application/x-7z-compressed'],
      [ascii('Rar!\x1a\x07'), 'application/vnd.rar'],
      [ascii('BZh9'), 'application/x-bzip2'],
      [Buffer.from([0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00]), 'application/x-xz'],
    ];
    for (const [prefix, contentType] of accepted) {
      expect(verdict(prefix, contentType), contentType).toEqual({ ok: true });
    }
  });

  it('accepts STEP content under every IFC content type and as text', () => {
    const step = ascii('ISO-10303-21;');
    for (const contentType of [
      'application/x-step',
      'application/step',
      'application/ifc',
      'model/ifc',
    ]) {
      expect(verdict(step, contentType), contentType).toEqual({ ok: true });
    }
    expect(verdict(step, 'text/plain')).toEqual({ ok: true });
  });

  it('normalizes declared content types before matching', () => {
    expect(verdict(ascii('%PDF-1.7'), ' Application/PDF ; charset=binary')).toEqual({
      ok: true,
    });
    expect(verdict(Buffer.from([0xff, 0xd8, 0xff]), 'IMAGE/JPG')).toEqual({ ok: true });
  });

  it('rejects detected binaries declared as text and unknown binaries', () => {
    const pngAsText = verdict(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      'text/plain',
    );
    expect(pngAsText.ok).toBe(false);
    if (!pngAsText.ok) {
      expect(pngAsText.detected).toBe('png');
      expect(pngAsText.reason).toContain('Binary png content');
    }
    expect(verdict(Buffer.from([0x00, 0x01, 0x02, 0x03]), 'application/json').ok).toBe(false);
    expect(verdict(Buffer.alloc(0), 'text/plain')).toEqual({ ok: true });
  });

  it('infers expectations from extensions for generic and empty content types', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(verdict(png, 'application/octet-stream', 'photo.png')).toEqual({ ok: true });
    expect(verdict(png, '', 'photo.png')).toEqual({ ok: true });
    const mismatch = verdict(png, 'application/octet-stream', 'photo.jpg');
    expect(mismatch.ok).toBe(false);
    expect(verdict(Buffer.from([0x50, 0x4b, 0x03, 0x04]), '', 'report.docx')).toEqual({
      ok: true,
    });
    expect(verdict(ascii('Rar!\x1a\x07'), '', 'archive.rar')).toEqual({ ok: true });
    expect(verdict(ascii('noext'), 'application/octet-stream', 'README').ok).toBe(true);
  });

  it('accepts unrecognized binary uploads under a generic content type', () => {
    expect(
      verdict(Buffer.from([0x01, 0x02, 0x03, 0x04]), 'application/octet-stream', 'blob.bin'),
    ).toEqual({ ok: true });
  });
});
