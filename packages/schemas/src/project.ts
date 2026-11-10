import {
  PROJECT_CODE_MAX_LENGTH,
  PROJECT_CODE_PATTERN,
  PROJECT_ROLES,
  PROJECT_STATUSES,
} from '@p01/shared';
import { z } from 'zod';
import { paginationSchema, uuidSchema } from './common';

const codeSchema = z
  .string()
  .trim()
  .min(1)
  .max(PROJECT_CODE_MAX_LENGTH)
  .regex(PROJECT_CODE_PATTERN, 'Invalid code');

const nameSchema = z.string().trim().min(1).max(200);

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

const currencySchema = z
  .string()
  .regex(/^[A-Z]{3}$/, 'Currency must be a three-letter ISO 4217 code');

const dateSchema = z
  .union([z.string(), z.date()])
  .transform((value) => (value instanceof Date ? value : new Date(value)))
  .refine((value) => !Number.isNaN(value.getTime()), 'Invalid date');

const optionalDate = dateSchema.nullable().optional();

function decimalSchema(options: {
  readonly integerDigits: number;
  readonly scale: number;
  readonly min?: string;
  readonly max?: string;
}): z.ZodType<string> {
  const pattern = new RegExp(`^-?\\d{1,${options.integerDigits}}(?:\\.\\d{1,${options.scale}})?$`);
  return z
    .union([z.string(), z.number()])
    .transform((value) => (typeof value === 'number' ? value.toString() : value.trim()))
    .refine((value) => pattern.test(value), 'Invalid decimal value')
    .refine(
      (value) => options.min === undefined || Number(value) >= Number(options.min),
      'Value is below the minimum',
    )
    .refine(
      (value) => options.max === undefined || Number(value) <= Number(options.max),
      'Value is above the maximum',
    );
}

const budgetSchema = decimalSchema({ integerDigits: 14, scale: 4, min: '0' });
const areaSchema = decimalSchema({ integerDigits: 10, scale: 4, min: '0' });
const latitudeSchema = decimalSchema({
  integerDigits: 3,
  scale: 6,
  min: '-90',
  max: '90',
});
const longitudeSchema = decimalSchema({
  integerDigits: 3,
  scale: 6,
  min: '-180',
  max: '180',
});
const elevationSchema = decimalSchema({ integerDigits: 5, scale: 3 });

const sortOrderSchema = z.number().int().min(0).max(1_000_000);

const siteBoundarySchema = z.record(z.string(), z.unknown()).nullable().optional();

export const createProjectSchema = z
  .object({
    code: codeSchema,
    name: nameSchema,
    description: optionalText(5_000),
    clientName: optionalText(200),
    clientContact: optionalText(200),
    status: z.enum(PROJECT_STATUSES).default('design'),
    plannedStartDate: optionalDate,
    plannedEndDate: optionalDate,
    budget: budgetSchema.nullable().optional(),
    currency: currencySchema.optional(),
    siteAddress: optionalText(500),
    siteLatitude: latitudeSchema.nullable().optional(),
    siteLongitude: longitudeSchema.nullable().optional(),
    siteBoundary: siteBoundarySchema,
  })
  .strict()
  .refine(
    (value) =>
      !value.plannedStartDate ||
      !value.plannedEndDate ||
      value.plannedEndDate >= value.plannedStartDate,
    { message: 'plannedEndDate must not be before plannedStartDate', path: ['plannedEndDate'] },
  );

