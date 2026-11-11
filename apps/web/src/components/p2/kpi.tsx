import type { LucideIcon } from 'lucide-react';
import { Card, CardContent, Skeleton, cn } from '@p01/ui';

export type KpiTone = 'primary' | 'success' | 'warning' | 'destructive' | 'info' | 'muted';

const KPI_TONE_CLASSES: Readonly<Record<KpiTone, string>> = {
  primary: 'bg-primary/10 text-primary',
  success: 'bg-success/12 text-success',
  warning: 'bg-warning/15 text-warning-foreground dark:text-warning',
  destructive: 'bg-destructive/12 text-destructive',
  info: 'bg-info/12 text-info',
  muted: 'bg-muted text-muted-foreground',
};

export function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'primary',
  loading = false,
}: {
  readonly label: string;
  readonly value: string | number;
  readonly hint?: string;
  readonly icon: LucideIcon;
  readonly tone?: KpiTone;
  readonly loading?: boolean;
}) {
  return (
    <Card>
      <CardContent className="flex items-start gap-3 p-4">
        <span
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-md',
            KPI_TONE_CLASSES[tone],
          )}
        >
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 space-y-1">
          <p className="text-xs text-muted-foreground">{label}</p>
          {loading ? (
            <Skeleton className="h-7 w-16" />
          ) : (
            <p className="text-2xl font-semibold tabular-nums">{value}</p>
          )}
          {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
        </div>
      </CardContent>
    </Card>
  );
}
