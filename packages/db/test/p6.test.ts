import { DomainError, newId } from '@p01/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { users } from '../src/schema';
import { verifyAuditChain } from '../src/services/audit';
import { createSnag } from '../src/services/field';
import {
  authenticateApiKey,
  createAcceptance,
  createApiKey,
  createLibraryResource,
  createMaintenance,
  createWarranty,
  deleteLibraryResource,
  getAcceptance,
  getBuildingPassport,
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
import { createBuilding, createFloor, createLot, createZone } from '../src/services/project-structure';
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
      name: `P6 ${label}`,
      email: `p6-${label}-${runId}@p01.test`,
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

let ownerA: string;
let ownerB: string;
let tenantA: TenantRecord;
let tenantB: TenantRecord;
let projectAId: string;
let projectBId: string;
let buildingId: string;
let floorId: string;
let zoneId: string;
let lotId: string;
let snagId: string;
let equipmentId: string;

beforeAll(async () => {
  ownerA = await createUser('owner-a');
  ownerB = await createUser('owner-b');

  tenantA = await createTenant(db, {
    userId: ownerA,
    name: `P6 Alpha ${runId}`,
    slug: `p6-alpha-${runId}`,
    defaultLocale: 'ar',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });
  tenantB = await createTenant(db, {
    userId: ownerB,
    name: `P6 Beta ${runId}`,
    slug: `p6-beta-${runId}`,
    defaultLocale: 'fr',
    currency: 'EUR',
    timezone: 'Europe/Paris',
  });

  const projectA = await createProject(db, tenantA.id, ownerA, {
    code: `P6A-${runId}`,
    name: 'P6 Alpha project',
    status: 'execution',
    currency: 'MAD',
  });
  projectAId = projectA.id;

  const projectB = await createProject(db, tenantB.id, ownerB, {
    code: `P6B-${runId}`,
    name: 'P6 Beta project',
    status: 'execution',
    currency: 'EUR',
  });
  projectBId = projectB.id;

  const building = await createBuilding(db, tenantA.id, ownerA, projectAId, {
    code: 'BAT-A',
    name: 'Bâtiment A',
  });
  buildingId = building.id;

  const floor = await createFloor(db, tenantA.id, ownerA, projectAId, {
    buildingId,
    code: 'RDC',
    name: 'Rez-de-chaussée',
  });
  floorId = floor.id;

  const zone = await createZone(db, tenantA.id, ownerA, projectAId, {
    floorId,
    code: 'Z1',
    name: 'Zone 1',
  });
  zoneId = zone.id;

  const lot = await createLot(db, tenantA.id, ownerA, projectAId, {
    code: 'LOT-01',
    name: 'Gros œuvre',
  });
  lotId = lot.id;

  const snag = await createSnag(db, tenantA.id, ownerA, projectAId, {
    reference: `SNG-P6-${runId}`,
    title: 'Fissure mur porteur',
    priority: 'high',
  });
  snagId = snag.id;

  const equipment = await createEquipment(db, tenantA.id, ownerA, projectAId, {
    code: 'EQ-P6',
    name: 'Ascenseur principal',
    category: 'Équipement',
    currency: 'MAD',
  });
  equipmentId = equipment.id;
});

afterAll(async () => {
  await db.close();
});

describe('acceptances', () => {
  let acceptanceId: string;

  it('creates an acceptance and links a snag', async () => {
    const acceptance = await createAcceptance(db, tenantA.id, ownerA, projectAId, {
      reference: `ACC-${runId}`,
      title: 'Réception provisoire bâtiment A',
      type: 'provisional',
      buildingId,
      zoneId,
      lotId,
      plannedDate: new Date('2026-12-01T09:00:00.000Z'),
      participants: [{ name: 'Alice Martin', organization: 'BET Alpha' }],
    });
    acceptanceId = acceptance.id;

    expect(acceptance.reference).toBe(`ACC-${runId}`);
    expect(acceptance.status).toBe('planned');
    expect(acceptance.snagCount).toBe(0);
    expect(acceptance.participants[0]?.name).toBe('Alice Martin');

    const linked = await linkAcceptanceSnag(
      db,
      tenantA.id,
      ownerA,
      projectAId,
      acceptance.id,
      snagId,
    );
    expect(linked.snagCount).toBe(1);

    const detail = await getAcceptance(db, tenantA.id, ownerA, projectAId, acceptance.id);
    expect(detail.snags).toHaveLength(1);
    expect(detail.snags?.[0]?.reference).toBe(`SNG-P6-${runId}`);

    await expectDomainError(
      linkAcceptanceSnag(db, tenantA.id, ownerA, projectAId, acceptance.id, snagId),
      'ACCEPTANCE_SNAG_EXISTS',
      409,
    );

    await unlinkAcceptanceSnag(db, tenantA.id, ownerA, projectAId, acceptance.id, snagId);
    const afterUnlink = await getAcceptance(db, tenantA.id, ownerA, projectAId, acceptance.id);
    expect(afterUnlink.snags).toHaveLength(0);
  });

  it('sets the actual date when the acceptance reaches a final status', async () => {
    const updated = await updateAcceptance(db, tenantA.id, ownerA, projectAId, acceptanceId, {
      status: 'with_reservations',
      notes: 'Deux réserves mineures',
    });
    expect(updated.status).toBe('with_reservations');
    expect(updated.actualDate).not.toBeNull();

    const page = await listAcceptances(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 10,
      status: 'with_reservations',
    });
    expect(page.total).toBe(1);
    expect(page.items[0]?.id).toBe(acceptanceId);
  });

  it('stamps the actual date when created directly in a final status', async () => {
    const acceptance = await createAcceptance(db, tenantA.id, ownerA, projectAId, {
      reference: `ACC-FINAL-${runId}`,
      title: 'Réception définitive bâtiment A',
      type: 'final',
      status: 'passed',
    });
    expect(acceptance.status).toBe('passed');
    expect(acceptance.actualDate).not.toBeNull();
  });

  it('keeps acceptances isolated between tenants', async () => {
    await expectDomainError(
      getAcceptance(db, tenantB.id, ownerB, projectAId, acceptanceId),
      'ACCEPTANCE_NOT_FOUND',
      404,
    );
    const betaPage = await listAcceptances(db, tenantB.id, ownerB, projectBId, {
      page: 1,
      pageSize: 10,
    });
    expect(betaPage.total).toBe(0);
  });
});

