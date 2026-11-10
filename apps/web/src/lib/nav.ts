import {
  BadgeCheck,
  BookOpen,
  Boxes,
  CalendarRange,
  ClipboardCheck,
  FileText,
  FolderKanban,
  FolderOpen,
  LayoutDashboard,
  PackageCheck,
  Ruler,
  Settings,
  Sparkles,
  TriangleAlert,
  Users,
  type LucideIcon,
} from 'lucide-react';

export type NavGroup = 'workspace' | 'management' | 'intelligence';
export type NavPhase = 'P1' | 'P2' | 'P3' | 'P4' | 'P5' | 'P6';

export interface NavItemDefinition {
  readonly key: string;
  readonly group: NavGroup;
  readonly icon: LucideIcon;
  readonly phase: NavPhase;
  readonly scope: 'tenant' | 'project';
  readonly segment: string;
  readonly permission: string;
  readonly implemented: boolean;
}

export const NAV_GROUPS: readonly NavGroup[] = ['workspace', 'management', 'intelligence'];

export const NAV_ITEMS: readonly NavItemDefinition[] = [
  {
    key: 'dashboard',
    group: 'workspace',
    icon: LayoutDashboard,
    phase: 'P1',
    scope: 'project',
    segment: 'dashboard',
    permission: 'project:read',
    implemented: true,
  },
  {
    key: 'projects',
    group: 'workspace',
    icon: FolderKanban,
    phase: 'P1',
    scope: 'tenant',
    segment: 'projects',
    permission: 'project:read',
    implemented: true,
  },
  {
    key: 'visits',
    group: 'workspace',
    icon: ClipboardCheck,
    phase: 'P2',
    scope: 'project',
    segment: 'visits',
    permission: 'project:read',
    implemented: false,
  },
  {
    key: 'observations',
    group: 'workspace',
    icon: TriangleAlert,
    phase: 'P2',
    scope: 'project',
    segment: 'observations',
    permission: 'project:read',
    implemented: false,
  },
  {
    key: 'reports',
    group: 'workspace',
    icon: FileText,
    phase: 'P2',
    scope: 'project',
    segment: 'reports',
    permission: 'project:read',
    implemented: false,
  },
  {
    key: 'documents',
    group: 'management',
    icon: FolderOpen,
    phase: 'P2',
    scope: 'project',
    segment: 'documents',
    permission: 'project:read',
    implemented: false,
  },
  {
    key: 'planning',
    group: 'management',
    icon: CalendarRange,
    phase: 'P3',
    scope: 'project',
    segment: 'planning',
    permission: 'project:read',
    implemented: false,
  },
  {
    key: 'quantities',
    group: 'management',
    icon: Ruler,
    phase: 'P3',
    scope: 'project',
    segment: 'quantities',
    permission: 'project:read',
    implemented: false,
  },
  {
    key: 'quality',
    group: 'management',
    icon: BadgeCheck,
    phase: 'P2',
    scope: 'project',
    segment: 'quality',
    permission: 'project:read',
    implemented: false,
  },
  {
    key: 'meetings',
    group: 'management',
    icon: Users,
    phase: 'P2',
    scope: 'project',
    segment: 'meetings',
    permission: 'project:read',
    implemented: false,
  },
  {
    key: 'assistant',
    group: 'intelligence',
    icon: Sparkles,
    phase: 'P5',
    scope: 'project',
    segment: 'assistant',
    permission: 'project:read',
    implemented: false,
  },
  {
    key: 'library',
    group: 'intelligence',
    icon: BookOpen,
    phase: 'P6',
    scope: 'project',
    segment: 'library',
    permission: 'project:read',
    implemented: false,
  },
  {
    key: 'bim',
    group: 'intelligence',
    icon: Boxes,
    phase: 'P4',
    scope: 'project',
    segment: 'bim',
    permission: 'project:read',
    implemented: false,
  },
  {
    key: 'reception',
    group: 'intelligence',
    icon: PackageCheck,
    phase: 'P6',
    scope: 'project',
    segment: 'reception',
    permission: 'project:read',
    implemented: false,
  },
  {
    key: 'settings',
    group: 'intelligence',
    icon: Settings,
    phase: 'P1',
    scope: 'project',
    segment: 'settings',
    permission: 'project:read',
    implemented: true,
  },
];

export function projectPath(tenantSlug: string, projectId: string, segment: string): string {
  return `/t/${tenantSlug}/p/${projectId}/${segment}`;
}

export function tenantPath(tenantSlug: string, segment: string): string {
  return `/t/${tenantSlug}/${segment}`;
}
