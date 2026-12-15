import { DomainError, newId } from '@p01/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { users } from '../src/schema';
import { createSnag } from '../src/services/field';
import {
  authenticateApiKey,
  createAcceptance,
  createApiKey,
  createLibraryResource,
  createMaintenance,
  createWarranty,
  deleteAcceptance,
  deleteLibraryResource,
  deleteMaintenance,
  deleteWarranty,
  getAcceptance,
  getBuildingPassport,
  getLibraryResource,
  getMaintenance,
  getWarranty,
  linkAcceptanceSnag,
  listAcceptances,
  listApiKeys,
  listLibraryResources,
  listMaintenance,
  listWarranties,
  revokeApiKey,
  unlinkAcceptanceSnag,
  updateAcceptance,
  updateLibraryResource,
  updateMaintenance,
  updateWarranty,
} from '../src/services/operations';
import { createStakeholder } from '../src/services/parties';
import { createBuilding, createLot } from '../src/services/project-structure';
import { createProject } from '../src/services/projects';
import { createEquipment } from '../src/services/resources';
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
      name: `Operations branches ${label}`,
      email: `ops-branches-${label}-${runId}@p01.test`,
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
let tenant: TenantRecord;
let projectId: string;
let emptyProjectId: string;
let buildingId: string;
let lotId: string;
let stakeholderId: string;
let equipmentId: string;

beforeAll(async () => {
  ownerId = await createUser('owner');

  tenant = await createTenant(db, {
    userId: ownerId,
    name: `Ops Branches Alpha ${runId}`,
    slug: `ops-branches-alpha-${runId}`,
    defaultLocale: 'fr',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });

  const project = await createProject(db, tenant.id, ownerId, {
    code: `OPB-${runId}`,
    name: 'Operations branches project',
    status: 'execution',
    currency: 'MAD',
  });
  projectId = project.id;

  const empty = await createProject(db, tenant.id, ownerId, {
    code: `OPE-${runId}`,
    name: 'Empty operations project',
    status: 'design',
    currency: 'EUR',
  });
  emptyProjectId = empty.id;

  buildingId = (
    await createBuilding(db, tenant.id, ownerId, projectId, { code: 'B-OP', name: 'Bâtiment ops' })
  ).id;
  lotId = (
    await createLot(db, tenant.id, ownerId, projectId, { code: 'LOT-OP', name: 'Gros œuvre' })
  ).id;
  stakeholderId = (
    await createStakeholder(db, tenant.id, ownerId, {
      code: `STK-OP-${runId}`,
      name: 'Entreprise ops',
    })
  ).id;
  equipmentId = (
    await createEquipment(db, tenant.id, ownerId, projectId, {
      code: `EQ-OP-${runId}`,
      name: 'Pompe ops',
      currency: 'MAD',
    })
  ).id;
});

afterAll(async () => {
  await db.close();
});

describe('acceptance branches', () => {
  it('creates with all references, filters, updates clearing fields, links and deletes', async () => {
    const acceptance = await createAcceptance(db, tenant.id, ownerId, projectId, {
      reference: `ACC-OP-${runId}`,
      title: 'Réception lot OP',
      type: 'partial',
      buildingId,
      lotId,
      plannedDate: new Date('2026-06-01T00:00:00.000Z'),
      participants: [{ name: 'Client', organization: 'MOA' }],
      notes: 'Préparatoire',
    });
    expect(acceptance.participants).toHaveLength(1);

    await expectDomainError(
      createAcceptance(db, tenant.id, ownerId, projectId, {
        reference: `ACC-OP-${runId}`,
        title: 'Doublon',
      }),
      'ACCEPTANCE_REFERENCE_TAKEN',
      409,
    );

    const snag = await createSnag(db, tenant.id, ownerId, projectId, {
      reference: `SNG-OP-${runId}`,
      title: 'Réserve réception',
    });
    await linkAcceptanceSnag(db, tenant.id, ownerId, projectId, acceptance.id, snag.id);
    const loaded = await getAcceptance(db, tenant.id, ownerId, projectId, acceptance.id);
    expect(loaded.snags?.map((s) => s.snagId)).toContain(snag.id);

    await expect(
      linkAcceptanceSnag(db, tenant.id, ownerId, projectId, acceptance.id, snag.id),
    ).rejects.toBeInstanceOf(DomainError);
    await unlinkAcceptanceSnag(db, tenant.id, ownerId, projectId, acceptance.id, snag.id);
    await expectDomainError(
      unlinkAcceptanceSnag(db, tenant.id, ownerId, projectId, acceptance.id, snag.id),
      'ACCEPTANCE_SNAG_NOT_FOUND',
      404,
    );
    await expectDomainError(
      linkAcceptanceSnag(db, tenant.id, ownerId, projectId, newId(), snag.id),
      'ACCEPTANCE_NOT_FOUND',
      404,
    );

    const byStatus = await listAcceptances(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 20,
      status: 'planned',
      type: 'partial',
      search: runId,
    });
    expect(byStatus.items.map((a) => a.id)).toContain(acceptance.id);

    const updated = await updateAcceptance(db, tenant.id, ownerId, projectId, acceptance.id, {
      title: 'Réception lot OP v2',
      buildingId: null,
      lotId: null,
      plannedDate: null,
      notes: null,
      participants: [],
    });
    expect(updated.title).toBe('Réception lot OP v2');
    expect(updated.buildingId).toBeNull();
    expect(updated.participants).toEqual([]);

    await deleteAcceptance(db, tenant.id, ownerId, projectId, acceptance.id);
    await expectDomainError(
      getAcceptance(db, tenant.id, ownerId, projectId, acceptance.id),
      'ACCEPTANCE_NOT_FOUND',
      404,
    );
  });
});

