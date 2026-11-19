import ExcelJS from 'exceljs';
import { strToU8, zipSync } from 'fflate';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  DocumentExtractionError,
  extractDocumentText,
} from '../src/ai/document-text.js';

const fixture = (name: string): Buffer =>
  readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)));

const WORD_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const SHEET_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const SLIDE_TYPE =
  'application/vnd.openxmlformats-officedocument.presentationml.presentation';

describe('document text extraction', () => {
  it('decodes plain text and Markdown as a single page', async () => {
    const result = await extractDocumentText(
      Buffer.from('# Compte rendu\n\nVisite du 18 novembre.', 'utf8'),
      { contentType: 'text/markdown', fileName: 'cr.md' },
    );
    expect(result.kind).toBe('text');
    expect(result.pageCount).toBeNull();
    expect(result.pages).toEqual([
      { page: null, text: '# Compte rendu\n\nVisite du 18 novembre.' },
    ]);
  });

  it('strips HTML markup and entities', async () => {
    const result = await extractDocumentText(
      Buffer.from('<h1>PV</h1><script>alert(1)</script><p>A &amp; B</p>', 'utf8'),
      { contentType: 'text/html', fileName: 'pv.html' },
    );
    expect(result.pages[0]?.text).toContain('PV');
    expect(result.pages[0]?.text).toContain('A & B');
    expect(result.pages[0]?.text).not.toContain('alert');
  });

  it('extracts per-page text from a PDF', async () => {
    const result = await extractDocumentText(fixture('chantier.pdf'), {
      contentType: 'application/pdf',
      fileName: 'chantier.pdf',
    });
    expect(result.kind).toBe('pdf');
    expect(result.pageCount).toBe(2);
    expect(result.pages).toHaveLength(2);
    expect(result.pages[0]?.page).toBe(1);
    expect(result.pages[0]?.text).toContain('Rapport de chantier');
    expect(result.pages[0]?.text).toContain('Béton C25/30');
    expect(result.pages[1]?.page).toBe(2);
    expect(result.pages[1]?.text).toContain('Deuxième page');
  });

  it('restores visual-order Arabic PDF text to logical order', async () => {
    const result = await extractDocumentText(fixture('chantier.pdf'), {
      contentType: 'application/pdf',
      fileName: 'chantier.pdf',
    });
    const page = result.pages[1]?.text ?? '';
    expect(page).toContain('تحفظات مفتوحة: 3');
    expect(page).toContain('PV n°12');
    expect(page).toContain('Date: 12/11/2026');
    expect(page).not.toMatch(/[\uFB50-\uFDFF\uFE70-\uFEFF]/u);
  });

  it('leaves logical-order Arabic text untouched', async () => {
    const source = 'تحفظات مفتوحة: 3\nالخلاصة: الأعمال مطابقة.';
    const result = await extractDocumentText(Buffer.from(source, 'utf8'), {
      contentType: 'text/plain',
      fileName: 'resume.txt',
    });
    expect(result.pages[0]?.text).toBe(source);
  });

  it('extracts paragraphs, tabs and entities from DOCX', async () => {
    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>Objet :</w:t></w:r><w:r><w:t xml:space="preserve"> réception</w:t></w:r></w:p>
    <w:p><w:r><w:t>A</w:t></w:r><w:r><w:tab/><w:t>B &amp; C</w:t></w:r></w:p>
  </w:body>
</w:document>`;
    const archive = zipSync({ 'word/document.xml': strToU8(documentXml) });
    const result = await extractDocumentText(Buffer.from(archive), {
      contentType: WORD_TYPE,
      fileName: 'pv.docx',
    });
    expect(result.kind).toBe('docx');
    expect(result.pages[0]?.page).toBeNull();
    expect(result.pages[0]?.text).toBe('Objet : réception\nA\tB & C\n');
  });

  it('orders PPTX slides numerically and keeps slide numbers', async () => {
    const slide = (text: string): Uint8Array =>
      strToU8(`<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld>
        <p:spTree><p:sp><p:txBody><a:p><a:r><a:t>${text}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree>
      </p:cSld></p:sld>`);
    const archive = zipSync({
      'ppt/slides/slide10.xml': slide('Annexe'),
      'ppt/slides/slide2.xml': slide('Conclusion'),
      'ppt/slides/slide1.xml': slide('Introduction'),
    });
    const result = await extractDocumentText(Buffer.from(archive), {
      contentType: SLIDE_TYPE,
      fileName: 'presentation.pptx',
    });
    expect(result.kind).toBe('pptx');
    expect(result.pageCount).toBe(3);
    expect(result.pages.map((page) => page.page)).toEqual([1, 2, 3]);
    expect(result.pages[0]?.text).toContain('Introduction');
    expect(result.pages[1]?.text).toContain('Conclusion');
    expect(result.pages[2]?.text).toContain('Annexe');
  });

  it('extracts worksheet names and cell values from XLSX', async () => {
    const workbook = new ExcelJS.Workbook();
    const stock = workbook.addWorksheet('Stock');
    stock.addRow(['Matériau', 'Quantité']);
    stock.addRow(['Ciment', 120]);
    const snags = workbook.addWorksheet('Réserves');
    snags.addRow(['Réserve', 'Statut']);
    snags.addRow(['Étanchéité toiture', 'ouverte']);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());

    const result = await extractDocumentText(buffer, {
      contentType: SHEET_TYPE,
      fileName: 'suivi.xlsx',
    });
    expect(result.kind).toBe('xlsx');
    expect(result.pages).toHaveLength(2);
    expect(result.pages[0]?.text).toContain('[Stock]');
    expect(result.pages[0]?.text).toContain('Matériau\tQuantité');
    expect(result.pages[0]?.text).toContain('Ciment\t120');
    expect(result.pages[1]?.text).toContain('[Réserves]');
    expect(result.pages[1]?.text).toContain('Étanchéité toiture');
  });

  it('rejects legacy binary Office formats with a clear error', async () => {
    await expect(
      extractDocumentText(Buffer.from('legacy', 'latin1'), {
        contentType: 'application/msword',
        fileName: 'ancien.doc',
      }),
    ).rejects.toMatchObject({
      name: 'DocumentExtractionError',
      code: 'AI_EXTRACTION_UNSUPPORTED',
    });
  });

  it('reports unreadable Office packages instead of throwing raw ZIP errors', async () => {
    const error = await extractDocumentText(Buffer.from('not a zip', 'utf8'), {
      contentType: WORD_TYPE,
      fileName: 'corrompu.docx',
    }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(DocumentExtractionError);
    expect((error as DocumentExtractionError).code).toBe('AI_EXTRACTION_FAILED');
  });

  it('rejects unsupported content types', async () => {
    await expect(
      extractDocumentText(Buffer.from([0x00, 0x01]), {
        contentType: 'image/vnd.dwg',
        fileName: 'plan.dwg',
      }),
    ).rejects.toMatchObject({ code: 'AI_EXTRACTION_UNSUPPORTED' });
  });
});
