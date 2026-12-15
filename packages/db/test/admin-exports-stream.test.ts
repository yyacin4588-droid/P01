import { DomainError, newId } from '@p01/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { users } from '../src/schema';
import { getTenantAdminSummary } from '../src/services/admin';
import {
  assertDashboardProjectAccess,
  listDashboardChanges,
  resolveDashboardSections,
  type DashboardChange,
} from '../src/services/dashboard-stream';
import { createDocument, createFileRecord } from '../src/services/documents';
import { recordExportAudit } from '../src/services/exports';
import { createApiKey, revokeApiKey } from '../src/services/operations';
import { createProject } from '../src/services/projects';
import { createTenant, type TenantRecord } from '../src/services/tenants';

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
      name: `Admin stream ${label}`,
      email: `admin-stream-${label}-${runId}@p01.test`,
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
let projectAId: string;
let projectBId: string;

const epochCursor = { createdAt: new Date(0), id: '00000000-0000-0000-0000-000000000000' };

beforeAll(async () => {
  ownerA = await createUser('owner-a');
  ownerB = await createUser('owner-b');

  tenantA = await createTenant(db, {
    userId: ownerA,
    name: `Admin Stream Alpha ${runId}`,
    slug: `admin-stream-alpha-${runId}`,
    defaultLocale: 'fr',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });
  tenantB = await createTenant(db, {
    userId: ownerB,
    name: `Admin Stream Beta ${runId}`,
    slug: `admin-stream-beta-${runId}`,
    defaultLocale: 'ar',
    currency: 'EUR',
    timezone: 'Europe/Paris',
  });

  const projectA = await createProject(db, tenantA.id, ownerA, {
    code: `ADS-A-${runId}`,
    name: 'Admin stream project A',
    status: 'execution',
    currency: 'MAD',
  });
  projectAId = projectA.id;

  const projectB = await createProject(db, tenantB.id, ownerB, {
    code: `ADS-B-${runId}`,
    name: 'Admin stream project B',
    status: 'execution',
    currency: 'EUR',
  });
  projectBId = projectB.id;
});

afterAll(async () => {
  await db.close();
});

describe('tenant admin summary and export audit', () => {
  it('counts members, projects, documents, files, storage, audit and api keys', async () => {
    const before = await getTenantAdminSummary(db, tenantA.id, ownerA);
    expect(before.members).toBeGreaterThanOrEqual(1);
    expect(before.activeMembers).toBeGreaterThanOrEqual(1);
    expect(before.projects).toBe(1);

    await createFileRecord(db, {
      tenantId: tenantA.id,
      projectId: projectAId,
      userId: ownerA,
      storageKey: `test/${runId}/admin-plan.pdf`,
      originalName: 'admin-plan.pdf',
      contentType: 'application/pdf',
      sizeBytes: 4096,
    });
    await createDocument(db, tenantA.id, ownerA, projectAId, {
      code: `DOC-${runId}`,
      title: 'Admin summary document',
    });
    const { apiKey } = await createApiKey(db, tenantA.id, ownerA, {
      name: `ci-${runId}`,
      scopes: ['project:read'],
    });
    await recordExportAudit(db, tenantA.id, ownerA, projectAId, {
      resource: 'snags',
      format: 'xlsx',
      locale: 'fr',
      rowCount: 12,
    });

    const mid = await getTenantAdminSummary(db, tenantA.id, ownerA);
    expect(mid.files).toBe(before.files + 1);
    expect(mid.storageBytes).toBe(before.storageBytes + 4096);
    expect(mid.documents).toBe(before.documents + 1);
    expect(mid.apiKeys).toBe(before.apiKeys + 1);
    expect(mid.activeApiKeys).toBe(before.activeApiKeys + 1);
    expect(mid.auditEntries).toBeGreaterThan(before.auditEntries + 3);

    await revokeApiKey(db, tenantA.id, ownerA, apiKey.id);
    const after = await getTenantAdminSummary(db, tenantA.id, ownerA);
    expect(after.activeApiKeys).toBe(mid.activeApiKeys - 1);
    expect(after.apiKeys).toBe(mid.apiKeys);
  });

  it('counts nothing of another tenant', async () => {
    const summaryB = await getTenantAdminSummary(db, tenantB.id, ownerB);
    expect(summaryB.projects).toBe(1);
    expect(summaryB.files).toBe(0);
    expect(summaryB.storageBytes).toBe(0);
  });
});