describe('warranty branches', () => {
  it('creates full and minimal warranties, filters, updates and deletes', async () => {
    const warranty = await createWarranty(db, tenant.id, ownerId, projectId, {
      reference: `WAR-OP-${runId}`,
      title: 'Parfaite achèvement OP',
      buildingId,
      lotId,
      equipmentId,
      stakeholderId,
      startDate: new Date('2026-01-01T00:00:00.000Z'),
      endDate: new Date('2027-01-01T00:00:00.000Z'),
      notes: 'Garantie constructeur',
    });
    expect(warranty.status).toBe('active');
    expect(warranty.daysRemaining).toBeGreaterThan(0);

    const minimal = await createWarranty(db, tenant.id, ownerId, projectId, {
      reference: `WAR-MIN-${runId}`,
      title: 'Garantie minimale',
      startDate: new Date('2026-01-01T00:00:00.000Z'),
      endDate: new Date('2026-12-31T00:00:00.000Z'),
    });
    expect(minimal.type).toBe('perfect_completion');

    const filtered = await listWarranties(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 20,
      status: 'active',
      search: runId,
    });
    expect(filtered.total).toBeGreaterThanOrEqual(2);

    const updated = await updateWarranty(db, tenant.id, ownerId, projectId, warranty.id, {
      status: 'expired',
      stakeholderId: null,
      notes: null,
      endDate: new Date('2028-01-01T00:00:00.000Z'),
    });
    expect(updated.status).toBe('expired');
    expect(updated.stakeholderId).toBeNull();

    expect((await getWarranty(db, tenant.id, ownerId, projectId, warranty.id)).id).toBe(
      warranty.id,
    );
    await deleteWarranty(db, tenant.id, ownerId, projectId, warranty.id);
    await expectDomainError(
      getWarranty(db, tenant.id, ownerId, projectId, warranty.id),
      'WARRANTY_NOT_FOUND',
      404,
    );
  });
});

describe('maintenance branches', () => {
  it('creates full and minimal interventions, filters, updates and deletes', async () => {
    const intervention = await createMaintenance(db, tenant.id, ownerId, projectId, {
      reference: `MNT-OP-${runId}`,
      title: 'Maintenance pompe OP',
      buildingId,
      lotId,
      equipmentId,
      scheduledDate: new Date('2026-05-01T00:00:00.000Z'),
      technician: 'Yassine',
      cost: '1250.50',
      description: 'Contrôle annuel',
    });
    expect(intervention.currency).toBe('MAD');
    expect(intervention.cost).toBe('1250.5000');

    const filtered = await listMaintenance(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 20,
      status: 'planned',
      type: 'corrective',
      search: runId,
    });
    expect(filtered.items.map((m) => m.id)).toContain(intervention.id);

    const updated = await updateMaintenance(db, tenant.id, ownerId, projectId, intervention.id, {
      status: 'completed',
      completedDate: new Date('2026-05-02T00:00:00.000Z'),
      technician: null,
      cost: '900',
    });
    expect(updated.status).toBe('completed');
    expect(updated.completedDate).toBeTruthy();
    expect(updated.technician).toBeNull();

    expect((await getMaintenance(db, tenant.id, ownerId, projectId, intervention.id)).id).toBe(
      intervention.id,
    );
    await deleteMaintenance(db, tenant.id, ownerId, projectId, intervention.id);
    await expectDomainError(
      getMaintenance(db, tenant.id, ownerId, projectId, intervention.id),
      'MAINTENANCE_NOT_FOUND',
      404,
    );
  });
});

