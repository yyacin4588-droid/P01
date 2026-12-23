'use client';

import type { ReactNode } from 'react';
import { Card } from '@p01/ui';

export function MobileRecordList({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <ul aria-label={label} className="space-y-3 md:hidden">
      {children}
    </ul>
  );
}

export function MobileRecordCard({
  reference,
  status,
  actions,
  title,
  subtitle,
  meta = [],
  onTitleClick,
  children,
}: {
  readonly reference?: ReactNode;
  readonly status?: ReactNode;
  readonly actions?: ReactNode;
  readonly title: ReactNode;
  readonly subtitle?: ReactNode;
  readonly meta?: readonly { readonly label: ReactNode; readonly value: ReactNode }[];
  readonly onTitleClick?: () => void;
  readonly children?: ReactNode;
}) {
  return (
    <li>
      <Card className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {reference ? (
              <span className="font-mono text-xs text-muted-foreground">{reference}</span>
            ) : null}
            {status}
          </div>
          {actions}
        </div>
        {onTitleClick ? (
          <button
            type="button"
            onClick={onTitleClick}
            className="mt-1 flex min-h-11 w-full items-center rounded-sm text-start text-base font-medium leading-snug hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {title}
          </button>
        ) : (
          <p className="mt-1 text-base font-medium leading-snug">{title}</p>
        )}
        {subtitle ? <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p> : null}
        {meta.length > 0 ? (
          <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
            {meta.map((item, index) => (
              <div key={index} className="min-w-0">
                <dt className="text-muted-foreground">{item.label}</dt>
                <dd className="truncate font-medium">{item.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {children}
      </Card>
    </li>
  );
}
