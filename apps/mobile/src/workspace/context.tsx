import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Membership, Project } from '../api/types';
import {
  EMPTY_FIELD_CONTEXT,
  type FieldContextSnapshot,
} from '../preferences/storage';
import {
  EMPTY_WORKSPACE,
  loadWorkspace,
  saveWorkspace,
  type StoredWorkspace,
} from './storage';

export interface WorkspaceContextValue {
  readonly ready: boolean;
  readonly tenantId: string | null;
  readonly tenantName: string | null;
  readonly project: Project | null;
  readonly fieldContext: FieldContextSnapshot;
  readonly openProject: (tenant: Membership, project: Project) => Promise<void>;
  readonly leaveProject: () => Promise<void>;
  readonly setFieldContext: (context: FieldContextSnapshot) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { readonly children: ReactNode }) {
  const [workspace, setWorkspace] = useState<StoredWorkspace>(EMPTY_WORKSPACE);
  const [ready, setReady] = useState(false);
  const workspaceRef = useRef(workspace);

  useEffect(() => {
    let active = true;
    void (async () => {
      const stored = await loadWorkspace();
      if (!active) {
        return;
      }
      workspaceRef.current = stored;
      setWorkspace(stored);
      setReady(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  const persist = useCallback(async (next: StoredWorkspace) => {
    workspaceRef.current = next;
    setWorkspace(next);
    await saveWorkspace(next);
  }, []);

  const openProject = useCallback(
    async (tenant: Membership, project: Project) => {
      await persist({
        ...workspaceRef.current,
        tenantId: tenant.tenantId,
        tenantName: tenant.tenantName,
        project,
      });
    },
    [persist],
  );

  const leaveProject = useCallback(async () => {
    await persist({
      ...workspaceRef.current,
      project: null,
    });
  }, [persist]);

  const setFieldContext = useCallback(
    async (context: FieldContextSnapshot) => {
      const projectId = workspaceRef.current.project?.id;
      if (!projectId) {
        return;
      }
      await persist({
        ...workspaceRef.current,
        fieldContexts: {
          ...workspaceRef.current.fieldContexts,
          [projectId]: context,
        },
      });
    },
    [persist],
  );

  const value = useMemo<WorkspaceContextValue>(() => {
    const projectId = workspace.project?.id ?? null;
    const fieldContext = projectId
      ? (workspace.fieldContexts[projectId] ?? EMPTY_FIELD_CONTEXT)
      : EMPTY_FIELD_CONTEXT;
    return {
      ready,
      tenantId: workspace.tenantId,
      tenantName: workspace.tenantName,
      project: workspace.project,
      fieldContext,
      openProject,
      leaveProject,
      setFieldContext,
    };
  }, [ready, workspace, openProject, leaveProject, setFieldContext]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error('useWorkspace must be used inside WorkspaceProvider');
  }
  return context;
}
