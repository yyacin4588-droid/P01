import {
  CORRESPONDENCE_DIRECTIONS,
  DOCUMENT_CONFIDENTIALITIES,
  DOCUMENT_STATUSES,
  DOCUMENT_TYPES,
  MAX_UPLOAD_SIZE_BYTES,
  REFERENCE_MAX_LENGTH,
  REFERENCE_PATTERN,
  VISA_DECISIONS,
} from '@p01/shared';
import { z } from 'zod';
import { optionalDateSchema, paginationSchema, uuidSchema } from './common';

const referenceSchema = z
  .string()
  .trim()
  .min(1)
  .max(REFERENCE_MAX_LENGTH)
  .regex(REFERENCE_PATTERN, 'Invalid reference');

const titleSchema = z.string().trim().min(1).max(300);

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const createDocumentSchema = z
  .object({
    code: referenceSchema,
    title: titleSchema,
    description: optionalText(5_000),
    type: z.enum(DOCUMENT_TYPES).default('other'),
    confidentiality: z.enum(DOCUMENT_CONFIDENTIALITIES).default('internal'),
    discipline: optionalText(120),
    category: optionalText(120),
    planType: optionalText(120),
    direction: z.enum(CORRESPONDENCE_DIRECTIONS).nullable().optional(),
    counterparty: optionalText(200),
    reference: optionalText(120),
    correspondenceDate: optionalDateSchema,
    buildingId: uuidSchema.nullable().optional(),
    lotId: uuidSchema.nullable().optional(),
    issuedAt: optionalDateSchema,
  })
  .strict()
  .refine(
    (value) =>
      value.type !== 'correspondence' ||
      (value.direction !== null && value.direction !== undefined),
    { message: 'direction is required for correspondence', path: ['direction'] },
  );

export type CreateDocumentInput = z.infer<typeof createDocumentSchema>;

export const updateDocumentSchema = z
  .object({
    code: referenceSchema.optional(),
    title: titleSchema.optional(),
    description: optionalText(5_000),
    type: z.enum(DOCUMENT_TYPES).optional(),
    status: z.enum(DOCUMENT_STATUSES).optional(),
    confidentiality: z.enum(DOCUMENT_CONFIDENTIALITIES).optional(),
    discipline: optionalText(120),
    category: optionalText(120),
    planType: optionalText(120),
    direction: z.enum(CORRESPONDENCE_DIRECTIONS).nullable().optional(),
    counterparty: optionalText(200),
    reference: optionalText(120),
    correspondenceDate: optionalDateSchema,
    buildingId: uuidSchema.nullable().optional(),
    lotId: uuidSchema.nullable().optional(),
    issuedAt: optionalDateSchema,
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateDocumentInput = z.infer<typeof updateDocumentSchema>;

export const listDocumentsQuerySchema = paginationSchema
  .extend({
    type: z.enum(DOCUMENT_TYPES).optional(),
    status: z.enum(DOCUMENT_STATUSES).optional(),
    confidentiality: z.enum(DOCUMENT_CONFIDENTIALITIES).optional(),
    buildingId: uuidSchema.optional(),
    lotId: uuidSchema.optional(),
    search: z.string().trim().min(1).max(120).optional(),
    missingVersion: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
  })
  .strict();

export type ListDocumentsQuery = z.infer<typeof listDocumentsQuerySchema>;

export const documentIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  documentId: uuidSchema,
});

export type DocumentIdParam = z.infer<typeof documentIdParamSchema>;

export const documentVersionIdParamSchema = documentIdParamSchema.extend({
  versionId: uuidSchema,
});

export type DocumentVersionIdParam = z.infer<typeof documentVersionIdParamSchema>;

export const documentVisaIdParamSchema = documentIdParamSchema.extend({
  visaId: uuidSchema,
});

export type DocumentVisaIdParam = z.infer<typeof documentVisaIdParamSchema>;

export const fileIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  fileId: uuidSchema,
});

export type FileIdParam = z.infer<typeof fileIdParamSchema>;

export const initFileUploadSchema = z
  .object({
    originalName: z.string().trim().min(1).max(255),
    contentType: z.string().trim().min(1).max(120),
    sizeBytes: z.number().int().min(1).max(MAX_UPLOAD_SIZE_BYTES),
  })
  .strict();

export type InitFileUploadInput = z.infer<typeof initFileUploadSchema>;

export const createDocumentVersionSchema = z
  .object({
    fileId: uuidSchema,
    revision: z.string().trim().min(1).max(40),
    notes: optionalText(5_000),
  })
  .strict();

export type CreateDocumentVersionInput = z.infer<typeof createDocumentVersionSchema>;

export const createDocumentVisaSchema = z
  .object({
    documentVersionId: uuidSchema,
    decision: z.enum(VISA_DECISIONS),
    comment: optionalText(5_000),
  })
  .strict();

export type CreateDocumentVisaInput = z.infer<typeof createDocumentVisaSchema>;

export const archiveDocumentSchema = z
  .object({
    reason: optionalText(2_000),
  })
  .strict();

export type ArchiveDocumentInput = z.infer<typeof archiveDocumentSchema>;

export const documentUploadCompleteSchema = z
  .object({
    checksumSha256: z
      .string()
      .regex(/^[a-f0-9]{64}$/i, 'Invalid SHA-256 checksum')
      .nullable()
      .optional(),
  })
  .strict();

export type DocumentUploadCompleteInput = z.infer<typeof documentUploadCompleteSchema>;
