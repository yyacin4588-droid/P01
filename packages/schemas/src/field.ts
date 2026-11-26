import {
  DAILY_REPORT_STATUSES,
  LAB_TEST_RESULTS,
  LAB_TEST_TYPES,
  OBSERVATION_SEVERITIES,
  OBSERVATION_STATUSES,
  QUALITY_CHECK_RESULTS,
  QUALITY_CHECK_STATUSES,
  REFERENCE_MAX_LENGTH,
  REFERENCE_PATTERN,
  SNAG_PRIORITIES,
  SNAG_STATUSES,
  VISIT_STATUSES,
} from '@p01/shared';
import { z } from 'zod';
import { dateSchema, optionalDateSchema, paginationSchema, uuidSchema } from './common';

const referenceSchema = z
  .string()
  .trim()
  .min(1)
  .max(REFERENCE_MAX_LENGTH)
  .regex(REFERENCE_PATTERN, 'Invalid reference');

const titleSchema = z.string().trim().min(1).max(300);

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

const coordinateSchema = z
  .union([z.string(), z.number()])
  .transform((value) => (typeof value === 'number' ? value.toString() : value.trim()))
  .refine((value) => /^-?\d{1,3}(?:\.\d{1,6})?$/.test(value), 'Invalid coordinate');

const latitudeSchema = coordinateSchema.refine(
  (value) => Number(value) >= -90 && Number(value) <= 90,
  'Latitude must be between -90 and 90',
);

const longitudeSchema = coordinateSchema.refine(
  (value) => Number(value) >= -180 && Number(value) <= 180,
  'Longitude must be between -180 and 180',
);

export const attendeeSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    organization: optionalText(200),
    role: optionalText(120),
    email: z.string().trim().max(254).nullable().optional(),
  })
  .strict();

export type AttendeeInput = z.infer<typeof attendeeSchema>;

export const checklistItemSchema = z
  .object({
    label: z.string().trim().min(1).max(500),
    result: z.enum(['pass', 'fail', 'na']).optional(),
    comment: optionalText(2_000),
  })
  .strict();

export type ChecklistItemInput = z.infer<typeof checklistItemSchema>;

export const createSiteVisitSchema = z
  .object({
    reference: referenceSchema,
    title: titleSchema,
    purpose: optionalText(2_000),
    visitDate: dateSchema,
    weather: optionalText(120),
    attendees: z.array(attendeeSchema).max(100).default([]),
    notes: optionalText(10_000),
    status: z.enum(VISIT_STATUSES).default('planned'),
  })
  .strict();

export type CreateSiteVisitInput = z.infer<typeof createSiteVisitSchema>;

