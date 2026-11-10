import { describe, expect, it } from 'vitest';
import {
  addProjectMemberSchema,
  buildingIdParamSchema,
  createBuildingSchema,
  createFloorSchema,
  createLotSchema,
  createProjectSchema,
  createRoomSchema,
  createZoneSchema,
  listProjectsQuerySchema,
  projectIdParamSchema,
  updateBuildingSchema,
  updateFloorSchema,
  updateProjectSchema,
  updateRoomSchema,
  updateZoneSchema,
} from '../src/index';

const tenantId = '0198f5a0-7a3c-7b2e-8c4d-123456789abc';
const projectId = '0198f5a0-7a3c-7b2e-8c4d-123456789abd';
const buildingId = '0198f5a0-7a3c-7b2e-8c4d-123456789abe';
const floorId = '0198f5a0-7a3c-7b2e-8c4d-123456789abf';
const zoneId = '0198f5a0-7a3c-7b2e-8c4d-123456789ac0';
const membershipId = '0198f5a0-7a3c-7b2e-8c4d-123456789ac1';

describe('project schemas', () => {
  it('applies defaults and converts dates', () => {
    const parsed = createProjectSchema.parse({
      code: 'PRJ-001',
      name: 'Residential tower',
      plannedStartDate: '2026-01-01T00:00:00.000Z',
      plannedEndDate: '2027-01-01T00:00:00.000Z',
    });

    expect(parsed.status).toBe('design');
    expect(parsed.plannedStartDate).toBeInstanceOf(Date);
    expect(parsed.plannedEndDate?.toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });

  it('rejects invalid codes, currencies, dates and unknown fields', () => {
    expect(createProjectSchema.safeParse({ code: ' PRJ 1', name: 'Tower' }).success).toBe(false);
    expect(
      createProjectSchema.safeParse({ code: 'PRJ-1', name: 'Tower', currency: 'mad' }).success,
    ).toBe(false);
    expect(
      createProjectSchema.safeParse({
        code: 'PRJ-1',
        name: 'Tower',
        plannedStartDate: '2027-01-01',
        plannedEndDate: '2026-01-01',
      }).success,
    ).toBe(false);
    expect(
      createProjectSchema.safeParse({
        code: 'PRJ-1',
        name: 'Tower',
        plannedStartDate: 'not-a-date',
      }).success,
    ).toBe(false);
    expect(
      createProjectSchema.safeParse({ code: 'PRJ-1', name: 'Tower', extra: true }).success,
    ).toBe(false);
  });

  it('validates decimal amounts and coordinates', () => {
    const parsed = createProjectSchema.parse({
      code: 'PRJ-1',
      name: 'Tower',
      budget: 1500000,
      siteLatitude: '33.573110',
      siteLongitude: -7.589843,
    });
    expect(parsed.budget).toBe('1500000');
    expect(parsed.siteLongitude).toBe('-7.589843');

    expect(
      createProjectSchema.safeParse({ code: 'PRJ-1', name: 'Tower', budget: '-1' }).success,
    ).toBe(false);
    expect(
      createProjectSchema.safeParse({ code: 'PRJ-1', name: 'Tower', siteLatitude: '91' }).success,
    ).toBe(false);
    expect(
      createProjectSchema.safeParse({ code: 'PRJ-1', name: 'Tower', siteLongitude: '-181' })
        .success,
    ).toBe(false);
    expect(
      createProjectSchema.safeParse({ code: 'PRJ-1', name: 'Tower', budget: '1.23456' }).success,
    ).toBe(false);
  });

  it('requires at least one field when updating a project', () => {
    expect(updateProjectSchema.safeParse({}).success).toBe(false);
    expect(updateProjectSchema.parse({ status: 'completed' })).toEqual({ status: 'completed' });
    expect(updateProjectSchema.parse({ clientName: null })).toEqual({ clientName: null });
  });

  it('coerces and bounds list pagination', () => {
    const parsed = listProjectsQuerySchema.parse({
      page: '2',
      pageSize: '50',
      status: 'execution',
    });
    expect(parsed).toEqual({ page: 2, pageSize: 50, status: 'execution' });

    expect(listProjectsQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
    expect(listProjectsQuerySchema.safeParse({ pageSize: '500' }).success).toBe(false);
    expect(listProjectsQuerySchema.safeParse({ status: 'unknown' }).success).toBe(false);
    expect(listProjectsQuerySchema.safeParse({ search: 'tower' }).success).toBe(true);
  });

  it('validates project and hierarchy identifiers', () => {
    expect(projectIdParamSchema.safeParse({ tenantId, projectId }).success).toBe(true);
    expect(projectIdParamSchema.safeParse({ tenantId, projectId: 'x' }).success).toBe(false);
    expect(buildingIdParamSchema.safeParse({ tenantId, projectId, buildingId }).success).toBe(true);
  });
});

describe('project structure schemas', () => {
  it('validates buildings', () => {
    expect(createBuildingSchema.parse({ code: 'B01', name: 'Main building' })).toEqual({
      code: 'B01',
      name: 'Main building',
    });
    expect(
      createBuildingSchema.safeParse({ code: 'B01', name: 'Main', floorCount: -1 }).success,
    ).toBe(false);
    expect(updateBuildingSchema.safeParse({}).success).toBe(false);
    expect(updateBuildingSchema.parse({ floorCount: 4 })).toEqual({ floorCount: 4 });
  });

  it('validates floors and areas', () => {
    const parsed = createFloorSchema.parse({
      buildingId,
      code: 'RDC',
      name: 'Ground floor',
      area: '450.5000',
    });
    expect(parsed.level).toBeUndefined();

    expect(
      createFloorSchema.safeParse({ buildingId, code: 'RDC', name: 'Ground', area: '-2' }).success,
    ).toBe(false);
    expect(
      createFloorSchema.safeParse({ buildingId, code: 'RDC', name: 'Ground', level: -30 }).success,
    ).toBe(false);
    expect(updateFloorSchema.safeParse({}).success).toBe(false);
  });

  it('validates zones and rooms', () => {
    expect(createZoneSchema.safeParse({ floorId, code: 'Z-01', name: 'North' }).success).toBe(true);
    expect(createZoneSchema.safeParse({ floorId, code: 'Z 01', name: 'North' }).success).toBe(
      false,
    );
    expect(updateZoneSchema.safeParse({}).success).toBe(false);

    expect(
      createRoomSchema.safeParse({ floorId, zoneId, code: 'R-101', name: 'Meeting' }).success,
    ).toBe(true);
    expect(
      createRoomSchema.safeParse({ floorId, zoneId: null, code: 'R-101', name: 'Meeting' }).success,
    ).toBe(true);
    expect(updateRoomSchema.safeParse({}).success).toBe(false);
    expect(updateRoomSchema.parse({ zoneId: null })).toEqual({ zoneId: null });
  });

  it('validates lots and project members', () => {
    expect(createLotSchema.safeParse({ code: 'LOT-01', name: 'Gros oeuvre' }).success).toBe(true);
    expect(
      createLotSchema.safeParse({ code: 'LOT-01', name: 'Gros oeuvre', currency: 'MAD' }).success,
    ).toBe(true);
    expect(
      createLotSchema.safeParse({ code: 'LOT-01', name: 'Gros oeuvre', budget: '12.34567' })
        .success,
    ).toBe(false);

    expect(addProjectMemberSchema.parse({ membershipId, projectRole: 'engineer' })).toEqual({
      membershipId,
      projectRole: 'engineer',
    });
    expect(addProjectMemberSchema.safeParse({ membershipId, projectRole: 'owner' }).success).toBe(
      false,
    );
  });
});
