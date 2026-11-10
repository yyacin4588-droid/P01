import { describe, expect, it } from 'vitest';
import {
  addMemberSchema,
  createRoleSchema,
  createTenantSchema,
  emailSchema,
  memberIdParamSchema,
  paginationSchema,
  tenantIdParamSchema,
  updateMemberSchema,
  updateRoleSchema,
  updateTenantSchema,
} from '../src/index';

const tenantId = '0198f5a0-7a3c-7b2e-8c4d-123456789abc';
const membershipId = '0198f5a0-7a3c-7b2e-8c4d-123456789abd';

describe('tenant schemas', () => {
  it('applies platform defaults when creating a tenant', () => {
    const parsed = createTenantSchema.parse({ name: 'Alpha Construction' });

    expect(parsed).toEqual({
      name: 'Alpha Construction',
      defaultLocale: 'ar',
      currency: 'MAD',
      timezone: 'Africa/Casablanca',
    });
  });

  it('rejects invalid tenant input and unknown fields', () => {
    expect(createTenantSchema.safeParse({ name: 'A' }).success).toBe(false);
    expect(
      createTenantSchema.safeParse({ name: 'Alpha', currency: 'mad' }).success,
    ).toBe(false);
    expect(
      createTenantSchema.safeParse({ name: 'Alpha', timezone: 'Mars/Olympus' }).success,
    ).toBe(false);
    expect(
      createTenantSchema.safeParse({ name: 'Alpha', unknown: true }).success,
    ).toBe(false);
  });

  it('requires at least one field when updating a tenant', () => {
    expect(updateTenantSchema.safeParse({}).success).toBe(false);
    expect(updateTenantSchema.parse({ legalName: null })).toEqual({ legalName: null });
    expect(updateTenantSchema.parse({ name: 'Beta' })).toEqual({ name: 'Beta' });
  });

  it('validates tenant identifiers', () => {
    expect(tenantIdParamSchema.safeParse({ tenantId }).success).toBe(true);
    expect(tenantIdParamSchema.safeParse({ tenantId: 'not-a-uuid' }).success).toBe(false);
  });
});

describe('member schemas', () => {
  it('normalises email addresses and accepts role assignments', () => {
    const parsed = addMemberSchema.parse({
      email: '  Owner@Example.COM ',
      roleCodes: ['project_manager'],
    });

    expect(parsed.email).toBe('owner@example.com');
    expect(parsed.roleCodes).toEqual(['project_manager']);
  });

  it('rejects duplicate or invalid role codes', () => {
    expect(
      addMemberSchema.safeParse({
        email: 'user@example.com',
        roleCodes: ['owner', 'owner'],
      }).success,
    ).toBe(false);

    expect(
      addMemberSchema.safeParse({
        email: 'user@example.com',
        roleCodes: ['Owner'],
      }).success,
    ).toBe(false);
  });

  it('requires at least one field when updating a member', () => {
    expect(updateMemberSchema.safeParse({}).success).toBe(false);
    expect(updateMemberSchema.parse({ status: 'suspended' })).toEqual({ status: 'suspended' });
  });

  it('validates membership identifiers', () => {
    expect(memberIdParamSchema.safeParse({ tenantId, membershipId }).success).toBe(true);
    expect(
      memberIdParamSchema.safeParse({ tenantId, membershipId: 'invalid' }).success,
    ).toBe(false);
  });
});

describe('role schemas', () => {
  it('accepts known permission keys and rejects unknown ones', () => {
    const parsed = createRoleSchema.parse({
      code: 'site_supervisor',
      name: 'Site supervisor',
      permissionKeys: ['project:read', 'snag:create'],
    });

    expect(parsed.permissionKeys).toEqual(['project:read', 'snag:create']);
    expect(
      createRoleSchema.safeParse({
        code: 'site_supervisor',
        name: 'Site supervisor',
        permissionKeys: ['project:fly'],
      }).success,
    ).toBe(false);
  });

  it('rejects duplicate permission keys and empty updates', () => {
    expect(
      createRoleSchema.safeParse({
        code: 'site_supervisor',
        name: 'Site supervisor',
        permissionKeys: ['project:read', 'project:read'],
      }).success,
    ).toBe(false);

    expect(updateRoleSchema.safeParse({}).success).toBe(false);
    expect(updateRoleSchema.parse({ name: 'Renamed role' })).toEqual({
      name: 'Renamed role',
    });
  });
});

describe('shared primitives', () => {
  it('coerces pagination values and caps the page size', () => {
    expect(paginationSchema.parse({})).toEqual({ page: 1, pageSize: 20 });
    expect(paginationSchema.parse({ page: '2', pageSize: '100' })).toEqual({
      page: 2,
      pageSize: 100,
    });
    expect(paginationSchema.safeParse({ pageSize: '101' }).success).toBe(false);
    expect(paginationSchema.safeParse({ page: '0' }).success).toBe(false);
  });

  it('normalises email addresses', () => {
    expect(emailSchema.parse('  User@Example.COM ')).toBe('user@example.com');
    expect(emailSchema.safeParse('not-an-email').success).toBe(false);
  });
});
