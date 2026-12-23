import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-constants', () => ({
  default: { expoConfig: { extra: {} } },
}));

import {
  ApiError,
  CookieJar,
  apiRequest,
  errorCode,
  isApiError,
  splitSetCookie,
} from '../src/api/http';

describe('HTTP cookie helpers', () => {
  it('splits combined Set-Cookie headers without breaking on Expires', () => {
    const header =
      'better_auth.session=abc; Path=/; Expires=Wed, 21 Oct 2026 07:28:00 GMT; HttpOnly, better_auth.two_factor=def; Path=/; SameSite=Lax';
    expect(splitSetCookie(header)).toEqual([
      'better_auth.session=abc; Path=/; Expires=Wed, 21 Oct 2026 07:28:00 GMT; HttpOnly',
      'better_auth.two_factor=def; Path=/; SameSite=Lax',
    ]);
  });

  it('returns no parts for an empty header', () => {
    expect(splitSetCookie('')).toEqual([]);
    expect(splitSetCookie('   ')).toEqual([]);
  });

  describe('CookieJar', () => {
    let jar: CookieJar;

    beforeEach(() => {
      jar = new CookieJar();
    });

    it('returns null while empty', () => {
      expect(jar.header()).toBeNull();
    });

    it('stores and serialises cookies', () => {
      jar.store('session=abc; Path=/; HttpOnly');
      jar.store('two_factor=def; Path=/; SameSite=Lax');
      expect(jar.header()).toBe('session=abc; two_factor=def');
    });

    it('removes cookies expired with Max-Age=0', () => {
      jar.store('session=abc; Path=/');
      jar.store('session=; Path=/; Max-Age=0');
      expect(jar.header()).toBeNull();
    });

    it('clears every cookie', () => {
      jar.store('session=abc; Path=/');
      jar.clear();
      expect(jar.header()).toBeNull();
    });
  });
});

describe('API error helpers', () => {
  it('recognises API errors and exposes their code', () => {
    const error = new ApiError('FORBIDDEN', 'Denied', 403, { field: 'x' });
    expect(isApiError(error)).toBe(true);
    expect(errorCode(error)).toBe('FORBIDDEN');
    expect(error.details).toEqual({ field: 'x' });
  });

  it('maps unknown and aborted errors to NETWORK', () => {
    expect(errorCode(new Error('boom'))).toBe('NETWORK');
    const aborted = new Error('aborted');
    aborted.name = 'AbortError';
    expect(errorCode(aborted)).toBe('NETWORK');
    expect(errorCode('nope')).toBe('NETWORK');
    expect(isApiError(new Error('boom'))).toBe(false);
  });
});

describe('apiRequest', () => {
  it('identifies native requests so the API accepts cookie-bearing Better Auth calls', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const response = await apiRequest<{ ok: boolean }>(
      'http://localhost:4000/',
      '/api/auth/two-factor/verify-totp',
      {
        method: 'POST',
        body: { code: '123456' },
        cookie: 'better_auth.two_factor=challenge',
      },
    );

    expect(response.data).toEqual({ ok: true });
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    expect(init?.headers).toMatchObject({
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Cookie: 'better_auth.two_factor=challenge',
      'X-P01-Client': 'mobile',
    });
    vi.unstubAllGlobals();
  });

  it('lets callers override the native client marker', async () => {
    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await apiRequest('https://api.example.test', '/api/auth/sign-out', {
      method: 'POST',
      headers: { 'X-P01-Client': 'partner' },
      body: {},
    });

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    expect(init?.headers).toMatchObject({ 'X-P01-Client': 'partner' });
    vi.unstubAllGlobals();
  });
});
