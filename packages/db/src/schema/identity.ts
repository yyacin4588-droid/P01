import { sql } from 'drizzle-orm';
import {
  boolean,
  char,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  auditActorColumns,
  auditColumns,
  createdAt,
  deletedAt,
  primaryId,
  updatedAt,
} from './columns';

export const tenantStatusEnum = pgEnum('tenant_status', ['active', 'suspended', 'archived']);
export const membershipStatusEnum = pgEnum('membership_status', [
  'invited',
  'active',
  'suspended',
]);

export const users = pgTable(
  'users',
  {
    id: primaryId(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    emailVerified: boolean('email_verified').notNull().default(false),
    image: text('image'),
    phoneNumber: text('phone_number'),
    phoneNumberVerified: boolean('phone_number_verified').notNull().default(false),
    locale: text('locale').notNull().default('ar'),
    twoFactorEnabled: boolean('two_factor_enabled').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (table) => [
    uniqueIndex('users_email_uq').on(sql`lower(${table.email})`),
    check('users_locale_ck', sql`${table.locale} in ('ar', 'fr', 'en')`),
    index('users_deleted_at_idx').on(table.deletedAt),
  ],
);

export const tenants = pgTable(
  'tenants',
  {
    id: primaryId(),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    legalName: text('legal_name'),
    registrationNumber: text('registration_number'),
    taxId: text('tax_id'),
    currency: char('currency', { length: 3 }).notNull().default('MAD'),
    defaultLocale: text('default_locale').notNull().default('ar'),
    timezone: text('timezone').notNull().default('Africa/Casablanca'),
    status: tenantStatusEnum('status').notNull().default('active'),
    settings: jsonb('settings')
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    uniqueIndex('tenants_slug_uq')
      .on(table.slug)
      .where(sql`${table.deletedAt} is null`),
    check('tenants_currency_ck', sql`${table.currency} ~ '^[A-Z]{3}$'`),
    check('tenants_locale_ck', sql`${table.defaultLocale} in ('ar', 'fr', 'en')`),
    index('tenants_status_idx').on(table.status),
    index('tenants_created_by_idx').on(table.createdBy),
  ],
);

export const departments = pgTable(
  'departments',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    uniqueIndex('departments_tenant_code_uq')
      .on(table.tenantId, table.code)
      .where(sql`${table.deletedAt} is null`),
    index('departments_tenant_sort_idx').on(table.tenantId, table.sortOrder),
  ],
);

export const memberships = pgTable(
  'memberships',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    departmentId: uuid('department_id').references(() => departments.id, {
      onDelete: 'set null',
    }),
    status: membershipStatusEnum('status').notNull().default('active'),
    jobTitle: text('job_title'),
    invitedBy: uuid('invited_by').references(() => users.id, { onDelete: 'set null' }),
    invitedAt: timestamp('invited_at', { withTimezone: true, mode: 'date' }),
    joinedAt: timestamp('joined_at', { withTimezone: true, mode: 'date' }),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    uniqueIndex('memberships_tenant_user_uq')
      .on(table.tenantId, table.userId)
      .where(sql`${table.deletedAt} is null`),
    index('memberships_tenant_status_idx').on(table.tenantId, table.status),
    index('memberships_user_idx').on(table.userId),
    index('memberships_tenant_department_idx').on(table.tenantId, table.departmentId),
  ],
);

export const roles = pgTable(
  'roles',
  {
    id: primaryId(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'restrict' }),
    code: text('code').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    isSystem: boolean('is_system').notNull().default(false),
    ...auditActorColumns(),
    ...auditColumns(),
    deletedAt: deletedAt(),
  },
  (table) => [
    uniqueIndex('roles_tenant_code_uq')
      .on(table.tenantId, table.code)
      .where(sql`${table.deletedAt} is null`),
    index('roles_tenant_idx').on(table.tenantId),
  ],
);

export const permissions = pgTable(
  'permissions',
  {
    id: primaryId(),
    key: text('key').notNull(),
    domain: text('domain').notNull(),
    description: text('description').notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('permissions_key_uq').on(table.key),
    index('permissions_domain_idx').on(table.domain),
  ],
);

export const rolePermissions = pgTable(
  'role_permissions',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    permissionId: uuid('permission_id')
      .notNull()
      .references(() => permissions.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.roleId, table.permissionId], name: 'role_permissions_pk' }),
    index('role_permissions_tenant_idx').on(table.tenantId),
    index('role_permissions_permission_idx').on(table.permissionId),
  ],
);

export const membershipRoles = pgTable(
  'membership_roles',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    membershipId: uuid('membership_id')
      .notNull()
      .references(() => memberships.id, { onDelete: 'cascade' }),
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.membershipId, table.roleId], name: 'membership_roles_pk' }),
    index('membership_roles_tenant_idx').on(table.tenantId),
    index('membership_roles_role_idx').on(table.roleId),
  ],
);
