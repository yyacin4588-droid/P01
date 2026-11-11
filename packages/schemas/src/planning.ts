import {
  DEPENDENCY_TYPES,
  REFERENCE_MAX_LENGTH,
  REFERENCE_PATTERN,
  SCHEDULE_ACTIVITY_STATUSES,
} from '@p01/shared';
import { z } from 'zod';
import { dateSchema, paginationSchema, uuidSchema } from './common';
import { percentSchema } from './parties';

const referenceSchema = z
  .string()
  .trim()
  .min(1)
  .max(REFERENCE_MAX_LENGTH)
  .regex(REFERENCE_PATTERN, 'Invalid reference');

const titleSchema = z.string().trim().min(1).max(300);
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const createScheduleActivitySchema = z
  .object({
    code: referenceSchema,
    name: titleSchema,
    description: optionalText(5_000),
    parentId: uuidSchema.nullable().optional(),
    lotId: uuidSchema.nullable().optional(),
    buildingId: uuidSchema.nullable().optional(),
    floorId: uuidSchema.nullable().optional(),
    roomId: uuidSchema.nullable().optional(),
    startDate: dateSchema,
    endDate: dateSchema,
    progress: percentSchema.default('0'),
    status: z.enum(SCHEDULE_ACTIVITY_STATUSES).default('not_started'),
    isMilestone: z.boolean().default(false),
    sortOrder: z.number().int().min(0).max(1_000_000).default(0),
  })
  .strict()
  .refine((value) => value.endDate >= value.startDate, 'End date must be after start date');

export type CreateScheduleActivityInput = z.infer<typeof createScheduleActivitySchema>;

export const updateScheduleActivitySchema = z
  .object({
    code: referenceSchema.optional(),
    name: titleSchema.optional(),
    description: optionalText(5_000),
    parentId: uuidSchema.nullable().optional(),
    lotId: uuidSchema.nullable().optional(),
    buildingId: uuidSchema.nullable().optional(),
    floorId: uuidSchema.nullable().optional(),
    roomId: uuidSchema.nullable().optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    progress: percentSchema.optional(),
    status: z.enum(SCHEDULE_ACTIVITY_STATUSES).optional(),
    isMilestone: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(1_000_000).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateScheduleActivityInput = z.infer<typeof updateScheduleActivitySchema>;

export const listScheduleActivitiesQuerySchema = paginationSchema
  .extend({
    search: z.string().trim().min(1).max(120).optional(),
    status: z.enum(SCHEDULE_ACTIVITY_STATUSES).optional(),
    lotId: uuidSchema.optional(),
    buildingId: uuidSchema.optional(),
  })
  .strict();

export type ListScheduleActivitiesQuery = z.infer<typeof listScheduleActivitiesQuerySchema>;

export const scheduleActivityIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  activityId: uuidSchema,
});

export type ScheduleActivityIdParam = z.infer<typeof scheduleActivityIdParamSchema>;

export const createScheduleDependencySchema = z
  .object({
    predecessorId: uuidSchema,
    successorId: uuidSchema,
    type: z.enum(DEPENDENCY_TYPES).default('FS'),
    lagDays: z.number().int().min(-365).max(365).default(0),
  })
  .strict()
  .refine(
    (value) => value.predecessorId !== value.successorId,
    'An activity cannot depend on itself',
  );

export type CreateScheduleDependencyInput = z.infer<typeof createScheduleDependencySchema>;

export const scheduleDependencyIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  dependencyId: uuidSchema,
});

export type ScheduleDependencyIdParam = z.infer<typeof scheduleDependencyIdParamSchema>;
