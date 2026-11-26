import {
  ACCEPTANCE_STATUSES,
  ACCEPTANCE_TYPES,
  ALL_PERMISSION_KEYS,
  LIBRARY_CATEGORIES,
  LIBRARY_STATUSES,
  MAINTENANCE_STATUSES,
  MAINTENANCE_TYPES,
  REFERENCE_MAX_LENGTH,
  REFERENCE_PATTERN,
  WARRANTY_STATUSES,
  WARRANTY_TYPES,
} from '@p01/shared';
import { z } from 'zod';
import { dateSchema, optionalDateSchema, paginationSchema, uuidSchema } from './common';
import { decimalAmountSchema } from './parties';

const referenceSchema = z
  .string()
  .trim()
  .min(1)
  .max(REFERENCE_MAX_LENGTH)
  .regex(REFERENCE_PATTERN, 'Invalid reference');

const titleSchema = z.string().trim().min(1).max(300);
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
const currencySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/);

export const acceptanceParticipantSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    organization: optionalText(200),
    role: optionalText(120),
    email: z.email().max(254).nullable().optional(),
  })
  .strict();

export type AcceptanceParticipant = z.infer<typeof acceptanceParticipantSchema>;

export const createAcceptanceSchema = z
  .object({
    reference: referenceSchema,
    title: titleSchema,
    type: z.enum(ACCEPTANCE_TYPES).default('provisional'),
    status: z.enum(ACCEPTANCE_STATUSES).default('planned'),
    buildingId: uuidSchema.nullable().optional(),
    zoneId: uuidSchema.nullable().optional(),
    lotId: uuidSchema.nullable().optional(),
    plannedDate: optionalDateSchema,
    actualDate: optionalDateSchema,
    participants: z.array(acceptanceParticipantSchema).max(100).default([]),
    notes: optionalText(5_000),
    protocolDocumentId: uuidSchema.nullable().optional(),
  })
  .strict();

export type CreateAcceptanceInput = z.infer<typeof createAcceptanceSchema>;

export const updateAcceptanceSchema = z
  .object({
    reference: referenceSchema.optional(),
    title: titleSchema.optional(),
    type: z.enum(ACCEPTANCE_TYPES).optional(),
    status: z.enum(ACCEPTANCE_STATUSES).optional(),
    buildingId: uuidSchema.nullable().optional(),
    zoneId: uuidSchema.nullable().optional(),
    lotId: uuidSchema.nullable().optional(),
    plannedDate: optionalDateSchema,
    actualDate: optionalDateSchema,
    participants: z.array(acceptanceParticipantSchema).max(100).optional(),
    notes: optionalText(5_000),
    protocolDocumentId: uuidSchema.nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateAcceptanceInput = z.infer<typeof updateAcceptanceSchema>;

export const listAcceptancesQuerySchema = paginationSchema
  .extend({
    search: z.string().trim().min(1).max(120).optional(),
    status: z.enum(ACCEPTANCE_STATUSES).optional(),
    type: z.enum(ACCEPTANCE_TYPES).optional(),
  })
  .strict();

export type ListAcceptancesQuery = z.infer<typeof listAcceptancesQuerySchema>;

export const acceptanceIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  acceptanceId: uuidSchema,
});

export type AcceptanceIdParam = z.infer<typeof acceptanceIdParamSchema>;

export const linkAcceptanceSnagSchema = z.object({ snagId: uuidSchema }).strict();

export type LinkAcceptanceSnagInput = z.infer<typeof linkAcceptanceSnagSchema>;

export const acceptanceSnagParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  acceptanceId: uuidSchema,
  snagId: uuidSchema,
});

export type AcceptanceSnagParam = z.infer<typeof acceptanceSnagParamSchema>;

export const createWarrantySchema = z
  .object({
    reference: referenceSchema,
    title: titleSchema,
    type: z.enum(WARRANTY_TYPES).default('perfect_completion'),
    status: z.enum(WARRANTY_STATUSES).default('active'),
    buildingId: uuidSchema.nullable().optional(),
    lotId: uuidSchema.nullable().optional(),
    equipmentId: uuidSchema.nullable().optional(),
    stakeholderId: uuidSchema.nullable().optional(),
    startDate: dateSchema,
    endDate: dateSchema,
    documentId: uuidSchema.nullable().optional(),
    notes: optionalText(5_000),
  })
  .strict()
  .refine((value) => value.endDate >= value.startDate, {
    message: 'End date must be on or after the start date',
    path: ['endDate'],
  });

export type CreateWarrantyInput = z.infer<typeof createWarrantySchema>;

export const updateWarrantySchema = z
  .object({
    reference: referenceSchema.optional(),
    title: titleSchema.optional(),
    type: z.enum(WARRANTY_TYPES).optional(),
    status: z.enum(WARRANTY_STATUSES).optional(),
    buildingId: uuidSchema.nullable().optional(),
    lotId: uuidSchema.nullable().optional(),
    equipmentId: uuidSchema.nullable().optional(),
    stakeholderId: uuidSchema.nullable().optional(),
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    documentId: uuidSchema.nullable().optional(),
    notes: optionalText(5_000),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided')
  .refine(
    (value) =>
      value.startDate === undefined ||
      value.endDate === undefined ||
      value.endDate >= value.startDate,
    { message: 'End date must be on or after the start date', path: ['endDate'] },
  );

export type UpdateWarrantyInput = z.infer<typeof updateWarrantySchema>;

export const listWarrantiesQuerySchema = paginationSchema
  .extend({
    search: z.string().trim().min(1).max(120).optional(),
    status: z.enum(WARRANTY_STATUSES).optional(),
    type: z.enum(WARRANTY_TYPES).optional(),
  })
  .strict();

export type ListWarrantiesQuery = z.infer<typeof listWarrantiesQuerySchema>;

export const warrantyIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  warrantyId: uuidSchema,
});

