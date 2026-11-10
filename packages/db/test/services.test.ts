import { DomainError, newId, type PermissionKey } from '@p01/shared';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { users } from '../src/schema';
import { appendAudit, listAuditEntries, verifyAuditChain } from '../src/services/audit';
import { getMembershipContext, listMembershipsForUser } from '../src/services/context';
import { listDepartments } from '../src/services/departments';
import {
  addMember,
  getMemberByUserId,
  listMembers,
  removeMember,
  updateMember,
  type MemberRecord,
} from '../src/services/members';
import {
  createRole,
  deleteRole,
  listPermissions,
  listRoles,
  updateRole,
  type RoleRecord,
} from '../src/services/roles';
import { createTenant, getTenant, updateTenant, type TenantRecord } from '../src/services/tenants';

const appDatabaseUrl = process.env.DATABASE_URL;
const authDatabaseUrl = process.env.AUTH_DATABASE_URL;
if (!appDatabaseUrl || !authDatabaseUrl) {
  throw new Error('DATABASE_URL and AUTH_DATABASE_URL must be configured for tests');
}

const db = new Database({ appDatabaseUrl, authDatabaseUrl, maxConnections: 4 });
const runId = newId().replace(/-/g, '').slice(0, 12);

async function createUser(label: string): Promise<string> {
  const [created] = await db.auth
    .insert(users)
    .values({
      name: `Service ${label}`,
      email: `service-${label}-${runId}@p01.test`,
      emailVerified: true,
    })
    .returning({ id: users.id });
  if (!created) {
    throw new Error(`Failed to create test user ${label}`);
  }
  return created.id;
}

async function expectDomainError(
  action: Promise<unknown>,
  code: string,
  statusCode: number,
): Promise<void> {
  let failure: unknown;
  try {
    await action;
  } catch (error) {
    failure = error;
  }
  expect(failure).toBeInstanceOf(DomainError);
  expect((failure as DomainError).code).toBe(code);
  expect((failure as DomainError).statusCode).toBe(statusCode);
}

let ownerId: string;
let memberUserId: string;
let tenant: TenantRecord;
let ownerMembership: MemberRecord;
let member: MemberRecord;
let customRole: RoleRecord;

beforeAll(async () => {
  ownerId = await createUser('owner');
  memberUserId = await createUser('member');

  tenant = await createTenant(db, {
    userId: ownerId,
    name: `Services ${runId}`,
    slug: `services-${runId}`,
    defaultLocale: 'fr',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });

  const members = await listMembers(db, tenant.id, ownerId);
  const owner = members.find((item) => item.userId === ownerId);
  if (!owner) {
    throw new Error('Owner membership was not provisioned');
  }
  ownerMembership = owner;
});

afterAll(async () => {
  await db.close();
});

