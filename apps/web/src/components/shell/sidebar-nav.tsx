'use client';

import { ChevronsLeft, ChevronsRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import { Badge, Button, cn } from '@p01/ui';
import { Link, usePathname } from '@/i18n/navigation';
import { hasAnyPermission } from '@/lib/permissions';
import { NAV_GROUPS, NAV_ITEMS, projectPath, tenantPath } from '@/lib/nav';
import { useWorkspace } from '@/components/workspace/workspace-context';

export function SidebarNav({
  collapsed = false,
  onToggleCollapsed,
  showToggle = false,
  onNavigate,
}: {
  readonly collapsed?: boolean;
  readonly onToggleCollapsed?: () => void;
  readonly showToggle?: boolean;
  readonly onNavigate?: () => void;
}) {
  const t = useTranslations('nav');
  const common = useTranslations('common');
  const { tenant, permissions } = useWorkspace();
  const pathname = usePathname();
  const params = useParams<{ projectId?: string }>();
  const projectId = typeof params.projectId === 'string' ? params.projectId : undefined;
  const itemsT = useTranslations('nav.items');

  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar text-sidebar-foreground">
      <div
        className={cn(
          'flex h-14 shrink-0 items-center gap-2 border-b border-sidebar-border px-3',
          collapsed && 'justify-center px-2',
        )}
      >
        <Link
          href={`/t/${tenant.slug}/projects`}
          title={collapsed ? tenant.name : undefined}
          className="flex min-w-0 items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={onNavigate}
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-[11px] font-bold tracking-tight text-primary-foreground shadow-xs">
            P01
          </span>
          {collapsed ? null : (
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold leading-tight">
                {tenant.name}
              </span>
              <span className="block truncate text-[11px] leading-tight text-muted-foreground">
                {common('appName')}
              </span>
            </span>
          )}
        </Link>
      </div>

      <nav
        aria-label={t('menuTitle')}
        className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2.5"
      >
        {NAV_GROUPS.map((group) => {
          const items = NAV_ITEMS.filter(
            (item) => item.group === group && hasAnyPermission(permissions, item.permissions),
          );
          if (items.length === 0) {
            return null;
          }
          return (
            <div key={group} className="mb-2.5 last:mb-0">
              {collapsed ? (
                <div className="mx-2 my-2 h-px bg-sidebar-border" aria-hidden="true" />
              ) : (
                <p className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  {t(`groups.${group}`)}
                </p>
              )}
              <ul className="space-y-0.5">
                {items.map((item) => {
                  const needsProject = item.scope === 'project';
                  const href = needsProject
                    ? projectId
                      ? projectPath(tenant.slug, projectId, item.segment)
                      : null
                    : tenantPath(tenant.slug, item.segment);
                  const enabled = item.implemented && (!needsProject || Boolean(projectId));
                  const active =
                    enabled && href ? pathname === href || pathname.startsWith(`${href}/`) : false;
                  const Icon = item.icon;
                  const label = itemsT(item.key);
                  const title = enabled
                    ? label
                    : needsProject && !projectId
                      ? t('selectProjectFirst')
                      : t('plannedHint', { phase: item.phase });

                  const content = (
                    <>
                      <Icon
                        className={cn('size-4 shrink-0', active ? 'text-primary' : 'opacity-80')}
                        aria-hidden="true"
                      />
                      {collapsed ? null : <span className="min-w-0 flex-1 truncate">{label}</span>}
                      {!collapsed && !item.implemented ? (
                        <Badge variant="outline" className="px-1.5 py-0 text-[10px] font-semibold">
                          {item.phase}
                        </Badge>
                      ) : null}
                    </>
                  );

                  return (
                    <li key={item.key}>
                      {enabled && href ? (
                        <Link
                          href={href}
                          title={title}
                          aria-label={collapsed ? label : undefined}
                          aria-current={active ? 'page' : undefined}
                          onClick={onNavigate}
                          className={cn(
                            'relative flex min-h-9 items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] font-medium transition-colors duration-150 max-lg:min-h-11 max-lg:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            collapsed && 'justify-center px-0',
                            active
                              ? 'bg-primary/10 font-semibold text-primary before:absolute before:inset-y-1.5 before:start-0 before:w-0.5 before:rounded-full before:bg-primary'
                              : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                          )}
                        >
                          {content}
                        </Link>
                      ) : (
                        <span
                          title={title}
                          aria-label={collapsed ? title : undefined}
                          aria-disabled="true"
                          className={cn(
                            'flex min-h-9 cursor-not-allowed items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] font-medium text-muted-foreground max-lg:min-h-11 max-lg:text-sm',
                            collapsed && 'justify-center px-0',
                          )}
                        >
                          {content}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {showToggle ? (
        <div className="shrink-0 border-t border-sidebar-border bg-sidebar p-2">
          <Button
            variant="ghost"
            size={collapsed ? 'icon' : 'sm'}
            className={cn('w-full', collapsed ? 'mx-auto' : 'justify-start')}
            onClick={onToggleCollapsed}
            aria-label={collapsed ? t('expandSidebar') : t('collapseSidebar')}
            title={collapsed ? t('expandSidebar') : t('collapseSidebar')}
          >
            {collapsed ? (
              <ChevronsRight className="rtl:-scale-x-100" aria-hidden="true" />
            ) : (
              <>
                <ChevronsLeft className="rtl:-scale-x-100" aria-hidden="true" />
                <span>{t('collapseSidebar')}</span>
              </>
            )}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
