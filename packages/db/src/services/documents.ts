import {
  DomainError,
  newId,
  type CorrespondenceDirection,
  type DocumentConfidentiality,
  type DocumentStatus,
  type DocumentType,
  type FileScanStatus,
  type VisaDecision,
} from '@p01/shared';
import { and, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import type { AppTransaction, Database } from '../database';
import { documentVersions, documentVisas, documents, files } from '../schema';
import { appendAudit } from './audit';
import { createNotification } from './notifications';
import { isUniqueViolation, loadProjectRow } from './projects';

export interface CreateDocumentInput {
  readonly code: string;
  readonly title: string;
  readonly description?: string | null;
  readonly type?: DocumentType;
  readonly confidentiality?: DocumentConfidentiality;
  readonly discipline?: string | null;
  readonly category?: string | null;
  readonly planType?: string | null;
  readonly direction?: CorrespondenceDirection | null;
  readonly counterparty?: string | null;
  readonly reference?: string | null;
  readonly correspondenceDate?: Date | null;
  readonly buildingId?: string | null;
  readonly lotId?: string | null;
  readonly issuedAt?: Date | null;
}

export interface UpdateDocumentInput {
  readonly code?: string;
  readonly title?: string;
  readonly description?: string | null;
  readonly type?: DocumentType;
  readonly status?: DocumentStatus;
  readonly confidentiality?: DocumentConfidentiality;
  readonly discipline?: string | null;
  readonly category?: string | null;
  readonly planType?: string | null;
  readonly direction?: CorrespondenceDirection | null;
  readonly counterparty?: string | null;
  readonly reference?: string | null;
  readonly correspondenceDate?: Date | null;
  readonly buildingId?: string | null;
  readonly lotId?: string | null;
  readonly issuedAt?: Date | null;
}

export interface DocumentRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly code: string;
  readonly title: string;
  readonly description: string | null;
  readonly type: DocumentType;
  readonly status: DocumentStatus;
  readonly confidentiality: DocumentConfidentiality;
  readonly discipline: string | null;
  readonly category: string | null;
  readonly planType: string | null;
  readonly direction: CorrespondenceDirection | null;
  readonly counterparty: string | null;
  readonly reference: string | null;
  readonly correspondenceDate: string | null;
  readonly buildingId: string | null;
  readonly lotId: string | null;
  readonly issuedAt: string | null;
  readonly currentVersionId: string | null;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface FileRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly storageKey: string;
  readonly originalName: string;
  readonly contentType: string;
  readonly sizeBytes: number;
  readonly checksumSha256: string | null;
  readonly scanStatus: FileScanStatus;
  readonly scanMessage: string | null;
  readonly scannedAt: string | null;
  readonly uploadedBy: string | null;
  readonly createdAt: string;
}

export interface DocumentVersionRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly documentId: string;
  readonly fileId: string;
  readonly revision: string;
  readonly notes: string | null;
  readonly isCurrent: boolean;
  readonly createdBy: string | null;
  readonly createdAt: string;
}

export interface DocumentVisaRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly documentId: string;
  readonly documentVersionId: string;
  readonly decision: VisaDecision;
  readonly comment: string | null;
  readonly fileChecksumSha256: string | null;
  readonly decidedBy: string | null;
  readonly decidedAt: string;
  readonly createdAt: string;
}

export interface DocumentDetail extends DocumentRecord {
  readonly currentVersion: DocumentVersionRecord | null;
  readonly versions: readonly DocumentVersionRecord[];
  readonly visas: readonly DocumentVisaRecord[];
}

export interface ListDocumentsOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly type?: DocumentType;
  readonly status?: DocumentStatus;
  readonly confidentiality?: DocumentConfidentiality;
  readonly buildingId?: string;
  readonly lotId?: string;
  readonly search?: string;
  readonly missingVersion?: boolean;
}

