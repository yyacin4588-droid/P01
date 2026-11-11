import type { BadgeProps } from '@p01/ui';

export type StatusTone = NonNullable<BadgeProps['variant']>;

const STATUS_TONES: Readonly<Record<string, StatusTone>> = {
  draft: 'secondary',
  in_review: 'info',
  approved: 'success',
  rejected: 'destructive',
  superseded: 'warning',
  archived: 'outline',
  planned: 'info',
  completed: 'success',
  cancelled: 'outline',
  open: 'warning',
  raised: 'info',
  verified: 'success',
  closed: 'success',
  in_progress: 'info',
  resolved: 'success',
  pass: 'success',
  fail: 'destructive',
  partial: 'warning',
  pending: 'outline',
  blocked: 'destructive',
  todo: 'secondary',
  done: 'success',
  scheduled: 'info',
  held: 'success',
  low: 'secondary',
  medium: 'warning',
  high: 'destructive',
  critical: 'destructive',
  internal: 'outline',
  restricted: 'warning',
  confidential: 'destructive',
  clean: 'success',
  infected: 'destructive',
  failed: 'destructive',
  pending_upload: 'outline',
  pending_scan: 'info',
};

export function statusTone(status: string): StatusTone {
  return STATUS_TONES[status] ?? 'outline';
}
