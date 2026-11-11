export const SCHEDULE_ACTIVITY_STATUSES = [
  'not_started',
  'in_progress',
  'completed',
  'delayed',
  'cancelled',
] as const;
export type ScheduleActivityStatus = (typeof SCHEDULE_ACTIVITY_STATUSES)[number];

export const DEPENDENCY_TYPES = ['FS', 'SS', 'FF', 'SF'] as const;
export type DependencyType = (typeof DEPENDENCY_TYPES)[number];

export const CRITICAL_PATH_TOLERANCE_DAYS = 0;
