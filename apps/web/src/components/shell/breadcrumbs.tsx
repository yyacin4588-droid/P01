'use client';

import { ChevronRight, ListTree } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Fragment, useRef, useState } from 'react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@p01/ui';
import { Link, usePathname } from '@/i18n/navigation';
import { NAV_ITEMS } from '@/lib/nav';
import { useProject } from '@/lib/queries';
import { useWorkspace } from '@/components/workspace/workspace-context';

interface Crumb {
  readonly label: string;
  readonly href?: string;
}

export function Breadcrumbs() {
  const t = useTranslations('topbar');
  const common = useTranslations('common');
  const navT = useTranslations('nav.items');
  const sectionsT = useTranslations('topbar.projectSections');
  const securityT = useTranslations('security');
  const { tenant } = useWorkspace();
  const pathname = usePathname();
  const [trailOpen, setTrailOpen] = useState(false);
  const trailButtonRef = useRef<HTMLButtonElement>(null);

  const base = `/t/${tenant.slug}`;
  const relative = pathname.startsWith(base) ? pathname.slice(base.length) : pathname;
  const segments = relative.split('/').filter(Boolean);
  const isProjectRoute = segments[0] === 'p' && Boolean(segments[1]);
  const projectId = isProjectRoute ? segments[1] : undefined;
  const projectQuery = useProject(tenant.id, projectId);
  const project = projectQuery.data?.project;

  const crumbs: Crumb[] = [{ label: t('home'), href: `${base}/projects` }];

  if (segments[0] === 'account') {
    crumbs.push({ label: t('account') });
    if (segments[1] === 'security') {
      crumbs.push({ label: securityT('title') });
    }
  } else {
    crumbs.push({ label: t('projects'), href: `${base}/projects` });
    if (isProjectRoute) {
      crumbs.push({
        label: project?.name ?? t('currentProject'),
        href: `/t/${tenant.slug}/p/${projectId}/dashboard`,
      });
      const segment = segments[2];
      if (segment) {
        const navItem = NAV_ITEMS.find((item) => item.segment === segment);
        const label = navItem
          ? navT(navItem.key)
          : sectionsT.has(segment)
            ? sectionsT(segment)
            : segment;
        crumbs.push({ label });
      }
    }
  }

  return (
    <>
      <nav aria-label={t('breadcrumb')} className="min-w-0 flex-1">
        <ol className="flex items-center gap-1 text-sm">
          {crumbs.map((crumb, index) => {
            const last = index === crumbs.length - 1;
            return (
              <Fragment key={`${crumb.label}-${index}`}>
                {index > 0 ? (
                  <li
                    aria-hidden="true"
                    className="hidden shrink-0 text-muted-foreground/60 md:block"
                  >
                    <ChevronRight className="size-3.5 rtl:-scale-x-100" />
                  </li>
                ) : null}
                <li className={last ? 'min-w-0 max-[359px]:hidden' : 'hidden min-w-0 md:block'}>
                  {crumb.href && !last ? (
                    <Link
                      href={crumb.href}
                      title={crumb.label}
                      className="block max-w-40 truncate text-muted-foreground transition-colors hover:text-foreground max-lg:inline-flex max-lg:min-h-11 max-lg:items-center"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span
                      aria-current={last ? 'page' : undefined}
                      title={crumb.label}
                      className="block truncate font-medium text-foreground"
                    >
                      {crumb.label}
                    </span>
                  )}
                </li>
              </Fragment>
            );
          })}
          <li className="shrink-0 md:hidden">
            <Button
              ref={trailButtonRef}
              variant="ghost"
              size="icon-sm"
              className="size-11 md:size-8"
              aria-label={t('openBreadcrumb')}
              title={t('openBreadcrumb')}
              aria-haspopup="dialog"
              onClick={() => setTrailOpen(true)}
            >
              <ListTree aria-hidden="true" />
            </Button>
          </li>
        </ol>
      </nav>

      <Dialog open={trailOpen} onOpenChange={setTrailOpen}>
        <DialogContent
          className="max-w-sm"
          closeLabel={common('close')}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trailButtonRef.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>{t('fullBreadcrumbTitle')}</DialogTitle>
            <DialogDescription>{t('fullBreadcrumbBody')}</DialogDescription>
          </DialogHeader>
          <nav aria-label={t('breadcrumb')}>
            <ol className="space-y-1">
              {crumbs.map((crumb, index) => {
                const last = index === crumbs.length - 1;
                return (
                  <li key={`${crumb.label}-${index}`} className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="flex size-6 shrink-0 items-center justify-center rounded-full border border-border text-[11px] tabular-nums text-muted-foreground"
                    >
                      {index + 1}
                    </span>
                    {crumb.href && !last ? (
                      <Link
                        href={crumb.href}
                        onClick={() => setTrailOpen(false)}
                        className="flex min-h-11 min-w-0 flex-1 items-center rounded-md px-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="truncate">{crumb.label}</span>
                      </Link>
                    ) : (
                      <span
                        aria-current={last ? 'page' : undefined}
                        className="flex min-h-11 min-w-0 flex-1 items-center rounded-md px-2 text-sm font-medium text-foreground"
                      >
                        <span className="truncate">{crumb.label}</span>
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>
        </DialogContent>
      </Dialog>
    </>
  );
}
