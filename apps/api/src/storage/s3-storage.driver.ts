import { createHash, createHmac } from 'node:crypto';
import { Readable } from 'node:stream';
import type {
  CreateDownloadUrlOptions,
  CreateUploadUrlOptions,
  PresignedDownload,
  PresignedUpload,
  StorageDriver,
  StorageObjectHead,
} from './storage.types.js';

const EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

export interface S3StorageDriverOptions {
  readonly endpoint: string;
  readonly region: string;
  readonly bucket: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  readonly forcePathStyle: boolean;
}

function sha256Hex(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}

function hmac(key: Buffer | string, value: string): Buffer {
  return createHmac('sha256', key).update(value).digest();
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function amzDate(now: Date): string {
  return now.toISOString().replace(/[:-]|\.\d{3}/g, '');
}

export class S3StorageDriver implements StorageDriver {
  private readonly endpoint: URL;
  private readonly region: string;
  private readonly bucket: string;
  private readonly accessKeyId: string;
  private readonly secretAccessKey: string;
  private readonly forcePathStyle: boolean;

  constructor(options: S3StorageDriverOptions) {
    this.endpoint = new URL(options.endpoint);
    this.region = options.region;
    this.bucket = options.bucket;
    this.accessKeyId = options.accessKeyId;
    this.secretAccessKey = options.secretAccessKey;
    this.forcePathStyle = options.forcePathStyle;
  }

  private buildUrl(key: string): URL {
    const encodedKey = key.split('/').map(encodeRfc3986).join('/');
    const url = new URL(this.endpoint.toString());
    if (this.forcePathStyle) {
      url.pathname = `${url.pathname.replace(/\/+$/, '')}/${encodeRfc3986(this.bucket)}/${encodedKey}`;
    } else {
      url.host = `${this.bucket}.${url.host}`;
      url.pathname = `${url.pathname.replace(/\/+$/, '')}/${encodedKey}`;
    }
    return url;
  }

  private signingKey(dateStamp: string): Buffer {
    const dateKey = hmac(`AWS4${this.secretAccessKey}`, dateStamp);
    const regionKey = hmac(dateKey, this.region);
    const serviceKey = hmac(regionKey, 's3');
    return hmac(serviceKey, 'aws4_request');
  }

  private sign(stringToSign: string, dateStamp: string): string {
    return hmac(this.signingKey(dateStamp), stringToSign).toString('hex');
  }

  private presign(
    method: 'GET' | 'PUT',
    key: string,
    expiresInSeconds: number,
    extraQuery: ReadonlyArray<readonly [string, string]> = [],
  ): string {
    const url = this.buildUrl(key);
    const now = new Date();
    const timestamp = amzDate(now);
    const dateStamp = timestamp.slice(0, 8);
    const credentialScope = `${dateStamp}/${this.region}/s3/aws4_request`;
    const parameters: Array<[string, string]> = [
      ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
      ['X-Amz-Credential', `${this.accessKeyId}/${credentialScope}`],
      ['X-Amz-Date', timestamp],
      ['X-Amz-Expires', String(Math.max(60, Math.min(expiresInSeconds, 604_800)))],
      ['X-Amz-SignedHeaders', 'host'],
      ...extraQuery.map(([name, value]) => [name, value] as [string, string]),
    ];
    parameters.sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
    const canonicalQuery = parameters
      .map(([name, value]) => `${encodeRfc3986(name)}=${encodeRfc3986(value)}`)
      .join('&');
    const canonicalRequest = [
      method,
      url.pathname,
      canonicalQuery,
      `host:${url.host}\n`,
      'host',
      'UNSIGNED-PAYLOAD',
    ].join('\n');
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      timestamp,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join('\n');
    const signature = this.sign(stringToSign, dateStamp);
    url.search = `${canonicalQuery}&X-Amz-Signature=${signature}`;
    return url.toString();
  }

  private async request(
    method: 'GET' | 'HEAD' | 'PUT' | 'DELETE',
    key: string,
    body?: Buffer,
    extraHeaders: Readonly<Record<string, string>> = {},
  ): Promise<Response> {
    const url = this.buildUrl(key);
    const now = new Date();
    const timestamp = amzDate(now);
    const dateStamp = timestamp.slice(0, 8);
    const credentialScope = `${dateStamp}/${this.region}/s3/aws4_request`;
    const payloadHash = body ? sha256Hex(body) : EMPTY_SHA256;
    const requestHeaders: Record<string, string> = {
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': timestamp,
      ...extraHeaders,
    };
    const headerNames = Object.keys(requestHeaders).sort();
    const canonicalHeaders = `host:${url.host}\n${headerNames
      .map((name) => `${name}:${requestHeaders[name]!.trim()}`)
      .join('\n')}\n`;
    const signedHeaders = ['host', ...headerNames].join(';');
    const canonicalRequest = [
      method,
      url.pathname,
      '',
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      timestamp,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join('\n');
    const signature = this.sign(stringToSign, dateStamp);
    const authorization = `AWS4-HMAC-SHA256 Credential=${this.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    const response = await fetch(url, {
      method,
      headers: {
        ...requestHeaders,
        Authorization: authorization,
      },
      body: body ? new Uint8Array(body) : undefined,
      signal: AbortSignal.timeout(60_000),
    });
    return response;
  }

  private async assertOk(response: Response, operation: string, key: string): Promise<void> {
    if (response.ok) {
      return;
    }
    const detail = await response.text().catch(() => '');
    throw new Error(
      `S3 ${operation} failed for ${key}: ${response.status} ${response.statusText}${
        detail ? ` — ${detail.slice(0, 500)}` : ''
      }`,
    );
  }

  async createUploadUrl(key: string, options: CreateUploadUrlOptions): Promise<PresignedUpload> {
    const expiresInSeconds = Math.max(60, Math.min(options.expiresInSeconds, 3_600));
    return {
      url: this.presign('PUT', key, expiresInSeconds),
      method: 'PUT',
      headers: { 'Content-Type': options.contentType },
      expiresAt: new Date(Date.now() + expiresInSeconds * 1_000).toISOString(),
    };
  }

  async createDownloadUrl(
    key: string,
    options: CreateDownloadUrlOptions,
  ): Promise<PresignedDownload> {
    const expiresInSeconds = Math.max(60, Math.min(options.expiresInSeconds, 3_600));
    const extraQuery: Array<[string, string]> = [];
    if (options.downloadName) {
      extraQuery.push([
        'response-content-disposition',
        `attachment; filename="${options.downloadName.replace(/["\r\n]/g, '')}"`,
      ]);
    }
    return {
      url: this.presign('GET', key, expiresInSeconds, extraQuery),
      method: 'GET',
      expiresAt: new Date(Date.now() + expiresInSeconds * 1_000).toISOString(),
    };
  }

  async putObject(key: string, body: Buffer, _contentType: string): Promise<void> {
    const response = await this.request('PUT', key, body);
    await this.assertOk(response, 'PUT', key);
  }

  async putStream(key: string, source: Readable, maxBytes?: number): Promise<number> {
    const chunks: Buffer[] = [];
    let received = 0;
    for await (const chunk of source) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
      received += buffer.length;
      if (maxBytes !== undefined && received > maxBytes) {
        throw new Error('Upload exceeds the maximum allowed size');
      }
      chunks.push(buffer);
    }
    await this.putObject(key, Buffer.concat(chunks), 'application/octet-stream');
    return received;
  }

  async getObject(key: string): Promise<Readable> {
    const response = await this.request('GET', key);
    await this.assertOk(response, 'GET', key);
    if (!response.body) {
      throw new Error(`S3 GET returned an empty body for ${key}`);
    }
    return Readable.fromWeb(response.body as never);
  }

  async headObject(key: string): Promise<StorageObjectHead | null> {
    const response = await this.request('HEAD', key);
    if (response.status === 404) {
      return null;
    }
    await this.assertOk(response, 'HEAD', key);
    const length = Number(response.headers.get('content-length') ?? '0');
    return {
      sizeBytes: Number.isFinite(length) ? length : 0,
      contentType: response.headers.get('content-type'),
    };
  }

  async hashObject(key: string): Promise<string> {
    const hash = createHash('sha256');
    const stream = await this.getObject(key);
    for await (const chunk of stream) {
      hash.update(chunk as Buffer);
    }
    return hash.digest('hex');
  }

  async moveObject(sourceKey: string, destinationKey: string): Promise<void> {
    if (sourceKey === destinationKey) {
      return;
    }
    const copySource = `/${this.bucket}/${sourceKey
      .split('/')
      .map(encodeRfc3986)
      .join('/')}`;
    const response = await this.request('PUT', destinationKey, undefined, {
      'x-amz-copy-source': copySource,
    });
    if (response.status === 404) {
      // A retried promotion may find the source already moved.
      const existing = await this.headObject(destinationKey);
      if (existing) {
        return;
      }
    }
    await this.assertOk(response, 'COPY', `${sourceKey} -> ${destinationKey}`);
    await this.deleteObject(sourceKey);
  }

  async deleteObject(key: string): Promise<void> {
    const response = await this.request('DELETE', key);
    if (response.status === 404) {
      return;
    }
    await this.assertOk(response, 'DELETE', key);
  }
}
