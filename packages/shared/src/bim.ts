export const BIM_DISCIPLINES = ['architecture', 'structure', 'mep', 'vrd', 'other'] as const;
export type BimDiscipline = (typeof BIM_DISCIPLINES)[number];

export const BIM_MODEL_STATUSES = ['uploaded', 'processing', 'ready', 'failed'] as const;
export type BimModelStatus = (typeof BIM_MODEL_STATUSES)[number];

export const BIM_CLASH_SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;
export type BimClashSeverity = (typeof BIM_CLASH_SEVERITIES)[number];

export const BIM_CLASH_STATUSES = ['open', 'reviewed', 'resolved', 'ignored'] as const;
export type BimClashStatus = (typeof BIM_CLASH_STATUSES)[number];

export const BIM_POINT_CLOUD_FORMATS = ['xyz', 'pts'] as const;
export type BimPointCloudFormat = (typeof BIM_POINT_CLOUD_FORMATS)[number];

export const BIM_PROGRESS_RENDER_STATUSES = ['processing', 'ready', 'failed'] as const;
export type BimProgressRenderStatus = (typeof BIM_PROGRESS_RENDER_STATUSES)[number];

/**
 * Colors used by the 4D viewer to paint elements from their linked schedule
 * activity. Keep these in sync with the legend in the web application.
 */
export const BIM_ELEMENT_STATUS_COLORS = {
  completed: '#16a34a',
  in_progress: '#2563eb',
  delayed: '#dc2626',
  not_started: '#9ca3af',
  cancelled: '#6b7280',
} as const;
