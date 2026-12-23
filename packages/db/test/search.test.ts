import { DomainError, newId } from '@p01/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { users } from '../src/schema';
import { createMeeting, createTask } from '../src/services/collaboration';
import { createDocument } from '../src/services/documents';
import { createSnag } from '../src/services/field';
import { createProject } from '../src/services/projects';
import { globalSearch } from '../src/services/search';
import { createTenant, type TenantRecord } from '../src/services/tenants';

const appDatabaseUrl = process.env.DATABASE_URL;
const authDatabaseUrl = process.env.AUTH_DATABASE_URL;
if (!appDatabaseUrl || !authDatabaseUrl) {
  throw new Error('DATABASE_URL and AUTH_DATABASE_URL must be configured for tests');
}

const db = new Database({ appDatabaseUrl, authDatabaseUrl, maxConnections: 4 });
const runId = newId().replace(/-/g, '').slice(0, 10);
const token = `Zq${runId}`;
const allPermissions = [
  'project:read',
  'document:read',
  'snag:read',
  'task:read',
  'meeting:read',
  'member:read',
];

async function createUser(label: string): Promise<string> {
  const [created] = await db.auth
    .insert(users)
    .values({
      name: `Search ${label} ${token}`,
      email: `search-${label}-${runId}@p01.test`,
      emailVerified: true,
    })
    .returning({ id: users.id });
  if (!created) {
    throw new Error(`Failed to create test user ${label}`);
  }
  return created.id;
}

let ownerA: string;
let ownerB: string;
let tenantA: TenantRecord;
let tenantB: TenantRecord;
let projectA1: string;
let projectA2: string;
let projectB1: string;

beforeAll(async () => {
  ownerA = await createUser('owner-a');
  ownerB = await createUser('owner-b');

  tenantA = await createTenant(db, {
    userId: ownerA,
    name: `Search Alpha ${runId}`,
    slug: `search-alpha-${runId}`,
    defaultLocale: 'fr',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });
  tenantB = await createTenant(db, {
    userId: ownerB,
    name: `Search Beta ${runId}`,
    slug: `search-beta-${runId}`,
    defaultLocale: 'ar',
    currency: 'EUR',
    timezone: 'Europe/Paris',
  });

  projectA1 = (
    await createProject(db, tenantA.id, ownerA, {
      code: `SA1-${runId}`,
      name: `Projet ${token} un`,
      status: 'execution',
      currency: 'MAD',
    })
  ).id;
  projectA2 = (
    await createProject(db, tenantA.id, ownerA, {
      code: `SA2-${runId}`,
      name: `Projet ${token} deux`,
      status: 'design',
      currency: 'MAD',
    })
  ).id;
  projectB1 = (
    await createProject(db, tenantB.id, ownerB, {
      code: `SB1-${runId}`,
      name: `Projet ${token} beta`,
      status: 'execution',
      currency: 'EUR',
    })
  ).id;

  // Six matching documents in A1 so the response must expose a truncated list
  // while still reporting the exact total count.
  for (let index = 0; index < 6; index += 1) {
    await createDocument(db, tenantA.id, ownerA, projectA1, {
      code: `DOC-A-${index}-${runId}`,
      title: `Document ${token} alpha ${index}`,
      description: 'Description alpha '.repeat(20) + token,
      type: 'report',
    });
  }
  await createDocument(db, tenantA.id, ownerA, projectA2, {
    code: `PLAN-A2-${runId}`,
    title: `Plan ${token} alpha deux`,
    description: 'Plan alpha',
    type: 'plan',
    planType: 'floor_plan',
  });
  await createDocument(db, tenantB.id, ownerB, projectB1, {
    code: `DOC-B-${runId}`,
    title: `Beta secret ${token}`,
    description: `Contenu confidentiel beta ${token}`,
    type: 'report',
  });

  await createSnag(db, tenantA.id, ownerA, projectA1, {
    reference: `SN-A-${runId}`,
    title: `Reserve ${token} alpha`,
    description: 'Fissure alpha',
    priority: 'high',
  });
  await createSnag(db, tenantB.id, ownerB, projectB1, {
    reference: `SN-B-${runId}`,
    title: `Reserve beta ${token}`,
    description: 'Fuite beta',
    priority: 'low',
  });

  await createTask(db, tenantA.id, ownerA, projectA1, {
    reference: `TK-A-${runId}`,
    title: `Tache ${token} alpha`,
    description: 'Action alpha',
  });
  await createTask(db, tenantB.id, ownerB, projectB1, {
    reference: `TK-B-${runId}`,
    title: `Tache beta ${token}`,
    description: 'Action beta',
  });

  await createMeeting(db, tenantA.id, ownerA, projectA1, {
    reference: `MT-A-${runId}`,
    title: `Reunion ${token} alpha`,
    scheduledAt: new Date('2026-12-20T09:00:00.000Z'),
    agenda: 'Ordre du jour alpha',
  });
  await createMeeting(db, tenantB.id, ownerB, projectB1, {
    reference: `MT-B-${runId}`,
    title: `Reunion beta ${token}`,
    scheduledAt: new Date('2026-12-20T09:00:00.000Z'),
    agenda: 'Ordre du jour beta',
  });
});

