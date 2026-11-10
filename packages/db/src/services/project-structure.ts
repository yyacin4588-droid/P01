import { DomainError, newId } from '@p01/shared';
import { and, eq, isNull } from 'drizzle-orm';
import type { AppTransaction, Database } from '../database';
import { buildings, floors, lots, rooms, zones } from '../schema';
import { appendAudit } from './audit';
import {
  isForeignKeyViolation,
  isUniqueViolation,
  loadProjectRow,
  type BuildingRecord,
  type FloorRecord,
  type LotRecord,
  type RoomRecord,
  type ZoneRecord,
} from './projects';

export interface CreateBuildingInput {
  readonly code: string;
  readonly name: string;
  readonly description?: string | null;
  readonly floorCount?: number;
  readonly sortOrder?: number;
}

export interface UpdateBuildingInput {
  readonly code?: string;
  readonly name?: string;
  readonly description?: string | null;
  readonly floorCount?: number;
  readonly sortOrder?: number;
}

export interface CreateFloorInput {
  readonly buildingId: string;
  readonly code: string;
  readonly name: string;
  readonly level?: number;
  readonly elevation?: string | null;
  readonly area?: string | null;
  readonly sortOrder?: number;
}

export interface UpdateFloorInput {
  readonly code?: string;
  readonly name?: string;
  readonly level?: number;
  readonly elevation?: string | null;
  readonly area?: string | null;
  readonly sortOrder?: number;
}

export interface CreateZoneInput {
  readonly floorId: string;
  readonly code: string;
  readonly name: string;
  readonly usage?: string | null;
  readonly area?: string | null;
  readonly sortOrder?: number;
}

export interface UpdateZoneInput {
  readonly code?: string;
  readonly name?: string;
  readonly usage?: string | null;
  readonly area?: string | null;
  readonly sortOrder?: number;
}

export interface CreateRoomInput {
  readonly floorId: string;
  readonly zoneId?: string | null;
  readonly code: string;
  readonly name: string;
  readonly usage?: string | null;
  readonly area?: string | null;
  readonly sortOrder?: number;
}

export interface UpdateRoomInput {
  readonly zoneId?: string | null;
  readonly code?: string;
  readonly name?: string;
  readonly usage?: string | null;
  readonly area?: string | null;
  readonly sortOrder?: number;
}

export interface CreateLotInput {
  readonly code: string;
  readonly name: string;
  readonly category?: string | null;
  readonly description?: string | null;
  readonly budget?: string | null;
  readonly currency?: string | null;
  readonly sortOrder?: number;
}

export interface UpdateLotInput {
  readonly code?: string;
  readonly name?: string;
  readonly category?: string | null;
  readonly description?: string | null;
  readonly budget?: string | null;
  readonly currency?: string | null;
  readonly sortOrder?: number;
}

type BuildingRow = typeof buildings.$inferSelect;
type FloorRow = typeof floors.$inferSelect;
type ZoneRow = typeof zones.$inferSelect;
type RoomRow = typeof rooms.$inferSelect;
type LotRow = typeof lots.$inferSelect;

