'use client';

import { Menu, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import { Button } from '@p01/ui';
import { Breadcrumbs } from './breadcrumbs';
import { NotificationsCenter } from './notifications-center';
import { ProfileMenu } from './profile-menu';
import { ProjectSwitcher } from './project-switcher';
import { QuickActions } from './quick-actions';
import { WorkspaceSwitcher } from './workspace-switcher';

export function Topbar({
  onOpenMenu,
  onOpenSearch,
}: {
  readonly onOpenMenu: (trigger: HTMLButtonElement) => void;
  readonly onOpenSearch: () => void;
}) {
  const t = useTranslations('topbar');
  const common = useTranslations('common');
  const params = useParams<{ projectId?: string }>();
  const projectId = typeof params.projectId === 'string' ? params.projectId : undefined;

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/95 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/85 lg:px-4">
      <div className="flex h-14 items-center gap-2 max-lg:[&_button]:min-h-11 max-lg:[&_button]:min-w-11">
        <Button
          variant="ghost"
          size="icon"
          className="shrink-0 lg:hidden"
          onClick={(event) => onOpenMenu(event.currentTarget)}
          aria-label={common('openMenu')}
        >
          <Menu aria-hidden="true" />
        </Button>

        <Breadcrumbs />

        <div className="flex shrink-0 items-center gap-0.5">
          <Button
            variant="outline"
            size="sm"
            className="hidden w-44 justify-start gap-2 text-muted-foreground xl:inline-flex 2xl:w-64"
            onClick={onOpenSearch}
          >
            <Search aria-hidden="true" />
            <span className="flex-1 truncate text-start">{t('searchPlaceholder')}</span>
            <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium">
              {common('commandHint')}
            </kbd>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="xl:hidden"
            onClick={onOpenSearch}
            aria-label={t('searchLabel')}
          >
            <Search aria-hidden="true" />
          </Button>

          <div className="mx-1 hidden h-6 w-px bg-border sm:block" aria-hidden="true" />

          <div className="hidden sm:block">
            <WorkspaceSwitcher />
          </div>
          <ProjectSwitcher />
          <QuickActions currentProjectId={projectId} />
          <NotificationsCenter />
          <ProfileMenu />
        </div>
      </div>

      <div className="flex items-center gap-1 border-t border-border/70 py-0.5 md:hidden">
        <WorkspaceSwitcher compact />
        <span aria-hidden="true" className="h-4 w-px shrink-0 bg-border" />
        <ProjectSwitcher compact />
      </div>
    </header>
  );
}
