'use client';

import { ArrowRight, Menu, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { buttonVariants, cn } from '@p01/ui';
import { LanguageSwitcher } from '@/components/language-switcher';
import { ThemeToggle } from '@/components/theme-toggle';
import { Link } from '@/i18n/navigation';

const SECTION_LINKS = [
  { key: 'preview', href: '#preview' },
  { key: 'roles', href: '#roles' },
  { key: 'security', href: '#security' },
] as const;

export function LandingHeader() {
  const t = useTranslations('landing');
  const common = useTranslations('common');
  const [open, setOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const closeMenu = (restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) {
      menuButtonRef.current?.focus();
    }
  };

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="relative mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-[11px] font-bold tracking-tight text-primary-foreground shadow-xs">
            P01
          </span>
          <span className="text-sm font-semibold tracking-tight">{common('appName')}</span>
        </Link>

        <nav aria-label={t('nav.home')} className="ms-4 hidden items-center gap-0.5 md:flex">
          {SECTION_LINKS.map((item) => (
            <a
              key={item.key}
              href={item.href}
              className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t(`nav.${item.key}`)}
            </a>
          ))}
        </nav>

        <div className="ms-auto flex items-center gap-1">
          <LanguageSwitcher compact />
          <ThemeToggle />
          <Link
            href="/sign-in"
            className={cn(
              buttonVariants({ variant: 'ghost', size: 'sm' }),
              'hidden sm:inline-flex',
            )}
          >
            {t('nav.signIn')}
          </Link>
          <Link
            href="/sign-up"
            className={cn(buttonVariants({ size: 'sm' }), 'ms-1 hidden sm:inline-flex')}
          >
            {t('nav.getStarted')}
            <ArrowRight className="rtl:-scale-x-100" aria-hidden="true" />
          </Link>
          <button
            ref={menuButtonRef}
            type="button"
            className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'md:hidden')}
            aria-expanded={open}
            aria-controls="landing-mobile-nav"
            aria-label={open ? t('nav.closeMenu') : t('nav.menu')}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>

        {open ? (
          <div
            id="landing-mobile-nav"
            className="animate-fade-in absolute inset-x-0 top-full border-b border-border bg-background px-4 pb-4 pt-2 shadow-[var(--shadow-float)] md:hidden"
          >
            <nav aria-label={t('nav.menu')} className="space-y-0.5">
              {SECTION_LINKS.map((item) => (
                <a
                  key={item.key}
                  href={item.href}
                  onClick={() => closeMenu(false)}
                  className="block rounded-md px-3 py-2.5 text-sm font-medium text-foreground transition-colors duration-150 hover:bg-accent"
                >
                  {t(`nav.${item.key}`)}
                </a>
              ))}
            </nav>
            <div className="mt-3 grid gap-2 border-t border-border pt-3">
              <Link
                href="/sign-in"
                onClick={() => closeMenu(false)}
                className={buttonVariants({ variant: 'outline' })}
              >
                {t('nav.signIn')}
              </Link>
              <Link
                href="/sign-up"
                onClick={() => closeMenu(false)}
                className={buttonVariants({})}
              >
                {t('nav.getStarted')}
                <ArrowRight className="rtl:-scale-x-100" aria-hidden="true" />
              </Link>
            </div>
          </div>
        ) : null}
      </div>
    </header>
  );
}
