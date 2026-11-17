import type { Readable } from 'node:stream';

export interface PresignedUpload {
  readonly url: string;
  readonly method: 'PUT';
  readonly headers: Record<string, string>;
  readonly expiresAt: string;
}

export interface PresignedDownload {
  readonly url: string;
  readonly method: 'GET';
  readonly expiresAt: string;
}

export interface StorageObjectHead {
  readonly sizeBytes: number;
  readonly contentType: string | null;
}

export interface CreateUploadUrlOptions {
  readonly contentType: string;
  readonly maxSizeBytes: number;
  readonly expiresInSeconds: number;
}

export interface CreateDownloadUrlOptions {
  readonly expiresInSeconds: number;
  readonly downloadName?: string;
}

export interface StorageDriver {
  createUploadUrl(key: string, options: CreateUploadUrlOptions): Promise<PresignedUpload>;
  createDownloadUrl(key: string, options: CreateDownloadUrlOptions): Promise<PresignedDownload>;
  putObject(key: string, body: Buffer, contentType: string): Promise<void>;
  putStream(key: string, source: Readable, maxBytes?: number): Promise<number>;
  getObject(key: string): Promise<Readable>;
  headObject(key: string): Promise<StorageObjectHead | null>;
  hashObject(key: string): Promise<string>;
  moveObject(sourceKey: string, destinationKey: string): Promise<void>;
  deleteObject(key: string): Promise<void>;
}