describe('warranties', () => {
  let warrantyId: string;

  it('creates and updates a warranty', async () => {
    const warranty = await createWarranty(db, tenantA.id, ownerA, projectAId, {
      reference: `WAR-${runId}`,
      title: 'Garantie parfait achèvement',
      type: 'perfect_completion',
      buildingId,
      lotId,
      equipmentId,
      startDate: new Date('2026-11-01T00:00:00.000Z'),
      endDate: new Date('2027-11-01T00:00:00.000Z'),
    });
    warrantyId = warranty.id;

    expect(warranty.daysRemaining).toBeGreaterThan(0);

    const updated = await updateWarranty(db, tenantA.id, ownerA, projectAId, warranty.id, {
      status: 'claimed',
      notes: 'Réclamation reçue',
    });
    expect(updated.status).toBe('claimed');

    await expectDomainError(
      updateWarranty(db, tenantA.id, ownerA, projectAId, warranty.id, {
        endDate: new Date('2026-01-01T00:00:00.000Z'),
      }),
      'VALIDATION_FAILED',
      400,
    );

    const page = await listWarranties(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 10,
      status: 'claimed',
    });
    expect(page.total).toBe(1);
  });

  it('isolates warranties between tenants', async () => {
    const betaPage = await listWarranties(db, tenantB.id, ownerB, projectBId, {
      page: 1,
      pageSize: 10,
    });
    expect(betaPage.total).toBe(0);
    expect(warrantyId).toBeTruthy();
  });
});

describe('maintenance interventions', () => {
  let maintenanceId: string;

  it('creates a maintenance intervention with the project currency', async () => {
    const intervention = await createMaintenance(db, tenantA.id, ownerA, projectAId, {
      reference: `MNT-${runId}`,
      title: 'Maintenance préventive ascenseur',
      type: 'preventive',
      buildingId,
      equipmentId,
      scheduledDate: new Date('2026-12-15T08:00:00.000Z'),
      technician: 'Technicien Alpha',
      assignedTo: ownerA,
      cost: '1250.5000',
      description: 'Contrôle semestriel',
    });
    maintenanceId = intervention.id;

    expect(intervention.currency).toBe('MAD');
    expect(intervention.cost).toBe('1250.5000');
    expect(intervention.status).toBe('planned');
  });

  it('marks completion and stamps the completion date', async () => {
    const updated = await updateMaintenance(
      db,
      tenantA.id,
      ownerA,
      projectAId,
      maintenanceId,
      { status: 'completed' },
    );
    expect(updated.status).toBe('completed');
    expect(updated.completedDate).not.toBeNull();

    const page = await listMaintenance(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 10,
      status: 'completed',
    });
    expect(page.total).toBe(1);
  });

  it('rejects assignees outside the tenant', async () => {
    await expectDomainError(
      createMaintenance(db, tenantA.id, ownerA, projectAId, {
        reference: `MNT-X-${runId}`,
        title: 'Intervention invalide',
        assignedTo: ownerB,
      }),
      'MEMBERSHIP_NOT_FOUND',
      404,
    );
  });

  it('isolates maintenance between tenants', async () => {
    const betaPage = await listMaintenance(db, tenantB.id, ownerB, projectBId, {
      page: 1,
      pageSize: 10,
    });
    expect(betaPage.total).toBe(0);
  });
});

