import {
  EQUIPMENT_OWNERSHIPS,
  EQUIPMENT_STATUSES,
  MATERIAL_UNITS,
  REFERENCE_MAX_LENGTH,
  REFERENCE_PATTERN,
  STOCK_MOVEMENT_TYPES,
  WORKFORCE_STATUSES,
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
const positiveDecimalSchema = decimalAmountSchema.refine(
  (value) => Number(value) > 0,
  'Quantity must be greater than zero',
);

export const createMaterialSchema = z
  .object({
    code: referenceSchema,
    name: titleSchema,
    unit: z.enum(MATERIAL_UNITS),
    specification: optionalText(2_000),
    unitCost: decimalAmountSchema.default('0'),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/)
      .default('MAD'),
  })
  .strict();

export type CreateMaterialInput = z.infer<typeof createMaterialSchema>;

export const updateMaterialSchema = z
  .object({
    code: referenceSchema.optional(),
    name: titleSchema.optional(),
    unit: z.enum(MATERIAL_UNITS).optional(),
    specification: optionalText(2_000),
    unitCost: decimalAmountSchema.optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/)
      .optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateMaterialInput = z.infer<typeof updateMaterialSchema>;

export const listMaterialsQuerySchema = paginationSchema
  .extend({
    search: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export type ListMaterialsQuery = z.infer<typeof listMaterialsQuerySchema>;

export const materialIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  materialId: uuidSchema,
});

export type MaterialIdParam = z.infer<typeof materialIdParamSchema>;

export const createStockItemSchema = z
  .object({
    materialId: uuidSchema,
    location: optionalText(200),
    quantity: decimalAmountSchema.default('0'),
    minQuantity: decimalAmountSchema.default('0'),
  })
  .strict();

export type CreateStockItemInput = z.infer<typeof createStockItemSchema>;

export const updateStockItemSchema = z
  .object({
    location: optionalText(200),
    minQuantity: decimalAmountSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateStockItemInput = z.infer<typeof updateStockItemSchema>;

export const listStockItemsQuerySchema = paginationSchema
  .extend({
    search: z.string().trim().min(1).max(120).optional(),
    belowMinimum: z.enum(['true', 'false']).optional(),
  })
  .strict();

export type ListStockItemsQuery = z.infer<typeof listStockItemsQuerySchema>;

export const stockItemIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  stockItemId: uuidSchema,
});

export type StockItemIdParam = z.infer<typeof stockItemIdParamSchema>;

export const createStockMovementSchema = z
  .object({
    type: z.enum(STOCK_MOVEMENT_TYPES),
    quantity: positiveDecimalSchema,
    reference: optionalText(80),
    occurredAt: dateSchema,
    notes: optionalText(2_000),
  })
  .strict();

export type CreateStockMovementInput = z.infer<typeof createStockMovementSchema>;

export const listStockMovementsQuerySchema = paginationSchema
  .extend({
    type: z.enum(STOCK_MOVEMENT_TYPES).optional(),
  })
  .strict();

export type ListStockMovementsQuery = z.infer<typeof listStockMovementsQuerySchema>;

export const createEquipmentSchema = z
  .object({
    code: referenceSchema,
    name: titleSchema,
    category: optionalText(120),
    status: z.enum(EQUIPMENT_STATUSES).default('available'),
    ownership: z.enum(EQUIPMENT_OWNERSHIPS).default('owned'),
    location: optionalText(200),
    dailyCost: decimalAmountSchema.default('0'),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/)
      .default('MAD'),
    notes: optionalText(5_000),
  })
  .strict();

export type CreateEquipmentInput = z.infer<typeof createEquipmentSchema>;

export const updateEquipmentSchema = z
  .object({
    code: referenceSchema.optional(),
    name: titleSchema.optional(),
    category: optionalText(120),
    status: z.enum(EQUIPMENT_STATUSES).optional(),
    ownership: z.enum(EQUIPMENT_OWNERSHIPS).optional(),
    location: optionalText(200),
    dailyCost: decimalAmountSchema.optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/)
      .optional(),
    notes: optionalText(5_000),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateEquipmentInput = z.infer<typeof updateEquipmentSchema>;

export const listEquipmentQuerySchema = paginationSchema
  .extend({
    search: z.string().trim().min(1).max(120).optional(),
    status: z.enum(EQUIPMENT_STATUSES).optional(),
  })
  .strict();

export type ListEquipmentQuery = z.infer<typeof listEquipmentQuerySchema>;

export const equipmentIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  equipmentId: uuidSchema,
});

export type EquipmentIdParam = z.infer<typeof equipmentIdParamSchema>;

export const createWorkforceSchema = z
  .object({
    stakeholderId: uuidSchema.nullable().optional(),
    name: titleSchema,
    role: optionalText(160),
    headcount: z.number().int().min(1).max(10_000),
    startDate: dateSchema,
    endDate: optionalDateSchema,
    status: z.enum(WORKFORCE_STATUSES).default('planned'),
    notes: optionalText(2_000),
  })
  .strict()
  .refine(
    (value) => !value.endDate || value.endDate >= value.startDate,
    'End date must be after start date',
  );

export type CreateWorkforceInput = z.infer<typeof createWorkforceSchema>;

export const updateWorkforceSchema = z
  .object({
    stakeholderId: uuidSchema.nullable().optional(),
    name: titleSchema.optional(),
    role: optionalText(160),
    headcount: z.number().int().min(1).max(10_000).optional(),
    startDate: dateSchema.optional(),
    endDate: optionalDateSchema,
    status: z.enum(WORKFORCE_STATUSES).optional(),
    notes: optionalText(2_000),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateWorkforceInput = z.infer<typeof updateWorkforceSchema>;

export const listWorkforceQuerySchema = paginationSchema
  .extend({
    search: z.string().trim().min(1).max(120).optional(),
    status: z.enum(WORKFORCE_STATUSES).optional(),
  })
  .strict();

export type ListWorkforceQuery = z.infer<typeof listWorkforceQuerySchema>;

export const workforceIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
  workforceId: uuidSchema,
});

export type WorkforceIdParam = z.infer<typeof workforceIdParamSchema>;