describe('tenant services', () => {
  it('lists roles, departments, permissions and tenant profile', async () => {
    const roles = await listRoles(db, tenant.id, ownerId);
    expect(roles).toHaveLength(12);
    expect(roles.every((role) => role.isSystem)).toBe(true);

    const departments = await listDepartments(db, tenant.id, ownerId);
    expect(departments).toHaveLength(20);
    expect(departments[0]?.sortOrder).toBe(1);

    const permissions = await listPermissions(db, ownerId);
    expect(permissions).toHaveLength(57);

    const profile = await getTenant(db, tenant.id, ownerId);
    expect(profile.slug).toBe(tenant.slug);
  });

  it('updates the tenant, redacts secrets in the audit trail and paginates', async () => {
    const updated = await updateTenant(db, tenant.id, ownerId, {
      name: `Services Renamed ${runId}`,
      legalName: 'Services SARL',
      registrationNumber: 'RC-12345',
      taxId: 'TAX-98765',
      defaultLocale: 'ar',
      currency: 'EUR',
      timezone: 'Europe/Paris',
      settings: { theme: 'dark', apiKey: 'super-secret-value' },
    });

    expect(updated.name).toBe(`Services Renamed ${runId}`);
    expect(updated.currency).toBe('EUR');
    expect(updated.settings).toEqual({ theme: 'dark', apiKey: 'super-secret-value' });

    const firstPage = await listAuditEntries(db, tenant.id, ownerId, { page: 1, pageSize: 1 });
    expect(firstPage.items).toHaveLength(1);
    expect(firstPage.total).toBeGreaterThanOrEqual(2);
    expect(firstPage.items[0]?.action).toBe('tenant.updated');

    const auditUpdate = firstPage.items.find((entry) => entry.action === 'tenant.updated');
    expect((auditUpdate?.after?.settings as { apiKey?: string }).apiKey).toBe('[REDACTED]');

    const secondPage = await listAuditEntries(db, tenant.id, ownerId, { page: 2, pageSize: 1 });
    expect(secondPage.page).toBe(2);
    expect(secondPage.items).toHaveLength(1);
    expect(secondPage.items[0]?.id).not.toBe(firstPage.items[0]?.id);

    const chain = await verifyAuditChain(db, tenant.id, ownerId);
    expect(chain).toEqual({ valid: true, brokenEntryId: null });
  });

  it('generates a slug when one is not provided', async () => {
    const generated = await createTenant(db, {
      userId: ownerId,
      name: `Generated Slug ${runId}`,
      defaultLocale: 'en',
      currency: 'USD',
      timezone: 'UTC',
    });

    expect(generated.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    expect(generated.slug).not.toBe(tenant.slug);
  });

  it('updates only the provided fields and clears nullable values on request', async () => {
    const renamed = await updateTenant(db, tenant.id, ownerId, {
      name: `Services Partial ${runId}`,
    });
    expect(renamed.name).toBe(`Services Partial ${runId}`);
    expect(renamed.legalName).toBe('Services SARL');
    expect(renamed.currency).toBe('EUR');

    const cleared = await updateTenant(db, tenant.id, ownerId, {
      legalName: null,
      registrationNumber: null,
      taxId: null,
      settings: {},
    });
    expect(cleared.legalName).toBeNull();
    expect(cleared.registrationNumber).toBeNull();
    expect(cleared.taxId).toBeNull();
    expect(cleared.settings).toEqual({});
  });

  it('rejects invalid and duplicate tenant slugs', async () => {
    await expectDomainError(
      createTenant(db, {
        userId: ownerId,
        name: 'Invalid Slug',
        slug: 'Invalid Slug',
        defaultLocale: 'ar',
        currency: 'MAD',
        timezone: 'Africa/Casablanca',
      }),
      'VALIDATION_FAILED',
      400,
    );

    await expectDomainError(
      createTenant(db, {
        userId: ownerId,
        name: 'Duplicate Slug',
        slug: tenant.slug,
        defaultLocale: 'ar',
        currency: 'MAD',
        timezone: 'Africa/Casablanca',
      }),
      'TENANT_SLUG_TAKEN',
      409,
    );
  });

  it('reports unknown tenants as not found', async () => {
    const unknownTenantId = newId();
    await expectDomainError(getTenant(db, unknownTenantId, ownerId), 'TENANT_NOT_FOUND', 404);
    await expectDomainError(
      updateTenant(db, unknownTenantId, ownerId, { name: 'Missing' }),
      'TENANT_NOT_FOUND',
      404,
    );
  });

  it('exposes membership context and detects a suspended tenant', async () => {
    const context = await getMembershipContext(db, tenant.id, ownerId);
    expect(context.tenantId).toBe(tenant.id);
    expect(context.roles).toContain('owner');
    expect(context.permissions).toContain('tenant:update');

    const memberships = await listMembershipsForUser(db, ownerId);
    expect(memberships.some((item) => item.tenantId === tenant.id)).toBe(true);

    await db.withTenant(tenant.id, ownerId, async (tx) => {
      await tx.execute(sql`update tenants set status = 'suspended' where id = ${tenant.id}`);
    });

    const suspended = await getMembershipContext(db, tenant.id, ownerId);
    expect(suspended.tenantStatus).toBe('suspended');

    await db.withTenant(tenant.id, ownerId, async (tx) => {
      await tx.execute(sql`update tenants set status = 'active' where id = ${tenant.id}`);
    });
  });
});

describe('member services', () => {
  it('rejects unknown users, roles, departments and empty role lists', async () => {
    await expectDomainError(
      addMember(db, tenant.id, ownerId, {
        email: `missing-${runId}@p01.test`,
        roleCodes: ['project_manager'],
      }),
      'USER_NOT_FOUND',
      404,
    );

    await expectDomainError(
      addMember(db, tenant.id, ownerId, {
        email: `service-member-${runId}@p01.test`,
        roleCodes: ['unknown_role'],
      }),
      'ROLE_NOT_FOUND',
      400,
    );

    await expectDomainError(
      addMember(db, tenant.id, ownerId, {
        email: `service-member-${runId}@p01.test`,
        roleCodes: [],
      }),
      'VALIDATION_FAILED',
      400,
    );

    await expectDomainError(
      addMember(db, tenant.id, ownerId, {
        email: `service-member-${runId}@p01.test`,
        roleCodes: ['project_manager'],
        departmentCode: 'unknown_department',
      }),
      'DEPARTMENT_NOT_FOUND',
      400,
    );
  });

  it('adds a member with a role and department, then rejects duplicates', async () => {
    customRole = await createRole(db, tenant.id, ownerId, {
      code: 'site_supervisor',
      name: 'Site supervisor',
      description: 'Supervises site works',
      permissionKeys: ['project:read', 'snag:create'],
    });

    member = await addMember(db, tenant.id, ownerId, {
      email: `service-member-${runId}@p01.test`,
      roleCodes: [customRole.code],
      departmentCode: 'suivi_chantier',
      jobTitle: 'Site supervisor',
    });

    expect(member.userId).toBe(memberUserId);
    expect(member.roles).toContain(customRole.code);
    expect(member.department?.code).toBe('suivi_chantier');

    const members = await listMembers(db, tenant.id, ownerId);
    expect(members.some((item) => item.id === member.id)).toBe(true);

    await expectDomainError(
      addMember(db, tenant.id, ownerId, {
        email: `service-member-${runId}@p01.test`,
        roleCodes: ['project_manager'],
      }),
      'MEMBERSHIP_ALREADY_EXISTS',
      409,
    );

    const byUserId = await getMemberByUserId(db, tenant.id, ownerId, memberUserId);
    expect(byUserId?.id).toBe(member.id);
  });

  it('updates a member status, roles and department', async () => {
    const updated = await updateMember(db, tenant.id, ownerId, member.id, {
      status: 'suspended',
      roleCodes: ['project_manager'],
      departmentCode: null,
      jobTitle: 'Project manager',
    });

    expect(updated.status).toBe('suspended');
    expect(updated.roles).toEqual(['project_manager']);
    expect(updated.department).toBeNull();
    expect(updated.jobTitle).toBe('Project manager');

    const reactivated = await updateMember(db, tenant.id, ownerId, member.id, {
      status: 'active',
    });
    expect(reactivated.status).toBe('active');

    await expectDomainError(
      updateMember(db, tenant.id, ownerId, member.id, { roleCodes: [] }),
      'VALIDATION_FAILED',
      400,
    );
    await expectDomainError(
      updateMember(db, tenant.id, ownerId, newId(), { jobTitle: 'Missing' }),
      'MEMBERSHIP_NOT_FOUND',
      404,
    );
  });

  it('prevents a role in use from being deleted, then deletes it once released', async () => {
    await updateMember(db, tenant.id, ownerId, member.id, {
      roleCodes: [customRole.code],
    });

    await expectDomainError(deleteRole(db, tenant.id, ownerId, customRole.id), 'ROLE_IN_USE', 409);

    await updateMember(db, tenant.id, ownerId, member.id, {
      roleCodes: ['project_manager'],
    });

    await deleteRole(db, tenant.id, ownerId, customRole.id);

    const roles = await listRoles(db, tenant.id, ownerId);
    expect(roles.some((role) => role.id === customRole.id)).toBe(false);
  });

  it('updates a member job title without touching roles or department', async () => {
    const updated = await updateMember(db, tenant.id, ownerId, member.id, {
      jobTitle: 'Lead site engineer',
    });

    expect(updated.jobTitle).toBe('Lead site engineer');
    expect(updated.roles).toEqual(['project_manager']);
    expect(updated.department).toBeNull();
  });

  it('removes a member softly and reactivates them when re-added', async () => {
    await removeMember(db, tenant.id, ownerId, member.id);

    const afterRemoval = await getMemberByUserId(db, tenant.id, ownerId, memberUserId);
    expect(afterRemoval).toBeNull();

    const reactivated = await addMember(db, tenant.id, ownerId, {
      email: `service-member-${runId}@p01.test`,
      roleCodes: ['site_engineer'],
      jobTitle: 'Site engineer',
    });
    expect(reactivated.id).toBe(member.id);
    expect(reactivated.roles).toEqual(['site_engineer']);

    await expectDomainError(
      removeMember(db, tenant.id, ownerId, newId()),
      'MEMBERSHIP_NOT_FOUND',
      404,
    );
  });

  it('protects the last active owner', async () => {
    await expectDomainError(
      updateMember(db, tenant.id, ownerId, ownerMembership.id, {
        roleCodes: ['project_manager'],
      }),
      'LAST_OWNER_REQUIRED',
      409,
    );

    await expectDomainError(
      updateMember(db, tenant.id, ownerId, ownerMembership.id, { status: 'suspended' }),
      'LAST_OWNER_REQUIRED',
      409,
    );

    await expectDomainError(
      removeMember(db, tenant.id, ownerId, ownerMembership.id),
      'LAST_OWNER_REQUIRED',
      409,
    );
  });

  it('rejects membership context for a user outside the tenant', async () => {
    const outsiderId = await createUser('outsider');
    await expectDomainError(
      getMembershipContext(db, tenant.id, outsiderId),
      'MEMBERSHIP_NOT_FOUND',
      403,
    );
  });
});

describe('role services', () => {
  it('creates and updates a custom role', async () => {
    const role = await createRole(db, tenant.id, ownerId, {
      code: 'quality_inspector',
      name: 'Quality inspector',
      permissionKeys: ['quality_check:read', 'quality_check:create'],
    });

    expect(role.isSystem).toBe(false);
    expect(role.permissions).toContain('quality_check:create');

    const updated = await updateRole(db, tenant.id, ownerId, role.id, {
      name: 'Senior quality inspector',
      description: 'Leads quality inspections',
      permissionKeys: ['quality_check:read', 'quality_check:create', 'snag:create'],
    });

    expect(updated.name).toBe('Senior quality inspector');
    expect(updated.permissions).toContain('snag:create');

    await deleteRole(db, tenant.id, ownerId, role.id);
  });

  it('updates role metadata without replacing permissions', async () => {
    const role = await createRole(db, tenant.id, ownerId, {
      code: 'document_controller',
      name: 'Document controller',
      permissionKeys: ['document:read'],
    });

    const renamed = await updateRole(db, tenant.id, ownerId, role.id, {
      name: 'Senior document controller',
    });
    expect(renamed.name).toBe('Senior document controller');
    expect(renamed.permissions).toEqual(['document:read']);

    await deleteRole(db, tenant.id, ownerId, role.id);
  });

  it('rejects duplicate codes, unknown permissions and system mutations', async () => {
    await expectDomainError(
      createRole(db, tenant.id, ownerId, {
        code: 'owner',
        name: 'Duplicate owner',
        permissionKeys: ['tenant:read'],
      }),
      'ROLE_CODE_TAKEN',
      409,
    );

    await expectDomainError(
      createRole(db, tenant.id, ownerId, {
        code: 'unknown_permission_role',
        name: 'Unknown permission role',
        permissionKeys: ['does:not_exist' as PermissionKey],
      }),
      'PERMISSION_NOT_FOUND',
      400,
    );

    await expectDomainError(
      createRole(db, tenant.id, ownerId, {
        code: 'empty_permissions',
        name: 'Empty permissions',
        permissionKeys: [],
      }),
      'VALIDATION_FAILED',
      400,
    );

    const roles = await listRoles(db, tenant.id, ownerId);
    const systemRole = roles.find((role) => role.code === 'owner');
    if (!systemRole) {
      throw new Error('Owner role was not provisioned');
    }

    await expectDomainError(
      updateRole(db, tenant.id, ownerId, systemRole.id, { name: 'Renamed owner' }),
      'SYSTEM_ROLE_IMMUTABLE',
      409,
    );

    await expectDomainError(
      deleteRole(db, tenant.id, ownerId, systemRole.id),
      'SYSTEM_ROLE_IMMUTABLE',
      409,
    );

    await expectDomainError(
      updateRole(db, tenant.id, ownerId, newId(), { name: 'Missing role' }),
      'ROLE_NOT_FOUND',
      404,
    );

    await expectDomainError(deleteRole(db, tenant.id, ownerId, newId()), 'ROLE_NOT_FOUND', 404);
  });
});

describe('database context', () => {
  it('rejects identifiers that are not UUIDs', async () => {
    await expect(db.withUser('not-a-uuid', async () => undefined)).rejects.toThrow(
      'userId must be a valid UUID',
    );
    await expect(db.withTenant('not-a-uuid', ownerId, async () => undefined)).rejects.toThrow(
      'tenantId must be a valid UUID',
    );
    await expect(db.withTenant(tenant.id, 'not-a-uuid', async () => undefined)).rejects.toThrow(
      'userId must be a valid UUID',
    );
  });

  it('reports a reachable database', async () => {
    await expect(db.healthCheck()).resolves.toBe(true);
  });
});

describe('audit services', () => {
  it('stores entries without payloads and records request metadata', async () => {
    const projectId = newId();
    const auditId = await db.withTenant(tenant.id, ownerId, async (tx) =>
      appendAudit(tx, {
        tenantId: tenant.id,
        projectId,
        actorUserId: ownerId,
        action: 'test.metadata',
        resourceType: 'test',
        resourceId: projectId,
        before: null,
        after: null,
        ip: '203.0.113.10',
        userAgent: 'vitest',
      }),
    );

    expect(auditId).toMatch(/^[0-9a-f-]{36}$/);

    const page = await listAuditEntries(db, tenant.id, ownerId, { page: 1, pageSize: 10 });
    const entry = page.items.find((item) => item.id === auditId);
    expect(entry?.projectId).toBe(projectId);
    expect(entry?.before).toBeNull();
    expect(entry?.after).toBeNull();
    expect(entry?.ip).toBe('203.0.113.10');
    expect(entry?.userAgent).toBe('vitest');
  });
});
