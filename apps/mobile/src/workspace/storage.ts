import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Project } from '../api/types';
import {
  EMPTY_FIELD_CONTEXT,
  type FieldContextSnapshot,
} from '../preferences/storage';

const WORKSPACE_KEY = 'p01.mobile.workspace.v1';

export interface StoredWorkspace {
  readonly tenantId: string | null;
  readonly tenantName: string | null;
  readonly project: Project | null;
  readonly fieldContexts: Readonly<Record<string, FieldContextSnapshot>>;
}

export const EMPTY_WORKSPACE: StoredWorkspace = {
  tenantId: null,
  tenantName: null,
  project: null,
  fieldContexts: {},
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseProject(value: unknown): Project | null {
  if (!isRecord(value)) {
    return null;
  }
  if (
    typeof value.id !== 'string' ||
    typeof value.code !== 'string' ||
    typeof value.name !== 'string'
  ) {
    return null;
  }
  return value as unknown as Project;
}

function parseFieldContexts(value: unknown): Record<string, FieldContextSnapshot> {
  const contexts: Record<string, FieldContextSnapshot> = {};
  if (!isRecord(value)) {
    return contexts;
  }
  for (const [projectId, snapshot] of Object.entries(value)) {
    if (isRecord(snapshot)) {
      contexts[projectId] = { ...EMPTY_FIELD_CONTEXT, ...snapshot } as FieldContextSnapshot;
    }
  }
  return contexts;
}

export function parseWorkspace(raw: string | null): StoredWorkspace {
  if (!raw) {
    return EMPTY_WORKSPACE;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) {
      return EMPTY_WORKSPACE;
    }
    return {
      tenantId: typeof parsed.tenantId === 'string' ? parsed.tenantId : null,
      tenantName: typeof parsed.tenantName === 'string' ? parsed.tenantName : null,
      project: parseProject(parsed.project),
      fieldContexts: parseFieldContexts(parsed.fieldContexts),
    };
  } catch {
    return EMPTY_WORKSPACE;
  }
}

export async function loadWorkspace(): Promise<StoredWorkspace> {
  try {
    return parseWorkspace(await AsyncStorage.getItem(WORKSPACE_KEY));
  } catch {
    return EMPTY_WORKSPACE;
  }
}

export async function saveWorkspace(workspace: StoredWorkspace): Promise<void> {
  await AsyncStorage.setItem(WORKSPACE_KEY, JSON.stringify(workspace));
}

export async function clearWorkspace(): Promise<void> {
  await AsyncStorage.removeItem(WORKSPACE_KEY);
}
