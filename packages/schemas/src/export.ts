import { z } from 'zod';
import { DOCUMENT_TYPES, EXPORT_FORMATS, EXPORT_LOCALES } from '@p01/shared';

export const exportQuerySchema = z.object({
  format: z.enum(EXPORT_FORMATS).default('xlsx'),
  locale: z.enum(EXPORT_LOCALES).default('ar'),
  type: z.enum(DOCUMENT_TYPES).optional(),
});

export type ExportQuery = z.infer<typeof exportQuerySchema>;
