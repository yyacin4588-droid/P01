import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  os: 'android' as string,
  secureAvailable: true,
  availThrows: false,
  getThrows: false,
  deleteThrows: false,
  secure: new Map<string, string>(),
  fallback: new Map<string, string>(),
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (key: string) => h.fallback.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      h.fallback.set(key, value);
    },
    removeItem: async (key: string) => {
      h.fallback.delete(key);
    },
  },
}));

vi.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'when_unlocked_this_device_only',
  isAvailableAsync: async () => {
    if (h.availThrows) {
      throw new Error('secure store probe failed');
    }
    return h.secureAvailable;
  },
  getItemAsync: async (key: string) => {
    if (h.getThrows) {
      throw new Error('secure read failed');
    }
    return h.secure.get(key) ?? null;
  },
  setItemAsync: async (key: string, value: string) => {
    h.secure.set(key, value);
  },
  deleteItemAsync: async (key: string) => {
    if (h.deleteThrows) {
      throw new Error('secure delete failed');
    }
    h.secure.delete(key);
  },
}));

vi.mock('react-native', () => ({
  Platform: {
    get OS() {
      return h.os;
    },
  },
}));

async function freshTokenStore() {
  vi.resetModules();
  return import('../src/auth/token-store');
}

beforeEach(() => {
  h.os = 'android';
  h.secureAvailable = true;
  h.availThrows = false;
  h.getThrows = false;
  h.deleteThrows = false;
  h.secure.clear();
  h.fallback.clear();
});

describe('session token store branches', () => {
  it('round-trips a token through the secure store when available', async () => {
    const store = await freshTokenStore();
    await store.saveSessionToken('token-1');
    expect(h.secure.size).toBe(1);
    expect(await store.loadSessionToken()).toBe('token-1');
    await store.clearSessionToken();
    expect(await store.loadSessionToken()).toBeNull();
  });

  it('returns null when the secure read fails', async () => {
    h.secure.set('p01.mobile.session.token', 'token-1');
    const store = await freshTokenStore();
    h.getThrows = true;
    expect(await store.loadSessionToken()).toBeNull();
  });

  it('falls back to AsyncStorage when the secure store is unavailable', async () => {
    h.secureAvailable = false;
    const store = await freshTokenStore();
    await store.saveSessionToken('fallback-token');
    expect(h.fallback.size).toBe(1);
    expect(await store.loadSessionToken()).toBe('fallback-token');
    await store.clearSessionToken();
    expect(await store.loadSessionToken()).toBeNull();
  });

  it('falls back when probing the secure store throws', async () => {
    h.availThrows = true;
    const store = await freshTokenStore();
    await store.saveSessionToken('probe-token');
    expect(await store.loadSessionToken()).toBe('probe-token');
    expect(h.secure.size).toBe(0);
  });

  it('uses the fallback on web even when the secure store exists', async () => {
    h.os = 'web';
    const store = await freshTokenStore();
    await store.saveSessionToken('web-token');
    expect(h.secure.size).toBe(0);
    expect(await store.loadSessionToken()).toBe('web-token');
    await store.clearSessionToken();
    expect(await store.loadSessionToken()).toBeNull();
  });

  it('swallows secure-delete failures during clear', async () => {
    const store = await freshTokenStore();
    await store.saveSessionToken('token-2');
    h.deleteThrows = true;
    await expect(store.clearSessionToken()).resolves.toBeUndefined();
  });
});
