export const NOTIFICATION_SEVERITIES = ['info', 'warning', 'critical'] as const;

export type NotificationSeverity = (typeof NOTIFICATION_SEVERITIES)[number];

export const NOTIFICATION_TYPES = [
  'project.member_added',
  'project.member_updated',
  'project.archived',
  'document.visa_recorded',
  'observation.assigned',
  'snag.assigned',
  'snag.closed',
  'task.assigned',
  'decision.assigned',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