function mapBuilding(row: BuildingRow): BuildingRecord {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    floorCount: row.floorCount,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapFloor(row: FloorRow): FloorRecord {
  return {
    id: row.id,
    buildingId: row.buildingId,
    code: row.code,
    name: row.name,
    level: row.level,
    elevation: row.elevation,
    area: row.area,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapZone(row: ZoneRow): ZoneRecord {
  return {
    id: row.id,
    floorId: row.floorId,
    code: row.code,
    name: row.name,
    usage: row.usage,
    area: row.area,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapRoom(row: RoomRow): RoomRecord {
  return {
    id: row.id,
    floorId: row.floorId,
    zoneId: row.zoneId,
    code: row.code,
    name: row.name,
    usage: row.usage,
    area: row.area,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapLot(row: LotRow): LotRecord {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    category: row.category,
    description: row.description,
    budget: row.budget,
    currency: row.currency,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function loadBuilding(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  buildingId: string,
): Promise<BuildingRow> {
  const [row] = await tx
    .select()
    .from(buildings)
    .where(
      and(
        eq(buildings.tenantId, tenantId),
        eq(buildings.projectId, projectId),
        eq(buildings.id, buildingId),
        isNull(buildings.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('BUILDING_NOT_FOUND', 'Building not found', 404);
  }
  return row;
}

async function loadFloor(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  floorId: string,
): Promise<FloorRow> {
  const [row] = await tx
    .select()
    .from(floors)
    .where(
      and(
        eq(floors.tenantId, tenantId),
        eq(floors.projectId, projectId),
        eq(floors.id, floorId),
        isNull(floors.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('FLOOR_NOT_FOUND', 'Floor not found', 404);
  }
  return row;
}

async function loadZone(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  zoneId: string,
): Promise<ZoneRow> {
  const [row] = await tx
    .select()
    .from(zones)
    .where(
      and(
        eq(zones.tenantId, tenantId),
        eq(zones.projectId, projectId),
        eq(zones.id, zoneId),
        isNull(zones.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('ZONE_NOT_FOUND', 'Zone not found', 404);
  }
  return row;
}

async function loadRoom(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  roomId: string,
): Promise<RoomRow> {
  const [row] = await tx
    .select()
    .from(rooms)
    .where(
      and(
        eq(rooms.tenantId, tenantId),
        eq(rooms.projectId, projectId),
        eq(rooms.id, roomId),
        isNull(rooms.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('ROOM_NOT_FOUND', 'Room not found', 404);
  }
  return row;
}

async function loadLot(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  lotId: string,
): Promise<LotRow> {
  const [row] = await tx
    .select()
    .from(lots)
    .where(
      and(
        eq(lots.tenantId, tenantId),
        eq(lots.projectId, projectId),
        eq(lots.id, lotId),
        isNull(lots.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('LOT_NOT_FOUND', 'Lot not found', 404);
  }
  return row;
}

function rethrowParentViolation(error: unknown): never {
  if (isForeignKeyViolation(error)) {
    throw new DomainError(
      'PARENT_NOT_FOUND',
      'The parent entity does not belong to this project',
      400,
    );
  }
  throw error;
}

export async function createBuilding(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateBuildingInput,
): Promise<BuildingRecord> {
  const buildingId = newId();
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      await tx.insert(buildings).values({
        id: buildingId,
        tenantId,
        projectId,
        code: input.code,
        name: input.name,
        description: input.description ?? null,
        floorCount: input.floorCount ?? 0,
        sortOrder: input.sortOrder ?? 0,
        createdBy: userId,
        updatedBy: userId,
      });
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'building.created',
        resourceType: 'building',
        resourceId: buildingId,
        after: { code: input.code, name: input.name },
      });
      return mapBuilding(await loadBuilding(tx, tenantId, projectId, buildingId));
    });
  } catch (error) {
    if (isUniqueViolation(error, 'buildings_tenant_project_code_uq')) {
      throw new DomainError('BUILDING_CODE_TAKEN', 'Building code is already in use', 409);
    }
    return rethrowParentViolation(error);
  }
}

export async function updateBuilding(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  buildingId: string,
  input: UpdateBuildingInput,
): Promise<BuildingRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      const before = await loadBuilding(tx, tenantId, projectId, buildingId);
      const values: Partial<typeof buildings.$inferInsert> = { updatedBy: userId };
      if (input.code !== undefined) values.code = input.code;
      if (input.name !== undefined) values.name = input.name;
      if (input.description !== undefined) values.description = input.description;
      if (input.floorCount !== undefined) values.floorCount = input.floorCount;
      if (input.sortOrder !== undefined) values.sortOrder = input.sortOrder;

      const [after] = await tx
        .update(buildings)
        .set(values)
        .where(
          and(
            eq(buildings.tenantId, tenantId),
            eq(buildings.projectId, projectId),
            eq(buildings.id, buildingId),
          ),
        )
        .returning();
      if (!after) {
        throw new DomainError('BUILDING_NOT_FOUND', 'Building not found', 404);
      }

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'building.updated',
        resourceType: 'building',
        resourceId: buildingId,
        before: mapBuilding(before) as unknown as Record<string, unknown>,
        after: mapBuilding(after) as unknown as Record<string, unknown>,
      });
      return mapBuilding(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'buildings_tenant_project_code_uq')) {
      throw new DomainError('BUILDING_CODE_TAKEN', 'Building code is already in use', 409);
    }
    throw error;
  }
}

export async function createFloor(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateFloorInput,
): Promise<FloorRecord> {
  const floorId = newId();
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      await loadBuilding(tx, tenantId, projectId, input.buildingId);
      await tx.insert(floors).values({
        id: floorId,
        tenantId,
        projectId,
        buildingId: input.buildingId,
        code: input.code,
        name: input.name,
        level: input.level ?? 0,
        elevation: input.elevation ?? null,
        area: input.area ?? null,
        sortOrder: input.sortOrder ?? 0,
        createdBy: userId,
        updatedBy: userId,
      });
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'floor.created',
        resourceType: 'floor',
        resourceId: floorId,
        after: { buildingId: input.buildingId, code: input.code, name: input.name },
      });
      return mapFloor(await loadFloor(tx, tenantId, projectId, floorId));
    });
  } catch (error) {
    if (isUniqueViolation(error, 'floors_tenant_building_code_uq')) {
      throw new DomainError(
        'FLOOR_CODE_TAKEN',
        'Floor code is already in use in this building',
        409,
      );
    }
    return rethrowParentViolation(error);
  }
}

export async function updateFloor(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  floorId: string,
  input: UpdateFloorInput,
): Promise<FloorRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      const before = await loadFloor(tx, tenantId, projectId, floorId);
      const values: Partial<typeof floors.$inferInsert> = { updatedBy: userId };
      if (input.code !== undefined) values.code = input.code;
      if (input.name !== undefined) values.name = input.name;
      if (input.level !== undefined) values.level = input.level;
      if (input.elevation !== undefined) values.elevation = input.elevation;
      if (input.area !== undefined) values.area = input.area;
      if (input.sortOrder !== undefined) values.sortOrder = input.sortOrder;

      const [after] = await tx
        .update(floors)
        .set(values)
        .where(
          and(
            eq(floors.tenantId, tenantId),
            eq(floors.projectId, projectId),
            eq(floors.id, floorId),
          ),
        )
        .returning();
      if (!after) {
        throw new DomainError('FLOOR_NOT_FOUND', 'Floor not found', 404);
      }

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'floor.updated',
        resourceType: 'floor',
        resourceId: floorId,
        before: mapFloor(before) as unknown as Record<string, unknown>,
        after: mapFloor(after) as unknown as Record<string, unknown>,
      });
      return mapFloor(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'floors_tenant_building_code_uq')) {
      throw new DomainError(
        'FLOOR_CODE_TAKEN',
        'Floor code is already in use in this building',
        409,
      );
    }
    throw error;
  }
}

