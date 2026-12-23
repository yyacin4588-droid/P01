'use client';

import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { Card } from '@p01/ui';

/**
 * Keeps dense analytical indicators available without pushing the working
 * register below the fold. Lists stay first; analytics expand on demand.
 */
export function AnalyticsPanel({
  id,
  title,
  description,
  children,
  defaultOpen = false,
}: {
  readonly id: string;
  readonly title?: ReactNode;
  readonly description?: ReactNode;
  readonly children: ReactNode;
  readonly defaultOpen?: boolean;
}) {
  const common = useTranslations('common');
  const [open, setOpen] = useState(defaultOpen);

  return (
    <Card className="overflow-hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 w-full items-center justify-between gap-2 px-4 py-3 text-start text-sm font-medium transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring lg:min-h-9"
      >
        <span className="min-w-0">
          <span className="block">{title ?? common('analyticsToggle')}</span>
          {description ? (
            <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
              {description}
            </span>
          ) : null}
        </span>
        <ChevronDown
          className={`size-4 shrink-0 text-muted-foreground transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      <div id={id} hidden={!open} className="space-y-3 border-t border-border p-4">
        {children}
      </div>
    </Card>
  );
}
