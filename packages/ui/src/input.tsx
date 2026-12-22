import type * as React from 'react';
import { cn } from './lib/cn';

const DATE_INPUT_TYPES = new Set(['date', 'datetime-local', 'month', 'time', 'week']);

export function Input({ className, type = 'text', dir, ...props }: React.ComponentProps<'input'>) {
  const isDateInput = DATE_INPUT_TYPES.has(type);
  return (
    <input
      type={type}
      dir={dir ?? (isDateInput ? 'ltr' : undefined)}
      className={cn(
        'flex h-9 w-full rounded-md border border-input bg-surface px-3 py-1 text-sm shadow-xs transition-[border-color,box-shadow] duration-150 ease-[var(--ease-standard)] file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground hover:border-muted-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/30',
        isDateInput && 'text-start tabular-nums',
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(
        'flex min-h-20 w-full rounded-md border border-input bg-surface px-3 py-2 text-sm shadow-xs transition-[border-color,box-shadow] duration-150 ease-[var(--ease-standard)] placeholder:text-muted-foreground hover:border-muted-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/30',
        className,
      )}
      {...props}
    />
  );
}
