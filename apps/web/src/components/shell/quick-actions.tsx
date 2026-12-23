'use client';

import {
  ClipboardCheck,
  FileText,
  FolderCog,
  FolderPlus,
  ListTree,
  Moon,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Users,
  Zap,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@p01/ui';
import { useRouter } from '@/i18n/navigation';
import { hasPermission } from '@/lib/permissions';
import { useResolvedTheme, useThemeStore } from '@/lib/theme';
import { useWorkspace } from '@/components/workspace/workspace-context';

export function QuickActions({ currentProjectId }: { readonly currentProjectId?: string }) {
  const t = useTranslations('topbar');
  const router = useRouter();
  const { tenant, permissions } = useWorkspace();
  const theme = useResolvedTheme();
  const setPreference = useThemeStore((state) => state.setPreference);
  const canCreate = hasPermission(permissions, 'project:create');
  const canManage = hasPermission(permissions, 'project:update');
  const canManageMembers = hasPermission(permissions, 'project:manage_members');
  const canUploadDocument = hasPermission(permissions, 'document:upload');
  const canCreateSnag = hasPermission(permissions, 'snag:create');
  const canReadVisits = hasPermission(permissions, 'site_visit:read');
  const base = `/t/${tenant.slug}`;
  const projectBase = currentProjectId ? `${base}/p/${currentProjectId}` : null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t('quickActions')}>
          <Zap aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>{t('quickActions')}</DropdownMenuLabel>
        {canCreate ? (
          <DropdownMenuItem onSelect={() => router.push(`${base}/projects?new=1`)}>
            <FolderPlus aria-hidden="true" />
            <span>{t('commands.newProject')}</span>
          </DropdownMenuItem>
        ) : null}
        {projectBase ? (
          <>
            {canUploadDocument ? (
              <DropdownMenuItem onSelect={() => router.push(`${projectBase}/documents?new=1`)}>
                <FileText aria-hidden="true" />
                <span>{t('commands.newDocument')}</span>
              </DropdownMenuItem>
            ) : null}
            {canCreateSnag ? (
              <DropdownMenuItem
                onSelect={() => router.push(`${projectBase}/observations?tab=snags&new=1`)}
              >
                <ShieldAlert aria-hidden="true" />
                <span>{t('commands.newSnag')}</span>
              </DropdownMenuItem>
            ) : null}
            {canReadVisits ? (
              <DropdownMenuItem onSelect={() => router.push(`${projectBase}/visits`)}>
                <ClipboardCheck aria-hidden="true" />
                <span>{t('commands.openVisits')}</span>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onSelect={() => router.push(`${projectBase}/structure`)}>
              <ListTree aria-hidden="true" />
              <span>{t('commands.openStructure')}</span>
            </DropdownMenuItem>
            {canManage || canManageMembers ? (
              <DropdownMenuItem onSelect={() => router.push(`${projectBase}/members`)}>
                <Users aria-hidden="true" />
                <span>{t('commands.openMembers')}</span>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onSelect={() => router.push(`${projectBase}/settings`)}>
              <Settings aria-hidden="true" />
              <span>{t('commands.openSettings')}</span>
            </DropdownMenuItem>
          </>
        ) : (
          <DropdownMenuItem onSelect={() => router.push(`${base}/projects`)}>
            <FolderCog aria-hidden="true" />
            <span>{t('projects')}</span>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => router.push('/account/security')}>
          <ShieldCheck aria-hidden="true" />
          <span>{t('commands.openSecurity')}</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            setPreference(theme === 'dark' ? 'light' : 'dark');
          }}
        >
          {theme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          <span>{t('commands.toggleTheme')}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
