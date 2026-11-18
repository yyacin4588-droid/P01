import { Inject, Injectable } from '@nestjs/common';
import {
  appendAudit,
  getBuildingPassport,
  getDocument,
  getFileRecord,
  getProject,
  listDocuments,
  type AcceptanceRecord,
  type BuildingPassportRecord,
  type DocumentRecord,
  type DocumentVersionRecord,
  type FileRecord,
  type MaintenanceRecord,
  type ProjectRecord,
  type WarrantyRecord,
} from '@p01/db';
import type { ExportLocale } from '@p01/shared';
import { strToU8, zipSync } from 'fflate';
import { buffer as streamToBuffer } from 'node:stream/consumers';
import { DatabaseService } from '../core/database.service.js';
import { StorageService } from '../storage/storage.service.js';
import { PdfRenderer } from '../common/pdf-renderer.service.js';
import {
  archiveLabels,
  archiveValueLabel,
  type ArchiveLabels,
  type ArchiveLocale,
} from './archive-labels.js';

const PAGE_SIZE = 100;
const APP_NAME = 'P01 Platform';
const APP_VERSION = process.env.APP_VERSION ?? '0.1.0';

export interface ArchiveRequest {
  readonly tenantId: string;
  readonly userId: string;
  readonly projectId: string;
  readonly locale: ExportLocale;
}

export interface ArchiveResult {
  readonly buffer: Buffer;
  readonly filename: string;
  readonly contentType: string;
  readonly documentCount: number;
  readonly fileCount: number;
}

interface ArchiveFileEntry {
  readonly documentId: string;
  readonly code: string;
  readonly title: string;
  readonly type: string;
  readonly status: string;
  readonly revision: string;
  readonly fileId: string;
  readonly fileName: string;
  readonly contentType: string;
  readonly sizeBytes: number;
  readonly checksumSha256: string | null;
  readonly path: string;
}

interface SkippedDocument {
  readonly documentId: string;
  readonly code: string;
  readonly title: string;
  readonly reason: string;
}

