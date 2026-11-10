import {
  DEFAULT_CURRENCY,
  DEFAULT_LOCALE,
  DEFAULT_TIMEZONE,
  LOCALES,
  TENANT_SLUG_PATTERN,
} from '@p01/shared';
import { z } from 'zod';
import { uuidSchema } from './common';

const currencySchema = z
  .string()
  .regex(/^[A-Z]{3}$/, 'Currency must be a three-letter ISO 4217 code');

const timezoneSchema = z
  .string()
  .min(1)
  .max(64)
  .refine((value) => {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, 'Invalid IANA time zone');

export const createTenantSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    slug: z.string().regex(TENANT_SLUG_PATTERN, 'Invalid tenant slug').optional(),
    defaultLocale: z.enum(LOCALES).default(DEFAULT_LOCALE),
    currency: currencySchema.default(DEFAULT_CURRENCY),
    timezone: timezoneSchema.default(DEFAULT_TIMEZONE),
  })
  .strict();

export type CreateTenantInput = z.infer<typeof createTenantSchema>;

export const updateTenantSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    legalName: z.string().trim().max(200).nullable().optional(),
    registrationNumber: z.string().trim().max(80).nullable().optional(),
    taxId: z.string().trim().max(80).nullable().optional(),
    defaultLocale: z.enum(LOCALES).optional(),
    currency: currencySchema.optional(),
    timezone: timezoneSchema.optional(),
    settings: z.record(z.string(), z.unknown()).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateTenantInput = z.infer<typeof updateTenantSchema>;

export const tenantIdParamSchema = z.object({
  tenantId: uuidSchema,
});

export type TenantIdParam = z.infer<typeof tenantIdParamSchema>;
