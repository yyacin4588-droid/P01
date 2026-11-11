'use client';

import { FolderKanban, Search, Sparkles, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Dialog, DialogContent, DialogDescription, DialogTitle, cn } from '@p01/ui';
import { useRouter } from '@/i18n/navigation';
import { hasAnyPermission } from '@/lib/permissions';
import { NAV_ITEMS, projectPath, tenantPath } from '@/lib/nav';
import { useProjectDirectory } from '@/lib/queries';
import { useWorkspace } from '@/components/workspace/workspace-context';

interface SearchResult {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  readonly group: 'projects' | 'pages';
  readonly href?: string;
  readonly phase?: string;
  readonly icon: LucideIcon;
}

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

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  const normalized = query.trim().toLowerCase();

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

    return [...projects, ...pages];
  }, [currentProjectId, directory.data?.items, itemsT, normalized, permissions, tenant.slug]);

  useEffect(() => {
    setActiveIndex(0);
  }, [normalized]);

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

  const groups: readonly { key: 'projects' | 'pages'; label: string }[] = [
    { key: 'projects', label: t('projectsGroup') },
    { key: 'pages', label: t('pagesGroup') },
  ];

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
          <kbd className="hidden shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground sm:block">
            Esc
          </kbd>
        </div>

        <div
          ref={listRef}
          id="search-results"
          role="listbox"
          aria-label={t('searchLabel')}
          className="max-h-[60vh] overflow-y-auto p-2"
        >
          {normalized.length < 2 ? (
            <p className="flex items-center gap-2 px-3 py-6 text-sm text-muted-foreground">
              <Sparkles className="size-4" aria-hidden="true" />
              {t('searchHint')}
            </p>
          ) : results.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              {t('searchEmpty')}
            </p>
          ) : (
            groups.map((group) => {
              const groupResults = results.filter((result) => result.group === group.key);
              if (groupResults.length === 0) {
                return null;
              }
              return (
                <div key={group.key} className="mb-1">
                  <p className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.label}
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
                        <span className="min-w-0 flex-1 truncate">{result.label}</span>
                        {result.hint ? (
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {result.hint}
                          </span>
                        ) : null}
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
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
