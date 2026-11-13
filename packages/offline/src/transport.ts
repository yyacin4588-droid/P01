import type { SyncPushResponse } from '@p01/shared';
import type { PullInput, PullResult, PushInput, PushResult, SyncTransport } from './types';

export interface FetchResponseLike {
  readonly ok: boolean;
  readonly status: number;
  text(): Promise<string>;
}

export type FetchLike = (
  url: string,
  init: {
    readonly method: string;
    readonly headers: Readonly<Record<string, string>>;
    readonly body?: string;
  },
) => Promise<FetchResponseLike>;

export class SyncHttpError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(message: string, status: number, code: string | null = null) {
    super(message);
    this.name = 'SyncHttpError';
    this.status = status;
    this.code = code;
  }
}

export interface HttpSyncTransportOptions {
  /** API origin without the `/api/v1` suffix, for example `https://api.p01.example`. */
  readonly baseUrl: string;
  /** Returns the Better Auth bearer token stored in the secure device vault. */
  readonly getToken: () => string | Promise<string>;
  readonly fetchImpl?: FetchLike;
}

function trimSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

function parseErrorBody(body: string): { code: string | null; message: string | null } {
  try {
    const parsed: unknown = JSON.parse(body);
    if (typeof parsed === 'object' && parsed !== null) {
      const record = parsed as Record<string, unknown>;
      const nested = record.error;
      if (typeof nested === 'object' && nested !== null) {
        const error = nested as Record<string, unknown>;
        return {
          code: typeof error.code === 'string' ? error.code : null,
          message: typeof error.message === 'string' ? error.message : null,
        };
      }
      return {
        code: typeof record.code === 'string' ? record.code : null,
        message: typeof record.message === 'string' ? record.message : null,
      };
    }
  } catch {
    return { code: null, message: null };
  }
  return { code: null, message: null };
}

async function readJson<T>(response: FetchResponseLike, action: string): Promise<T> {
  const body = await response.text();
  if (!response.ok) {
    const parsed = parseErrorBody(body);
    throw new SyncHttpError(
      parsed.message ?? `${action} failed with HTTP ${response.status}`,
      response.status,
      parsed.code,
    );
  }
  return JSON.parse(body) as T;
}

/**
 * HTTP transport for the sync API. It intentionally accepts a minimal fetch
 * shape so the same class runs on React Native, Node and the browser.
 */
export class HttpSyncTransport implements SyncTransport {
  private readonly baseUrl: string;
  private readonly getToken: () => string | Promise<string>;
  private readonly fetchImpl: FetchLike;

  constructor(options: HttpSyncTransportOptions) {
    this.baseUrl = trimSlash(options.baseUrl);
    this.getToken = options.getToken;
    this.fetchImpl =
      options.fetchImpl ??
      ((url, init) => {
        if (typeof fetch !== 'function') {
          throw new SyncHttpError('fetch is not available in this runtime', 0);
        }
        return fetch(url, init);
      });
  }

  async pull(input: PullInput): Promise<PullResult> {
    const query = input.since ? `?since=${encodeURIComponent(input.since)}` : '';
    const url = `${this.baseUrl}/api/v1/tenants/${input.tenantId}/projects/${input.projectId}/sync/pull${query}`;
    const response = await this.fetchImpl(url, {
      method: 'GET',
      headers: await this.headers(),
    });
    return readJson<PullResult>(response, 'Sync pull');
  }

  async push(input: PushInput): Promise<PushResult> {
    const url = `${this.baseUrl}/api/v1/tenants/${input.tenantId}/projects/${input.projectId}/sync/push`;
    const response = await this.fetchImpl(url, {
      method: 'POST',
      headers: await this.headers(true),
      body: JSON.stringify({ operations: input.operations }),
    });
    return readJson<SyncPushResponse>(response, 'Sync push');
  }

  private async headers(json = false): Promise<Record<string, string>> {
    const token = await this.getToken();
    return {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      ...(json ? { 'Content-Type': 'application/json' } : {}),
    };
  }
}