export interface DocumentPage {
  readonly items: readonly DocumentRecord[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
}

export interface CreateFileRecordInput {
  readonly tenantId: string;
  readonly projectId: string;
  readonly userId: string;
  readonly storageKey: string;
  readonly originalName: string;
  readonly contentType: string;
  readonly sizeBytes: number;
}

export interface MarkFileScanInput {
  readonly scanStatus: Extract<FileScanStatus, 'clean' | 'infected' | 'failed'>;
  readonly scanMessage?: string | null;
  readonly checksumSha256?: string | null;
}

export interface CreateDocumentVersionInput {
  readonly fileId: string;
  readonly revision: string;
  readonly notes?: string | null;
}

export interface CreateDocumentVisaInput {
  readonly documentVersionId: string;
  readonly decision: VisaDecision;
  readonly comment?: string | null;
}

type DocumentRow = typeof documents.$inferSelect;
type FileRow = typeof files.$inferSelect;
type DocumentVersionRow = typeof documentVersions.$inferSelect;
type DocumentVisaRow = typeof documentVisas.$inferSelect;

function mapDocument(row: DocumentRow): DocumentRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    code: row.code,
    title: row.title,
    description: row.description,
    type: row.type,
    status: row.status,
    confidentiality: row.confidentiality,
    discipline: row.discipline,
    category: row.category,
    planType: row.planType,
    direction: row.direction,
    counterparty: row.counterparty,
    reference: row.reference,
    correspondenceDate: row.correspondenceDate?.toISOString() ?? null,
    buildingId: row.buildingId,
    lotId: row.lotId,
    issuedAt: row.issuedAt?.toISOString() ?? null,
    currentVersionId: row.currentVersionId,
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapFile(row: FileRow): FileRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    storageKey: row.storageKey,
    originalName: row.originalName,
    contentType: row.contentType,
    sizeBytes: row.sizeBytes,
    checksumSha256: row.checksumSha256,
    scanStatus: row.scanStatus,
    scanMessage: row.scanMessage,
    scannedAt: row.scannedAt?.toISOString() ?? null,
    uploadedBy: row.uploadedBy,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapVersion(row: DocumentVersionRow): DocumentVersionRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    documentId: row.documentId,
    fileId: row.fileId,
    revision: row.revision,
    notes: row.notes,
    isCurrent: row.isCurrent,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapVisa(row: DocumentVisaRow): DocumentVisaRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    documentId: row.documentId,
    documentVersionId: row.documentVersionId,
    decision: row.decision,
    comment: row.comment,
    fileChecksumSha256: row.fileChecksumSha256,
    decidedBy: row.decidedBy,
    decidedAt: row.decidedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

export async function loadDocumentRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  documentId: string,
): Promise<DocumentRow> {
  const [document] = await tx
    .select()
    .from(documents)
    .where(
      and(
        eq(documents.tenantId, tenantId),
        eq(documents.projectId, projectId),
        eq(documents.id, documentId),
        isNull(documents.deletedAt),
      ),
    )
    .limit(1);
  if (!document) {
    throw new DomainError('DOCUMENT_NOT_FOUND', 'Document not found', 404);
  }
  return document;
}

export async function loadFileRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  fileId: string,
): Promise<FileRow> {
  const [file] = await tx
    .select()
    .from(files)
    .where(
      and(
        eq(files.tenantId, tenantId),
        eq(files.projectId, projectId),
        eq(files.id, fileId),
        isNull(files.deletedAt),
      ),
    )
    .limit(1);
  if (!file) {
    throw new DomainError('FILE_NOT_FOUND', 'File not found', 404);
  }
  return file;
}

export async function createDocument(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateDocumentInput,
): Promise<DocumentRecord> {
  const documentId = newId();
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      await tx.insert(documents).values({
        id: documentId,
        tenantId,
        projectId,
        code: input.code,
        title: input.title,
        description: input.description ?? null,
        type: input.type ?? 'other',
        status: 'draft',
        confidentiality: input.confidentiality ?? 'internal',
        discipline: input.discipline ?? null,
        category: input.category ?? null,
        planType: input.planType ?? null,
        direction: input.direction ?? null,
        counterparty: input.counterparty ?? null,
        reference: input.reference ?? null,
        correspondenceDate: input.correspondenceDate ?? null,
        buildingId: input.buildingId ?? null,
        lotId: input.lotId ?? null,
        issuedAt: input.issuedAt ?? null,
        createdBy: userId,
        updatedBy: userId,
      });

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'document.created',
        resourceType: 'document',
        resourceId: documentId,
        after: {
          code: input.code,
          title: input.title,
          type: input.type ?? 'other',
          confidentiality: input.confidentiality ?? 'internal',
        },
      });

      const document = await loadDocumentRow(tx, tenantId, projectId, documentId);
      return mapDocument(document);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'documents_tenant_project_code_uq')) {
      throw new DomainError('DOCUMENT_CODE_TAKEN', 'Document code is already in use', 409);
    }
    throw error;
  }
}

