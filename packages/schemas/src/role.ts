import { ALL_PERMISSION_KEYS, ROLE_CODE_PATTERN, type PermissionKey } from '@p01/shared';
import { z } from 'zod';
import { uuidSchema } from './common';

export const permissionKeySchema = z
  .string()
  .refine(
    (value): value is PermissionKey => (ALL_PERMISSION_KEYS as readonly string[]).includes(value),
    'Unknown permission key',
  );

const permissionKeysSchema = z
  .array(permissionKeySchema)
  .min(1)
  .max(ALL_PERMISSION_KEYS.length)
  .refine((keys) => new Set(keys).size === keys.length, 'Permission keys must be unique');

export const createRoleSchema = z
  .object({
    code: z.string().regex(ROLE_CODE_PATTERN, 'Invalid role code'),
    name: z.string().trim().min(2).max(80),
    description: z.string().trim().max(500).nullable().optional(),
    permissionKeys: permissionKeysSchema,
  })
  .strict();

export type CreateRoleInput = z.infer<typeof createRoleSchema>;

export const updateRoleSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    description: z.string().trim().max(500).nullable().optional(),
    permissionKeys: permissionKeysSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided');

export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;

export const roleIdParamSchema = z.object({
  tenantId: uuidSchema,
  roleId: uuidSchema,
});

export type RoleIdParam = z.infer<typeof roleIdParamSchema>;
