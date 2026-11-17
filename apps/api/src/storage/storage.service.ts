import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import type { Readable } from 'node:stream';
import { env } from '../config/env.js';
import { LocalStorageDriver } from './local-storage.driver.js';
import { S3StorageDriver } from './s3-storage.driver.js';
import type {
  CreateDownloadUrlOptions,
  CreateUploadUrlOptions,
  PresignedDownload,
  PresignedUpload,
  StorageDriver,
  StorageObjectHead,
} from './storage.types.js';

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private readonly driver: StorageDriver;
  private readonly localDriver: LocalStorageDriver | null;

  constructor() {
    if (env.storage.driver === 's3') {
      this.driver = new S3StorageDriver({
        endpoint: env.storage.s3.endpoint,
        region: env.storage.s3.region,
        bucket: env.storage.s3.bucket,
        accessKeyId: env.storage.s3.accessKeyId,
        secretAccessKey: env.storage.s3.secretAccessKey,
        forcePathStyle: env.storage.s3.forcePathStyle,
      });
      this.localDriver = null;
      this.logger.log(`Object storage: S3 bucket "${env.storage.s3.bucket}"`);
    } else {
      const local = new LocalStorageDriver({
        rootDir: env.storage.localRoot,
        publicBaseUrl: env.storage.publicBaseUrl,
        urlSecret: env.storage.urlSecret,
      });
      this.driver = local;
      this.localDriver = local;
      this.logger.log(`Object storage: local root "${env.storage.localRoot}"`);
    }
  }

  async onModuleInit(): Promise<void> {
    if (this.localDriver) {
      await this.localDriver.initialize();
    }
  }

  createUploadUrl(key: string, options: CreateUploadUrlOptions): Promise<PresignedUpload> {
    return this.driver.createUploadUrl(key, options);
  }

  createDownloadUrl(key: string, options: CreateDownloadUrlOptions): Promise<PresignedDownload> {
    return this.driver.createDownloadUrl(key, options);
  }

  putStream(key: string, source: Readable, maxBytes?: number): Promise<number> {
    return this.driver.putStream(key, source, maxBytes);
  }

  putObject(key: string, body: Buffer, contentType: string): Promise<void> {
    return this.driver.putObject(key, body, contentType);
  }

  getObject(key: string): Promise<Readable> {
    return this.driver.getObject(key);
  }

  async readPrefix(key: string, maxBytes: number): Promise<Buffer> {
    const stream = await this.driver.getObject(key);
    const chunks: Buffer[] = [];
    let total = 0;
    try {
      for await (const chunk of stream) {
        if (total >= maxBytes) {
          break;
        }
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
        const slice = buffer.subarray(0, maxBytes - total);
        chunks.push(slice);
        total += slice.length;
      }
    } finally {
      stream.destroy();
    }
    return Buffer.concat(chunks);
  }

  headObject(key: string): Promise<StorageObjectHead | null> {
    return this.driver.headObject(key);
  }

  hashObject(key: string): Promise<string> {
    return this.driver.hashObject(key);
  }

  moveObject(sourceKey: string, destinationKey: string): Promise<void> {
    return this.driver.moveObject(sourceKey, destinationKey);
  }

  deleteObject(key: string): Promise<void> {
    return this.driver.deleteObject(key);
  }

  get urlSecret(): string {
    return env.storage.urlSecret;
  }
}
