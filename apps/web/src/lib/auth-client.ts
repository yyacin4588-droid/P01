import { createAuthClient } from 'better-auth/react';
import { twoFactorClient } from 'better-auth/client/plugins';
import { API_URL } from './config';

export const authClient = createAuthClient({
  baseURL: API_URL,
  plugins: [twoFactorClient()],
});

export type AuthSession = typeof authClient.$Infer.Session;
