'use client';

import {
  CalendarDays,
  FileText,
  FolderKanban,
  ListTodo,
  Loader2,
  MapPin,
  Search,
  ShieldAlert,
  Sparkles,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, Dialog, DialogContent, DialogDescription, DialogTitle, cn } from '@p01/ui';
import { useRouter } from '@/i18n/navigation';
import { hasAnyPermission } from '@/lib/permissions';
import { NAV_ITEMS, projectPath, tenantPath } from '@/lib/nav';
import { useGlobalSearch, useProjectDirectory } from '@/lib/queries';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { GlobalSearchGroupKey, GlobalSearchItem } from '@/lib/types';
import { useWorkspace } from '@/components/workspace/workspace-context';

type ResultGroup =
  'projects' | 'pages' | 'documents' | 'plans' | 'snags' | 'tasks' | 'meetings' | 'members';

interface SearchResult {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  readonly excerpt?: string;
  readonly status?: string | null;
  readonly group: ResultGroup;
  readonly href?: string;
  readonly phase?: string;
  readonly icon: LucideIcon;
}

const SERVER_GROUPS: readonly {
  readonly key: Exclude<GlobalSearchGroupKey, 'projects'>;
  readonly group: ResultGroup;
  readonly labelKey:
    | 'documentsGroup'
    | 'plansGroup'
    | 'snagsGroup'
    | 'tasksGroup'
    | 'meetingsGroup'
    | 'membersGroup';
  readonly icon: LucideIcon;
}[] = [
  { key: 'documents', group: 'documents', labelKey: 'documentsGroup', icon: FileText },
  { key: 'plans', group: 'plans', labelKey: 'plansGroup', icon: MapPin },
  { key: 'snags', group: 'snags', labelKey: 'snagsGroup', icon: ShieldAlert },
  { key: 'tasks', group: 'tasks', labelKey: 'tasksGroup', icon: ListTodo },
  { key: 'meetings', group: 'meetings', labelKey: 'meetingsGroup', icon: CalendarDays },
  { key: 'members', group: 'members', labelKey: 'membersGroup', icon: UserRound },
];

