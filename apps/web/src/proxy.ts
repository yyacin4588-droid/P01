import createMiddleware from 'next-intl/middleware';
import { NextRequest, NextResponse } from 'next/server';
import { API_URL } from './lib/config';
import { routing, type AppLocale } from './i18n/routing';

const intlMiddleware = createMiddleware(routing);

const PUBLIC_SEGMENTS = new Set([
  'sign-in',
  'sign-up',
  'two-factor',
  'forgot-password',
  'reset-password',
  'verify-email',
]);
const SESSION_COOKIE = 'better-auth.session_token';

function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

function buildCsp(nonce: string, isDev: boolean): string {
  const apiOrigin = new URL(API_URL).origin;
  const connectSrc = ["'self'", apiOrigin];
  if (isDev) {
    connectSrc.push('ws:', 'wss:');
  }
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src ${connectSrc.join(' ')}`,
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ];
  return directives.join('; ');
}

function applySecurityHeaders(response: NextResponse, csp: string, isDev: boolean): void {
  response.headers.set('Content-Security-Policy', csp);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  if (!isDev) {
    response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
  }
}

function isSessionCookie(name: string): boolean {
  return (
    name === SESSION_COOKIE ||
    name.startsWith(`${SESSION_COOKIE}.`) ||
    name === `__Secure-${SESSION_COOKIE}` ||
    name.startsWith(`__Secure-${SESSION_COOKIE}.`)
  );
}

function resolveLocaleAndRest(pathname: string): { locale: AppLocale; rest: string[] } {
  const segments = pathname.split('/').filter(Boolean);
  const first = segments[0];
  if (first && routing.locales.includes(first as AppLocale)) {
    return { locale: first as AppLocale, rest: segments.slice(1) };
  }
  return { locale: routing.defaultLocale, rest: segments };
}

export default function proxy(request: NextRequest): NextResponse {
  const isDev = process.env.NODE_ENV !== 'production';
  const nonce = createNonce();
  const csp = buildCsp(nonce, isDev);
  const { pathname, search } = request.nextUrl;
  const { locale, rest } = resolveLocaleAndRest(pathname);

  const isPublic = rest.length === 0 || PUBLIC_SEGMENTS.has(rest[0] ?? '');
  const hasSession = request.cookies.getAll().some((cookie) => isSessionCookie(cookie.name));

  if (!isPublic && !hasSession) {
    const signInUrl = request.nextUrl.clone();
    signInUrl.pathname = `/${locale}/sign-in`;
    signInUrl.search = '';
    signInUrl.searchParams.set('next', `${pathname}${search}`);
    const redirectResponse = NextResponse.redirect(signInUrl);
    applySecurityHeaders(redirectResponse, csp, isDev);
    return redirectResponse;
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('content-security-policy', csp);
  requestHeaders.set('x-pathname', pathname);

  const intlRequest = new NextRequest(request.url, { headers: requestHeaders });
  const response = intlMiddleware(intlRequest);
  applySecurityHeaders(response, csp, isDev);
  return response;
}

export const config = {
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
};
