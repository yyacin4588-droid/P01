import { describe, expect, it } from 'vitest';
import {
  inspectFileSignature,
  type FileSignatureVerdict,
} from '../src/documents/file-signature.js';

function reject(
  prefix: Buffer,
  contentType: string,
  originalName = 'file.bin',
): FileSignatureVerdict {
  const verdict = inspectFileSignature(prefix, { contentType, originalName });
  expect(verdict.ok).toBe(false);
  return verdict;
}

describe('file signature inspection', () => {
  it('accepts a PDF declared as PDF', () => {
    expect(
      inspectFileSignature(Buffer.from('%PDF-1.7\n', 'utf8'), {
        contentType: 'application/pdf',
        originalName: 'plan.pdf',
      }),
    ).toEqual({ ok: true });
  });

  it('accepts a JPEG declared as JPEG', () => {
    expect(
      inspectFileSignature(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]), {
        contentType: 'image/jpeg',
        originalName: 'photo.jpg',
      }),
    ).toEqual({ ok: true });
  });

  it('accepts plain text declared as text/plain', () => {
    expect(
      inspectFileSignature(Buffer.from('Compte rendu de visite\n', 'utf8'), {
        contentType: 'text/plain',
        originalName: 'report.txt',
      }),
    ).toEqual({ ok: true });
  });

  it('accepts an IFC step file declared as application/x-step', () => {
    expect(
      inspectFileSignature(Buffer.from('ISO-10303-21;\nHEADER;\n', 'utf8'), {
        contentType: 'application/x-step',
        originalName: 'model.ifc',
      }),
    ).toEqual({ ok: true });
  });

  it('accepts an Office Open XML package as a ZIP container', () => {
    expect(
      inspectFileSignature(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]), {
        contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        originalName: 'report.docx',
      }),
    ).toEqual({ ok: true });
  });

  it('rejects text declared as PDF', () => {
    const verdict = reject(Buffer.from('not a pdf at all', 'utf8'), 'application/pdf');
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) {
      expect(verdict.detected).toBe('unknown');
    }
  });

  it('rejects a PNG declared as JPEG', () => {
    const verdict = reject(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      'image/jpeg',
    );
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) {
      expect(verdict.detected).toBe('png');
    }
  });

  it('rejects an executable declared as PDF', () => {
    const verdict = reject(Buffer.from('MZ\x90\x00binary', 'latin1'), 'application/pdf');
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) {
      expect(verdict.detected).toBe('windows_executable');
    }
  });

  it('rejects binary content declared as text/plain', () => {
    const verdict = reject(Buffer.from([0x00, 0x01, 0x02, 0x03, 0x04]), 'text/plain');
    expect(verdict.ok).toBe(false);
  });

  it('infers the expected kind from the extension for generic uploads', () => {
    expect(
      inspectFileSignature(Buffer.from('%PDF-1.7\n', 'utf8'), {
        contentType: 'application/octet-stream',
        originalName: 'plan.pdf',
      }),
    ).toEqual({ ok: true });
    expect(
      reject(Buffer.from('plain text', 'utf8'), 'application/octet-stream', 'plan.pdf').ok,
    ).toBe(false);
  });
});
