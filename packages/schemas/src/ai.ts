import {
  AI_RECOMMENDATION_STATUSES,
  AI_RECOMMENDATION_TYPES,
  AI_RECOMMENDATION_SEVERITIES,
} from '@p01/shared';
import { z } from 'zod';
import { uuidSchema } from './common';

const phoneSchema = z
  .string()
  .trim()
  .min(6)
  .max(32)
  .regex(/^\+?[0-9][0-9\s-]{4,30}$/u, 'Invalid phone number');

export const aiConversationIdParamSchema = z.object({
  tenantId: uuidSchema,
  conversationId: uuidSchema,
});

export type AiConversationIdParam = z.infer<typeof aiConversationIdParamSchema>;

export const projectAiParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
});

export type ProjectAiParam = z.infer<typeof projectAiParamSchema>;

export const createAiConversationSchema = z
  .object({
    projectId: uuidSchema.nullable().optional(),
    assistantKey: z.string().trim().min(1).max(80).optional(),
    title: z.string().trim().min(1).max(300),
  })
  .strict();

export type CreateAiConversationInput = z.infer<typeof createAiConversationSchema>;

export const listAiConversationsQuerySchema = z
  .object({
    projectId: uuidSchema.optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
  })
  .strict();

export type ListAiConversationsQuery = z.infer<typeof listAiConversationsQuerySchema>;

export const askAiSchema = z
  .object({
    question: z.string().trim().min(2).max(4_000),
    conversationId: uuidSchema.optional(),
    assistantKey: z.string().trim().min(1).max(80).optional(),
    limit: z.coerce.number().int().min(1).max(20).optional(),
  })
  .strict();

export type AskAiInput = z.infer<typeof askAiSchema>;

export const aiRecommendationIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  recommendationId: uuidSchema,
});

export type AiRecommendationIdParam = z.infer<typeof aiRecommendationIdParamSchema>;

export const listAiRecommendationsQuerySchema = z
  .object({
    status: z.enum(AI_RECOMMENDATION_STATUSES).optional(),
    type: z.enum(AI_RECOMMENDATION_TYPES).optional(),
    severity: z.enum(AI_RECOMMENDATION_SEVERITIES).optional(),
    limit: z.coerce.number().int().min(1).max(300).optional(),
  })
  .strict();

export type ListAiRecommendationsQuery = z.infer<typeof listAiRecommendationsQuerySchema>;

export const updateAiRecommendationSchema = z
  .object({
    status: z.enum(AI_RECOMMENDATION_STATUSES),
  })
  .strict();

export type UpdateAiRecommendationInput = z.infer<typeof updateAiRecommendationSchema>;

export const ingestDocumentSchema = z
  .object({
    documentId: uuidSchema,
    versionId: uuidSchema,
  })
  .strict();

export type IngestDocumentInput = z.infer<typeof ingestDocumentSchema>;

export const mcpRequestSchema = z
  .object({
    jsonrpc: z.literal('2.0'),
    id: z.union([z.string(), z.number(), z.null()]).optional(),
    method: z.string().trim().min(1).max(120),
    params: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

export type McpRequestInput = z.infer<typeof mcpRequestSchema>;

export const upsertWhatsAppConfigSchema = z
  .object({
    phoneNumberId: z.string().trim().min(1).max(120),
    businessAccountId: z.string().trim().min(1).max(120),
    displayPhone: z.string().trim().min(6).max(32),
    accessToken: z.string().trim().min(10).max(4_096).optional(),
    templateNamespace: z.string().trim().max(120).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export type UpsertWhatsAppConfigInput = z.infer<typeof upsertWhatsAppConfigSchema>;

export const listWhatsAppMessagesQuerySchema = z
  .object({
    direction: z.enum(['inbound', 'outbound']).optional(),
    limit: z.coerce.number().int().min(1).max(300).optional(),
  })
  .strict();

export type ListWhatsAppMessagesQuery = z.infer<typeof listWhatsAppMessagesQuerySchema>;

const templateParameterSchema = z
  .object({
    type: z.literal('text').default('text'),
    text: z.string().trim().min(1).max(1_024),
  })
  .strict();

export const sendWhatsAppSchema = z
  .object({
    toPhone: phoneSchema,
    projectId: uuidSchema.nullable().optional(),
    messageType: z.enum(['text', 'template']).default('text'),
    body: z.string().trim().min(1).max(4_096).optional(),
    templateName: z.string().trim().min(1).max(120).optional(),
    languageCode: z.string().trim().min(2).max(16).default('ar'),
    parameters: z.array(templateParameterSchema).max(10).default([]),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.messageType === 'text' && !value.body) {
      context.addIssue({
        code: 'custom',
        path: ['body'],
        message: 'body is required for text messages',
      });
    }
    if (value.messageType === 'template' && !value.templateName) {
      context.addIssue({
        code: 'custom',
        path: ['templateName'],
        message: 'templateName is required for template messages',
      });
    }
  });

export type SendWhatsAppInput = z.infer<typeof sendWhatsAppSchema>;
