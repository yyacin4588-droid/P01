import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createStorageToken } from './storage-token.js';
import type {
  CreateDownloadUrlOptions,
  CreateUploadUrlOptions,
  PresignedDownload,
  PresignedUpload,
  StorageDriver,
  StorageObjectHead,
} from './storage.types.js';

export interface LocalStorageDriverOptions {
  readonly rootDir: string;
  readonly publicBaseUrl: string;
  readonly urlSecret: string;
}

export class LocalStorageDriver implements StorageDriver {
  private readonly rootDir: string;
  private readonly publicBaseUrl: string;
  private readonly urlSecret: string;

  constructor(options: LocalStorageDriverOptions) {
    this.rootDir = resolve(options.rootDir);
    this.publicBaseUrl = options.publicBaseUrl.replace(/\/+$/, '');
    this.urlSecret = options.urlSecret;
  }

  async initialize(): Promise<void> {
    await mkdir(this.rootDir, { recursive: true });
  }

  private resolveObjectPath(key: string): string {
    const full = resolve(this.rootDir, key);
    const rootWithSeparator = this.rootDir.endsWith(sep) ? this.rootDir : `${this.rootDir}${sep}`;
    if (!full.startsWith(rootWithSeparator)) {
      throw new Error('Storage key escapes the configured root directory');
    }
    return full;
  }

  async createUploadUrl(key: string, options: CreateUploadUrlOptions): Promise<PresignedUpload> {
    const expiresInSeconds = Math.max(60, Math.min(options.expiresInSeconds, 3_600));
    const exp = Date.now() + expiresInSeconds * 1_000;
    const token = createStorageToken(
      {
        key,
        purpose: 'upload',
        exp,
        contentType: options.contentType,
        maxSizeBytes: options.maxSizeBytes,
      },
      this.urlSecret,
    );
    return {
      url: `${this.publicBaseUrl}/api/v1/storage/local/upload/${token}`,
      method: 'PUT',
      headers: { 'Content-Type': options.contentType },
      expiresAt: new Date(exp).toISOString(),
    };
  }

  async createDownloadUrl(
    key: string,
    options: CreateDownloadUrlOptions,
  ): Promise<PresignedDownload> {
    const expiresInSeconds = Math.max(60, Math.min(options.expiresInSeconds, 3_600));
    const exp = Date.now() + expiresInSeconds * 1_000;
    const token = createStorageToken(
      {
        key,
        purpose: 'download',
        exp,
        downloadName: options.downloadName,
      },
      this.urlSecret,
    );
    return {
      url: `${this.publicBaseUrl}/api/v1/storage/local/download/${token}`,
      method: 'GET',
      expiresAt: new Date(exp).toISOString(),
    };
  }

  async putObject(key: string, body: Buffer, _contentType: string): Promise<void> {
    const target = this.resolveObjectPath(key);
    await mkdir(dirname(target), { recursive: true });
    const temporary = `${target}.part-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    try {
      await pipeline(Readable.from([body]), createWriteStream(temporary));
      await rename(temporary, target);
    } catch (error) {
      await rm(temporary, { force: true });
      throw error;
    }
  }

  async putStream(key: string, source: Readable, maxBytes?: number): Promise<number> {
    const target = this.resolveObjectPath(key);
    await mkdir(dirname(target), { recursive: true });
    const temporary = `${target}.part-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    let received = 0;
    const limiter = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        received += chunk.length;
        if (maxBytes !== undefined && received > maxBytes) {
          callback(new Error('Upload exceeds the maximum allowed size'));
          return;
        }
        callback(null, chunk);
      },
    });

    try {
      await pipeline(source, limiter, createWriteStream(temporary));
      await rename(temporary, target);
      return received;
    } catch (error) {
      await rm(temporary, { force: true });
      throw error;
    }
  }

  async getObject(key: string): Promise<Readable> {
    const target = this.resolveObjectPath(key);
    await stat(target);
    return createReadStream(target);
  }

  async headObject(key: string): Promise<StorageObjectHead | null> {
    try {
      const info = await stat(this.resolveObjectPath(key));
      return { sizeBytes: info.size, contentType: null };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return null;
      }
      throw error;
    }
  }

  async hashObject(key: string): Promise<string> {
    const hash = createHash('sha256');
    const stream = createReadStream(this.resolveObjectPath(key));
    for await (const chunk of stream) {
      hash.update(chunk as Buffer);
    }
    return hash.digest('hex');
  }

  async moveObject(sourceKey: string, destinationKey: string): Promise<void> {
    if (sourceKey === destinationKey) {
      return;
    }
    const source = this.resolveObjectPath(sourceKey);
    const destination = this.resolveObjectPath(destinationKey);
    await mkdir(dirname(destination), { recursive: true });
    try {
      await rename(source, destination);
      return;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error;
      }
    }
    // A retried promotion may find the source already moved. Treat an existing
    // destination as success so scan completion stays idempotent.
    const existing = await this.headObject(destinationKey);
    if (!existing) {
      throw new Error(`Cannot move missing object ${sourceKey}`);
    }
  }

  async deleteObject(key: string): Promise<void> {
    await rm(this.resolveObjectPath(key), { force: true });
  }
}
