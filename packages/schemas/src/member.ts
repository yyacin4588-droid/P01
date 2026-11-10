import { MEMBERSHIP_STATUSES, ROLE_CODE_PATTERN } from '@p01/shared';
import { z } from 'zod';
import { emailSchema, uuidSchema } from './common';

const roleCodeSchema = z.string().regex(ROLE_CODE_PATTERN, 'Invalid role code');

const roleCodesSchema = z
  .array(roleCodeSchema)
  .min(1)
  .max(12)
  .refine((codes) => new Set(codes).size === codes.length, 'Role codes must be unique');

export const addMemberSchema = z
  .object({
    email: emailSchema,
    roleCodes: roleCodesSchema,
    departmentCode: z.string().trim().min(1).max(60).nullable().optional(),
    jobTitle: z.string().trim().max(120).nullable().optional(),
  })
  .strict();

export type AddMemberInput = z.infer<typeof addMemberSchema>;

export const updateMemberSchema = z
  .object({
    status: z.enum(MEMBERSHIP_STATUSES).optional(),
    roleCodes: roleCodesSchema.optional(),
    departmentCode: z.string().trim().min(1).max(60).nullable().optional(),
    jobTitle: z.string().trim().max(120).nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;

export const memberIdParamSchema = z.object({
  tenantId: uuidSchema,
  membershipId: uuidSchema,
});

export type MemberIdParam = z.infer<typeof memberIdParamSchema>;