export async function listDocuments(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: ListDocumentsOptions,
): Promise<DocumentPage> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);

    const conditions = [
      eq(documents.tenantId, tenantId),
      eq(documents.projectId, projectId),
      isNull(documents.deletedAt),
    ];
    if (options.type) {
      conditions.push(eq(documents.type, options.type));
    }
    if (options.status) {
      conditions.push(eq(documents.status, options.status));
    }
    if (options.confidentiality) {
      conditions.push(eq(documents.confidentiality, options.confidentiality));
    }
    if (options.buildingId) {
      conditions.push(eq(documents.buildingId, options.buildingId));
    }
    if (options.lotId) {
      conditions.push(eq(documents.lotId, options.lotId));
    }
    if (options.missingVersion) {
      conditions.push(isNull(documents.currentVersionId));
    }
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(ilike(documents.code, pattern), ilike(documents.title, pattern));
      if (search) {
        conditions.push(search);
      }
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;

    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(documents)
        .where(where)
        .orderBy(desc(documents.createdAt), desc(documents.id))
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(documents)
        .where(where),
    ]);

    return {
      items: rows.map(mapDocument),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function getDocument(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  documentId: string,
): Promise<DocumentDetail> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const document = await loadDocumentRow(tx, tenantId, projectId, documentId);
    const [versionRows, visaRows] = await Promise.all([
      tx
        .select()
        .from(documentVersions)
        .where(
          and(
            eq(documentVersions.tenantId, tenantId),
            eq(documentVersions.projectId, projectId),
            eq(documentVersions.documentId, documentId),
            isNull(documentVersions.deletedAt),
          ),
        )
        .orderBy(desc(documentVersions.createdAt), desc(documentVersions.id)),
      tx
        .select()
        .from(documentVisas)
        .where(
          and(
            eq(documentVisas.tenantId, tenantId),
            eq(documentVisas.projectId, projectId),
            eq(documentVisas.documentId, documentId),
            isNull(documentVisas.deletedAt),
          ),
        )
        .orderBy(desc(documentVisas.decidedAt), desc(documentVisas.id)),
    ]);

    const versions = versionRows.map(mapVersion);
    return {
      ...mapDocument(document),
      currentVersion: versions.find((version) => version.id === document.currentVersionId) ?? null,
      versions,
      visas: visaRows.map(mapVisa),
    };
  });
}

export async function updateDocument(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  documentId: string,
  input: UpdateDocumentInput,
): Promise<DocumentRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const before = await loadDocumentRow(tx, tenantId, projectId, documentId);
      if (before.status === 'archived') {
        throw new DomainError('DOCUMENT_ARCHIVED', 'Archived documents cannot be modified', 409);
      }

      const values: Partial<typeof documents.$inferInsert> = { updatedBy: userId };
      if (input.code !== undefined) values.code = input.code;
      if (input.title !== undefined) values.title = input.title;
      if (input.description !== undefined) values.description = input.description;
      if (input.type !== undefined) values.type = input.type;
      if (input.status !== undefined) values.status = input.status;
      if (input.confidentiality !== undefined) values.confidentiality = input.confidentiality;
      if (input.discipline !== undefined) values.discipline = input.discipline;
      if (input.category !== undefined) values.category = input.category;
      if (input.planType !== undefined) values.planType = input.planType;
      if (input.direction !== undefined) values.direction = input.direction;
      if (input.counterparty !== undefined) values.counterparty = input.counterparty;
      if (input.reference !== undefined) values.reference = input.reference;
      if (input.correspondenceDate !== undefined) {
        values.correspondenceDate = input.correspondenceDate;
      }
      if (input.buildingId !== undefined) values.buildingId = input.buildingId;
      if (input.lotId !== undefined) values.lotId = input.lotId;
      if (input.issuedAt !== undefined) values.issuedAt = input.issuedAt;

      const resultingType = input.type ?? before.type;
      const resultingDirection = input.direction !== undefined ? input.direction : before.direction;
      if (resultingType === 'correspondence' && !resultingDirection) {
        throw new DomainError(
          'DOCUMENT_DIRECTION_REQUIRED',
          'Correspondence documents require a direction',
          400,
        );
      }

      const [after] = await tx
        .update(documents)
        .set(values)
        .where(
          and(
            eq(documents.tenantId, tenantId),
            eq(documents.projectId, projectId),
            eq(documents.id, documentId),
          ),
        )
        .returning();
      if (!after) {
        throw new DomainError('DOCUMENT_NOT_FOUND', 'Document not found', 404);
      }

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'document.updated',
        resourceType: 'document',
        resourceId: documentId,
        before: mapDocument(before) as unknown as Record<string, unknown>,
        after: mapDocument(after) as unknown as Record<string, unknown>,
      });

      return mapDocument(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'documents_tenant_project_code_uq')) {
      throw new DomainError('DOCUMENT_CODE_TAKEN', 'Document code is already in use', 409);
    }
    throw error;
  }
}