export type WarrantyIdParam = z.infer<typeof warrantyIdParamSchema>;

export const createMaintenanceSchema = z
  .object({
    reference: referenceSchema,
    title: titleSchema,
    type: z.enum(MAINTENANCE_TYPES).default('corrective'),
    status: z.enum(MAINTENANCE_STATUSES).default('planned'),
    buildingId: uuidSchema.nullable().optional(),
    lotId: uuidSchema.nullable().optional(),
    equipmentId: uuidSchema.nullable().optional(),
    scheduledDate: optionalDateSchema,
    completedDate: optionalDateSchema,
    technician: optionalText(200),
    assignedTo: uuidSchema.nullable().optional(),
    cost: decimalAmountSchema.default('0'),
    currency: currencySchema.optional(),
    description: optionalText(5_000),
    reportDocumentId: uuidSchema.nullable().optional(),
    notes: optionalText(5_000),
  })
  .strict();

export type CreateMaintenanceInput = z.infer<typeof createMaintenanceSchema>;

export const updateMaintenanceSchema = z
  .object({
    reference: referenceSchema.optional(),
    title: titleSchema.optional(),
    type: z.enum(MAINTENANCE_TYPES).optional(),
    status: z.enum(MAINTENANCE_STATUSES).optional(),
    buildingId: uuidSchema.nullable().optional(),
    lotId: uuidSchema.nullable().optional(),
    equipmentId: uuidSchema.nullable().optional(),
    scheduledDate: optionalDateSchema,
    completedDate: optionalDateSchema,
    technician: optionalText(200),
    assignedTo: uuidSchema.nullable().optional(),
    cost: decimalAmountSchema.optional(),
    currency: currencySchema.optional(),
    description: optionalText(5_000),
    reportDocumentId: uuidSchema.nullable().optional(),
    notes: optionalText(5_000),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateMaintenanceInput = z.infer<typeof updateMaintenanceSchema>;

export const listMaintenanceQuerySchema = paginationSchema
  .extend({
    search: z.string().trim().min(1).max(120).optional(),
    status: z.enum(MAINTENANCE_STATUSES).optional(),
    type: z.enum(MAINTENANCE_TYPES).optional(),
  })
  .strict();

export type ListMaintenanceQuery = z.infer<typeof listMaintenanceQuerySchema>;

export const maintenanceIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  maintenanceId: uuidSchema,
});

export type MaintenanceIdParam = z.infer<typeof maintenanceIdParamSchema>;

export const createLibraryResourceSchema = z
  .object({
    title: titleSchema,
    reference: optionalText(120),
    category: z.enum(LIBRARY_CATEGORIES).default('guide'),
    status: z.enum(LIBRARY_STATUSES).default('published'),
    issuer: optionalText(200),
    version: optionalText(80),
    language: z.enum(['ar', 'fr', 'en']).default('fr'),
    tags: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
    summary: optionalText(5_000),
    fileId: uuidSchema.nullable().optional(),
    externalUrl: z.url().max(2_000).nullable().optional(),
    publishedAt: optionalDateSchema,
  })
  .strict();

export type CreateLibraryResourceInput = z.infer<typeof createLibraryResourceSchema>;

export const updateLibraryResourceSchema = z
  .object({
    title: titleSchema.optional(),
    reference: optionalText(120),
    category: z.enum(LIBRARY_CATEGORIES).optional(),
    status: z.enum(LIBRARY_STATUSES).optional(),
    issuer: optionalText(200),
    version: optionalText(80),
    language: z.enum(['ar', 'fr', 'en']).optional(),
    tags: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
    summary: optionalText(5_000),
    fileId: uuidSchema.nullable().optional(),
    externalUrl: z.url().max(2_000).nullable().optional(),
    publishedAt: optionalDateSchema,
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateLibraryResourceInput = z.infer<typeof updateLibraryResourceSchema>;

export const listLibraryResourcesQuerySchema = paginationSchema
  .extend({
    search: z.string().trim().min(1).max(120).optional(),
    category: z.enum(LIBRARY_CATEGORIES).optional(),
    status: z.enum(LIBRARY_STATUSES).optional(),
    language: z.enum(['ar', 'fr', 'en']).optional(),
  })
  .strict();

export type ListLibraryResourcesQuery = z.infer<typeof listLibraryResourcesQuerySchema>;

export const libraryResourceIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  resourceId: uuidSchema,
});

export type LibraryResourceIdParam = z.infer<typeof libraryResourceIdParamSchema>;

const apiKeyScopeSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .refine((value) => (ALL_PERMISSION_KEYS as readonly string[]).includes(value), {
    message: 'Unknown permission scope',
  });

export const createApiKeySchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    scopes: z.array(apiKeyScopeSchema).max(50).default([]),
    expiresAt: optionalDateSchema,
  })
  .strict();

export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>;

export const listApiKeysQuerySchema = paginationSchema
  .extend({
    includeRevoked: z.enum(['true', 'false']).optional(),
  })
  .strict();

export type ListApiKeysQuery = z.infer<typeof listApiKeysQuerySchema>;

export const apiKeyIdParamSchema = z.object({
  tenantId: uuidSchema,
  apiKeyId: uuidSchema,
});

export type ApiKeyIdParam = z.infer<typeof apiKeyIdParamSchema>;