describe('library branches', () => {
  it('creates full and minimal resources, filters by every axis, updates and deletes', async () => {
    const resource = await createLibraryResource(db, tenant.id, ownerId, projectId, {
      title: `Guide DTR OP ${runId}`,
      reference: `DTR-OP-${runId}`,
      category: 'dtr',
      issuer: 'CSTB',
      version: '2026',
      language: 'fr',
      tags: ['structure', 'dtr'],
      summary: 'Résumé guide',
      externalUrl: 'https://example.com/dtr.pdf',
      publishedAt: new Date('2026-01-15T00:00:00.000Z'),
    });
    expect(resource.tags).toContain('dtr');

    const filtered = await listLibraryResources(db, tenant.id, ownerId, projectId, {
      page: 1,
      pageSize: 20,
      category: 'dtr',
      status: 'published',
      language: 'fr',
      search: runId,
    });
    expect(filtered.items.map((r) => r.id)).toContain(resource.id);

    const updated = await updateLibraryResource(db, tenant.id, ownerId, projectId, resource.id, {
      title: `Guide DTR OP v2 ${runId}`,
      tags: [],
      summary: null,
      externalUrl: null,
    });
    expect(updated.tags).toEqual([]);
    expect(updated.summary).toBeNull();
    expect(updated.externalUrl).toBeNull();

    expect((await getLibraryResource(db, tenant.id, ownerId, projectId, resource.id)).id).toBe(
      resource.id,
    );
    await deleteLibraryResource(db, tenant.id, ownerId, projectId, resource.id);
    await expectDomainError(
      getLibraryResource(db, tenant.id, ownerId, projectId, resource.id),
      'LIBRARY_RESOURCE_NOT_FOUND',
      404,
    );
  });
});

describe('api key branches', () => {
  it('authenticates valid tokens and rejects unknown and revoked ones', async () => {
    expect(await authenticateApiKey(db, 'p01_unknown_token_value')).toBeNull();

    const { apiKey, token } = await createApiKey(db, tenant.id, ownerId, {
      name: `ops-${runId}`,
      scopes: ['project:read'],
    });
    const principal = await authenticateApiKey(db, token);
    expect(principal?.tenantId).toBe(tenant.id);
    expect(principal?.apiKeyId).toBe(apiKey.id);
    expect(principal?.scopes).toContain('project:read');

    const listed = await listApiKeys(db, tenant.id, ownerId, {
      page: 1,
      pageSize: 20,
      includeRevoked: false,
    });
    expect(listed.items.some((k) => k.id === apiKey.id)).toBe(true);

    await revokeApiKey(db, tenant.id, ownerId, apiKey.id);
    expect(await authenticateApiKey(db, token)).toBeNull();

    await expectDomainError(
      revokeApiKey(db, tenant.id, ownerId, apiKey.id),
      'API_KEY_REVOKED',
      409,
    );

    const withRevoked = await listApiKeys(db, tenant.id, ownerId, {
      page: 1,
      pageSize: 20,
      includeRevoked: true,
    });
    expect(withRevoked.items.some((k) => k.id === apiKey.id)).toBe(true);
  });
});

describe('building passport branches', () => {
  it('returns zeroed counters for an empty project', async () => {
    const passport = await getBuildingPassport(db, tenant.id, ownerId, emptyProjectId);
    expect(passport.project.id).toBe(emptyProjectId);
    expect(passport.structure.buildings).toBe(0);
    expect(passport.documents.total).toBe(0);
    expect(passport.quality.openSnags).toBe(0);
    expect(passport.equipment).toEqual([]);
    expect(passport.warranties).toEqual([]);
  });

  it('rejects an unknown project', async () => {
    await expectDomainError(
      getBuildingPassport(db, tenant.id, ownerId, newId()),
      'PROJECT_NOT_FOUND',
      404,
    );
  });
});
