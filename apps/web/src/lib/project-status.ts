export type StatusBadgeVariant =
  'default' | 'success' | 'warning' | 'destructive' | 'info' | 'secondary';

export function projectStatusVariant(status: string): StatusBadgeVariant {
  switch (status) {
    case 'execution':
      return 'info';
    case 'completed':
      return 'success';
    case 'suspended':
      return 'warning';
    case 'closed':
      return 'secondary';
    default:
      return 'default';
  }
}
