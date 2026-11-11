import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import {
  getProject,
  listDocuments,
  listQualityChecks,
  listSnags,
  listTasks,
  recordExportAudit,
} from '@p01/db';
import {
  DomainError,
  exportEnumLabel,
  getExportCatalog,
  type DocumentType,
  type ExportCatalog,
  type ExportColumn,
  type ExportFormat,
  type ExportLocale,
  type ExportResource,
  type ExportResourceDefinition,
} from '@p01/shared';
import ExcelJS from 'exceljs';
import { chromium, type Browser } from 'playwright';
import { DatabaseService } from '../core/database.service.js';

const EXPORT_PAGE_SIZE = 500;

const DATE_ONLY_KEYS = new Set([
  'issuedAt',
  'dueDate',
  'checkedAt',
  'raisedAt',
  'verifiedAt',
  'closedAt',
  'completedAt',
]);

export interface ExportRequest {
  readonly tenantId: string;
  readonly userId: string;
  readonly projectId: string;
  readonly resource: ExportResource;
  readonly format: ExportFormat;
  readonly locale: ExportLocale;
  readonly documentType?: DocumentType;
}

export interface ExportResult {
  readonly buffer: Buffer;
  readonly filename: string;
  readonly contentType: string;
  readonly rowCount: number;
}

interface ExportTable {
  readonly title: string;
  readonly projectLabel: string;
  readonly generatedAt: string;
  readonly locale: ExportLocale;
  readonly definition: ExportResourceDefinition;
  readonly metadata: ExportCatalog['metadata'];
  readonly rows: readonly (readonly string[])[];
}

interface PageLike<T> {
  readonly items: readonly T[];
  readonly total: number;
}

async function collectAll<T>(
  load: (page: number, pageSize: number) => Promise<PageLike<T>>,
): Promise<readonly T[]> {
  const first = await load(1, EXPORT_PAGE_SIZE);
  const items: T[] = [...first.items];
  const pages = Math.ceil(first.total / EXPORT_PAGE_SIZE);
  for (let page = 2; page <= pages; page += 1) {
    const next = await load(page, EXPORT_PAGE_SIZE);
    items.push(...next.items);
  }
  return items;
}

function formatDate(value: string, locale: ExportLocale): string {
  const date = new Date(value.length === 10 ? `${value}T00:00:00.000Z` : value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(date);
}

function formatDateTime(value: string, locale: ExportLocale): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(date);
}

function cellValue(
  record: Readonly<Record<string, unknown>>,
  column: ExportColumn,
  definition: ExportResourceDefinition,
  locale: ExportLocale,
): string {
  const raw = record[column.key];
  if (raw === null || raw === undefined) {
    return '';
  }
  if (typeof raw !== 'string') {
    return String(raw);
  }
  if (column.key === 'updatedAt') {
    return formatDateTime(raw, locale);
  }
  if (DATE_ONLY_KEYS.has(column.key)) {
    return formatDate(raw, locale);
  }
  return exportEnumLabel(definition, column.key, raw);
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function sanitizeFilenameSegment(value: string): string {
  return value.replaceAll(/[^A-Za-z0-9._-]+/g, '-').replaceAll(/^-+|-+$/g, '') || 'project';
}

function buildTable(
  request: ExportRequest,
  projectLabel: string,
  rows: readonly Readonly<Record<string, unknown>>[],
): ExportTable {
  const catalog = getExportCatalog(request.locale);
  const definition = catalog.resources[request.resource];
  const dataRows = rows.map((record) =>
    definition.columns.map((column) => cellValue(record, column, definition, request.locale)),
  );
  return {
    title: definition.title,
    projectLabel,
    generatedAt: formatDateTime(new Date().toISOString(), request.locale),
    locale: request.locale,
    definition,
    metadata: catalog.metadata,
    rows: dataRows,
  };
}

function buildWorkbook(table: ExportTable): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'P01 Platform';
  workbook.created = new Date();

  const columnCount = table.definition.columns.length;
  const sheet = workbook.addWorksheet(table.title.slice(0, 31), {
    views: [{ rightToLeft: table.locale === 'ar', state: 'frozen', ySplit: 5 }],
  });

  sheet.columns = table.definition.columns.map((column) => ({ width: column.width }));

  const titleRow = sheet.addRow([table.title]);
  titleRow.font = { size: 16, bold: true };
  sheet.mergeCells(1, 1, 1, columnCount);

  const projectRow = sheet.addRow([`${table.metadata.project}: ${table.projectLabel}`]);
  projectRow.font = { size: 10, color: { argb: 'FF475569' } };
  sheet.mergeCells(2, 1, 2, columnCount);

  const generatedRow = sheet.addRow([
    `${table.metadata.generatedAt}: ${table.generatedAt} · ${table.metadata.total}: ${table.rows.length}`,
  ]);
  generatedRow.font = { size: 10, color: { argb: 'FF475569' } };
  sheet.mergeCells(3, 1, 3, columnCount);

  sheet.addRow([]);

  const headerRow = sheet.addRow(table.definition.columns.map((column) => column.header));
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };
    cell.alignment = { vertical: 'middle', wrapText: true };
    cell.border = { bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } } };
  });
  headerRow.height = 22;

  if (table.rows.length === 0) {
    const emptyRow = sheet.addRow([table.metadata.empty]);
    emptyRow.font = { italic: true, color: { argb: 'FF64748B' } };
    sheet.mergeCells(emptyRow.number, 1, emptyRow.number, columnCount);
  } else {
    for (const values of table.rows) {
      const row = sheet.addRow([...values]);
      row.eachCell((cell) => {
        cell.alignment = { vertical: 'top', wrapText: true };
        cell.border = { bottom: { style: 'hair', color: { argb: 'FFE2E8F0' } } };
      });
    }
    sheet.autoFilter = {
      from: { row: 5, column: 1 },
      to: { row: 5 + table.rows.length, column: columnCount },
    };
  }

  sheet.addRow([]);
  const noteRow = sheet.addRow([table.metadata.confidential]);
  noteRow.font = { italic: true, size: 9, color: { argb: 'FF64748B' } };
  sheet.mergeCells(noteRow.number, 1, noteRow.number, columnCount);

  return workbook.xlsx.writeBuffer().then((buffer) => Buffer.from(buffer));
}

