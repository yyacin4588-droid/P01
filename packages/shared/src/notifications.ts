export const NOTIFICATION_SEVERITIES = ['info', 'warning', 'critical'] as const;

export type NotificationSeverity = (typeof NOTIFICATION_SEVERITIES)[number];

export const NOTIFICATION_TYPES = [
  'project.member_added',
  'project.member_updated',
  'project.archived',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
