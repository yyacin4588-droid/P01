import { REQUEST_TIMEOUT_MS } from '../config';

export interface ApiErrorBody {
  readonly code?: string;
  readonly message?: string;
  readonly details?: unknown;
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: unknown;

  constructor(code: string, message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function errorCode(error: unknown): string {
  if (error instanceof ApiError) {
    return error.code;
  }
  if (error instanceof Error && error.name === 'AbortError') {
    return 'NETWORK';
  }
  return 'NETWORK';
}

export interface RequestOptions {
  readonly method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  readonly body?: unknown;
  readonly headers?: Readonly<Record<string, string>>;
  readonly token?: string | null;
  readonly cookie?: string | null;
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
}

export interface ApiResponse<T> {
  readonly data: T;
  readonly headers: Headers;
  readonly status: number;
}

function errorFromBody(status: number, body: unknown): ApiError {
  if (body && typeof body === 'object') {
    const record = body as Record<string, unknown>;
    const envelope = record.error;
    if (envelope && typeof envelope === 'object') {
      const inner = envelope as Record<string, unknown>;
      return new ApiError(
        typeof inner.code === 'string' ? inner.code : `HTTP_${status}`,
        typeof inner.message === 'string' ? inner.message : `Request failed (${status})`,
        status,
        inner.details,
      );
    }
    if (typeof record.message === 'string') {
      return new ApiError(
        typeof record.code === 'string' ? record.code : `HTTP_${status}`,
        record.message,
        status,
        record.details,
      );
    }
  }
  return new ApiError(`HTTP_${status}`, `Request failed (${status})`, status);
}

export async function apiRequest<T>(
  baseUrl: string,
  path: string,
  options: RequestOptions = {},
): Promise<ApiResponse<T>> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? REQUEST_TIMEOUT_MS);
  const headers: Record<string, string> = {
    Accept: 'application/json',
    // React Native strips the forbidden Origin header. The API uses this
    // custom header to apply its trusted origin only to native requests.
    'X-P01-Client': 'mobile',
    ...options.headers,
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.cookie) {
    headers.Cookie = options.cookie;
  }
  try {
    const response = await fetch(`${baseUrl.replace(/\/+$/, '')}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal ?? controller.signal,
    });
    const text = await response.text();
    let parsed: unknown = null;
    if (text.length > 0) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }
    if (!response.ok) {
      throw errorFromBody(response.status, parsed);
    }
    return { data: parsed as T, headers: response.headers, status: response.status };
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError('NETWORK', 'The request timed out', 0);
    }
    throw new ApiError('NETWORK', 'Cannot reach the server', 0);
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Minimal in-memory cookie jar. React Native's fetch does not persist cookies,
 * so the short-lived Better Auth two-factor challenge cookie is carried
 * explicitly between the sign-in and verification calls.
 */
export class CookieJar {
  private readonly cookies = new Map<string, string>();

  store(setCookieHeader: string | null): void {
    if (!setCookieHeader) {
      return;
    }
    for (const part of splitSetCookie(setCookieHeader)) {
      const [pair = '', ...attributes] = part.split(';');
      const separator = pair.indexOf('=');
      if (separator <= 0) {
        continue;
      }
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      const expired = attributes.some((attribute) => {
        const [rawKey = '', rawValue] = attribute.split('=');
        const key = rawKey.trim().toLowerCase();
        const attrValue = (rawValue ?? '').trim();
        return (key === 'max-age' && attrValue === '0') || (key === 'expires' && attrValue === '');
      });
      if (expired) {
        this.cookies.delete(name);
      } else if (name.length > 0) {
        this.cookies.set(name, value);
      }
    }
  }

  header(): string | null {
    if (this.cookies.size === 0) {
      return null;
    }
    return Array.from(this.cookies.entries())
      .map(([name, value]) => `${name}=${value}`)
      .join('; ');
  }

  clear(): void {
    this.cookies.clear();
  }
}

/**
 * Splits a combined Set-Cookie header without breaking on the commas inside
 * `Expires` dates: a new cookie starts only at `, name=`.
 */
export function splitSetCookie(header: string): string[] {
  return header
    .split(/,(?=\s*[A-Za-z0-9_.-]+=)/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}
