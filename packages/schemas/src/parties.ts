import {
  CONTRACT_STATUSES,
  CONTRACT_TYPES,
  REFERENCE_MAX_LENGTH,
  REFERENCE_PATTERN,
  STAKEHOLDER_TYPES,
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

const codeSchema = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._/-]*$/, 'Invalid code');

export const decimalAmountSchema = z
  .union([z.string(), z.number()])
  .transform((value) => (typeof value === 'number' ? value.toFixed(4) : value.trim()))
  .refine((value) => /^\d{1,14}(?:\.\d{1,4})?$/.test(value), 'Invalid amount');

export const signedDecimalSchema = z
  .union([z.string(), z.number()])
  .transform((value) => (typeof value === 'number' ? value.toFixed(4) : value.trim()))
  .refine((value) => /^-?\d{1,14}(?:\.\d{1,4})?$/.test(value), 'Invalid amount');

export const percentSchema = z
  .union([z.string(), z.number()])
  .transform((value) => (typeof value === 'number' ? value.toString() : value.trim()))
  .refine((value) => /^\d{1,3}(?:\.\d{1,2})?$/.test(value), 'Invalid percentage')
  .refine((value) => Number(value) >= 0 && Number(value) <= 100, 'Percentage out of range');

const currencySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, 'Invalid currency');

export const createStakeholderSchema = z
  .object({
    code: codeSchema,
    name: titleSchema,
    type: z.enum(STAKEHOLDER_TYPES).default('contractor'),
    legalId: optionalText(80),
    contactName: optionalText(200),
    email: z.string().trim().max(254).nullable().optional(),
    phone: optionalText(40),
    address: optionalText(500),
    notes: optionalText(5_000),
    isActive: z.boolean().default(true),
  })
  .strict();

export type CreateStakeholderInput = z.infer<typeof createStakeholderSchema>;

export const updateStakeholderSchema = z
  .object({
    code: codeSchema.optional(),
    name: titleSchema.optional(),
    type: z.enum(STAKEHOLDER_TYPES).optional(),
    legalId: optionalText(80),
    contactName: optionalText(200),
    email: z.string().trim().max(254).nullable().optional(),
    phone: optionalText(40),
    address: optionalText(500),
    notes: optionalText(5_000),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateStakeholderInput = z.infer<typeof updateStakeholderSchema>;

export const listStakeholdersQuerySchema = paginationSchema
  .extend({
    search: z.string().trim().min(1).max(120).optional(),
    type: z.enum(STAKEHOLDER_TYPES).optional(),
    active: z.enum(['true', 'false']).optional(),
  })
  .strict();

export type ListStakeholdersQuery = z.infer<typeof listStakeholdersQuerySchema>;

export const stakeholderIdParamSchema = z.object({
  tenantId: uuidSchema,
  stakeholderId: uuidSchema,
});

export type StakeholderIdParam = z.infer<typeof stakeholderIdParamSchema>;

export const createContractSchema = z
  .object({
    stakeholderId: uuidSchema,
    reference: referenceSchema,
    title: titleSchema,
    type: z.enum(CONTRACT_TYPES).default('works'),
    amount: decimalAmountSchema,
    currency: currencySchema.default('MAD'),
    startDate: dateSchema,
    endDate: optionalDateSchema,
    signedAt: optionalDateSchema,
    status: z.enum(CONTRACT_STATUSES).default('draft'),
    notes: optionalText(10_000),
  })
  .strict()
  .refine(
    (value) => !value.endDate || value.endDate >= value.startDate,
    'End date must be after start date',
  );

export type CreateContractInput = z.infer<typeof createContractSchema>;

export const updateContractSchema = z
  .object({
    stakeholderId: uuidSchema.optional(),
    reference: referenceSchema.optional(),
    title: titleSchema.optional(),
    type: z.enum(CONTRACT_TYPES).optional(),
    amount: decimalAmountSchema.optional(),
    currency: currencySchema.optional(),
    startDate: dateSchema.optional(),
    endDate: optionalDateSchema,
    signedAt: optionalDateSchema,
    status: z.enum(CONTRACT_STATUSES).optional(),
    notes: optionalText(10_000),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateContractInput = z.infer<typeof updateContractSchema>;

export const listContractsQuerySchema = paginationSchema
  .extend({
    search: z.string().trim().min(1).max(120).optional(),
    status: z.enum(CONTRACT_STATUSES).optional(),
    type: z.enum(CONTRACT_TYPES).optional(),
    stakeholderId: uuidSchema.optional(),
  })
  .strict();

export type ListContractsQuery = z.infer<typeof listContractsQuerySchema>;

export const contractIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  contractId: uuidSchema,
});

export type ContractIdParam = z.infer<typeof contractIdParamSchema>;