export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const updateProjectSchema = z
  .object({
    code: codeSchema.optional(),
    name: nameSchema.optional(),
    description: optionalText(5_000),
    clientName: optionalText(200),
    clientContact: optionalText(200),
    status: z.enum(PROJECT_STATUSES).optional(),
    plannedStartDate: optionalDate,
    plannedEndDate: optionalDate,
    budget: budgetSchema.nullable().optional(),
    currency: currencySchema.optional(),
    siteAddress: optionalText(500),
    siteLatitude: latitudeSchema.nullable().optional(),
    siteLongitude: longitudeSchema.nullable().optional(),
    siteBoundary: siteBoundarySchema,
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

export const listProjectsQuerySchema = paginationSchema
  .extend({
    status: z.enum(PROJECT_STATUSES).optional(),
    search: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export type ListProjectsQuery = z.infer<typeof listProjectsQuerySchema>;

export const projectIdParamSchema = z.object({
  tenantId: uuidSchema,
  projectId: uuidSchema,
});

export type ProjectIdParam = z.infer<typeof projectIdParamSchema>;

export const buildingIdParamSchema = projectIdParamSchema.extend({
  buildingId: uuidSchema,
});

export type BuildingIdParam = z.infer<typeof buildingIdParamSchema>;

export const floorIdParamSchema = projectIdParamSchema.extend({
  floorId: uuidSchema,
});

export type FloorIdParam = z.infer<typeof floorIdParamSchema>;

export const zoneIdParamSchema = projectIdParamSchema.extend({
  zoneId: uuidSchema,
});

export type ZoneIdParam = z.infer<typeof zoneIdParamSchema>;

export const roomIdParamSchema = projectIdParamSchema.extend({
  roomId: uuidSchema,
});

export type RoomIdParam = z.infer<typeof roomIdParamSchema>;

export const lotIdParamSchema = projectIdParamSchema.extend({
  lotId: uuidSchema,
});

export type LotIdParam = z.infer<typeof lotIdParamSchema>;

export const projectMembershipIdParamSchema = projectIdParamSchema.extend({
  projectMembershipId: uuidSchema,
});

export type ProjectMembershipIdParam = z.infer<typeof projectMembershipIdParamSchema>;

export const createBuildingSchema = z
  .object({
    code: codeSchema,
    name: nameSchema,
    description: optionalText(2_000),
    floorCount: z.number().int().min(0).max(500).optional(),
    sortOrder: sortOrderSchema.optional(),
  })
  .strict();

export type CreateBuildingInput = z.infer<typeof createBuildingSchema>;

export const updateBuildingSchema = z
  .object({
    code: codeSchema.optional(),
    name: nameSchema.optional(),
    description: optionalText(2_000),
    floorCount: z.number().int().min(0).max(500).optional(),
    sortOrder: sortOrderSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateBuildingInput = z.infer<typeof updateBuildingSchema>;

export const createFloorSchema = z
  .object({
    buildingId: uuidSchema,
    code: codeSchema,
    name: nameSchema,
    level: z.number().int().min(-20).max(500).optional(),
    elevation: elevationSchema.nullable().optional(),
    area: areaSchema.nullable().optional(),
    sortOrder: sortOrderSchema.optional(),
  })
  .strict();

export type CreateFloorInput = z.infer<typeof createFloorSchema>;

export const updateFloorSchema = z
  .object({
    code: codeSchema.optional(),
    name: nameSchema.optional(),
    level: z.number().int().min(-20).max(500).optional(),
    elevation: elevationSchema.nullable().optional(),
    area: areaSchema.nullable().optional(),
    sortOrder: sortOrderSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateFloorInput = z.infer<typeof updateFloorSchema>;

export const createZoneSchema = z
  .object({
    floorId: uuidSchema,
    code: codeSchema,
    name: nameSchema,
    usage: optionalText(200),
    area: areaSchema.nullable().optional(),
    sortOrder: sortOrderSchema.optional(),
  })
  .strict();

export type CreateZoneInput = z.infer<typeof createZoneSchema>;

export const updateZoneSchema = z
  .object({
    code: codeSchema.optional(),
    name: nameSchema.optional(),
    usage: optionalText(200),
    area: areaSchema.nullable().optional(),
    sortOrder: sortOrderSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateZoneInput = z.infer<typeof updateZoneSchema>;

export const createRoomSchema = z
  .object({
    floorId: uuidSchema,
    zoneId: uuidSchema.nullable().optional(),
    code: codeSchema,
    name: nameSchema,
    usage: optionalText(200),
    area: areaSchema.nullable().optional(),
    sortOrder: sortOrderSchema.optional(),
  })
  .strict();

export type CreateRoomInput = z.infer<typeof createRoomSchema>;

export const updateRoomSchema = z
  .object({
    zoneId: uuidSchema.nullable().optional(),
    code: codeSchema.optional(),
    name: nameSchema.optional(),
    usage: optionalText(200),
    area: areaSchema.nullable().optional(),
    sortOrder: sortOrderSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;

export const createLotSchema = z
  .object({
    code: codeSchema,
    name: nameSchema,
    category: optionalText(120),
    description: optionalText(5_000),
    budget: budgetSchema.nullable().optional(),
    currency: currencySchema.nullable().optional(),
    sortOrder: sortOrderSchema.optional(),
  })
  .strict();

export type CreateLotInput = z.infer<typeof createLotSchema>;

export const updateLotSchema = z
  .object({
    code: codeSchema.optional(),
    name: nameSchema.optional(),
    category: optionalText(120),
    description: optionalText(5_000),
    budget: budgetSchema.nullable().optional(),
    currency: currencySchema.nullable().optional(),
    sortOrder: sortOrderSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateLotInput = z.infer<typeof updateLotSchema>;

export const addProjectMemberSchema = z
  .object({
    membershipId: uuidSchema,
    projectRole: z.enum(PROJECT_ROLES),
  })
  .strict();

export type AddProjectMemberInput = z.infer<typeof addProjectMemberSchema>;

export const updateProjectMemberSchema = z
  .object({
    projectRole: z.enum(PROJECT_ROLES),
  })
  .strict();

export type UpdateProjectMemberInput = z.infer<typeof updateProjectMemberSchema>;