function buildHtml(table: ExportTable): string {
  const isRtl = table.locale === 'ar';
  const headerCells = table.definition.columns
    .map((column) => `<th>${escapeHtml(column.header)}</th>`)
    .join('');
  const bodyRows =
    table.rows.length === 0
      ? `<tr><td class="empty" colspan="${table.definition.columns.length}">${escapeHtml(
          table.metadata.empty,
        )}</td></tr>`
      : table.rows
          .map(
            (values) =>
              `<tr>${values.map((value) => `<td>${escapeHtml(value)}</td>`).join('')}</tr>`,
          )
          .join('');

  return `<!doctype html>
<html dir="${isRtl ? 'rtl' : 'ltr'}" lang="${table.locale}">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    color: #0f172a;
    font-family: 'IBM Plex Sans Arabic', 'Noto Sans Arabic', 'Segoe UI', 'Tahoma', 'Arial Unicode MS', sans-serif;
    font-size: 10px;
  }
  header { border-bottom: 2px solid #1e3a5f; padding-bottom: 8px; margin-bottom: 10px; }
  .eyebrow { margin: 0; color: #64748b; font-size: 9px; letter-spacing: 0.08em; text-transform: uppercase; }
  h1 { margin: 2px 0 0; font-size: 18px; color: #1e3a5f; }
  .project { margin: 2px 0 0; color: #334155; font-size: 11px; }
  .meta { display: flex; gap: 24px; margin: 0 0 10px; }
  .meta div { display: flex; flex-direction: column; }
  .meta dt { color: #64748b; font-size: 8px; text-transform: uppercase; letter-spacing: 0.06em; }
  .meta dd { margin: 1px 0 0; font-size: 10px; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  th {
    background: #1e3a5f;
    color: #ffffff;
    font-size: 9px;
    text-align: start;
    padding: 5px 6px;
    border: 1px solid #1e3a5f;
  }
  td { padding: 4px 6px; border: 1px solid #e2e8f0; vertical-align: top; }
  tbody tr:nth-child(even) td { background: #f8fafc; }
  td.empty { text-align: center; color: #64748b; font-style: italic; padding: 14px; }
</style>
</head>
<body>
  <header>
    <p class="eyebrow">P01 Platform</p>
    <h1>${escapeHtml(table.title)}</h1>
    <p class="project">${escapeHtml(table.metadata.project)}: ${escapeHtml(table.projectLabel)}</p>
  </header>
  <dl class="meta">
    <div><dt>${escapeHtml(table.metadata.generatedAt)}</dt><dd>${escapeHtml(table.generatedAt)}</dd></div>
    <div><dt>${escapeHtml(table.metadata.total)}</dt><dd>${table.rows.length}</dd></div>
  </dl>
  <table>
    <thead><tr>${headerCells}</tr></thead>
    <tbody>${bodyRows}</tbody>
  </table>
</body>
</html>`;
}