export const updateSiteVisitSchema = z
  .object({
    reference: referenceSchema.optional(),
    title: titleSchema.optional(),
    purpose: optionalText(2_000),
    visitDate: dateSchema.optional(),
    weather: optionalText(120),
    attendees: z.array(attendeeSchema).max(100).optional(),
    notes: optionalText(10_000),
    status: z.enum(VISIT_STATUSES).optional(),
    reportDocumentId: uuidSchema.nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateSiteVisitInput = z.infer<typeof updateSiteVisitSchema>;

export const listSiteVisitsQuerySchema = paginationSchema
  .extend({
    status: z.enum(VISIT_STATUSES).optional(),
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    search: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export type ListSiteVisitsQuery = z.infer<typeof listSiteVisitsQuerySchema>;

export const siteVisitIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  visitId: uuidSchema,
});

export type SiteVisitIdParam = z.infer<typeof siteVisitIdParamSchema>;

const reportDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD')
  .refine((value) => {
    const [year, month, day] = value.split('-').map(Number);
    const parsed = new Date(Date.UTC(year!, month! - 1, day));
    return (
      parsed.getUTCFullYear() === year &&
      parsed.getUTCMonth() === month! - 1 &&
      parsed.getUTCDate() === day
    );
  }, 'Invalid calendar date');

const countSchema = z.number().int().min(0).max(100_000);

export const createDailyReportSchema = z
  .object({
    reportDate: reportDateSchema,
    weather: optionalText(120),
    temperatureCelsius: z.number().min(-80).max(80).nullable().optional(),
    workforceCount: countSchema.default(0),
    equipmentCount: countSchema.default(0),
    worksExecuted: optionalText(20_000),
    incidents: optionalText(20_000),
    deliveries: optionalText(20_000),
    notes: optionalText(20_000),
  })
  .strict();

export type CreateDailyReportInput = z.infer<typeof createDailyReportSchema>;

export const updateDailyReportSchema = z
  .object({
    reportDate: reportDateSchema.optional(),
    weather: optionalText(120),
    temperatureCelsius: z.number().min(-80).max(80).nullable().optional(),
    workforceCount: countSchema.optional(),
    equipmentCount: countSchema.optional(),
    worksExecuted: optionalText(20_000),
    incidents: optionalText(20_000),
    deliveries: optionalText(20_000),
    notes: optionalText(20_000),
    status: z.enum(DAILY_REPORT_STATUSES).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateDailyReportInput = z.infer<typeof updateDailyReportSchema>;

export const listDailyReportsQuerySchema = paginationSchema
  .extend({
    status: z.enum(DAILY_REPORT_STATUSES).optional(),
    from: reportDateSchema.optional(),
    to: reportDateSchema.optional(),
    search: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export type ListDailyReportsQuery = z.infer<typeof listDailyReportsQuerySchema>;

export const dailyReportIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  reportId: uuidSchema,
});

export type DailyReportIdParam = z.infer<typeof dailyReportIdParamSchema>;

const hierarchyFields = {
  buildingId: uuidSchema.nullable().optional(),
  floorId: uuidSchema.nullable().optional(),
  zoneId: uuidSchema.nullable().optional(),
  roomId: uuidSchema.nullable().optional(),
  lotId: uuidSchema.nullable().optional(),
};

const hierarchyFilterFields = {
  buildingId: uuidSchema.optional(),
  floorId: uuidSchema.optional(),
  zoneId: uuidSchema.optional(),
  roomId: uuidSchema.optional(),
  lotId: uuidSchema.optional(),
};

export const createObservationSchema = z
  .object({
    reference: referenceSchema,
    title: titleSchema,
    description: optionalText(10_000),
    severity: z.enum(OBSERVATION_SEVERITIES).default('medium'),
    visitId: uuidSchema.nullable().optional(),
    assignedTo: uuidSchema.nullable().optional(),
    dueDate: optionalDateSchema,
    ...hierarchyFields,
  })
  .strict();

export type CreateObservationInput = z.infer<typeof createObservationSchema>;

export const updateObservationSchema = z
  .object({
    reference: referenceSchema.optional(),
    title: titleSchema.optional(),
    description: optionalText(10_000),
    severity: z.enum(OBSERVATION_SEVERITIES).optional(),
    status: z.enum(OBSERVATION_STATUSES).optional(),
    visitId: uuidSchema.nullable().optional(),
    assignedTo: uuidSchema.nullable().optional(),
    dueDate: optionalDateSchema,
    ...hierarchyFields,
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateObservationInput = z.infer<typeof updateObservationSchema>;

export const listObservationsQuerySchema = paginationSchema
  .extend({
    status: z.enum(OBSERVATION_STATUSES).optional(),
    severity: z.enum(OBSERVATION_SEVERITIES).optional(),
    visitId: uuidSchema.optional(),
    assignedTo: uuidSchema.optional(),
    ...hierarchyFilterFields,
    search: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export type ListObservationsQuery = z.infer<typeof listObservationsQuerySchema>;

export const observationIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  observationId: uuidSchema,
});

export type ObservationIdParam = z.infer<typeof observationIdParamSchema>;

export const createSnagSchema = z
  .object({
    reference: referenceSchema,
    title: titleSchema,
    description: optionalText(10_000),
    priority: z.enum(SNAG_PRIORITIES).default('medium'),
    observationId: uuidSchema.nullable().optional(),
    assignedTo: uuidSchema.nullable().optional(),
    stakeholderId: uuidSchema.nullable().optional(),
    dueDate: optionalDateSchema,
    ...hierarchyFields,
  })
  .strict();

export type CreateSnagInput = z.infer<typeof createSnagSchema>;

export const updateSnagSchema = z
  .object({
    reference: referenceSchema.optional(),
    title: titleSchema.optional(),
    description: optionalText(10_000),
    priority: z.enum(SNAG_PRIORITIES).optional(),
    observationId: uuidSchema.nullable().optional(),
    assignedTo: uuidSchema.nullable().optional(),
    stakeholderId: uuidSchema.nullable().optional(),
    dueDate: optionalDateSchema,
    ...hierarchyFields,
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateSnagInput = z.infer<typeof updateSnagSchema>;

export const transitionSnagSchema = z
  .object({
    status: z.enum(SNAG_STATUSES),
    note: optionalText(2_000),
  })
  .strict();

export type TransitionSnagInput = z.infer<typeof transitionSnagSchema>;

export const listSnagsQuerySchema = paginationSchema
  .extend({
    status: z.enum(SNAG_STATUSES).optional(),
    priority: z.enum(SNAG_PRIORITIES).optional(),
    assignedTo: uuidSchema.optional(),
    stakeholderId: uuidSchema.optional(),
    buildingId: uuidSchema.optional(),
    lotId: uuidSchema.optional(),
    overdue: z
      .union([z.boolean(), z.enum(['true', 'false'])])
      .transform((value) => value === true || value === 'true')
      .optional(),
    search: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export type ListSnagsQuery = z.infer<typeof listSnagsQuerySchema>;

export const snagIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  snagId: uuidSchema,
});

export type SnagIdParam = z.infer<typeof snagIdParamSchema>;

export const createQualityCheckSchema = z
  .object({
    reference: referenceSchema,
    title: titleSchema,
    checklist: z.array(checklistItemSchema).max(200).default([]),
    result: z.enum(QUALITY_CHECK_RESULTS).default('pending'),
    status: z.enum(QUALITY_CHECK_STATUSES).default('planned'),
    checkedAt: optionalDateSchema,
    inspectorId: uuidSchema.nullable().optional(),
    notes: optionalText(10_000),
    ...hierarchyFields,
  })
  .strict();

export type CreateQualityCheckInput = z.infer<typeof createQualityCheckSchema>;

export const updateQualityCheckSchema = z
  .object({
    reference: referenceSchema.optional(),
    title: titleSchema.optional(),
    checklist: z.array(checklistItemSchema).max(200).optional(),
    result: z.enum(QUALITY_CHECK_RESULTS).optional(),
    status: z.enum(QUALITY_CHECK_STATUSES).optional(),
    checkedAt: optionalDateSchema,
    inspectorId: uuidSchema.nullable().optional(),
    notes: optionalText(10_000),
    ...hierarchyFields,
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateQualityCheckInput = z.infer<typeof updateQualityCheckSchema>;

export const listQualityChecksQuerySchema = paginationSchema
  .extend({
    status: z.enum(QUALITY_CHECK_STATUSES).optional(),
    result: z.enum(QUALITY_CHECK_RESULTS).optional(),
    buildingId: uuidSchema.optional(),
    lotId: uuidSchema.optional(),
    search: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export type ListQualityChecksQuery = z.infer<typeof listQualityChecksQuerySchema>;

export const qualityCheckIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  qualityCheckId: uuidSchema,
});

export type QualityCheckIdParam = z.infer<typeof qualityCheckIdParamSchema>;

export const labTestMeasurementSchema = z
  .object({
    label: z.string().trim().min(1).max(200),
    value: z
      .union([z.string().trim().max(200), z.number()])
      .transform((value) => (typeof value === 'number' ? String(value) : value)),
    unit: optionalText(50),
    requirement: optionalText(200),
    compliant: z.boolean().optional(),
  })
  .strict();

export type LabTestMeasurementInput = z.infer<typeof labTestMeasurementSchema>;

export const createLabTestSchema = z
  .object({
    reference: referenceSchema,
    title: titleSchema,
    testType: z.enum(LAB_TEST_TYPES).default('concrete'),
    sampleReference: optionalText(120),
    sampledAt: optionalDateSchema,
    testedAt: optionalDateSchema,
    laboratoryId: uuidSchema.nullable().optional(),
    result: z.enum(LAB_TEST_RESULTS).default('pending'),
    measurements: z.array(labTestMeasurementSchema).max(200).default([]),
    certificateDocumentId: uuidSchema.nullable().optional(),
    notes: optionalText(10_000),
    ...hierarchyFields,
  })
  .strict()
  .refine(
    (value) =>
      !value.sampledAt || !value.testedAt || value.testedAt.getTime() >= value.sampledAt.getTime(),
    { message: 'Test date must be on or after the sampling date', path: ['testedAt'] },
  );

export type CreateLabTestInput = z.infer<typeof createLabTestSchema>;

export const updateLabTestSchema = z
  .object({
    reference: referenceSchema.optional(),
    title: titleSchema.optional(),
    testType: z.enum(LAB_TEST_TYPES).optional(),
    sampleReference: optionalText(120),
    sampledAt: optionalDateSchema,
    testedAt: optionalDateSchema,
    laboratoryId: uuidSchema.nullable().optional(),
    result: z.enum(LAB_TEST_RESULTS).optional(),
    measurements: z.array(labTestMeasurementSchema).max(200).optional(),
    certificateDocumentId: uuidSchema.nullable().optional(),
    notes: optionalText(10_000),
    ...hierarchyFields,
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided')
  .refine(
    (value) =>
      !value.sampledAt || !value.testedAt || value.testedAt.getTime() >= value.sampledAt.getTime(),
    { message: 'Test date must be on or after the sampling date', path: ['testedAt'] },
  );

export type UpdateLabTestInput = z.infer<typeof updateLabTestSchema>;

export const listLabTestsQuerySchema = paginationSchema
  .extend({
    result: z.enum(LAB_TEST_RESULTS).optional(),
    testType: z.enum(LAB_TEST_TYPES).optional(),
    lotId: uuidSchema.optional(),
    search: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export type ListLabTestsQuery = z.infer<typeof listLabTestsQuerySchema>;

export const labTestIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  labTestId: uuidSchema,
});

export type LabTestIdParam = z.infer<typeof labTestIdParamSchema>;

function isDefined(value: string | null | undefined): boolean {
  return value !== undefined && value !== null;
}

export const createPhotoSchema = z
  .object({
    fileId: uuidSchema,
    visitId: uuidSchema.nullable().optional(),
    observationId: uuidSchema.nullable().optional(),
    snagId: uuidSchema.nullable().optional(),
    qualityCheckId: uuidSchema.nullable().optional(),
    role: z.enum(['evidence', 'proof']).default('evidence'),
    caption: optionalText(1_000),
    takenAt: optionalDateSchema,
    gpsLatitude: latitudeSchema.nullable().optional(),
    gpsLongitude: longitudeSchema.nullable().optional(),
  })
  .strict()
  .refine(
    (value) =>
      isDefined(value.visitId) ||
      isDefined(value.observationId) ||
      isDefined(value.snagId) ||
      isDefined(value.qualityCheckId),
    { message: 'A photo must be attached to a visit, observation, snag or quality check' },
  );

export type CreatePhotoInput = z.infer<typeof createPhotoSchema>;

export const createVideoSchema = z
  .object({
    fileId: uuidSchema,
    visitId: uuidSchema.nullable().optional(),
    observationId: uuidSchema.nullable().optional(),
    snagId: uuidSchema.nullable().optional(),
    qualityCheckId: uuidSchema.nullable().optional(),
    caption: optionalText(1_000),
    recordedAt: optionalDateSchema,
    durationSeconds: z.number().int().min(0).max(86_400).nullable().optional(),
    gpsLatitude: latitudeSchema.nullable().optional(),
    gpsLongitude: longitudeSchema.nullable().optional(),
  })
  .strict()
  .refine(
    (value) =>
      isDefined(value.visitId) ||
      isDefined(value.observationId) ||
      isDefined(value.snagId) ||
      isDefined(value.qualityCheckId),
    { message: 'A video must be attached to a visit, observation, snag or quality check' },
  );

export type CreateVideoInput = z.infer<typeof createVideoSchema>;

export const listVideosQuerySchema = paginationSchema
  .extend({
    visitId: uuidSchema.optional(),
    observationId: uuidSchema.optional(),
    snagId: uuidSchema.optional(),
    qualityCheckId: uuidSchema.optional(),
  })
  .strict();

export type ListVideosQuery = z.infer<typeof listVideosQuerySchema>;

export const videoIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  videoId: uuidSchema,
});

export type VideoIdParam = z.infer<typeof videoIdParamSchema>;

export const listPhotosQuerySchema = paginationSchema
  .extend({
    visitId: uuidSchema.optional(),
    observationId: uuidSchema.optional(),
    snagId: uuidSchema.optional(),
    qualityCheckId: uuidSchema.optional(),
  })
  .strict();

export type ListPhotosQuery = z.infer<typeof listPhotosQuerySchema>;

export const photoIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  photoId: uuidSchema,
});

export type PhotoIdParam = z.infer<typeof photoIdParamSchema>;