export async function archiveDocument(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  documentId: string,
  reason?: string | null,
): Promise<DocumentRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadDocumentRow(tx, tenantId, projectId, documentId);
    const [after] = await tx
      .update(documents)
      .set({ status: 'archived', updatedBy: userId })
      .where(
        and(
          eq(documents.tenantId, tenantId),
          eq(documents.projectId, projectId),
          eq(documents.id, documentId),
        ),
      )
      .returning();
    if (!after) {
      throw new DomainError('DOCUMENT_NOT_FOUND', 'Document not found', 404);
    }

    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'document.archived',
      resourceType: 'document',
      resourceId: documentId,
      before: { status: before.status },
      after: { status: 'archived', reason: reason ?? null },
    });

    return mapDocument(after);
  });
}

export async function createFileRecord(
  db: Database,
  input: CreateFileRecordInput,
): Promise<FileRecord> {
  const fileId = newId();
  try {
    return await db.withTenant(input.tenantId, input.userId, async (tx) => {
      await loadProjectRow(tx, input.tenantId, input.projectId);
      await tx.insert(files).values({
        id: fileId,
        tenantId: input.tenantId,
        projectId: input.projectId,
        storageKey: input.storageKey,
        originalName: input.originalName,
        contentType: input.contentType,
        sizeBytes: input.sizeBytes,
        scanStatus: 'pending_upload',
        uploadedBy: input.userId,
        createdBy: input.userId,
        updatedBy: input.userId,
      });

      await appendAudit(tx, {
        tenantId: input.tenantId,
        projectId: input.projectId,
        actorUserId: input.userId,
        action: 'file.upload_initialized',
        resourceType: 'file',
        resourceId: fileId,
        after: {
          originalName: input.originalName,
          contentType: input.contentType,
          sizeBytes: input.sizeBytes,
        },
      });

      const [file] = await tx.select().from(files).where(eq(files.id, fileId)).limit(1);
      if (!file) {
        throw new DomainError('FILE_NOT_FOUND', 'File not found', 404);
      }
      return mapFile(file);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'files_tenant_storage_key_uq')) {
      throw new DomainError('FILE_STORAGE_KEY_TAKEN', 'File storage key is already in use', 409);
    }
    throw error;
  }
}

export async function getFileRecord(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  fileId: string,
): Promise<FileRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const file = await loadFileRow(tx, tenantId, projectId, fileId);
    return mapFile(file);
  });
}

export async function markFileScanResult(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  fileId: string,
  input: MarkFileScanInput,
): Promise<FileRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadFileRow(tx, tenantId, projectId, fileId);
    const values: Partial<typeof files.$inferInsert> = {
      scanStatus: input.scanStatus,
      scanMessage: input.scanMessage ?? null,
      scannedAt: new Date(),
      updatedBy: userId,
    };
    if (input.checksumSha256 !== undefined) {
      values.checksumSha256 = input.checksumSha256;
    }

    const [after] = await tx
      .update(files)
      .set(values)
      .where(
        and(eq(files.tenantId, tenantId), eq(files.projectId, projectId), eq(files.id, fileId)),
      )
      .returning();
    if (!after) {
      throw new DomainError('FILE_NOT_FOUND', 'File not found', 404);
    }

    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'file.scanned',
      resourceType: 'file',
      resourceId: fileId,
      before: { scanStatus: before.scanStatus },
      after: {
        scanStatus: after.scanStatus,
        checksumSha256: after.checksumSha256,
        scanMessage: after.scanMessage,
      },
    });

    return mapFile(after);
  });
}

