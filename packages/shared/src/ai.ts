export const AI_RECOMMENDATION_TYPES = [
  'alert',
  'prediction',
  'recommendation',
  'anomaly',
  'risk',
] as const;
export type AiRecommendationType = (typeof AI_RECOMMENDATION_TYPES)[number];

export const AI_RECOMMENDATION_SEVERITIES = [
  'info',
  'low',
  'medium',
  'high',
  'critical',
] as const;
export type AiRecommendationSeverity = (typeof AI_RECOMMENDATION_SEVERITIES)[number];

export const AI_RECOMMENDATION_STATUSES = [
  'new',
  'acknowledged',
  'dismissed',
  'actioned',
] as const;
export type AiRecommendationStatus = (typeof AI_RECOMMENDATION_STATUSES)[number];

export const AI_INGESTION_STATUSES = ['pending', 'processing', 'ready', 'failed'] as const;
export type AiIngestionStatus = (typeof AI_INGESTION_STATUSES)[number];

export const AI_MESSAGE_ROLES = ['system', 'user', 'assistant', 'tool'] as const;
export type AiMessageRole = (typeof AI_MESSAGE_ROLES)[number];

export const AI_CITATION_SOURCE_TYPES = [
  'document',
  'snag',
  'task',
  'meeting',
  'kpi',
  'bim_element',
  'photo',
  'recommendation',
  'tool',
] as const;
export type AiCitationSourceType = (typeof AI_CITATION_SOURCE_TYPES)[number];

export const WHATSAPP_MESSAGE_STATUSES = [
  'queued',
  'sent',
  'delivered',
  'read',
  'failed',
  'received',
] as const;
export type WhatsAppMessageStatus = (typeof WHATSAPP_MESSAGE_STATUSES)[number];

export const AI_ANSWER_LANGUAGES = ['ar', 'fr', 'en'] as const;
export type AiAnswerLanguage = (typeof AI_ANSWER_LANGUAGES)[number];