describe('dashboard change stream', () => {
  it('lists tenant changes after the cursor including project-less entries, capped by limit', async () => {
    const all = await listDashboardChanges(db, tenantA.id, ownerA, {
      scope: 'tenant',
      cursor: epochCursor,
    });
    expect(all.length).toBeGreaterThan(0);
    expect(all.some((change) => change.resourceType === 'document')).toBe(true);
    expect(all.some((change) => change.projectId === null)).toBe(true);

    const limited = await listDashboardChanges(db, tenantA.id, ownerA, {
      scope: 'tenant',
      cursor: epochCursor,
      limit: 2,
    });
    expect(limited).toHaveLength(2);
    expect(limited[0]?.id).toBe(all[0]?.id);

    const clampedLow = await listDashboardChanges(db, tenantA.id, ownerA, {
      scope: 'tenant',
      cursor: epochCursor,
      limit: 0,
    });
    expect(clampedLow).toHaveLength(1);
  });

  it('pages through the stream with the cursor until it is exhausted', async () => {
    const seen = new Set<string>();
    let cursor = epochCursor;
    let lastPage: readonly DashboardChange[] = [];
    for (let page = 0; page < 50; page += 1) {
      lastPage = await listDashboardChanges(db, tenantA.id, ownerA, {
        scope: 'tenant',
        cursor,
        limit: 5,
      });
      if (lastPage.length === 0) {
        break;
      }
      for (const change of lastPage) {
        expect(seen.has(change.id)).toBe(false);
        seen.add(change.id);
      }
      const tail = lastPage[lastPage.length - 1];
      if (!tail) {
        throw new Error('expected a page tail');
      }
      cursor = { createdAt: tail.createdAt, id: tail.id };
    }
    expect(lastPage).toHaveLength(0);
    expect(seen.size).toBeGreaterThan(5);
  });

  it('scopes project streams to the project and requires a projectId', async () => {
    const scoped = await listDashboardChanges(db, tenantA.id, ownerA, {
      scope: 'project',
      projectId: projectAId,
      cursor: epochCursor,
    });
    expect(scoped.length).toBeGreaterThan(0);
    expect(scoped.every((change) => change.projectId === projectAId)).toBe(true);

    await expect(
      listDashboardChanges(db, tenantA.id, ownerA, { scope: 'project', cursor: epochCursor }),
    ).rejects.toThrow('A projectId is required for a project dashboard stream');

    await expect(
      listDashboardChanges(db, tenantA.id, ownerA, {
        scope: 'project',
        projectId: projectBId,
        cursor: epochCursor,
      }),
    ).rejects.toBeInstanceOf(DomainError);
  });

  it('asserts project access before streaming', async () => {
    await expect(
      assertDashboardProjectAccess(db, tenantA.id, ownerA, projectAId),
    ).resolves.toBeUndefined();

    let failure: unknown;
    try {
      await assertDashboardProjectAccess(db, tenantA.id, ownerA, newId());
    } catch (error) {
      failure = error;
    }
    expect(failure).toBeInstanceOf(DomainError);
    expect((failure as DomainError).code).toBe('PROJECT_NOT_FOUND');
  });

  it('deduplicates and orders resolved sections regardless of input order', () => {
    expect(resolveDashboardSections('project', ['payment', 'snag', 'payment', 'room'])).toEqual([
      'field',
      'finance',
      'quality',
      'documents',
    ]);
    expect(resolveDashboardSections('tenant', ['contract', 'unknown_thing'])).toEqual(['general']);
  });
});
