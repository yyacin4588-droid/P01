import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_LOCALE, isLocale, type Locale } from '../i18n';
import type { ThemeMode } from '../theme';

const STORAGE_KEY = 'p01.mobile.preferences.v1';

export interface FieldContextSnapshot {
  readonly buildingId: string | null;
  readonly buildingName: string | null;
  readonly floorId: string | null;
  readonly floorName: string | null;
  readonly zoneId: string | null;
  readonly zoneName: string | null;
  readonly roomId: string | null;
  readonly roomName: string | null;
  readonly lotId: string | null;
  readonly lotName: string | null;
}

export const EMPTY_FIELD_CONTEXT: FieldContextSnapshot = {
  buildingId: null,
  buildingName: null,
  floorId: null,
  floorName: null,
  zoneId: null,
  zoneName: null,
  roomId: null,
  roomName: null,
  lotId: null,
  lotName: null,
};

export interface StoredPreferences {
  readonly locale: Locale;
  readonly themeMode: ThemeMode;
  readonly serverUrl: string | null;
  readonly lastTenantId: string | null;
  readonly lastProjectId: string | null;
  readonly fieldContexts: Readonly<Record<string, FieldContextSnapshot>>;
}

export const DEFAULT_PREFERENCES: StoredPreferences = {
  locale: DEFAULT_LOCALE,
  themeMode: 'system',
  serverUrl: null,
  lastTenantId: null,
  lastProjectId: null,
  fieldContexts: {},
};

function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'system';
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function parseFieldContext(value: unknown): FieldContextSnapshot | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const record = value as Record<string, unknown>;
  const keys: readonly (keyof FieldContextSnapshot)[] = [
    'buildingId',
    'buildingName',
    'floorId',
    'floorName',
    'zoneId',
    'zoneName',
    'roomId',
    'roomName',
    'lotId',
    'lotName',
  ];
  const result: Record<string, string | null> = {};
  for (const key of keys) {
    result[key] = optionalString(record[key]);
  }
  return result as unknown as FieldContextSnapshot;
}

export function parsePreferences(raw: string | null): StoredPreferences {
  if (!raw) {
    return DEFAULT_PREFERENCES;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return DEFAULT_PREFERENCES;
  }
  if (!parsed || typeof parsed !== 'object') {
    return DEFAULT_PREFERENCES;
  }
  const record = parsed as Record<string, unknown>;
  const fieldContexts: Record<string, FieldContextSnapshot> = {};
  if (record.fieldContexts && typeof record.fieldContexts === 'object') {
    for (const [projectId, value] of Object.entries(record.fieldContexts)) {
      const parsedContext = parseFieldContext(value);
      if (parsedContext) {
        fieldContexts[projectId] = parsedContext;
      }
    }
  }
  return {
    locale: isLocale(typeof record.locale === 'string' ? record.locale : null)
      ? (record.locale as Locale)
      : DEFAULT_LOCALE,
    themeMode: isThemeMode(record.themeMode) ? record.themeMode : 'system',
    serverUrl: optionalString(record.serverUrl),
    lastTenantId: optionalString(record.lastTenantId),
    lastProjectId: optionalString(record.lastProjectId),
    fieldContexts,
  };
}

export async function loadPreferences(): Promise<StoredPreferences> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return parsePreferences(raw);
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export async function savePreferences(preferences: StoredPreferences): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
}

export async function clearPreferences(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}
