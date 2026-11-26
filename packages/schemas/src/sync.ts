import {
  REFERENCE_MAX_LENGTH,
  REFERENCE_PATTERN,
  SNAG_PRIORITIES,
  SNAG_STATUSES,
  TASK_STATUSES,
} from '@p01/shared';
import { z } from 'zod';
import { dateSchema, optionalDateSchema, uuidSchema } from './common';
import {
  createDailyReportSchema,
  createObservationSchema,
  createPhotoSchema,
  createQualityCheckSchema,
  createSiteVisitSchema,
  createSnagSchema,
  createVideoSchema,
  updateDailyReportSchema,
  updateObservationSchema,
  updateQualityCheckSchema,
  updateSiteVisitSchema,
} from './field';

const referenceSchema = z
  .string()
  .trim()
  .min(1)
  .max(REFERENCE_MAX_LENGTH)
  .regex(REFERENCE_PATTERN, 'Invalid reference');

const optionalReferenceSchema = referenceSchema.optional();

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

const hierarchyFields = {
  buildingId: uuidSchema.nullable().optional(),
  floorId: uuidSchema.nullable().optional(),
  zoneId: uuidSchema.nullable().optional(),
  roomId: uuidSchema.nullable().optional(),
  lotId: uuidSchema.nullable().optional(),
};

/**
 * Offline snags may also change status (the online endpoint keeps status in a
 * dedicated transition route because it requires a note and proof photo).
 */
const syncSnagUpdateSchema = z
  .object({
    reference: referenceSchema.optional(),
    title: z.string().trim().min(1).max(300).optional(),
    description: optionalText(10_000),
    priority: z.enum(SNAG_PRIORITIES).optional(),
    status: z.enum(SNAG_STATUSES).optional(),
    observationId: uuidSchema.nullable().optional(),
    assignedTo: uuidSchema.nullable().optional(),
    dueDate: optionalDateSchema,
    ...hierarchyFields,
  })
  .strict();

const operationBase = {
  clientOperationId: uuidSchema,
  entityId: uuidSchema,
  clientUpdatedAt: dateSchema,
};

const createBase = {
  ...operationBase,
  baseUpdatedAt: dateSchema.nullable(),
  action: z.literal('create'),
};

const updateBase = {
  ...operationBase,
  baseUpdatedAt: dateSchema,
  action: z.literal('update'),
};

const siteVisitCreate = z.object({
  ...createBase,
  entity: z.literal('site_visit'),
  values: createSiteVisitSchema.extend({ reference: optionalReferenceSchema }),
});

const siteVisitUpdate = z.object({
  ...updateBase,
  entity: z.literal('site_visit'),
  values: updateSiteVisitSchema,
});

const observationCreate = z.object({
  ...createBase,
  entity: z.literal('observation'),
  values: createObservationSchema.extend({ reference: optionalReferenceSchema }),
});

const observationUpdate = z.object({
  ...updateBase,
  entity: z.literal('observation'),
  values: updateObservationSchema,
});

const snagCreate = z.object({
  ...createBase,
  entity: z.literal('snag'),
  values: createSnagSchema.extend({ reference: optionalReferenceSchema }),
});

const snagUpdate = z.object({
  ...updateBase,
  entity: z.literal('snag'),
  values: syncSnagUpdateSchema,
});

const qualityCheckCreate = z.object({
  ...createBase,
  entity: z.literal('quality_check'),
  values: createQualityCheckSchema.extend({ reference: optionalReferenceSchema }),
});

const qualityCheckUpdate = z.object({
  ...updateBase,
  entity: z.literal('quality_check'),
  values: updateQualityCheckSchema,
});

const dailyReportCreate = z.object({
  ...createBase,
  entity: z.literal('daily_report'),
  values: createDailyReportSchema,
});

const dailyReportUpdate = z.object({
  ...updateBase,
  entity: z.literal('daily_report'),
  values: updateDailyReportSchema,
});

const photoCreate = z.object({
  ...createBase,
  entity: z.literal('photo'),
  values: createPhotoSchema,
});

const photoUpdate = z.object({
  ...updateBase,
  entity: z.literal('photo'),
  values: z
    .object({
      caption: z.string().trim().max(1_000).nullable().optional(),
      role: z.enum(['evidence', 'proof']).optional(),
      takenAt: dateSchema.nullable().optional(),
      gpsLatitude: z.string().trim().max(20).nullable().optional(),
      gpsLongitude: z.string().trim().max(20).nullable().optional(),
    })
    .strict(),
});

const videoCreate = z.object({
  ...createBase,
  entity: z.literal('video'),
  values: createVideoSchema,
});

const videoUpdate = z.object({
  ...updateBase,
  entity: z.literal('video'),
  values: z
    .object({
      caption: z.string().trim().max(1_000).nullable().optional(),
      recordedAt: dateSchema.nullable().optional(),
      durationSeconds: z.number().int().min(0).max(86_400).nullable().optional(),
      gpsLatitude: z.string().trim().max(20).nullable().optional(),
      gpsLongitude: z.string().trim().max(20).nullable().optional(),
    })
    .strict(),
});

const taskUpdate = z.object({
  ...updateBase,
  entity: z.literal('task'),
  values: z.object({ status: z.enum(TASK_STATUSES) }).strict(),
});

export const syncOperationSchema = z.union([
  siteVisitCreate,
  siteVisitUpdate,
  observationCreate,
  observationUpdate,
  snagCreate,
  snagUpdate,
  qualityCheckCreate,
  qualityCheckUpdate,
  dailyReportCreate,
  dailyReportUpdate,
  photoCreate,
  photoUpdate,
  videoCreate,
  videoUpdate,
  taskUpdate,
]);

export type SyncOperationInput = z.infer<typeof syncOperationSchema>;

export const syncPushRequestSchema = z
  .object({
    operations: z.array(syncOperationSchema).min(1).max(200),
  })
  .strict();

export type SyncPushRequest = z.infer<typeof syncPushRequestSchema>;

export const syncPullQuerySchema = z
  .object({
    since: z.union([dateSchema, z.literal('')]).optional(),
  })
  .strict();

export type SyncPullQuery = z.infer<typeof syncPullQuerySchema>;
