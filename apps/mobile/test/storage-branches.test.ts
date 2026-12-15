import { beforeEach, describe, expect, it, vi } from 'vitest';

const storageState = vi.hoisted(() => ({
  data: new Map<string, string>(),
  failGet: false,
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (key: string) => {
      if (storageState.failGet) {
        throw new Error('storage unavailable');
      }
      return storageState.data.get(key) ?? null;
    },
    setItem: async (key: string, value: string) => {
      storageState.data.set(key, value);
    },
    removeItem: async (key: string) => {
      storageState.data.delete(key);
    },
  },
}));

vi.mock('react-native', () => ({
  I18nManager: {
    isRTL: false,
    allowRTL: () => undefined,
    forceRTL: () => undefined,
  },
}));

import {
  DEFAULT_PREFERENCES,
  EMPTY_FIELD_CONTEXT,
  clearPreferences,
  loadPreferences,
  parsePreferences,
  savePreferences,
} from '../src/preferences/storage';
import {
  EMPTY_WORKSPACE,
  clearWorkspace,
  loadWorkspace,
  parseWorkspace,
  saveWorkspace,
} from '../src/workspace/storage';

beforeEach(() => {
  storageState.data.clear();
  storageState.failGet = false;
});

describe('preferences parsing branches', () => {
  it('returns defaults for null, malformed and non-object payloads', () => {
    expect(parsePreferences(null)).toBe(DEFAULT_PREFERENCES);
    expect(parsePreferences('not json')).toBe(DEFAULT_PREFERENCES);
    expect(parsePreferences('"text"')).toBe(DEFAULT_PREFERENCES);
    expect(parsePreferences('42')).toBe(DEFAULT_PREFERENCES);
    expect(parsePreferences('null')).toBe(DEFAULT_PREFERENCES);
  });

  it('parses a full valid payload and sanitises invalid fields', () => {
    const parsed = parsePreferences(
      JSON.stringify({
        locale: 'fr',
        themeMode: 'dark',
        serverUrl: 'http://192.168.1.20:4000',
        lastTenantId: 'tenant-1',
        lastProjectId: 'project-1',
        fieldContexts: {
          'project-1': { buildingId: 'b-1', buildingName: 'Bâtiment A', roomId: 42 },
          'project-2': 'junk',
          'project-3': null,
        },
      }),
    );
    expect(parsed.locale).toBe('fr');
    expect(parsed.themeMode).toBe('dark');
    expect(parsed.serverUrl).toBe('http://192.168.1.20:4000');
    expect(parsed.lastTenantId).toBe('tenant-1');
    expect(parsed.fieldContexts['project-1']?.buildingId).toBe('b-1');
    expect(parsed.fieldContexts['project-1']?.buildingName).toBe('Bâtiment A');
    expect(parsed.fieldContexts['project-1']?.roomId).toBeNull();
    expect(parsed.fieldContexts['project-2']).toBeUndefined();
    expect(parsed.fieldContexts['project-3']).toBeUndefined();
  });

  it('falls back for invalid locale/theme and blank or non-string values', () => {
    for (const raw of [
      JSON.stringify({ locale: 'de', themeMode: 'neon', serverUrl: '   ', lastTenantId: 7 }),
      JSON.stringify({ locale: 5, themeMode: null, serverUrl: null }),
      JSON.stringify({ fieldContexts: 'nope' }),
    ]) {
      const parsed = parsePreferences(raw);
      expect(parsed.locale).toBe('ar');
      expect(parsed.themeMode).toBe('system');
      expect(parsed.serverUrl).toBeNull();
      expect(parsed.lastTenantId).toBeNull();
      expect(parsed.fieldContexts).toEqual({});
    }
    for (const themeMode of ['light', 'dark', 'system'] as const) {
      expect(parsePreferences(JSON.stringify({ themeMode })).themeMode).toBe(themeMode);
    }
    expect(EMPTY_FIELD_CONTEXT.buildingId).toBeNull();
  });

  it('loads, saves, clears and fails closed on storage errors', async () => {
    await savePreferences({ ...DEFAULT_PREFERENCES, locale: 'en', lastProjectId: 'p-9' });
    expect((await loadPreferences()).lastProjectId).toBe('p-9');
    await clearPreferences();
    expect(await loadPreferences()).toEqual(DEFAULT_PREFERENCES);

    storageState.failGet = true;
    expect(await loadPreferences()).toEqual(DEFAULT_PREFERENCES);
  });
});

describe('workspace parsing branches', () => {
  it('returns the empty workspace for null, malformed and non-record payloads', () => {
    expect(parseWorkspace(null)).toBe(EMPTY_WORKSPACE);
    expect(parseWorkspace('not json')).toBe(EMPTY_WORKSPACE);
    expect(parseWorkspace('"text"')).toBe(EMPTY_WORKSPACE);
    expect(parseWorkspace('[1,2]')).toBe(EMPTY_WORKSPACE);
    expect(parseWorkspace('null')).toBe(EMPTY_WORKSPACE);
  });

  it('parses tenant, project and field contexts, dropping invalid snapshots', () => {
    const parsed = parseWorkspace(
      JSON.stringify({
        tenantId: 'tenant-1',
        tenantName: 42,
        project: { id: 'p-1', code: 'P1', name: 'Tour A' },
        fieldContexts: {
          'p-1': { buildingId: 'b-1', lotName: 'Gros œuvre' },
          'p-2': 'junk',
        },
      }),
    );
    expect(parsed.tenantId).toBe('tenant-1');
    expect(parsed.tenantName).toBeNull();
    expect(parsed.project?.code).toBe('P1');
    expect(parsed.fieldContexts['p-1']?.buildingId).toBe('b-1');
    expect(parsed.fieldContexts['p-1']?.lotName).toBe('Gros œuvre');
    expect(parsed.fieldContexts['p-1']?.roomId).toBeNull();
    expect(parsed.fieldContexts['p-2']).toBeUndefined();
  });

  it('rejects partial projects and non-record fieldContexts', () => {
    for (const project of [
      { id: 'p-1', name: 'No code' },
      { code: 'P1', name: 'No id' },
      { id: 'p-1', code: 'P1' },
      'project',
      null,
    ]) {
      const parsed = parseWorkspace(JSON.stringify({ project, fieldContexts: [1] }));
      expect(parsed.project).toBeNull();
      expect(parsed.fieldContexts).toEqual({});
    }
  });

  it('loads, saves, clears and fails closed on storage errors', async () => {
    await saveWorkspace({ ...EMPTY_WORKSPACE, tenantId: 't-7' });
    expect((await loadWorkspace()).tenantId).toBe('t-7');
    await clearWorkspace();
    expect(await loadWorkspace()).toEqual(EMPTY_WORKSPACE);

    storageState.failGet = true;
    expect(await loadWorkspace()).toEqual(EMPTY_WORKSPACE);
  });
});
