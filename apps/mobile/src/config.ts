import Constants from 'expo-constants';

interface ExpoExtra {
  readonly apiUrl?: string;
  readonly webUrl?: string;
}

const extra = (Constants.expoConfig?.extra ?? {}) as ExpoExtra;

/**
 * API origin. Set `EXPO_PUBLIC_API_URL` for devices on the local network, for
 * example `http://192.168.1.20:4000`; the defaults target the Android emulator
 * and the iOS simulator respectively.
 */
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? extra.apiUrl ?? 'http://localhost:4000';

export const WEB_URL =
  process.env.EXPO_PUBLIC_WEB_URL ?? extra.webUrl ?? 'http://localhost:3000';

export const REQUEST_TIMEOUT_MS = 20_000;
