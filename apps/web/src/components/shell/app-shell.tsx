'use client';

import { useParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Dialog, DialogContent, DialogTitle, cn } from '@p01/ui';
import { SearchPalette } from './search-palette';
import { SidebarNav } from './sidebar-nav';
import { Topbar } from './topbar';

const SIDEBAR_STORAGE_KEY = 'p01-sidebar-collapsed';

export function AppShell({ children }: { readonly children: ReactNode }) {
  const t = useTranslations('nav');
  const params = useParams<{ projectId?: string }>();
  const currentProjectId = typeof params.projectId === 'string' ? params.projectId : undefined;
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1');
    } catch {
      setCollapsed(false);
    }
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((current) => {
      const next = !current;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Storage may be unavailable; the in-memory state still applies.
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div className="min-h-dvh bg-background">
      <aside
        className={cn(
          'fixed inset-y-0 start-0 z-40 hidden border-e border-sidebar-border bg-sidebar transition-[width] duration-200 ease-[var(--ease-standard)] lg:block',
          collapsed ? 'w-16' : 'w-64',
        )}
      >
        <SidebarNav collapsed={collapsed} onToggleCollapsed={toggleCollapsed} showToggle />
      </aside>

      <div
        className={cn(
          'flex min-h-dvh flex-col transition-[padding] duration-200',
          collapsed ? 'lg:ps-16' : 'lg:ps-64',
        )}
      >
        <Topbar
          onOpenMenu={(trigger) => {
            menuTriggerRef.current = trigger;
            setMobileOpen(true);
          }}
          onOpenSearch={() => setSearchOpen(true)}
        />
        <main id="main-content" className="mx-auto w-full max-w-[1600px] flex-1 p-4 lg:p-6">
          <div className="animate-fade-in">{children}</div>
        </main>
      </div>

      <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
        <DialogContent
          animation="drawer-start"
          className="inset-y-0 start-0 end-auto m-0 h-dvh w-72 max-w-[85vw] rounded-none border-0 p-0"
          closeLabel={t('menuTitle')}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            menuTriggerRef.current?.focus();
          }}
        >
          <DialogTitle className="sr-only">{t('menuTitle')}</DialogTitle>
          <SidebarNav onNavigate={() => setMobileOpen(false)} />
        </DialogContent>
      </Dialog>

      <SearchPalette
        open={searchOpen}
        onOpenChange={setSearchOpen}
        currentProjectId={currentProjectId}
      />
    </div>
  );
}
