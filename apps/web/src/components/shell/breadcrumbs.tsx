'use client';

import { ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Fragment } from 'react';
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
  const navT = useTranslations('nav.items');
  const sectionsT = useTranslations('topbar.projectSections');
  const securityT = useTranslations('security');
  const { tenant } = useWorkspace();
  const pathname = usePathname();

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
    <nav aria-label={t('breadcrumb')} className="min-w-0 flex-1">
      <ol className="flex items-center gap-1 text-sm">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          return (
            <Fragment key={`${crumb.label}-${index}`}>
              {index > 0 ? (
                <li aria-hidden="true" className="shrink-0 text-muted-foreground/60">
                  <ChevronRight className="size-3.5 rtl:-scale-x-100" />
                </li>
              ) : null}
              <li
                className={
                  last
                    ? 'min-w-0'
                    : index === 0
                      ? 'hidden min-w-0 shrink-0 sm:block'
                      : 'hidden min-w-0 md:block'
                }
              >
                {crumb.href && !last ? (
                  <Link
                    href={crumb.href}
                    title={crumb.label}
                    className="block max-w-40 truncate text-muted-foreground transition-colors hover:text-foreground"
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
      </ol>
    </nav>
  );
}
