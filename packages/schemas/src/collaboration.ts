import {
  DECISION_STATUSES,
  MEETING_STATUSES,
  MEETING_TYPES,
  REFERENCE_MAX_LENGTH,
  REFERENCE_PATTERN,
  TASK_PRIORITIES,
  TASK_SOURCES,
  TASK_STATUSES,
} from '@p01/shared';
import { z } from 'zod';
import { dateSchema, optionalDateSchema, paginationSchema, uuidSchema } from './common';
import { attendeeSchema } from './field';

const referenceSchema = z
  .string()
  .trim()
  .min(1)
  .max(REFERENCE_MAX_LENGTH)
  .regex(REFERENCE_PATTERN, 'Invalid reference');

const titleSchema = z.string().trim().min(1).max(300);

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const createMeetingSchema = z
  .object({
    reference: referenceSchema,
    title: titleSchema,
    type: z.enum(MEETING_TYPES).default('coordination'),
    status: z.enum(MEETING_STATUSES).default('scheduled'),
    scheduledAt: dateSchema,
    location: optionalText(300),
    agenda: optionalText(10_000),
    attendees: z.array(attendeeSchema).max(100).default([]),
    notes: optionalText(10_000),
    minutesDocumentId: uuidSchema.nullable().optional(),
  })
  .strict();

export type CreateMeetingInput = z.infer<typeof createMeetingSchema>;

export const updateMeetingSchema = z
  .object({
    reference: referenceSchema.optional(),
    title: titleSchema.optional(),
    type: z.enum(MEETING_TYPES).optional(),
    status: z.enum(MEETING_STATUSES).optional(),
    scheduledAt: dateSchema.optional(),
    location: optionalText(300),
    agenda: optionalText(10_000),
    attendees: z.array(attendeeSchema).max(100).optional(),
    notes: optionalText(10_000),
    minutesDocumentId: uuidSchema.nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateMeetingInput = z.infer<typeof updateMeetingSchema>;

export const listMeetingsQuerySchema = paginationSchema
  .extend({
    status: z.enum(MEETING_STATUSES).optional(),
    type: z.enum(MEETING_TYPES).optional(),
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    search: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export type ListMeetingsQuery = z.infer<typeof listMeetingsQuerySchema>;

export const meetingIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  meetingId: uuidSchema,
});

export type MeetingIdParam = z.infer<typeof meetingIdParamSchema>;

export const decisionTaskSchema = z
  .object({
    title: titleSchema.optional(),
    description: optionalText(10_000),
    assigneeId: uuidSchema,
    dueDate: dateSchema,
    priority: z.enum(TASK_PRIORITIES).default('medium'),
  })
  .strict();

export type DecisionTaskInput = z.infer<typeof decisionTaskSchema>;

export const createDecisionSchema = z
  .object({
    reference: referenceSchema,
    title: titleSchema,
    description: optionalText(10_000),
    status: z.enum(DECISION_STATUSES).default('open'),
    meetingId: uuidSchema.nullable().optional(),
    ownerId: uuidSchema.nullable().optional(),
    dueDate: optionalDateSchema,
    decidedAt: optionalDateSchema,
    task: decisionTaskSchema.nullable().optional(),
  })
  .strict();

export type CreateDecisionInput = z.infer<typeof createDecisionSchema>;

export const updateDecisionSchema = z
  .object({
    reference: referenceSchema.optional(),
    title: titleSchema.optional(),
    description: optionalText(10_000),
    status: z.enum(DECISION_STATUSES).optional(),
    meetingId: uuidSchema.nullable().optional(),
    ownerId: uuidSchema.nullable().optional(),
    dueDate: optionalDateSchema,
    decidedAt: dateSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateDecisionInput = z.infer<typeof updateDecisionSchema>;

export const listDecisionsQuerySchema = paginationSchema
  .extend({
    status: z.enum(DECISION_STATUSES).optional(),
    meetingId: uuidSchema.optional(),
    ownerId: uuidSchema.optional(),
    search: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export type ListDecisionsQuery = z.infer<typeof listDecisionsQuerySchema>;

export const decisionIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  decisionId: uuidSchema,
});

export type DecisionIdParam = z.infer<typeof decisionIdParamSchema>;

export const createTaskSchema = z
  .object({
    reference: referenceSchema,
    title: titleSchema,
    description: optionalText(10_000),
    status: z.enum(TASK_STATUSES).default('todo'),
    priority: z.enum(TASK_PRIORITIES).default('medium'),
    assigneeId: uuidSchema.nullable().optional(),
    dueDate: optionalDateSchema,
    source: z.enum(TASK_SOURCES).default('manual'),
    sourceId: uuidSchema.nullable().optional(),
    meetingId: uuidSchema.nullable().optional(),
    decisionId: uuidSchema.nullable().optional(),
  })
  .strict();

export type CreateTaskInput = z.infer<typeof createTaskSchema>;

export const updateTaskSchema = z
  .object({
    reference: referenceSchema.optional(),
    title: titleSchema.optional(),
    description: optionalText(10_000),
    status: z.enum(TASK_STATUSES).optional(),
    priority: z.enum(TASK_PRIORITIES).optional(),
    assigneeId: uuidSchema.nullable().optional(),
    dueDate: optionalDateSchema,
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

export const listTasksQuerySchema = paginationSchema
  .extend({
    status: z.enum(TASK_STATUSES).optional(),
    priority: z.enum(TASK_PRIORITIES).optional(),
    assigneeId: uuidSchema.optional(),
    meetingId: uuidSchema.optional(),
    decisionId: uuidSchema.optional(),
    overdue: z
      .union([z.boolean(), z.enum(['true', 'false'])])
      .transform((value) => value === true || value === 'true')
      .optional(),
    search: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;

export const taskIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  taskId: uuidSchema,
});

export type TaskIdParam = z.infer<typeof taskIdParamSchema>;

export const createDecisionTaskSchema = decisionTaskSchema;

export type CreateDecisionTaskInput = z.infer<typeof createDecisionTaskSchema>;