@Injectable()
export class ExportsService implements OnModuleDestroy {
  private readonly logger = new Logger(ExportsService.name);
  private browserPromise: Promise<Browser> | null = null;

  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async generate(request: ExportRequest): Promise<ExportResult> {
    const project = await getProject(this.db, request.tenantId, request.userId, request.projectId);
    const rows = await this.loadRows(request);
    const table = buildTable(request, `${project.code} — ${project.name}`, rows);
    const buffer =
      request.format === 'xlsx' ? await buildWorkbook(table) : await this.renderPdf(table);

    await recordExportAudit(this.db, request.tenantId, request.userId, request.projectId, {
      resource: request.resource,
      format: request.format,
      locale: request.locale,
      rowCount: rows.length,
    });

    const stamp = new Date().toISOString().slice(0, 10).replaceAll('-', '');
    return {
      buffer,
      filename: `${request.resource}-${sanitizeFilenameSegment(project.code)}-${stamp}.${request.format}`,
      contentType:
        request.format === 'xlsx'
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          : 'application/pdf',
      rowCount: rows.length,
    };
  }

  async onModuleDestroy(): Promise<void> {
    if (!this.browserPromise) {
      return;
    }
    const pending = this.browserPromise;
    this.browserPromise = null;
    try {
      const browser = await pending;
      await browser.close();
    } catch {
      // The renderer never started; nothing to close.
    }
  }

  private async loadRows(
    request: ExportRequest,
  ): Promise<readonly Readonly<Record<string, unknown>>[]> {
    const { db } = this;
    const { tenantId, userId, projectId } = request;

    switch (request.resource) {
      case 'documents': {
        const documents = await collectAll((page, pageSize) =>
          listDocuments(db, tenantId, userId, projectId, {
            page,
            pageSize,
            type: request.documentType,
          }),
        );
        return documents.map((document) => ({ ...document }));
      }
      case 'snags': {
        const snags = await collectAll((page, pageSize) =>
          listSnags(db, tenantId, userId, projectId, { page, pageSize }),
        );
        return snags.map((snag) => ({ ...snag }));
      }
      case 'quality-checks': {
        const checks = await collectAll((page, pageSize) =>
          listQualityChecks(db, tenantId, userId, projectId, { page, pageSize }),
        );
        return checks.map((check) => ({ ...check, checklistCount: check.checklist.length }));
      }
      case 'tasks': {
        const tasks = await collectAll((page, pageSize) =>
          listTasks(db, tenantId, userId, projectId, { page, pageSize }),
        );
        return tasks.map((task) => ({ ...task }));
      }
      default: {
        const exhaustive: never = request.resource;
        throw new Error(`Unsupported export resource: ${String(exhaustive)}`);
      }
    }
  }

  private async renderPdf(table: ExportTable): Promise<Buffer> {
    const browser = await this.getBrowser();
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await page.setContent(buildHtml(table), { waitUntil: 'load' });
      const pdf = await page.pdf({
        format: 'A4',
        landscape: table.definition.columns.length > 6,
        printBackground: true,
        displayHeaderFooter: true,
        headerTemplate: '<div></div>',
        footerTemplate: `<div style="width:100%; padding:0 12mm; font-size:8px; color:#64748b; display:flex; justify-content:space-between; font-family:'Segoe UI', Arial, sans-serif;">
          <span>${escapeHtml(table.metadata.confidential)}</span>
          <span>${escapeHtml(table.metadata.page)} <span class="pageNumber"></span> / <span class="totalPages"></span></span>
        </div>`,
        margin: { top: '14mm', bottom: '16mm', left: '10mm', right: '10mm' },
      });
      return Buffer.from(pdf);
    } finally {
      await context.close();
    }
  }

  private async getBrowser(): Promise<Browser> {
    if (!this.browserPromise) {
      this.browserPromise = chromium.launch({ headless: true }).catch((error: unknown) => {
        this.browserPromise = null;
        this.logger.error(
          'Chromium launch failed for PDF export',
          error instanceof Error ? error.stack : String(error),
        );
        throw new DomainError(
          'EXPORT_RENDERER_UNAVAILABLE',
          'The PDF renderer is not available on this server',
          503,
        );
      });
    }
    return this.browserPromise;
  }
}