export async function createZone(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateZoneInput,
): Promise<ZoneRecord> {
  const zoneId = newId();
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      await loadFloor(tx, tenantId, projectId, input.floorId);
      await tx.insert(zones).values({
        id: zoneId,
        tenantId,
        projectId,
        floorId: input.floorId,
        code: input.code,
        name: input.name,
        usage: input.usage ?? null,
        area: input.area ?? null,
        sortOrder: input.sortOrder ?? 0,
        createdBy: userId,
        updatedBy: userId,
      });
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'zone.created',
        resourceType: 'zone',
        resourceId: zoneId,
        after: { floorId: input.floorId, code: input.code, name: input.name },
      });
      return mapZone(await loadZone(tx, tenantId, projectId, zoneId));
    });
  } catch (error) {
    if (isUniqueViolation(error, 'zones_tenant_floor_code_uq')) {
      throw new DomainError('ZONE_CODE_TAKEN', 'Zone code is already in use on this floor', 409);
    }
    return rethrowParentViolation(error);
  }
}

export async function updateZone(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  zoneId: string,
  input: UpdateZoneInput,
): Promise<ZoneRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      const before = await loadZone(tx, tenantId, projectId, zoneId);
      const values: Partial<typeof zones.$inferInsert> = { updatedBy: userId };
      if (input.code !== undefined) values.code = input.code;
      if (input.name !== undefined) values.name = input.name;
      if (input.usage !== undefined) values.usage = input.usage;
      if (input.area !== undefined) values.area = input.area;
      if (input.sortOrder !== undefined) values.sortOrder = input.sortOrder;

      const [after] = await tx
        .update(zones)
        .set(values)
        .where(
          and(eq(zones.tenantId, tenantId), eq(zones.projectId, projectId), eq(zones.id, zoneId)),
        )
        .returning();
      if (!after) {
        throw new DomainError('ZONE_NOT_FOUND', 'Zone not found', 404);
      }

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'zone.updated',
        resourceType: 'zone',
        resourceId: zoneId,
        before: mapZone(before) as unknown as Record<string, unknown>,
        after: mapZone(after) as unknown as Record<string, unknown>,
      });
      return mapZone(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'zones_tenant_floor_code_uq')) {
      throw new DomainError('ZONE_CODE_TAKEN', 'Zone code is already in use on this floor', 409);
    }
    throw error;
  }
}

async function assertZoneOnFloor(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  floorId: string,
  zoneId: string,
): Promise<void> {
  const zone = await loadZone(tx, tenantId, projectId, zoneId);
  if (zone.floorId !== floorId) {
    throw new DomainError('ZONE_FLOOR_MISMATCH', 'Zone does not belong to the selected floor', 400);
  }
}