interface ArchiveManifest {
  readonly generatedAt: string;
  readonly generator: { readonly name: string; readonly version: string };
  readonly tenantId: string;
  readonly projectId: string;
  readonly project: {
    readonly code: string;
    readonly name: string;
    readonly status: string;
    readonly clientName: string | null;
    readonly siteAddress: string | null;
    readonly currency: string;
    readonly plannedStartDate: string | null;
    readonly plannedEndDate: string | null;
  };
  readonly counts: {
    readonly documents: number;
    readonly includedFiles: number;
    readonly skippedFiles: number;
    readonly totalBytes: number;
  };
  readonly structure: BuildingPassportRecord['structure'];
  readonly quality: BuildingPassportRecord['quality'];
  readonly files: readonly ArchiveFileEntry[];
  readonly skipped: readonly SkippedDocument[];
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function sanitizeSegment(value: string, fallback: string): string {
  const cleaned = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned.length > 0 ? cleaned : fallback;
}

function formatDate(value: string | null, locale: ArchiveLocale): string {
  if (!value) {
    return '—';
  }
  const date = new Date(value.length === 10 ? `${value}T00:00:00.000Z` : value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(date);
}

function formatDateTime(value: string, locale: ArchiveLocale): string {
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

function label(
  labels: ArchiveLabels,
  group: keyof ArchiveLabels['labels'],
  value: string,
): string {
  return archiveValueLabel(labels.labels[group], '', value);
}

function documentTypeLabel(labels: ArchiveLabels, value: string): string {
  return archiveValueLabel(labels.labels.documentType, 'type', value);
}

function documentStatusLabel(labels: ArchiveLabels, value: string): string {
  return archiveValueLabel(labels.labels.documentStatus, 'status', value);
}

function documentConfidentialityLabel(labels: ArchiveLabels, value: string): string {
  return archiveValueLabel(labels.labels.documentConfidentiality, 'confidentiality', value);
}

function pageFooter(labels: ArchiveLabels): string {
  return `<div style="width:100%; padding:0 12mm; font-size:8px; color:#64748b; display:flex; justify-content:space-between; font-family:'Segoe UI', Arial, sans-serif;">
    <span>${escapeHtml(labels.confidentiality)}</span>
    <span>${escapeHtml(labels.page)} <span class="pageNumber"></span> / <span class="totalPages"></span></span>
  </div>`;
}

function table(headers: readonly string[], rows: readonly (readonly string[])[]): string {
  const head = headers.map((header) => `<th>${escapeHtml(header)}</th>`).join('');
  const body = rows
    .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
    .join('');
  return `<table><thead><tr>${head}</tr></thead><tbody>${body || `<tr><td colspan="${headers.length}">—</td></tr>`}</tbody></table>`;
}

function buildDoeHtml(
  labels: ArchiveLabels,
  locale: ArchiveLocale,
  project: ProjectRecord,
  passport: BuildingPassportRecord,
  documents: readonly DocumentRecord[],
  generatedAt: string,
): string {
  const acceptanceRows = passport.acceptances.map((acceptance: AcceptanceRecord) => [
    acceptance.reference,
    acceptance.title,
    label(labels, 'acceptanceType', acceptance.type),
    label(labels, 'acceptanceStatus', acceptance.status),
    formatDate(acceptance.plannedDate, locale),
    formatDate(acceptance.actualDate, locale),
  ]);
  const warrantyRows = passport.warranties.map((warranty: WarrantyRecord) => [
    warranty.reference,
    warranty.title,
    label(labels, 'warrantyType', warranty.type),
    label(labels, 'warrantyStatus', warranty.status),
    formatDate(warranty.startDate, locale),
    formatDate(warranty.endDate, locale),
  ]);
  const maintenanceRows = passport.maintenance.map((item: MaintenanceRecord) => [
    item.reference,
    item.title,
    label(labels, 'maintenanceType', item.type),
    label(labels, 'maintenanceStatus', item.status),
    formatDate(item.scheduledDate, locale),
    formatDate(item.completedDate, locale),
  ]);
  const equipmentRows = passport.equipment.map((item) => [
    item.code,
    item.name,
    item.category ?? '—',
    item.location ?? '—',
  ]);
  const documentRows = documents.map((document) => [
    document.code,
    document.title,
    documentTypeLabel(labels, document.type),
    documentStatusLabel(labels, document.status),
    documentConfidentialityLabel(labels, document.confidentiality),
    formatDate(document.issuedAt, locale),
  ]);

  return `<!doctype html>
<html dir="${locale === 'ar' ? 'rtl' : 'ltr'}" lang="${locale}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(labels.doeTitle)} — ${escapeHtml(project.code)}</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 0; font-family: 'Segoe UI', 'IBM Plex Sans Arabic', 'Noto Sans Arabic', Arial, sans-serif; color: #0f172a; font-size: 11px; line-height: 1.5; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  h2 { font-size: 14px; margin: 22px 0 8px; padding-bottom: 4px; border-bottom: 1px solid #cbd5e1; }
  .muted { color: #64748b; }
  .header { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; border-bottom: 2px solid #0f766e; padding-bottom: 12px; }
  .meta { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 24px; margin-top: 12px; }
  .meta div { display: flex; justify-content: space-between; gap: 12px; border-bottom: 1px dotted #e2e8f0; padding-bottom: 3px; }
  .meta dt { color: #64748b; }
  .meta dd { margin: 0; font-weight: 600; text-align: end; }
  .stats { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; margin-top: 12px; }
  .stat { border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px; text-align: center; }
  .stat strong { display: block; font-size: 18px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { border: 1px solid #e2e8f0; padding: 4px 6px; text-align: start; vertical-align: top; }
  th { background: #f1f5f9; font-size: 10px; }
  .badge { display: inline-block; border: 1px solid #cbd5e1; border-radius: 999px; padding: 0 6px; font-size: 9px; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${escapeHtml(labels.doeTitle)}</h1>
      <p class="muted">${escapeHtml(project.code)} — ${escapeHtml(project.name)}</p>
    </div>
    <div class="muted">
      ${escapeHtml(labels.generatedAt)}: ${escapeHtml(formatDateTime(generatedAt, locale))}
    </div>
  </div>

  <dl class="meta">
    <div><dt>${escapeHtml(labels.status)}</dt><dd>${escapeHtml(project.status)}</dd></div>
    <div><dt>${escapeHtml(labels.client)}</dt><dd>${escapeHtml(project.clientName ?? '—')}</dd></div>
    <div><dt>${escapeHtml(labels.address)}</dt><dd>${escapeHtml(project.siteAddress ?? '—')}</dd></div>
    <div><dt>${escapeHtml(labels.currency)}</dt><dd>${escapeHtml(project.currency)}</dd></div>
    <div><dt>${escapeHtml(labels.plannedStart)}</dt><dd>${escapeHtml(formatDate(project.plannedStartDate, locale))}</dd></div>
    <div><dt>${escapeHtml(labels.plannedEnd)}</dt><dd>${escapeHtml(formatDate(project.plannedEndDate, locale))}</dd></div>
  </dl>

  <h2>${escapeHtml(labels.structure)}</h2>
  <div class="stats">
    <div class="stat"><strong>${passport.structure.buildings}</strong>${escapeHtml(labels.buildings)}</div>
    <div class="stat"><strong>${passport.structure.floors}</strong>${escapeHtml(labels.floors)}</div>
    <div class="stat"><strong>${passport.structure.zones}</strong>${escapeHtml(labels.zones)}</div>
    <div class="stat"><strong>${passport.structure.rooms}</strong>${escapeHtml(labels.rooms)}</div>
    <div class="stat"><strong>${passport.structure.lots}</strong>${escapeHtml(labels.lots)}</div>
  </div>

  <h2>${escapeHtml(labels.reception)}</h2>
  ${table(
    [
      labels.reference,
      labels.title,
      labels.type,
      labels.status,
      labels.plannedDate,
      labels.actualDate,
    ],
    acceptanceRows,
  )}

  <h2>${escapeHtml(labels.warranties)}</h2>
  ${table(
    [
      labels.reference,
      labels.title,
      labels.type,
      labels.status,
      labels.startDate,
      labels.endDate,
    ],
    warrantyRows,
  )}

  <h2>${escapeHtml(labels.maintenance)}</h2>
  ${table(
    [
      labels.reference,
      labels.title,
      labels.type,
      labels.status,
      labels.scheduledDate,
      labels.completedDate,
    ],
    maintenanceRows,
  )}

  <h2>${escapeHtml(labels.equipment)}</h2>
  ${table([labels.code, labels.title, labels.category, labels.location], equipmentRows)}

  <h2>${escapeHtml(labels.documentIndex)}</h2>
  ${documents.length === 0 ? `<p class="muted">${escapeHtml(labels.noDocuments)}</p>` : table(
    [
      labels.code,
      labels.title,
      labels.type,
      labels.status,
      labels.confidentiality,
      labels.issuedAt,
    ],
    documentRows,
  )}
</body>
</html>`;
}

function buildArchiveIndexHtml(
  labels: ArchiveLabels,
  locale: ArchiveLocale,
  project: ProjectRecord,
  manifest: ArchiveManifest,
): string {
  const rows = manifest.files.map((file) => {
    const href = encodeURI(file.path);
    return [
      `<a href="${href}">${escapeHtml(file.code)}</a>`,
      escapeHtml(file.title),
      escapeHtml(documentTypeLabel(labels, file.type)),
      escapeHtml(file.revision),
      `<a href="${href}">${escapeHtml(file.fileName)}</a>`,
      `<span dir="ltr">${escapeHtml(file.checksumSha256 ?? '—')}</span>`,
    ];
  });
  const skippedRows = manifest.skipped.map((entry) => [
    escapeHtml(entry.code),
    escapeHtml(entry.title),
    escapeHtml(entry.reason),
  ]);
  return `<!doctype html>
<html dir="${locale === 'ar' ? 'rtl' : 'ltr'}" lang="${locale}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(labels.archiveTitle)} — ${escapeHtml(project.code)}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 32px; font-family: 'Segoe UI', 'IBM Plex Sans Arabic', 'Noto Sans Arabic', Arial, sans-serif; color: #0f172a; background: #f8fafc; font-size: 14px; line-height: 1.55; }
  main { max-width: 1100px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 28px; }
  h1 { font-size: 24px; margin: 0 0 4px; }
  h2 { font-size: 16px; margin: 26px 0 10px; padding-bottom: 5px; border-bottom: 1px solid #cbd5e1; }
  .muted { color: #64748b; }
  .meta { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 24px; margin-top: 14px; }
  .meta div { display: flex; justify-content: space-between; gap: 12px; border-bottom: 1px dotted #e2e8f0; padding-bottom: 4px; }
  .meta dt { color: #64748b; }
  .meta dd { margin: 0; font-weight: 600; }
  .stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-top: 16px; }
  .stat { border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; text-align: center; }
  .stat strong { display: block; font-size: 22px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: start; vertical-align: top; }
  th { background: #f1f5f9; font-size: 12px; }
  a { color: #0f766e; text-decoration: none; }
  a:hover { text-decoration: underline; }
  .callout { margin-top: 16px; border: 1px solid #99f6e4; background: #f0fdfa; border-radius: 8px; padding: 12px; }
  ul { margin: 8px 0 0; padding-inline-start: 20px; }
</style>
</head>
<body>
<main>
  <h1>${escapeHtml(labels.archiveTitle)}</h1>
  <p class="muted">${escapeHtml(project.code)} — ${escapeHtml(project.name)}</p>
  <p class="muted">${escapeHtml(labels.generatedAt)}: ${escapeHtml(formatDateTime(manifest.generatedAt, locale))}</p>

  <dl class="meta">
    <div><dt>${escapeHtml(labels.status)}</dt><dd>${escapeHtml(project.status)}</dd></div>
    <div><dt>${escapeHtml(labels.client)}</dt><dd>${escapeHtml(project.clientName ?? '—')}</dd></div>
    <div><dt>${escapeHtml(labels.address)}</dt><dd>${escapeHtml(project.siteAddress ?? '—')}</dd></div>
    <div><dt>${escapeHtml(labels.currency)}</dt><dd>${escapeHtml(project.currency)}</dd></div>
  </dl>

  <h2>${escapeHtml(labels.archiveSummary)}</h2>
  <div class="stats">
    <div class="stat"><strong>${manifest.counts.documents}</strong>${escapeHtml(labels.totalDocuments)}</div>
    <div class="stat"><strong>${manifest.counts.includedFiles}</strong>${escapeHtml(labels.includedFiles)}</div>
    <div class="stat"><strong>${manifest.counts.skippedFiles}</strong>${escapeHtml(labels.skippedFiles)}</div>
    <div class="stat"><strong>${Math.round(manifest.counts.totalBytes / 1024)}</strong>KB</div>
  </div>

  <div class="callout">
    <ul>
      <li>${escapeHtml(labels.manifestFile)}</li>
      <li>${escapeHtml(labels.doeFile)}</li>
    </ul>
  </div>

  <h2>${escapeHtml(labels.documentIndex)}</h2>
  ${
    rows.length === 0
      ? `<p class="muted">${escapeHtml(labels.noDocuments)}</p>`
      : table(
          [
            labels.code,
            labels.title,
            labels.type,
            labels.revision,
            labels.fileName,
            labels.checksum,
          ],
          rows,
        )
  }

  ${
    skippedRows.length > 0
      ? `<h2>${escapeHtml(labels.skipped)}</h2>${table(
          [labels.code, labels.title, labels.reason],
          skippedRows,
        )}`
      : ''
  }
</main>
</body>
</html>`;
}

@Injectable()
export class ArchiveService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(StorageService) private readonly storage: StorageService,
    @Inject(PdfRenderer) private readonly pdf: PdfRenderer,
  ) {}

  async generateDoe(request: ArchiveRequest): Promise<ArchiveResult> {
    const locale = request.locale as ArchiveLocale;
    const labels = archiveLabels(locale);
    const project = await getProject(
      this.db,
      request.tenantId,
      request.userId,
      request.projectId,
    );
    const passport = await getBuildingPassport(
      this.db,
      request.tenantId,
      request.userId,
      request.projectId,
    );
    const documents = await this.loadDocuments(request);
    const generatedAt = new Date().toISOString();
    const html = buildDoeHtml(labels, locale, project, passport, documents, generatedAt);
    const buffer = await this.pdf.render(html, { footerHtml: pageFooter(labels) });

    await this.audit(request, 'doe.generated', {
      locale,
      documents: documents.length,
      generatedAt,
    });

    return {
      buffer,
      filename: `doe-${sanitizeSegment(project.code, 'project')}-${stamp()}.pdf`,
      contentType: 'application/pdf',
      documentCount: documents.length,
      fileCount: 0,
    };
  }

  async generateArchive(request: ArchiveRequest): Promise<ArchiveResult> {
    const locale = request.locale as ArchiveLocale;
    const labels = archiveLabels(locale);
    const project = await getProject(
      this.db,
      request.tenantId,
      request.userId,
      request.projectId,
    );
    const passport = await getBuildingPassport(
      this.db,
      request.tenantId,
      request.userId,
      request.projectId,
    );
    const documents = await this.loadDocuments(request);

    const generatedAt = new Date().toISOString();
    const files: ArchiveFileEntry[] = [];
    const skipped: SkippedDocument[] = [];
    const zipEntries: Record<string, Uint8Array> = {};
    let totalBytes = 0;

    for (const document of documents) {
      if (!document.currentVersionId) {
        skipped.push({
          documentId: document.id,
          code: document.code,
          title: document.title,
          reason: 'No current version',
        });
        continue;
      }
      const detail = await getDocument(
        this.db,
        request.tenantId,
        request.userId,
        request.projectId,
        document.id,
      );
      const version = detail.currentVersion;
      if (!version) {
        skipped.push({
          documentId: document.id,
          code: document.code,
          title: document.title,
          reason: 'Current version missing',
        });
        continue;
      }
      const file = await this.loadFile(request, version);
      if (!file) {
        skipped.push({
          documentId: document.id,
          code: document.code,
          title: document.title,
          reason: 'File record missing',
        });
        continue;
      }
      if (file.scanStatus !== 'clean') {
        skipped.push({
          documentId: document.id,
          code: document.code,
          title: document.title,
          reason: `Scan status: ${file.scanStatus}`,
        });
        continue;
      }

      const path = [
        'documents',
        sanitizeSegment(document.code, 'document'),
        `${sanitizeSegment(version.revision, 'rev')}-${sanitizeSegment(file.originalName, 'file')}`,
      ].join('/');
      const stream = await this.storage.getObject(file.storageKey);
      const bytes = await streamToBuffer(stream);
      zipEntries[path] = new Uint8Array(bytes);
      totalBytes += bytes.byteLength;
      files.push({
        documentId: document.id,
        code: document.code,
        title: document.title,
        type: document.type,
        status: document.status,
        revision: version.revision,
        fileId: file.id,
        fileName: file.originalName,
        contentType: file.contentType,
        sizeBytes: file.sizeBytes,
        checksumSha256: file.checksumSha256,
        path,
      });
    }

    const manifest: ArchiveManifest = {
      generatedAt,
      generator: { name: APP_NAME, version: APP_VERSION },
      tenantId: request.tenantId,
      projectId: request.projectId,
      project: {
        code: project.code,
        name: project.name,
        status: project.status,
        clientName: project.clientName,
        siteAddress: project.siteAddress,
        currency: project.currency,
        plannedStartDate: project.plannedStartDate,
        plannedEndDate: project.plannedEndDate,
      },
      counts: {
        documents: documents.length,
        includedFiles: files.length,
        skippedFiles: skipped.length,
        totalBytes,
      },
      structure: passport.structure,
      quality: passport.quality,
      files,
      skipped,
    };

    const doePdf = await this.pdf.render(
      buildDoeHtml(labels, locale, project, passport, documents, generatedAt),
      { footerHtml: pageFooter(labels) },
    );

    zipEntries['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2));
    zipEntries['index.html'] = strToU8(buildArchiveIndexHtml(labels, locale, project, manifest));
    zipEntries['doe.pdf'] = new Uint8Array(doePdf);

    const zipped = zipSync(zipEntries, { level: 6 });
    const buffer = Buffer.from(zipped);

    await this.audit(request, 'archive.generated', {
      locale,
      documents: documents.length,
      files: files.length,
      skipped: skipped.length,
      totalBytes,
      generatedAt,
    });

    return {
      buffer,
      filename: `archive-${sanitizeSegment(project.code, 'project')}-${stamp()}.zip`,
      contentType: 'application/zip',
      documentCount: documents.length,
      fileCount: files.length,
    };
  }

  private async loadDocuments(request: ArchiveRequest): Promise<readonly DocumentRecord[]> {
    const items: DocumentRecord[] = [];
    let page = 1;
    for (;;) {
      const result = await listDocuments(
        this.db,
        request.tenantId,
        request.userId,
        request.projectId,
        { page, pageSize: PAGE_SIZE },
      );
      items.push(...result.items);
      if (items.length >= result.total || result.items.length === 0) {
        return items;
      }
      page += 1;
    }
  }

  private async loadFile(
    request: ArchiveRequest,
    version: DocumentVersionRecord,
  ): Promise<FileRecord | null> {
    try {
      return await getFileRecord(
        this.db,
        request.tenantId,
        request.userId,
        request.projectId,
        version.fileId,
      );
    } catch {
      return null;
    }
  }

  private async audit(
    request: ArchiveRequest,
    action: string,
    after: Record<string, unknown>,
  ): Promise<void> {
    await this.db.withTenant(request.tenantId, request.userId, async (tx) => {
      await appendAudit(tx, {
        tenantId: request.tenantId,
        projectId: request.projectId,
        actorUserId: request.userId,
        action,
        resourceType: 'archive',
        resourceId: request.projectId,
        after,
      });
    });
  }
}

function stamp(): string {
  return new Date().toISOString().slice(0, 10).replaceAll('-', '');
}
