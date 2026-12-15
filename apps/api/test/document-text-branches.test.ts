import ExcelJS from 'exceljs';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { DocumentExtractionError, extractDocumentText } from '../src/ai/document-text.js';

const WORD_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const SHEET_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const SLIDE_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

describe('document text extraction branches', () => {
  it('removes style blocks and expands every HTML entity stripHtml knows', async () => {
    const html =
      '<style>.x{color:red}</style><p>&lt;tag&gt; &quot;quoted&quot; &#39;apos&#39; a&nbsp;b</p>';
    const result = await extractDocumentText(Buffer.from(html, 'utf8'), {
      contentType: 'text/html',
      fileName: 'page.html',
    });
    const text = result.pages[0]?.text ?? '';
    expect(text).toContain('<tag>');
    expect(text).toContain('"quoted"');
    expect(text).toContain("'apos'");
    expect(text).toContain('a b');
    expect(text).not.toContain('color:red');
  });

  it('strips HTML by extension under a generic content type', async () => {
    const result = await extractDocumentText(Buffer.from('<p>Bonjour</p>', 'utf8'), {
      contentType: 'application/octet-stream',
      fileName: 'page.htm',
    });
    expect(result.kind).toBe('text');
    expect(result.pages[0]?.text).toContain('Bonjour');
    expect(result.pages[0]?.text).not.toContain('<p>');
  });

  it('normalizes content types with parameters and case before matching', async () => {
    const result = await extractDocumentText(Buffer.from('<b>Gras</b>', 'utf8'), {
      contentType: 'Text/HTML; Charset=UTF-8',
      fileName: 'page.bin',
    });
    expect(result.pages[0]?.text).toContain('Gras');
    expect(result.pages[0]?.text).not.toContain('<b>');
  });

  it('strips a UTF-8 BOM and accepts text by extension alone', async () => {
    const withBom = await extractDocumentText(Buffer.from('\uFEFFBonjour', 'utf8'), {
      contentType: 'text/plain',
      fileName: 'note.txt',
    });
    expect(withBom.pages[0]?.text).toBe('Bonjour');

    const byExtension = await extractDocumentText(Buffer.from('# Titre', 'utf8'), {
      contentType: 'application/octet-stream',
      fileName: 'cr.md',
    });
    expect(byExtension.pages[0]?.text).toBe('# Titre');
  });

  it('rejects legacy presentations by extension and names unknown inputs', async () => {
    await expect(
      extractDocumentText(Buffer.from('legacy', 'latin1'), {
        contentType: 'application/octet-stream',
        fileName: 'ancien.ppt',
      }),
    ).rejects.toMatchObject({ code: 'AI_EXTRACTION_UNSUPPORTED' });

    const unknown = await extractDocumentText(Buffer.from([0x00, 0x01]), {
      contentType: '',
      fileName: 'sans-extension',
    }).catch((caught: unknown) => caught);
    expect(unknown).toBeInstanceOf(DocumentExtractionError);
    expect((unknown as DocumentExtractionError).message).toContain('unknown');

    await expect(
      extractDocumentText(Buffer.from([0x00, 0x01]), {
        contentType: 'image/png',
        fileName: '',
      }),
    ).rejects.toMatchObject({ code: 'AI_EXTRACTION_UNSUPPORTED' });
  });

  it('wraps unreadable PDFs and workbooks as extraction failures', async () => {
    await expect(
      extractDocumentText(Buffer.from('%PDF- garbage', 'utf8'), {
        contentType: 'application/pdf',
        fileName: 'bad.pdf',
      }),
    ).rejects.toMatchObject({ code: 'AI_EXTRACTION_FAILED' });

    const notWorkbook = zipSync({ 'readme.txt': strToU8('rien') });
    const emptyWorkbook = await extractDocumentText(Buffer.from(notWorkbook), {
      contentType: SHEET_TYPE,
      fileName: 'bad.xlsx',
    });
    expect(emptyWorkbook.kind).toBe('xlsx');
    expect(emptyWorkbook.pages).toEqual([]);

    await expect(
      extractDocumentText(Buffer.from('not a zip at all', 'utf8'), {
        contentType: SHEET_TYPE,
        fileName: 'bad.xlsx',
      }),
    ).rejects.toMatchObject({ code: 'AI_EXTRACTION_FAILED' });
  });

  it('renders date, rich-text, formula, hyperlink and error cells', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Cellules');
    sheet.addRow(['Métadonnées']);
    const row = sheet.addRow([]);
    row.getCell(1).value = new Date('2026-03-04T05:06:07.000Z');
    row.getCell(2).value = { richText: [{ text: 'Riche' }, { text: ' texte' }] };
    row.getCell(3).value = { formula: 'SUM(1,2)', result: 3 };
    row.getCell(4).value = { text: 'Lien externe', hyperlink: 'https://example.com/' };
    row.getCell(5).value = { error: '#DIV/0!' };
    row.commit();
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());

    const result = await extractDocumentText(buffer, {
      contentType: SHEET_TYPE,
      fileName: 'cellules.xlsx',
    });
    const text = result.pages[0]?.text ?? '';
    expect(text).toContain('2026-03-04');
    expect(text).toContain('Riche texte');
    expect(text).toContain('3');
    expect(text).toContain('Lien externe');
    expect(text).not.toContain('#DIV/0!');
  });

  it('decodes named, decimal and hex XML entities and keeps unknown ones', async () => {
    const documentXml = `<?xml version="1.0"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body><w:p><w:r><w:t>Lt &lt; Gt &gt; Quot &quot;q&quot; Apos &apos;a&apos; Nbsp x&nbsp;y Dec &#65; Hex &#x42; Inconnu &foo; Tropgrand &#x110000;</w:t></w:r></w:p></w:body>
</w:document>`;
    const archive = zipSync({ 'word/document.xml': strToU8(documentXml) });
    const result = await extractDocumentText(Buffer.from(archive), {
      contentType: WORD_TYPE,
      fileName: 'entites.docx',
    });
    const text = result.pages[0]?.text ?? '';
    expect(text).toContain('Lt < Gt > Quot "q" Apos \'a\' Nbsp x y Dec A Hex B');
    expect(text).toContain('&foo;');
    expect(text).toContain('&#x110000;');
  });

  it('fails when a DOCX package has no document part or a PPTX has no slides', async () => {
    const noDocument = zipSync({ 'word/styles.xml': strToU8('<x/>') });
    await expect(
      extractDocumentText(Buffer.from(noDocument), {
        contentType: WORD_TYPE,
        fileName: 'vide.docx',
      }),
    ).rejects.toMatchObject({ code: 'AI_EXTRACTION_FAILED' });

    const noSlides = zipSync({ 'ppt/notes.xml': strToU8('<x/>') });
    await expect(
      extractDocumentText(Buffer.from(noSlides), {
        contentType: SLIDE_TYPE,
        fileName: 'vide.pptx',
      }),
    ).rejects.toMatchObject({ code: 'AI_EXTRACTION_FAILED' });
  });

  it('joins slide paragraphs and ignores non-slide parts', async () => {
    const slide = `<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Premier</a:t></a:r></a:p><a:p><a:r><a:t>Deuxième</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`;
    const archive = zipSync({
      'ppt/slides/slide1.xml': strToU8(slide),
      'ppt/slides/notes.xml': strToU8('<p:notes/>'),
    });
    const result = await extractDocumentText(Buffer.from(archive), {
      contentType: SLIDE_TYPE,
      fileName: 'deux-lignes.pptx',
    });
    expect(result.pageCount).toBe(1);
    const text = result.pages[0]?.text ?? '';
    expect(text).toContain('Premier');
    expect(text).toContain('Deuxième');
  });
});
