import { Inject, Injectable } from '@nestjs/common';
import { createFileRecord, getFileRecord, markFileScanResult, type FileRecord } from '@p01/db';
import type { DocumentUploadCompleteInput, InitFileUploadInput } from '@p01/schemas';
import { DomainError, MAX_UPLOAD_SIZE_BYTES, newId } from '@p01/shared';
import { DatabaseService } from '../core/database.service.js';
import { StorageService } from '../storage/storage.service.js';
import { VirusScannerService } from '../storage/virus-scanner.service.js';
import { inspectFileSignature } from './file-signature.js';

const UPLOAD_TTL_SECONDS = 900;
const DOWNLOAD_TTL_SECONDS = 300;
const SIGNATURE_PREFIX_BYTES = 512;

export interface InitializedUpload {
  readonly file: FileRecord;
  readonly upload: {
    readonly url: string;
    readonly method: 'PUT';
    readonly headers: Record<string, string>;
    readonly expiresAt: string;
  };
}

function sanitizeFileName(originalName: string): string {
  const base = originalName.replace(/\\/g, '/').split('/').pop() ?? 'file';
  const cleaned = base
    .replace(/[^\p{L}\p{N}._() -]+/gu, '_')
    .replace(/^\.+/, '')
    .slice(0, 180);
  return cleaned.length > 0 ? cleaned : 'file';
}

@Injectable()
export class FilesService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(StorageService) private readonly storage: StorageService,
    @Inject(VirusScannerService) private readonly scanner: VirusScannerService,
  ) {}

  async initializeUpload(
    tenantId: string,
    userId: string,
    projectId: string,
    input: InitFileUploadInput,
  ): Promise<InitializedUpload> {
    const storageKey = `tenant/${tenantId}/project/${projectId}/files/${newId()}/${sanitizeFileName(
      input.originalName,
    )}`;
    const file = await createFileRecord(this.db, {
      tenantId,
      projectId,
      userId,
      storageKey,
      originalName: input.originalName,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
    });
    const upload = await this.storage.createUploadUrl(storageKey, {
      contentType: input.contentType,
      maxSizeBytes: Math.min(input.sizeBytes, MAX_UPLOAD_SIZE_BYTES),
      expiresInSeconds: UPLOAD_TTL_SECONDS,
    });
    return { file, upload };
  }

  async completeUpload(
    tenantId: string,
    userId: string,
    projectId: string,
    fileId: string,
    input: DocumentUploadCompleteInput,
  ): Promise<FileRecord> {
    const file = await getFileRecord(this.db, tenantId, userId, projectId, fileId);
    if (file.scanStatus === 'clean' || file.scanStatus === 'infected') {
      return file;
    }

    const head = await this.storage.headObject(file.storageKey);
    if (!head) {
      throw new DomainError('FILE_UPLOAD_INCOMPLETE', 'The file has not been uploaded yet', 409, {
        fileId,
      });
    }
    if (head.sizeBytes !== file.sizeBytes) {
      throw new DomainError(
        'FILE_UPLOAD_INCOMPLETE',
        'The uploaded file size does not match the declared size',
        409,
        { fileId, declaredSizeBytes: file.sizeBytes, uploadedSizeBytes: head.sizeBytes },
      );
    }

    const checksumSha256 = await this.storage.hashObject(file.storageKey);
    if (
      input.checksumSha256 &&
      input.checksumSha256.toLowerCase() !== checksumSha256.toLowerCase()
    ) {
      throw new DomainError(
        'FILE_CHECKSUM_MISMATCH',
        'The uploaded file checksum does not match the declared checksum',
        409,
        { fileId, computedChecksumSha256: checksumSha256 },
      );
    }

    const prefix = await this.storage.readPrefix(file.storageKey, SIGNATURE_PREFIX_BYTES);
    const signature = inspectFileSignature(prefix, {
      contentType: file.contentType,
      originalName: file.originalName,
    });
    if (!signature.ok) {
      await markFileScanResult(this.db, tenantId, userId, projectId, fileId, {
        scanStatus: 'failed',
        scanMessage: `File signature rejected: ${signature.reason}`,
        checksumSha256,
      });
      throw new DomainError(
        'FILE_TYPE_MISMATCH',
        'The uploaded file content does not match its declared type',
        415,
        {
          fileId,
          declaredContentType: file.contentType,
          detectedType: signature.detected,
        },
      );
    }

    const source = await this.storage.getObject(file.storageKey);
    const scan = await this.scanner.scan(source);

    return markFileScanResult(this.db, tenantId, userId, projectId, fileId, {
      scanStatus: scan.status,
      scanMessage: scan.message,
      checksumSha256,
    });
  }

  async getDownloadUrl(
    tenantId: string,
    userId: string,
    projectId: string,
    fileId: string,
  ): Promise<{ url: string; method: 'GET'; expiresAt: string }> {
    const file = await getFileRecord(this.db, tenantId, userId, projectId, fileId);
    if (file.scanStatus !== 'clean') {
      throw new DomainError('FILE_NOT_CLEAN', 'The file has not passed the antivirus scan', 409, {
        fileId,
        scanStatus: file.scanStatus,
      });
    }
    return this.storage.createDownloadUrl(file.storageKey, {
      expiresInSeconds: DOWNLOAD_TTL_SECONDS,
      downloadName: file.originalName,
    });
  }
}