describe('technical library', () => {
  it('creates, searches, updates and deletes a library resource', async () => {
    const resource = await createLibraryResource(db, tenantA.id, ownerA, projectAId, {
      title: 'Guide de mise en œuvre des enduits',
      category: 'guide',
      issuer: 'DTR Maroc',
      language: 'fr',
      tags: ['enduit', 'façade'],
      summary: 'Bonnes pratiques pour les enduits extérieurs.',
    });
    expect(resource.status).toBe('published');
    expect(resource.tags).toContain('enduit');

    const search = await listLibraryResources(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 10,
      search: 'enduits',
    });
    expect(search.total).toBe(1);

    const updated = await updateLibraryResource(
      db,
      tenantA.id,
      ownerA,
      projectAId,
      resource.id,
      { status: 'archived' },
    );
    expect(updated.status).toBe('archived');

    await deleteLibraryResource(db, tenantA.id, ownerA, projectAId, resource.id);
    const afterDelete = await listLibraryResources(db, tenantA.id, ownerA, projectAId, {
      page: 1,
      pageSize: 10,
      search: 'enduits',
    });
    expect(afterDelete.total).toBe(0);
  });

  it('isolates library resources between tenants', async () => {
    const betaPage = await listLibraryResources(db, tenantB.id, ownerB, projectBId, {
      page: 1,
      pageSize: 10,
    });
    expect(betaPage.total).toBe(0);
  });
});

describe('API keys', () => {
  let apiKeyId: string;
  let token: string;

  it('creates a key and returns the token only once', async () => {
    const created = await createApiKey(db, tenantA.id, ownerA, {
      name: 'Integration CI',
      scopes: ['project:read', 'document:read'],
    });
    apiKeyId = created.apiKey.id;
    token = created.token;

    expect(token.startsWith(created.apiKey.prefix)).toBe(true);
    expect(created.apiKey.scopes).toEqual(['project:read', 'document:read']);
    expect(JSON.stringify(created.apiKey)).not.toContain(token);
  });

  it('authenticates a valid token and records its use', async () => {
    const principal = await authenticateApiKey(db, token);
    expect(principal).not.toBeNull();
    expect(principal?.tenantId).toBe(tenantA.id);
    expect(principal?.userId).toBe(ownerA);
    expect(principal?.scopes).toEqual(['project:read', 'document:read']);

    const page = await listApiKeys(db, tenantA.id, ownerA, { page: 1, pageSize: 10 });
    const record = page.items.find((item) => item.id === apiKeyId);
    expect(record?.lastUsedAt).not.toBeNull();

    expect(await authenticateApiKey(db, `${token}x`)).toBeNull();
  });

  it('rejects expired keys', async () => {
    const expired = await createApiKey(db, tenantA.id, ownerA, {
      name: 'Expired integration',
      scopes: ['project:read'],
      expiresAt: new Date('2020-01-01T00:00:00.000Z'),
    });
    expect(await authenticateApiKey(db, expired.token)).toBeNull();
  });

  it('lists metadata and revokes the key', async () => {
    const page = await listApiKeys(db, tenantA.id, ownerA, { page: 1, pageSize: 10 });
    expect(page.items.some((item) => item.id === apiKeyId)).toBe(true);

    const revoked = await revokeApiKey(db, tenantA.id, ownerA, apiKeyId);
    expect(revoked.revokedAt).not.toBeNull();
    expect(await authenticateApiKey(db, token)).toBeNull();

    await expectDomainError(
      revokeApiKey(db, tenantA.id, ownerA, apiKeyId),
      'API_KEY_REVOKED',
      409,
    );

    const active = await listApiKeys(db, tenantA.id, ownerA, { page: 1, pageSize: 10 });
    expect(active.items.some((item) => item.id === apiKeyId)).toBe(false);

    const all = await listApiKeys(db, tenantA.id, ownerA, {
      page: 1,
      pageSize: 10,
      includeRevoked: true,
    });
    expect(all.items.some((item) => item.id === apiKeyId)).toBe(true);
  });

  it('isolates API keys between tenants', async () => {
    const betaPage = await listApiKeys(db, tenantB.id, ownerB, { page: 1, pageSize: 10 });
    expect(betaPage.total).toBe(0);
  });
});

describe('building passport', () => {
  it('aggregates structure, equipment and acceptance data', async () => {
    const passport = await getBuildingPassport(db, tenantA.id, ownerA, projectAId);
    expect(passport.project.id).toBe(projectAId);
    expect(passport.structure.buildings).toBe(1);
    expect(passport.structure.floors).toBe(1);
    expect(passport.structure.zones).toBe(1);
    expect(passport.structure.lots).toBe(1);
    expect(passport.equipment).toHaveLength(1);
    expect(passport.acceptances.length).toBeGreaterThanOrEqual(1);
    expect(passport.quality.openSnags).toBeGreaterThanOrEqual(1);
  });

  it('does not expose another tenant passport', async () => {
    await expectDomainError(
      getBuildingPassport(db, tenantB.id, ownerB, projectAId),
      'PROJECT_NOT_FOUND',
      404,
    );
  });
});

describe('audit trail', () => {
  it('keeps a verifiable hash chain for P6 mutations', async () => {
    const result = await verifyAuditChain(db, tenantA.id, ownerA);
    expect(result.valid).toBe(true);
  });
});