export function SearchPalette({
  open,
  onOpenChange,
  currentProjectId,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly currentProjectId?: string;
}) {
  const t = useTranslations('topbar');
  const itemsT = useTranslations('nav.items');
  const { tenant, permissions } = useWorkspace();
  const directory = useProjectDirectory(tenant.id);
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const normalized = query.trim().toLowerCase();
  const debouncedQuery = useDebouncedValue(query, 200);
  const serverQuery = useGlobalSearch(
    tenant.id,
    currentProjectId,
    debouncedQuery,
    open && normalized.length >= 2,
  );

  if (open && !wasOpenRef.current && typeof document !== 'undefined') {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
  }

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      return;
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      const previous = previousFocusRef.current;
      previousFocusRef.current = null;
      if (previous && previous.isConnected) {
        window.requestAnimationFrame(() => previous.focus());
      }
    }
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
    setQuery('');
  }, [tenant.id, currentProjectId]);

  const hrefForServerItem = (
    group: Exclude<GlobalSearchGroupKey, 'projects'>,
    item: GlobalSearchItem,
  ): string | undefined => {
    const projectId = item.projectId ?? currentProjectId;
    if (group === 'members') {
      return projectId ? `/t/${tenant.slug}/p/${projectId}/members` : undefined;
    }
    if (!projectId) {
      return undefined;
    }
    const base = `/t/${tenant.slug}/p/${projectId}`;
    const search = item.reference ? `search=${encodeURIComponent(item.reference)}` : '';
    switch (group) {
      case 'documents':
        return `${base}/documents${search ? `?${search}` : ''}`;
      case 'plans':
        return `${base}/documents?${search ? `${search}&` : ''}type=plan`;
      case 'snags':
        return `${base}/observations?tab=snags${search ? `&${search}` : ''}`;
      case 'tasks':
        return `${base}/meetings?tab=tasks${search ? `&${search}` : ''}`;
      case 'meetings':
        return `${base}/meetings?tab=meetings${search ? `&${search}` : ''}`;
    }
  };

  const results = useMemo<readonly SearchResult[]>(() => {
    if (normalized.length < 2) {
      return [];
    }
    const projects: SearchResult[] = (directory.data?.items ?? [])
      .filter((project) =>
        [project.name, project.code, project.clientName ?? ''].some((value) =>
          value.toLowerCase().includes(normalized),
        ),
      )
      .slice(0, 6)
      .map((project) => ({
        id: `project-${project.id}`,
        label: project.name,
        hint: project.code,
        group: 'projects',
        href: `/t/${tenant.slug}/p/${project.id}/dashboard`,
        icon: FolderKanban,
      }));

    const pages: SearchResult[] = NAV_ITEMS.filter(
      (item) =>
        hasAnyPermission(permissions, item.permissions) &&
        itemsT(item.key).toLowerCase().includes(normalized),
    )
      .slice(0, 8)
      .map((item) => {
        const needsProject = item.scope === 'project';
        const href =
          item.implemented && (!needsProject || currentProjectId)
            ? needsProject
              ? projectPath(tenant.slug, currentProjectId as string, item.segment)
              : tenantPath(tenant.slug, item.segment)
            : undefined;
        return {
          id: `page-${item.key}`,
          label: itemsT(item.key),
          group: 'pages' as const,
          href,
          phase: item.phase,
          icon: item.icon,
        };
      });

    const serverResults: SearchResult[] = [];
    for (const config of SERVER_GROUPS) {
      const group = serverQuery.data?.groups[config.key];
      if (!group) {
        continue;
      }
      for (const item of group.items) {
        serverResults.push({
          id: `${config.key}-${item.id}`,
          label: item.title,
          hint: [item.reference, item.projectName].filter(Boolean).join(' · '),
          excerpt: item.excerpt ?? undefined,
          status: item.status,
          group: config.group,
          href: hrefForServerItem(config.key, item),
          icon: config.icon,
        });
      }
    }

    return [...projects, ...pages, ...serverResults];
  }, [
    currentProjectId,
    directory.data?.items,
    itemsT,
    normalized,
    permissions,
    serverQuery.data?.groups,
    tenant.slug,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [normalized, serverQuery.data]);

  useEffect(() => {
    setActiveIndex((index) => (index < results.length ? index : 0));
  }, [results.length]);

  useEffect(() => {
    const element = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    element?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const go = (result: SearchResult | undefined) => {
    if (!result?.href) {
      return;
    }
    onOpenChange(false);
    router.push(result.href);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => (results.length === 0 ? 0 : (index + 1) % results.length));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) =>
        results.length === 0 ? 0 : (index - 1 + results.length) % results.length,
      );
    } else if (event.key === 'Enter') {
      event.preventDefault();
      go(results[activeIndex]);
    }
  };

  const groups: readonly { readonly key: ResultGroup; readonly label: string }[] = [
    { key: 'projects', label: t('projectsGroup') },
    { key: 'pages', label: t('pagesGroup') },
    ...SERVER_GROUPS.map((config) => ({ key: config.group, label: t(config.labelKey) })),
  ];

  const showServerLoading =
    normalized.length >= 2 &&
    debouncedQuery.trim().toLowerCase() === normalized &&
    serverQuery.isFetching;
  const showServerError = normalized.length >= 2 && serverQuery.isError;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl p-0" closeLabel={t('commands.close')}>
        <DialogTitle className="sr-only">{t('commandTitle')}</DialogTitle>
        <DialogDescription className="sr-only">{t('commandDescription')}</DialogDescription>
        <div className="flex items-center gap-2 border-b border-border px-4">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchLabel')}
            aria-controls="search-results"
            aria-activedescendant={results.length > 0 ? `search-result-${activeIndex}` : undefined}
            className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          {showServerLoading ? (
            <Loader2
              className="size-4 shrink-0 animate-spin text-muted-foreground"
              aria-hidden="true"
            />
          ) : null}
          <kbd className="hidden shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground sm:block">
            Esc
          </kbd>
        </div>

        <div
          ref={listRef}
          id="search-results"
          role="listbox"
          aria-label={t('searchLabel')}
          aria-busy={showServerLoading}
          className="max-h-[60vh] overflow-y-auto p-2"
        >
          {normalized.length >= 2 && showServerError ? (
            <div className="mb-2 flex flex-col items-center gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-3 text-center">
              <p role="alert" className="text-sm text-destructive">
                {t('searchError')}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  void serverQuery.refetch();
                }}
              >
                {t('searchRetry')}
              </Button>
            </div>
          ) : null}
          {normalized.length < 2 ? (
            <p className="flex items-center gap-2 px-3 py-6 text-sm text-muted-foreground">
              <Sparkles className="size-4" aria-hidden="true" />
              {t('searchHint')}
            </p>
          ) : results.length === 0 && showServerError ? null : results.length === 0 &&
            !showServerLoading ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              {t('searchEmpty')}
            </p>
          ) : results.length === 0 && showServerLoading ? (
            <p className="flex items-center justify-center gap-2 px-3 py-6 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              {t('searchLoading')}
            </p>
          ) : (
            <>
              {groups.map((group) => {
                const groupResults = results.filter((result) => result.group === group.key);
                if (groupResults.length === 0) {
                  return null;
                }
                const serverGroupKey = group.key as GlobalSearchGroupKey;
                const serverGroup = serverQuery.data?.groups[serverGroupKey];
                const count = serverGroup?.total ?? groupResults.length;
                return (
                  <div key={group.key} className="mb-1">
                    <p className="flex items-center justify-between gap-2 px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <span>{group.label}</span>
                      {count > groupResults.length ? (
                        <span className="tabular-nums">
                          {t('searchResultsCount', {
                            shown: groupResults.length,
                            total: count,
                          })}
                        </span>
                      ) : null}
                    </p>
                    {groupResults.map((result) => {
                      const index = results.indexOf(result);
                      const Icon = result.icon;
                      return (
                        <button
                          key={result.id}
                          type="button"
                          id={`search-result-${index}`}
                          data-index={index}
                          role="option"
                          aria-selected={index === activeIndex}
                          disabled={!result.href}
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => go(result)}
                          className={cn(
                            'flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-start text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-55',
                            index === activeIndex
                              ? 'bg-accent text-accent-foreground'
                              : 'hover:bg-accent/60',
                          )}
                        >
                          <Icon
                            className="size-4 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2">
                              <span className="min-w-0 flex-1 truncate">{result.label}</span>
                              {result.status ? (
                                <Badge
                                  variant="outline"
                                  className="shrink-0 px-1.5 py-0 text-[10px]"
                                >
                                  {result.status}
                                </Badge>
                              ) : null}
                            </span>
                            {result.hint || result.excerpt ? (
                              <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                                {[result.hint, result.excerpt].filter(Boolean).join(' — ')}
                              </span>
                            ) : null}
                          </span>
                          {result.phase && !result.href ? (
                            <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                              {result.phase}
                            </Badge>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
              {showServerError ? (
                <div className="flex items-center justify-between gap-2 rounded-md bg-destructive/10 px-2 py-2 text-xs text-destructive">
                  <span role="alert">{t('searchError')}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      void serverQuery.refetch();
                    }}
                  >
                    {t('searchRetry')}
                  </Button>
                </div>
              ) : showServerLoading ? (
                <p className="flex items-center justify-center gap-2 px-3 py-2 text-xs text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  {t('searchLoading')}
                </p>
              ) : null}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