export async function createRoom(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateRoomInput,
): Promise<RoomRecord> {
  const roomId = newId();
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      await loadFloor(tx, tenantId, projectId, input.floorId);
      if (input.zoneId) {
        await assertZoneOnFloor(tx, tenantId, projectId, input.floorId, input.zoneId);
      }
      await tx.insert(rooms).values({
        id: roomId,
        tenantId,
        projectId,
        floorId: input.floorId,
        zoneId: input.zoneId ?? null,
        code: input.code,
        name: input.name,
        usage: input.usage ?? null,
        area: input.area ?? null,
        sortOrder: input.sortOrder ?? 0,
        createdBy: userId,
        updatedBy: userId,
      });
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'room.created',
        resourceType: 'room',
        resourceId: roomId,
        after: {
          floorId: input.floorId,
          zoneId: input.zoneId ?? null,
          code: input.code,
          name: input.name,
        },
      });
      return mapRoom(await loadRoom(tx, tenantId, projectId, roomId));
    });
  } catch (error) {
    if (isUniqueViolation(error, 'rooms_tenant_floor_code_uq')) {
      throw new DomainError('ROOM_CODE_TAKEN', 'Room code is already in use on this floor', 409);
    }
    return rethrowParentViolation(error);
  }
}

export async function updateRoom(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  roomId: string,
  input: UpdateRoomInput,
): Promise<RoomRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      const before = await loadRoom(tx, tenantId, projectId, roomId);
      if (input.zoneId) {
        await assertZoneOnFloor(tx, tenantId, projectId, before.floorId, input.zoneId);
      }

      const values: Partial<typeof rooms.$inferInsert> = { updatedBy: userId };
      if (input.zoneId !== undefined) values.zoneId = input.zoneId;
      if (input.code !== undefined) values.code = input.code;
      if (input.name !== undefined) values.name = input.name;
      if (input.usage !== undefined) values.usage = input.usage;
      if (input.area !== undefined) values.area = input.area;
      if (input.sortOrder !== undefined) values.sortOrder = input.sortOrder;

      const [after] = await tx
        .update(rooms)
        .set(values)
        .where(
          and(eq(rooms.tenantId, tenantId), eq(rooms.projectId, projectId), eq(rooms.id, roomId)),
        )
        .returning();
      if (!after) {
        throw new DomainError('ROOM_NOT_FOUND', 'Room not found', 404);
      }

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'room.updated',
        resourceType: 'room',
        resourceId: roomId,
        before: mapRoom(before) as unknown as Record<string, unknown>,
        after: mapRoom(after) as unknown as Record<string, unknown>,
      });
      return mapRoom(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'rooms_tenant_floor_code_uq')) {
      throw new DomainError('ROOM_CODE_TAKEN', 'Room code is already in use on this floor', 409);
    }
    throw error;
  }
}

export async function createLot(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateLotInput,
): Promise<LotRecord> {
  const lotId = newId();
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const project = await loadProjectRow(tx, tenantId, projectId);
      await tx.insert(lots).values({
        id: lotId,
        tenantId,
        projectId,
        code: input.code,
        name: input.name,
        category: input.category ?? null,
        description: input.description ?? null,
        budget: input.budget ?? null,
        currency: input.currency ?? project.currency,
        sortOrder: input.sortOrder ?? 0,
        createdBy: userId,
        updatedBy: userId,
      });
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'lot.created',
        resourceType: 'lot',
        resourceId: lotId,
        after: { code: input.code, name: input.name },
      });
      return mapLot(await loadLot(tx, tenantId, projectId, lotId));
    });
  } catch (error) {
    if (isUniqueViolation(error, 'lots_tenant_project_code_uq')) {
      throw new DomainError('LOT_CODE_TAKEN', 'Lot code is already in use', 409);
    }
    return rethrowParentViolation(error);
  }
}

export async function updateLot(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  lotId: string,
  input: UpdateLotInput,
): Promise<LotRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      const before = await loadLot(tx, tenantId, projectId, lotId);
      const values: Partial<typeof lots.$inferInsert> = { updatedBy: userId };
      if (input.code !== undefined) values.code = input.code;
      if (input.name !== undefined) values.name = input.name;
      if (input.category !== undefined) values.category = input.category;
      if (input.description !== undefined) values.description = input.description;
      if (input.budget !== undefined) values.budget = input.budget;
      if (input.currency !== undefined) values.currency = input.currency;
      if (input.sortOrder !== undefined) values.sortOrder = input.sortOrder;

      const [after] = await tx
        .update(lots)
        .set(values)
        .where(and(eq(lots.tenantId, tenantId), eq(lots.projectId, projectId), eq(lots.id, lotId)))
        .returning();
      if (!after) {
        throw new DomainError('LOT_NOT_FOUND', 'Lot not found', 404);
      }

      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'lot.updated',
        resourceType: 'lot',
        resourceId: lotId,
        before: mapLot(before) as unknown as Record<string, unknown>,
        after: mapLot(after) as unknown as Record<string, unknown>,
      });
      return mapLot(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'lots_tenant_project_code_uq')) {
      throw new DomainError('LOT_CODE_TAKEN', 'Lot code is already in use', 409);
    }
    throw error;
  }
}
