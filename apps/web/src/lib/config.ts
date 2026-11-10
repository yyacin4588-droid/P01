export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').replace(
  /\/$/,
  '',
);

export const AUTH_BASE_URL = `${API_URL}/api/auth`;

export const SESSION_COOKIE_PREFIX = 'better-auth.session_token';
