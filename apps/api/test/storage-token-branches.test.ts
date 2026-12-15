import { describe, expect, it } from 'vitest';
import {
  createStorageToken,
  verifyStorageToken,
  type StorageTokenPayload,
} from '../src/storage/storage-token.js';

const SECRET = 'storage-token-branch-secret';
const FUTURE = Date.now() + 60_000;

function payload(overrides: Partial<StorageTokenPayload> = {}): StorageTokenPayload {
  return { key: 'tenant/quarantine/file.bin', purpose: 'upload', exp: FUTURE, ...overrides };
}

describe('storage token verification branches', () => {
  it('accepts a correctly signed token for its purpose', () => {
    const token = createStorageToken(
      payload({ contentType: 'application/pdf', maxSizeBytes: 1024, downloadName: 'plan.pdf' }),
      SECRET,
    );
    const verified = verifyStorageToken(token, SECRET, 'upload');
    expect(verified.key).toBe('tenant/quarantine/file.bin');
    expect(verified.downloadName).toBe('plan.pdf');
  });

  it('rejects malformed tokens without a usable separator', () => {
    expect(() => verifyStorageToken('nosseparator', SECRET, 'upload')).toThrow(
      'Malformed storage token',
    );
    expect(() => verifyStorageToken('.abc', SECRET, 'upload')).toThrow('Malformed storage token');
  });

  it('rejects signatures with wrong length and wrong bytes', () => {
    const token = createStorageToken(payload(), SECRET);
    const [body] = token.split('.');
    expect(() => verifyStorageToken(`${body}.short`, SECRET, 'upload')).toThrow(
      'Invalid storage token signature',
    );
    const forged = createStorageToken(payload(), 'another-secret');
    expect(() => verifyStorageToken(forged, SECRET, 'upload')).toThrow(
      'Invalid storage token signature',
    );
  });

  it('rejects non-object payloads, purpose mismatches, missing keys and expiry', () => {
    const nonObject = createStorageToken(123 as unknown as StorageTokenPayload, SECRET);
    expect(() => verifyStorageToken(nonObject, SECRET, 'upload')).toThrow(
      'Malformed storage token payload',
    );

    const wrongPurpose = createStorageToken(payload({ purpose: 'download' }), SECRET);
    expect(() => verifyStorageToken(wrongPurpose, SECRET, 'upload')).toThrow(
      'Storage token purpose mismatch',
    );

    const noKey = createStorageToken(payload({ key: '' }), SECRET);
    expect(() => verifyStorageToken(noKey, SECRET, 'upload')).toThrow(
      'Storage token is missing an object key',
    );

    const missingKey = createStorageToken(
      { purpose: 'upload', exp: FUTURE } as unknown as StorageTokenPayload,
      SECRET,
    );
    expect(() => verifyStorageToken(missingKey, SECRET, 'upload')).toThrow(
      'Storage token is missing an object key',
    );

    const expired = createStorageToken(payload({ exp: Date.now() - 1000 }), SECRET);
    expect(() => verifyStorageToken(expired, SECRET, 'upload')).toThrow(
      'Storage token has expired',
    );

    const stringExp = createStorageToken(
      payload({ exp: 'tomorrow' } as unknown as Partial<StorageTokenPayload>),
      SECRET,
    );
    expect(() => verifyStorageToken(stringExp, SECRET, 'upload')).toThrow(
      'Storage token has expired',
    );
  });
});
