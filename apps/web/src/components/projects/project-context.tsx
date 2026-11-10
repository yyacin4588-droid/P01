'use client';

import { createContext, useContext } from 'react';
import type { Project } from '@/lib/types';

interface ProjectContextValue {
  readonly project: Project;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

export function ProjectProvider({
  project,
  children,
}: {
  readonly project: Project;
  readonly children: React.ReactNode;
}) {
  return <ProjectContext.Provider value={{ project }}>{children}</ProjectContext.Provider>;
}

export function useProjectContext(): ProjectContextValue {
  const value = useContext(ProjectContext);
  if (!value) {
    throw new Error('useProjectContext must be used inside the project layout');
  }
  return value;
}
