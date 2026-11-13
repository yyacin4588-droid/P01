import { HttpSyncTransport, type SyncTransport } from '@p01/offline';

/**
 * Creates the sync transport used by the mobile app. The bearer token is read
 * lazily on every request so a refreshed session is picked up without
 * recreating the client.
 */
export function createSyncTransport(
  baseUrl: string,
  getToken: () => string | null,
): SyncTransport {
  return new HttpSyncTransport({
    baseUrl,
    getToken: () => {
      const token = getToken();
      if (!token) {
        throw new Error('The session token is not available');
      }
      return token;
    },
  });
}
