import {
  BIM_CLASH_SEVERITIES,
  BIM_CLASH_STATUSES,
  BIM_DISCIPLINES,
  BIM_MODEL_STATUSES,
  SNAG_PRIORITIES,
} from '@p01/shared';
import { z } from 'zod';
import { dateSchema, optionalDateSchema, paginationSchema, uuidSchema } from './common';

const nameSchema = z.string().trim().min(1).max(300);
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const createBimModelSchema = z
  .object({
    fileId: uuidSchema,
    name: nameSchema,
    discipline: z.enum(BIM_DISCIPLINES).default('other'),
    buildingId: uuidSchema.nullable().optional(),
  })
  .strict();

export type CreateBimModelInput = z.infer<typeof createBimModelSchema>;

export const updateBimModelSchema = z
  .object({
    name: nameSchema.optional(),
    discipline: z.enum(BIM_DISCIPLINES).optional(),
    buildingId: uuidSchema.nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateBimModelInput = z.infer<typeof updateBimModelSchema>;

export const listBimModelsQuerySchema = paginationSchema
  .extend({
    search: z.string().trim().min(1).max(120).optional(),
    status: z.enum(BIM_MODEL_STATUSES).optional(),
    discipline: z.enum(BIM_DISCIPLINES).optional(),
    buildingId: uuidSchema.optional(),
  })
  .strict();

export type ListBimModelsQuery = z.infer<typeof listBimModelsQuerySchema>;

export const bimModelIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  modelId: uuidSchema,
});

export type BimModelIdParam = z.infer<typeof bimModelIdParamSchema>;

export const listBimElementsQuerySchema = paginationSchema
  .extend({
    modelId: uuidSchema.optional(),
    buildingId: uuidSchema.optional(),
    storeyExpressId: z.coerce.number().int().positive().optional(),
    ifcType: z.string().trim().min(1).max(80).optional(),
    search: z.string().trim().min(1).max(120).optional(),
    linked: z.enum(['true', 'false']).optional(),
  })
  .strict();

export type ListBimElementsQuery = z.infer<typeof listBimElementsQuerySchema>;

export const bimElementIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  elementId: uuidSchema,
});

export type BimElementIdParam = z.infer<typeof bimElementIdParamSchema>;

export const createBimElementLinkSchema = z
  .object({
    elementId: uuidSchema,
    activityId: uuidSchema,
  })
  .strict();

export type CreateBimElementLinkInput = z.infer<typeof createBimElementLinkSchema>;

export const bimElementLinkParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  linkId: uuidSchema,
});

export type BimElementLinkParam = z.infer<typeof bimElementLinkParamSchema>;

export const listBimElementLinksQuerySchema = z
  .object({
    elementId: uuidSchema.optional(),
  })
  .strict();

export type ListBimElementLinksQuery = z.infer<typeof listBimElementLinksQuerySchema>;

export const detectBimClashesSchema = z
  .object({
    modelAId: uuidSchema,
    modelBId: uuidSchema,
    tolerance: z.coerce.number().min(0).max(10).default(0.01),
    maxClashes: z.coerce.number().int().min(1).max(5_000).default(1_000),
  })
  .strict()
  .refine((value) => value.modelAId !== value.modelBId, 'A model cannot clash with itself');

export type DetectBimClashesInput = z.infer<typeof detectBimClashesSchema>;

export const listBimClashesQuerySchema = paginationSchema
  .extend({
    status: z.enum(BIM_CLASH_STATUSES).optional(),
    severity: z.enum(BIM_CLASH_SEVERITIES).optional(),
    modelId: uuidSchema.optional(),
  })
  .strict();

export type ListBimClashesQuery = z.infer<typeof listBimClashesQuerySchema>;

export const bimClashIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  clashId: uuidSchema,
});

export type BimClashIdParam = z.infer<typeof bimClashIdParamSchema>;

export const updateBimClashSchema = z
  .object({
    status: z.enum(BIM_CLASH_STATUSES).optional(),
    severity: z.enum(BIM_CLASH_SEVERITIES).optional(),
    notes: optionalText(5_000),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateBimClashInput = z.infer<typeof updateBimClashSchema>;

export const createSnagFromClashSchema = z
  .object({
    reference: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .regex(/^[A-Za-z0-9][A-Za-z0-9._/-]*$/, 'Invalid reference')
      .optional(),
    title: z.string().trim().min(1).max(300).optional(),
    description: optionalText(10_000),
    priority: z.enum(SNAG_PRIORITIES).default('medium'),
    assignedTo: uuidSchema.nullable().optional(),
    dueDate: optionalDateSchema,
  })
  .strict();

export type CreateSnagFromClashInput = z.infer<typeof createSnagFromClashSchema>;

export const createBimPointCloudSchema = z
  .object({
    fileId: uuidSchema,
    name: nameSchema,
  })
  .strict();

export type CreateBimPointCloudInput = z.infer<typeof createBimPointCloudSchema>;

export const bimPointCloudIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  pointCloudId: uuidSchema,
});

export type BimPointCloudIdParam = z.infer<typeof bimPointCloudIdParamSchema>;

export const createBimProgressRenderSchema = z
  .object({
    name: nameSchema,
    startDate: dateSchema,
    endDate: dateSchema,
    frameCount: z.coerce.number().int().min(2).max(120).default(24),
    width: z.coerce.number().int().min(320).max(1280).default(640),
    height: z.coerce.number().int().min(180).max(720).default(360),
  })
  .strict()
  .refine((value) => value.endDate >= value.startDate, 'End date must be after start date');

export type CreateBimProgressRenderInput = z.infer<typeof createBimProgressRenderSchema>;

export const bimProgressRenderIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  renderId: uuidSchema,
});

export type BimProgressRenderIdParam = z.infer<typeof bimProgressRenderIdParamSchema>;

export const listBimProgressRendersQuerySchema = paginationSchema.strict();

export type ListBimProgressRendersQuery = z.infer<typeof listBimProgressRendersQuerySchema>;

export const bimQuantitiesQuerySchema = z
  .object({
    modelId: uuidSchema.optional(),
  })
  .strict();

export type BimQuantitiesQuery = z.infer<typeof bimQuantitiesQuerySchema>;

export const bimPlannedActualQuerySchema = z
  .object({
    date: optionalDateSchema,
    tolerance: z.coerce.number().min(0).max(50).default(5),
    modelId: uuidSchema.optional(),
  })
  .strict();

export type BimPlannedActualQuery = z.infer<typeof bimPlannedActualQuerySchema>;
