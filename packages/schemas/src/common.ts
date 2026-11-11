import { z } from 'zod';

export const uuidSchema = z.uuid();

export const dateSchema = z
  .union([z.string(), z.date()])
  .transform((value) => (value instanceof Date ? value : new Date(value)))
  .refine((value) => !Number.isNaN(value.getTime()), 'Invalid date');

/**
 * Optional date that also accepts an empty string. HTML date inputs submit ''
 * when cleared, which must be treated as "no date" instead of an invalid date.
 */
export const optionalDateSchema = z
  .union([dateSchema, z.literal(''), z.null()])
  .transform((value) => (value === '' || value === null ? null : value))
  .optional();

export type OptionalDateInput = z.input<typeof optionalDateSchema>;

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type Pagination = z.infer<typeof paginationSchema>;
