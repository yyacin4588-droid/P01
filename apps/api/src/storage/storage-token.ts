import { createHmac, timingSafeEqual } from 'node:crypto';

export type StorageTokenPurpose = 'upload' | 'download';

export interface StorageTokenPayload {
  readonly key: string;
  readonly purpose: StorageTokenPurpose;
  readonly exp: number;
  readonly contentType?: string;
  readonly maxSizeBytes?: number;
  readonly downloadName?: string;
}

function base64UrlEncode(value: string | Buffer): string {
  return Buffer.from(value).toString('base64url');
}

function sign(value: string, secret: string): string {
  return createHmac('sha256', secret).update(value).digest('base64url');
}

export function createStorageToken(payload: StorageTokenPayload, secret: string): string {
  const body = base64UrlEncode(JSON.stringify(payload));
  return `${body}.${sign(body, secret)}`;
}

export function verifyStorageToken(
  token: string,
  secret: string,
  purpose: StorageTokenPurpose,
): StorageTokenPayload {
  const separator = token.lastIndexOf('.');
  if (separator <= 0) {
    throw new Error('Malformed storage token');
  }
  const body = token.slice(0, separator);
  const signature = token.slice(separator + 1);
  const expected = sign(body, secret);
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (
    actualBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(actualBuffer, expectedBuffer)
  ) {
    throw new Error('Invalid storage token signature');
  }

  const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as unknown;
  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('Malformed storage token payload');
  }
  const payload = parsed as StorageTokenPayload;
  if (payload.purpose !== purpose) {
    throw new Error('Storage token purpose mismatch');
  }
  if (typeof payload.key !== 'string' || payload.key.length === 0) {
    throw new Error('Storage token is missing an object key');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= Date.now()) {
    throw new Error('Storage token has expired');
  }
  return payload;
}