export async function createDocumentVersion(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  documentId: string,
  input: CreateDocumentVersionInput,
): Promise<DocumentVersionRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const document = await loadDocumentRow(tx, tenantId, projectId, documentId);
      if (document.status === 'archived') {
        throw new DomainError('DOCUMENT_ARCHIVED', 'Archived documents cannot be modified', 409);
      }

      const file = await loadFileRow(tx, tenantId, projectId, input.fileId);
      if (file.scanStatus !== 'clean') {
        throw new DomainError(
          'FILE_NOT_CLEAN',
          'The file must pass the antivirus scan before it can be attached',
          409,
        );
      }

      const [existingFileVersion] = await tx
        .select({ id: documentVersions.id })
        .from(documentVersions)
        .where(
          and(
            eq(documentVersions.tenantId, tenantId),
            eq(documentVersions.fileId, input.fileId),
            isNull(documentVersions.deletedAt),
          ),
        )
        .limit(1);
      if (existingFileVersion) {
        throw new DomainError(
          'FILE_ALREADY_LINKED',
          'This file is already linked to a version',
          409,
        );
      }

      const [existingRevision] = await tx
        .select({ id: documentVersions.id })
        .from(documentVersions)
        .where(
          and(
            eq(documentVersions.tenantId, tenantId),
            eq(documentVersions.documentId, documentId),
            sql`lower(${documentVersions.revision}) = lower(${input.revision})`,
            isNull(documentVersions.deletedAt),
          ),
        )
        .limit(1);
      if (existingRevision) {
        throw new DomainError('REVISION_TAKEN', 'This revision already exists', 409);
      }

      await tx
        .update(documentVersions)
        .set({ isCurrent: false, updatedBy: userId })
        .where(
          and(
            eq(documentVersions.tenantId, tenantId),
            eq(documentVersions.documentId, documentId),
            eq(documentVersions.isCurrent, true),
            isNull(documentVersions.deletedAt),
          ),
        );

      const versionId = newId();
      await tx.insert(documentVersions).values({
        id: versionId,
        tenantId,
        projectId,
        documentId,
        fileId: input.fileId,
        revision: input.revision,
        notes: input.notes ?? null,
        isCurrent: true,
        createdBy: userId,
        updatedBy: userId,
      });

      await tx
        .update(documents)
        .set({ currentVersionId: versionId, status: 'in_review', updatedBy: userId })
        .where(
          and(
            eq(documents.tenantId, tenantId),
            eq(documents.projectId, projectId),
            eq(documents.id, documentId),
          ),
        );

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'document.version_created',
        resourceType: 'document',
        resourceId: documentId,
        after: {
          versionId,
          revision: input.revision,
          fileId: input.fileId,
          checksumSha256: file.checksumSha256,
        },
      });

      const [version] = await tx
        .select()
        .from(documentVersions)
        .where(eq(documentVersions.id, versionId))
        .limit(1);
      if (!version) {
        throw new DomainError('DOCUMENT_VERSION_NOT_FOUND', 'Document version not found', 404);
      }
      return mapVersion(version);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'document_versions_tenant_file_uq')) {
      throw new DomainError('FILE_ALREADY_LINKED', 'This file is already linked to a version', 409);
    }
    if (isUniqueViolation(error, 'document_versions_tenant_document_revision_uq')) {
      throw new DomainError('REVISION_TAKEN', 'This revision already exists', 409);
    }
    throw error;
  }
}

export async function listDocumentVersions(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  documentId: string,
): Promise<readonly DocumentVersionRecord[]> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadDocumentRow(tx, tenantId, projectId, documentId);
    const rows = await tx
      .select()
      .from(documentVersions)
      .where(
        and(
          eq(documentVersions.tenantId, tenantId),
          eq(documentVersions.projectId, projectId),
          eq(documentVersions.documentId, documentId),
          isNull(documentVersions.deletedAt),
        ),
      )
      .orderBy(desc(documentVersions.createdAt), desc(documentVersions.id));
    return rows.map(mapVersion);
  });
}

