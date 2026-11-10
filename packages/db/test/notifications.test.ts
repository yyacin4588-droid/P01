import { DomainError, newId } from '@p01/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { users } from '../src/schema';
import { verifyAuditChain } from '../src/services/audit';
import { addMember, getMemberByUserId } from '../src/services/members';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../src/services/notifications';
import { addProjectMember, createProject, type ProjectRecord } from '../src/services/projects';
import { createTenant, type TenantRecord } from '../src/services/tenants';

const appDatabaseUrl = process.env.DATABASE_URL;
const authDatabaseUrl = process.env.AUTH_DATABASE_URL;
if (!appDatabaseUrl || !authDatabaseUrl) {
  throw new Error('DATABASE_URL and AUTH_DATABASE_URL must be configured for tests');
}

const db = new Database({ appDatabaseUrl, authDatabaseUrl, maxConnections: 4 });
const runId = newId().replace(/-/g, '').slice(0, 12);

async function createUser(label: string): Promise<{ id: string; email: string }> {
  const email = `notifications-${label}-${runId}@p01.test`;
  const [created] = await db.auth
    .insert(users)
    .values({ name: `Notifications ${label}`, email, emailVerified: true })
    .returning({ id: users.id });
  if (!created) {
    throw new Error(`Failed to create test user ${label}`);
  }
  return { id: created.id, email };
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

let ownerA: { id: string; email: string };
let ownerB: { id: string; email: string };
let recipient: { id: string; email: string };
let tenantA: TenantRecord;
let tenantB: TenantRecord;
let projectA: ProjectRecord;
let notificationId: string;

beforeAll(async () => {
  ownerA = await createUser('owner-a');
  ownerB = await createUser('owner-b');
  recipient = await createUser('recipient');

  tenantA = await createTenant(db, {
    userId: ownerA.id,
    name: `Notifications Alpha ${runId}`,
    slug: `notifications-alpha-${runId}`,
    defaultLocale: 'ar',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });
  tenantB = await createTenant(db, {
    userId: ownerB.id,
    name: `Notifications Beta ${runId}`,
    slug: `notifications-beta-${runId}`,
    defaultLocale: 'fr',
    currency: 'EUR',
    timezone: 'Europe/Paris',
  });

  await addMember(db, tenantA.id, ownerA.id, {
    email: recipient.email,
    roleCodes: ['project_manager'],
  });
  const membership = await getMemberByUserId(db, tenantA.id, ownerA.id, recipient.id);
  if (!membership) {
    throw new Error('Recipient membership was not provisioned');
  }

  projectA = await createProject(db, tenantA.id, ownerA.id, {
    code: `NTF-${runId}`,
    name: 'Notifications tower',
  });

  await addProjectMember(db, tenantA.id, ownerA.id, projectA.id, {
    membershipId: membership.id,
    projectRole: 'engineer',
  });

  const page = await listNotifications(db, tenantA.id, recipient.id, {
    page: 1,
    pageSize: 20,
  });
  const first = page.items[0];
  if (!first) {
    throw new Error('Project assignment notification was not created');
  }
  notificationId = first.id;
});

afterAll(async () => {
  await db.close();
});

describe('notifications', () => {
  it('delivers project assignment notifications only to the target member', async () => {
    const page = await listNotifications(db, tenantA.id, recipient.id, {
      page: 1,
      pageSize: 20,
    });
    expect(page.total).toBe(1);
    expect(page.unreadCount).toBe(1);
    const notification = page.items[0];
    expect(notification?.type).toBe('project.member_added');
    expect(notification?.projectId).toBe(projectA.id);
    expect(notification?.severity).toBe('info');
    expect(notification?.data).toMatchObject({
      projectId: projectA.id,
      projectName: 'Notifications tower',
      projectRole: 'engineer',
    });

    const actorPage = await listNotifications(db, tenantA.id, ownerA.id, {
      page: 1,
      pageSize: 20,
    });
    expect(actorPage.total).toBe(0);

    const foreignPage = await listNotifications(db, tenantB.id, ownerB.id, {
      page: 1,
      pageSize: 20,
    });
    expect(foreignPage.total).toBe(0);
  });

  it('marks notifications as read and rejects foreign acknowledgements', async () => {
    await expectDomainError(
      markNotificationRead(db, tenantA.id, ownerA.id, notificationId),
      'NOTIFICATION_NOT_FOUND',
      404,
    );

    const marked = await markNotificationRead(db, tenantA.id, recipient.id, notificationId);
    expect(marked.readAt).not.toBeNull();

    const unreadOnly = await listNotifications(db, tenantA.id, recipient.id, {
      page: 1,
      pageSize: 20,
      unreadOnly: true,
    });
    expect(unreadOnly.total).toBe(0);
    expect(unreadOnly.unreadCount).toBe(0);

    expect(await markAllNotificationsRead(db, tenantA.id, recipient.id)).toBe(0);
    expect(await verifyAuditChain(db, tenantA.id, ownerA.id)).toEqual({
      valid: true,
      brokenEntryId: null,
    });
  });
});