afterAll(async () => {
  await db.close();
});

describe('global search isolation and scoping', () => {
  it('returns Alpha groups with truncated items and exact totals, never Beta metadata', async () => {
    const response = await globalSearch(db, tenantA.id, ownerA, allPermissions, { q: token });
    expect(response.query).toBe(token);
    expect(response.projectId).toBeNull();
    expect(response.groups.projects?.total).toBe(2);
    expect(response.groups.documents?.items).toHaveLength(5);
    expect(response.groups.documents?.total).toBe(6);
    expect(response.groups.plans?.total).toBe(1);
    expect(response.groups.snags?.total).toBe(1);
    expect(response.groups.tasks?.total).toBe(1);
    expect(response.groups.meetings?.total).toBe(1);
    expect(response.groups.members?.total).toBe(1);

    const firstDocument = response.groups.documents?.items[0];
    expect(firstDocument?.projectName).toContain(token);
    expect(firstDocument?.reference).toContain('DOC-A-');
    expect(firstDocument?.excerpt).not.toBeNull();
    expect(firstDocument?.excerpt?.length ?? 0).toBeLessThanOrEqual(140);

    const serialized = JSON.stringify(response);
    expect(serialized).not.toContain('Beta');
    expect(serialized).not.toContain('beta');
    expect(serialized).not.toContain(projectB1);
    expect(serialized).not.toContain(`search-owner-b-${runId}`);
    expect(response.groups.members?.items.map((item) => item.reference)).toEqual([
      `search-owner-a-${runId}@p01.test`,
    ]);
  });

  it('filters groups by the caller permissions', async () => {
    const documentsOnly = await globalSearch(db, tenantA.id, ownerA, ['document:read'], {
      q: token,
    });
    expect(Object.keys(documentsOnly.groups).sort()).toEqual(['documents', 'plans']);
    expect(documentsOnly.groups.snags).toBeUndefined();
    expect(documentsOnly.groups.members).toBeUndefined();

    const none = await globalSearch(db, tenantA.id, ownerA, [], { q: token });
    expect(none.groups).toEqual({});
  });

  it('scopes every group to the requested project', async () => {
    const scoped = await globalSearch(db, tenantA.id, ownerA, allPermissions, {
      q: token,
      projectId: projectA2,
    });
    expect(scoped.projectId).toBe(projectA2);
    expect(scoped.groups.projects?.items.map((item) => item.id)).toEqual([projectA2]);
    expect(scoped.groups.plans?.items).toHaveLength(1);
    expect(scoped.groups.plans?.items[0]?.projectId).toBe(projectA2);
    expect(scoped.groups.documents?.total).toBe(0);
    expect(scoped.groups.snags?.total).toBe(0);
    expect(scoped.groups.tasks?.total).toBe(0);
    expect(scoped.groups.meetings?.total).toBe(0);
    expect(scoped.groups.members?.total).toBe(1);

    const mismatch = await globalSearch(db, tenantA.id, ownerA, allPermissions, {
      q: token,
      projectId: projectA1,
    });
    expect(mismatch.groups.projects?.total).toBe(1);
    expect(mismatch.groups.projects?.items[0]?.id).toBe(projectA1);
  });

  it('rejects a project from another tenant as not found', async () => {
    let failure: unknown;
    try {
      await globalSearch(db, tenantA.id, ownerA, allPermissions, {
        q: token,
        projectId: projectB1,
      });
    } catch (error) {
      failure = error;
    }
    expect(failure).toBeInstanceOf(DomainError);
    expect((failure as DomainError).code).toBe('PROJECT_NOT_FOUND');
    expect((failure as DomainError).statusCode).toBe(404);
  });

  it('returns empty groups when nothing matches and escapes LIKE wildcards', async () => {
    const empty = await globalSearch(db, tenantA.id, ownerA, allPermissions, {
      q: `absent-${runId}`,
    });
    expect(empty.groups.documents?.items).toEqual([]);
    expect(empty.groups.documents?.total).toBe(0);
    expect(empty.groups.projects?.total).toBe(0);

    const wildcard = await globalSearch(db, tenantA.id, ownerA, allPermissions, {
      q: `%${token}`,
    });
    expect(wildcard.groups.documents?.total).toBe(0);
    expect(wildcard.groups.projects?.total).toBe(0);
  });
});
