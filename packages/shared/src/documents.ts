export const REFERENCE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;
export const REFERENCE_MAX_LENGTH = 40;

export const MAX_UPLOAD_SIZE_BYTES = 200 * 1024 * 1024;

export const DOCUMENT_TYPES = [
  'plan',
  'report',
  'minutes',
  'correspondence',
  'technical_sheet',
  'notice',
  'certificate',
  'calculation_note',
  'administrative',
  'contractual',
  'recolement',
  'doe',
  'other',
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_STATUSES = [
  'draft',
  'in_review',
  'approved',
  'rejected',
  'superseded',
  'archived',
] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export const DOCUMENT_CONFIDENTIALITIES = ['internal', 'restricted', 'confidential'] as const;
export type DocumentConfidentiality = (typeof DOCUMENT_CONFIDENTIALITIES)[number];

export const CORRESPONDENCE_DIRECTIONS = ['incoming', 'outgoing'] as const;
export type CorrespondenceDirection = (typeof CORRESPONDENCE_DIRECTIONS)[number];

export const FILE_SCAN_STATUSES = [
  'pending_upload',
  'pending_scan',
  'clean',
  'infected',
  'failed',
] as const;
export type FileScanStatus = (typeof FILE_SCAN_STATUSES)[number];

export const VISA_DECISIONS = ['approved', 'rejected', 'approved_with_comments'] as const;
export type VisaDecision = (typeof VISA_DECISIONS)[number];

export const VISIT_STATUSES = ['planned', 'completed', 'cancelled'] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];

export const DAILY_REPORT_STATUSES = ['draft', 'submitted', 'approved'] as const;
export type DailyReportStatus = (typeof DAILY_REPORT_STATUSES)[number];

export const OBSERVATION_SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;
export type ObservationSeverity = (typeof OBSERVATION_SEVERITIES)[number];

export const OBSERVATION_STATUSES = ['open', 'in_progress', 'resolved', 'closed'] as const;
export type ObservationStatus = (typeof OBSERVATION_STATUSES)[number];

export const SNAG_PRIORITIES = ['low', 'medium', 'high', 'critical'] as const;
export type SnagPriority = (typeof SNAG_PRIORITIES)[number];

export const SNAG_STATUSES = ['open', 'raised', 'verified', 'closed'] as const;
export type SnagStatus = (typeof SNAG_STATUSES)[number];

export const QUALITY_CHECK_RESULTS = ['pending', 'pass', 'fail', 'partial'] as const;
export type QualityCheckResult = (typeof QUALITY_CHECK_RESULTS)[number];

export const QUALITY_CHECK_STATUSES = ['planned', 'completed', 'cancelled'] as const;
export type QualityCheckStatus = (typeof QUALITY_CHECK_STATUSES)[number];

export const LAB_TEST_TYPES = ['concrete', 'steel', 'soil', 'other'] as const;
export type LabTestType = (typeof LAB_TEST_TYPES)[number];

export const LAB_TEST_RESULTS = ['pending', 'pass', 'fail'] as const;
export type LabTestResult = (typeof LAB_TEST_RESULTS)[number];

export const MEETING_TYPES = ['coordination', 'site', 'technical', 'steering', 'other'] as const;
export type MeetingType = (typeof MEETING_TYPES)[number];

export const MEETING_STATUSES = ['scheduled', 'held', 'cancelled'] as const;
export type MeetingStatus = (typeof MEETING_STATUSES)[number];

export const DECISION_STATUSES = ['open', 'in_progress', 'done', 'cancelled'] as const;
export type DecisionStatus = (typeof DECISION_STATUSES)[number];

export const TASK_STATUSES = ['todo', 'in_progress', 'blocked', 'done', 'cancelled'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ['low', 'medium', 'high', 'critical'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_SOURCES = [
  'manual',
  'decision',
  'snag',
  'observation',
  'quality_check',
  'meeting',
] as const;
export type TaskSource = (typeof TASK_SOURCES)[number];
