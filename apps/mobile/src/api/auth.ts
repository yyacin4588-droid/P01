import { apiRequest } from './http';
import type { CookieJar } from './http';
import type { AuthUser } from './types';

interface SignInResponse {
  readonly twoFactorRedirect?: boolean;
  readonly token?: string;
  readonly user?: AuthUser;
}

interface VerifyResponse {
  readonly token?: string;
  readonly user?: AuthUser;
}

export type SignInOutcome =
  | { readonly kind: 'two_factor' }
  | { readonly kind: 'session'; readonly token: string; readonly user: AuthUser };

function sessionToken(headers: Headers, bodyToken: string | undefined): string | null {
  const headerToken = headers.get('set-auth-token');
  if (headerToken && headerToken.length > 0) {
    return headerToken;
  }
  return bodyToken && bodyToken.length > 0 ? bodyToken : null;
}

export async function signInWithPassword(
  baseUrl: string,
  jar: CookieJar,
  email: string,
  password: string,
): Promise<SignInOutcome> {
  const response = await apiRequest<SignInResponse>(baseUrl, '/api/auth/sign-in/email', {
    method: 'POST',
    body: { email, password },
  });
  jar.store(response.headers.get('set-cookie'));
  if (response.data.twoFactorRedirect) {
    return { kind: 'two_factor' };
  }
  const token = sessionToken(response.headers, response.data.token);
  if (!token || !response.data.user) {
    throw new Error('The server did not return a session token');
  }
  return { kind: 'session', token, user: response.data.user };
}

export async function verifyTotpCode(
  baseUrl: string,
  jar: CookieJar,
  code: string,
): Promise<{ readonly token: string; readonly user: AuthUser }> {
  const response = await apiRequest<VerifyResponse>(baseUrl, '/api/auth/two-factor/verify-totp', {
    method: 'POST',
    body: { code },
    cookie: jar.header(),
  });
  jar.store(response.headers.get('set-cookie'));
  const token = sessionToken(response.headers, response.data.token);
  if (!token || !response.data.user) {
    throw new Error('The server did not return a session token');
  }
  return { token, user: response.data.user };
}
