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
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  Users,
  Wrench,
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
  readonly permissions: readonly string[];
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
    permissions: ['project:read'],
    implemented: true,
  },
  {
    key: 'projects',
    group: 'workspace',
    icon: FolderKanban,
    phase: 'P1',
    scope: 'tenant',
    segment: 'projects',
    permissions: ['project:read'],
    implemented: true,
  },
  {
    key: 'visits',
    group: 'workspace',
    icon: ClipboardCheck,
    phase: 'P2',
    scope: 'project',
    segment: 'visits',
    permissions: ['site_visit:read'],
    implemented: true,
  },
  {
    key: 'observations',
    group: 'workspace',
    icon: TriangleAlert,
    phase: 'P2',
    scope: 'project',
    segment: 'observations',
    permissions: ['observation:read', 'snag:read'],
    implemented: true,
  },
  {
    key: 'reports',
    group: 'workspace',
    icon: FileText,
    phase: 'P2',
    scope: 'project',
    segment: 'reports',
    permissions: ['document:read'],
    implemented: true,
  },
  {
    key: 'documents',
    group: 'management',
    icon: FolderOpen,
    phase: 'P2',
    scope: 'project',
    segment: 'documents',
    permissions: ['document:read'],
    implemented: true,
  },
  {
    key: 'planning',
    group: 'management',
    icon: CalendarRange,
    phase: 'P3',
    scope: 'project',
    segment: 'planning',
    permissions: ['schedule:read'],
    implemented: true,
  },
  {
    key: 'quantities',
    group: 'management',
    icon: Ruler,
    phase: 'P3',
    scope: 'project',
    segment: 'quantities',
    permissions: ['quantity:read', 'finance:read', 'resource:read'],
    implemented: true,
  },
  {
    key: 'quality',
    group: 'management',
    icon: BadgeCheck,
    phase: 'P2',
    scope: 'project',
    segment: 'quality',
    permissions: ['quality_check:read'],
    implemented: true,
  },
  {
    key: 'meetings',
    group: 'management',
    icon: Users,
    phase: 'P2',
    scope: 'project',
    segment: 'meetings',
    permissions: ['meeting:read', 'task:read'],
    implemented: true,
  },
  {
    key: 'assistant',
    group: 'intelligence',
    icon: Sparkles,
    phase: 'P5',
    scope: 'project',
    segment: 'assistant',
    permissions: ['ai:use'],
    implemented: true,
  },
  {
    key: 'library',
    group: 'intelligence',
    icon: BookOpen,
    phase: 'P6',
    scope: 'project',
    segment: 'library',
    permissions: ['library:read'],
    implemented: true,
  },
  {
    key: 'bim',
    group: 'intelligence',
    icon: Boxes,
    phase: 'P4',
    scope: 'project',
    segment: 'bim',
    permissions: ['bim:read'],
    implemented: true,
  },
  {
    key: 'reception',
    group: 'intelligence',
    icon: PackageCheck,
    phase: 'P6',
    scope: 'project',
    segment: 'reception',
    permissions: ['reception:read'],
    implemented: true,
  },
  {
    key: 'operations',
    group: 'intelligence',
    icon: Wrench,
    phase: 'P6',
    scope: 'project',
    segment: 'operations',
    permissions: ['maintenance:read', 'resource:read'],
    implemented: true,
  },
  {
    key: 'settings',
    group: 'intelligence',
    icon: Settings,
    phase: 'P1',
    scope: 'project',
    segment: 'settings',
    permissions: ['project:read'],
    implemented: true,
  },
  {
    key: 'admin',
    group: 'intelligence',
    icon: ShieldCheck,
    phase: 'P6',
    scope: 'tenant',
    segment: 'admin',
    permissions: ['admin:manage'],
    implemented: true,
  },
];

export function projectPath(tenantSlug: string, projectId: string, segment: string): string {
  return `/t/${tenantSlug}/p/${projectId}/${segment}`;
}

export function tenantPath(tenantSlug: string, segment: string): string {
  return `/t/${tenantSlug}/${segment}`;
}