export async function createDocumentVisa(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  documentId: string,
  input: CreateDocumentVisaInput,
): Promise<DocumentVisaRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const document = await loadDocumentRow(tx, tenantId, projectId, documentId);
      if (document.status === 'archived') {
        throw new DomainError('DOCUMENT_ARCHIVED', 'Archived documents cannot be modified', 409);
      }

      const [version] = await tx
        .select()
        .from(documentVersions)
        .where(
          and(
            eq(documentVersions.tenantId, tenantId),
            eq(documentVersions.projectId, projectId),
            eq(documentVersions.documentId, documentId),
            eq(documentVersions.id, input.documentVersionId),
            isNull(documentVersions.deletedAt),
          ),
        )
        .limit(1);
      if (!version) {
        throw new DomainError('DOCUMENT_VERSION_NOT_FOUND', 'Document version not found', 404);
      }

      const file = await loadFileRow(tx, tenantId, projectId, version.fileId);
      if (file.scanStatus !== 'clean') {
        throw new DomainError(
          'FILE_NOT_CLEAN',
          'The file must pass the antivirus scan before it can be approved',
          409,
        );
      }

      const [existingVisa] = await tx
        .select({ id: documentVisas.id })
        .from(documentVisas)
        .where(
          and(
            eq(documentVisas.tenantId, tenantId),
            eq(documentVisas.documentVersionId, input.documentVersionId),
            isNull(documentVisas.deletedAt),
          ),
        )
        .limit(1);
      if (existingVisa) {
        throw new DomainError(
          'VISA_ALREADY_RECORDED',
          'A visa has already been recorded for this version',
          409,
        );
      }

      const visaId = newId();
      await tx.insert(documentVisas).values({
        id: visaId,
        tenantId,
        projectId,
        documentId,
        documentVersionId: input.documentVersionId,
        decision: input.decision,
        comment: input.comment ?? null,
        fileChecksumSha256: file.checksumSha256,
        decidedBy: userId,
        decidedAt: new Date(),
        createdBy: userId,
        updatedBy: userId,
      });

      const nextStatus: DocumentStatus = input.decision === 'rejected' ? 'rejected' : 'approved';
      await tx
        .update(documents)
        .set({ status: nextStatus, updatedBy: userId })
        .where(
          and(
            eq(documents.tenantId, tenantId),
            eq(documents.projectId, projectId),
            eq(documents.id, documentId),
          ),
        );

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'document.visa_recorded',
        resourceType: 'document',
        resourceId: documentId,
        after: {
          visaId,
          documentVersionId: input.documentVersionId,
          decision: input.decision,
          checksumSha256: file.checksumSha256,
          status: nextStatus,
        },
      });

      if (document.createdBy && document.createdBy !== userId) {
        await createNotification(tx, {
          tenantId,
          userId: document.createdBy,
          projectId,
          type: 'document.visa_recorded',
          data: {
            documentId,
            documentTitle: document.title,
            decision: input.decision,
            documentVersionId: input.documentVersionId,
          },
          severity: input.decision === 'rejected' ? 'warning' : 'info',
          actorUserId: userId,
        });
      }

      const [visa] = await tx
        .select()
        .from(documentVisas)
        .where(eq(documentVisas.id, visaId))
        .limit(1);
      if (!visa) {
        throw new DomainError('DOCUMENT_VISA_NOT_FOUND', 'Document visa not found', 404);
      }
      return mapVisa(visa);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'document_visas_tenant_version_uq')) {
      throw new DomainError(
        'VISA_ALREADY_RECORDED',
        'A visa has already been recorded for this version',
        409,
      );
    }
    throw error;
  }
}

export async function listDocumentVisas(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  documentId: string,
): Promise<readonly DocumentVisaRecord[]> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadDocumentRow(tx, tenantId, projectId, documentId);
    const rows = await tx
      .select()
      .from(documentVisas)
      .where(
        and(
          eq(documentVisas.tenantId, tenantId),
          eq(documentVisas.projectId, projectId),
          eq(documentVisas.documentId, documentId),
          isNull(documentVisas.deletedAt),
        ),
      )
      .orderBy(desc(documentVisas.decidedAt), desc(documentVisas.id));
    return rows.map(mapVisa);
  });
}
