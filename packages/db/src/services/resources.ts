import {
  DomainError,
  newId,
  type EquipmentOwnership,
  type EquipmentStatus,
  type MaterialUnit,
  type StockMovementType,
  type WorkforceStatus,
} from '@p01/shared';
import { and, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import type { AppTransaction, Database } from '../database';
import { equipment, materials, stockItems, stockMovements, workforceAssignments } from '../schema';
import { appendAudit } from './audit';
import { isUniqueViolation, loadProjectRow } from './projects';
import type { PageResult } from './pagination';

const SCALE = 10_000n;

function toUnits(value: string): bigint {
  const trimmed = value.trim();
  const negative = trimmed.startsWith('-');
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  const [whole = '0', fraction = ''] = unsigned.split('.');
  const units = BigInt(whole || '0') * SCALE + BigInt(fraction.padEnd(4, '0').slice(0, 4) || '0');
  return negative ? -units : units;
}

function fromUnits(units: bigint): string {
  const negative = units < 0n;
  const absolute = negative ? -units : units;
  const whole = absolute / SCALE;
  const fraction = (absolute % SCALE).toString().padStart(4, '0');
  return `${negative ? '-' : ''}${whole}.${fraction}`;
}

export interface CreateMaterialInput {
  readonly code: string;
  readonly name: string;
  readonly unit: MaterialUnit;
  readonly specification?: string | null;
  readonly unitCost?: string;
  readonly currency: string;
}

export interface UpdateMaterialInput {
  readonly code?: string;
  readonly name?: string;
  readonly unit?: MaterialUnit;
  readonly specification?: string | null;
  readonly unitCost?: string;
  readonly currency?: string;
}

export interface CreateStockItemInput {
  readonly materialId: string;
  readonly location?: string | null;
  readonly quantity?: string;
  readonly minQuantity?: string;
}

export interface UpdateStockItemInput {
  readonly location?: string | null;
  readonly minQuantity?: string;
}

export interface CreateStockMovementInput {
  readonly type: StockMovementType;
  readonly quantity: string;
  readonly reference?: string | null;
  readonly occurredAt: Date;
  readonly notes?: string | null;
}

export interface CreateEquipmentInput {
  readonly code: string;
  readonly name: string;
  readonly category?: string | null;
  readonly status?: EquipmentStatus;
  readonly ownership?: EquipmentOwnership;
  readonly location?: string | null;
  readonly dailyCost?: string;
  readonly currency: string;
  readonly notes?: string | null;
}

export interface UpdateEquipmentInput {
  readonly code?: string;
  readonly name?: string;
  readonly category?: string | null;
  readonly status?: EquipmentStatus;
  readonly ownership?: EquipmentOwnership;
  readonly location?: string | null;
  readonly dailyCost?: string;
  readonly currency?: string;
  readonly notes?: string | null;
}

export interface CreateWorkforceInput {
  readonly stakeholderId?: string | null;
  readonly name: string;
  readonly role?: string | null;
  readonly headcount: number;
  readonly startDate: Date;
  readonly endDate?: Date | null;
  readonly status?: WorkforceStatus;
  readonly notes?: string | null;
}

export interface UpdateWorkforceInput {
  readonly stakeholderId?: string | null;
  readonly name?: string;
  readonly role?: string | null;
  readonly headcount?: number;
  readonly startDate?: Date;
  readonly endDate?: Date | null;
  readonly status?: WorkforceStatus;
  readonly notes?: string | null;
}

export interface MaterialRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly code: string;
  readonly name: string;
  readonly unit: string;
  readonly specification: string | null;
  readonly unitCost: string;
  readonly currency: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface StockItemRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly materialId: string;
  readonly materialCode: string;
  readonly materialName: string;
  readonly materialUnit: string;
  readonly location: string | null;
  readonly quantity: string;
  readonly minQuantity: string;
  readonly belowMinimum: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface StockMovementRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly stockItemId: string;
  readonly type: StockMovementType;
  readonly quantity: string;
  readonly reference: string | null;
  readonly occurredAt: string;
  readonly notes: string | null;
  readonly createdAt: string;
}

export interface EquipmentRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly code: string;
  readonly name: string;
  readonly category: string | null;
  readonly status: EquipmentStatus;
  readonly ownership: EquipmentOwnership;
  readonly location: string | null;
  readonly dailyCost: string;
  readonly currency: string;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface WorkforceRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly stakeholderId: string | null;
  readonly name: string;
  readonly role: string | null;
  readonly headcount: number;
  readonly startDate: string;
  readonly endDate: string | null;
  readonly status: WorkforceStatus;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

type MaterialRow = typeof materials.$inferSelect;
type StockItemRow = typeof stockItems.$inferSelect;
type StockMovementRow = typeof stockMovements.$inferSelect;
type EquipmentRow = typeof equipment.$inferSelect;
type WorkforceRow = typeof workforceAssignments.$inferSelect;

function mapMaterial(row: MaterialRow): MaterialRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    code: row.code,
    name: row.name,
    unit: row.unit,
    specification: row.specification,
    unitCost: row.unitCost,
    currency: row.currency,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapStockItem(
  row: StockItemRow,
  material: { code: string; name: string; unit: string },
): StockItemRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    materialId: row.materialId,
    materialCode: material.code,
    materialName: material.name,
    materialUnit: material.unit,
    location: row.location,
    quantity: row.quantity,
    minQuantity: row.minQuantity,
    belowMinimum: toUnits(row.quantity) < toUnits(row.minQuantity),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapStockMovement(row: StockMovementRow): StockMovementRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    stockItemId: row.stockItemId,
    type: row.type,
    quantity: row.quantity,
    reference: row.reference,
    occurredAt: row.occurredAt.toISOString(),
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapEquipment(row: EquipmentRow): EquipmentRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    code: row.code,
    name: row.name,
    category: row.category,
    status: row.status,
    ownership: row.ownership,
    location: row.location,
    dailyCost: row.dailyCost,
    currency: row.currency,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapWorkforce(row: WorkforceRow): WorkforceRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    stakeholderId: row.stakeholderId,
    name: row.name,
    role: row.role,
    headcount: row.headcount,
    startDate: row.startDate.toISOString(),
    endDate: row.endDate?.toISOString() ?? null,
    status: row.status,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function loadMaterialRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  materialId: string,
): Promise<MaterialRow> {
  const [row] = await tx
    .select()
    .from(materials)
    .where(
      and(
        eq(materials.tenantId, tenantId),
        eq(materials.projectId, projectId),
        eq(materials.id, materialId),
        isNull(materials.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('MATERIAL_NOT_FOUND', 'Material not found', 404);
  }
  return row;
}

async function loadStockItemRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  stockItemId: string,
): Promise<StockItemRow> {
  const [row] = await tx
    .select()
    .from(stockItems)
    .where(
      and(
        eq(stockItems.tenantId, tenantId),
        eq(stockItems.projectId, projectId),
        eq(stockItems.id, stockItemId),
        isNull(stockItems.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('STOCK_ITEM_NOT_FOUND', 'Stock item not found', 404);
  }
  return row;
}

async function loadEquipmentRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  equipmentId: string,
): Promise<EquipmentRow> {
  const [row] = await tx
    .select()
    .from(equipment)
    .where(
      and(
        eq(equipment.tenantId, tenantId),
        eq(equipment.projectId, projectId),
        eq(equipment.id, equipmentId),
        isNull(equipment.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('EQUIPMENT_NOT_FOUND', 'Equipment not found', 404);
  }
  return row;
}

async function loadWorkforceRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  workforceId: string,
): Promise<WorkforceRow> {
  const [row] = await tx
    .select()
    .from(workforceAssignments)
    .where(
      and(
        eq(workforceAssignments.tenantId, tenantId),
        eq(workforceAssignments.projectId, projectId),
        eq(workforceAssignments.id, workforceId),
        isNull(workforceAssignments.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('WORKFORCE_NOT_FOUND', 'Workforce assignment not found', 404);
  }
  return row;
}

export async function listMaterials(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: { page: number; pageSize: number; search?: string },
): Promise<PageResult<MaterialRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(materials.tenantId, tenantId),
      eq(materials.projectId, projectId),
      isNull(materials.deletedAt),
    ];
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(ilike(materials.code, pattern), ilike(materials.name, pattern));
      if (search) {
        conditions.push(search);
      }
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(materials)
        .where(where)
        .orderBy(materials.name, materials.id)
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(materials)
        .where(where),
    ]);
    return {
      items: rows.map(mapMaterial),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function createMaterial(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateMaterialInput,
): Promise<MaterialRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      const materialId = newId();
      await tx.insert(materials).values({
        id: materialId,
        tenantId,
        projectId,
        code: input.code,
        name: input.name,
        unit: input.unit,
        specification: input.specification ?? null,
        unitCost: input.unitCost ?? '0',
        currency: input.currency,
        createdBy: userId,
        updatedBy: userId,
      });
      const row = await loadMaterialRow(tx, tenantId, projectId, materialId);
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'material.created',
        resourceType: 'material',
        resourceId: materialId,
        after: { code: input.code, name: input.name, unit: input.unit },
      });
      return mapMaterial(row);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'materials_tenant_project_code_uq')) {
      throw new DomainError('MATERIAL_CODE_TAKEN', 'Material code is already in use', 409);
    }
    throw error;
  }
}

export async function updateMaterial(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  materialId: string,
  input: UpdateMaterialInput,
): Promise<MaterialRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const before = await loadMaterialRow(tx, tenantId, projectId, materialId);
      const values: Partial<typeof materials.$inferInsert> = { updatedBy: userId };
      if (input.code !== undefined) values.code = input.code;
      if (input.name !== undefined) values.name = input.name;
      if (input.unit !== undefined) values.unit = input.unit;
      if (input.specification !== undefined) values.specification = input.specification;
      if (input.unitCost !== undefined) values.unitCost = input.unitCost;
      if (input.currency !== undefined) values.currency = input.currency;
      const [after] = await tx
        .update(materials)
        .set(values)
        .where(and(eq(materials.tenantId, tenantId), eq(materials.id, materialId)))
        .returning();
      if (!after) {
        throw new DomainError('MATERIAL_NOT_FOUND', 'Material not found', 404);
      }
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'material.updated',
        resourceType: 'material',
        resourceId: materialId,
        before: { name: before.name, unitCost: before.unitCost },
        after: { name: after.name, unitCost: after.unitCost },
      });
      return mapMaterial(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'materials_tenant_project_code_uq')) {
      throw new DomainError('MATERIAL_CODE_TAKEN', 'Material code is already in use', 409);
    }
    throw error;
  }
}

export async function listStockItems(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: { page: number; pageSize: number; search?: string; belowMinimum?: boolean },
): Promise<PageResult<StockItemRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(stockItems.tenantId, tenantId),
      eq(stockItems.projectId, projectId),
      isNull(stockItems.deletedAt),
    ];
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(ilike(materials.code, pattern), ilike(materials.name, pattern));
      if (search) {
        conditions.push(search);
      }
    }
    if (options.belowMinimum) {
      conditions.push(sql`${stockItems.quantity} < ${stockItems.minQuantity}`);
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select({ item: stockItems, material: materials })
        .from(stockItems)
        .innerJoin(
          materials,
          and(
            eq(materials.tenantId, stockItems.tenantId),
            eq(materials.projectId, stockItems.projectId),
            eq(materials.id, stockItems.materialId),
          ),
        )
        .where(where)
        .orderBy(materials.name, stockItems.id)
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(stockItems)
        .innerJoin(
          materials,
          and(
            eq(materials.tenantId, stockItems.tenantId),
            eq(materials.projectId, stockItems.projectId),
            eq(materials.id, stockItems.materialId),
          ),
        )
        .where(where),
    ]);
    return {
      items: rows.map((row) =>
        mapStockItem(row.item, {
          code: row.material.code,
          name: row.material.name,
          unit: row.material.unit,
        }),
      ),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function createStockItem(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateStockItemInput,
): Promise<StockItemRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      const material = await loadMaterialRow(tx, tenantId, projectId, input.materialId);
      const stockItemId = newId();
      await tx.insert(stockItems).values({
        id: stockItemId,
        tenantId,
        projectId,
        materialId: input.materialId,
        location: input.location ?? null,
        quantity: input.quantity ?? '0',
        minQuantity: input.minQuantity ?? '0',
        createdBy: userId,
        updatedBy: userId,
      });
      const row = await loadStockItemRow(tx, tenantId, projectId, stockItemId);
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'stock_item.created',
        resourceType: 'stock_item',
        resourceId: stockItemId,
        after: { materialId: input.materialId, quantity: input.quantity ?? '0' },
      });
      return mapStockItem(row, material);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'stock_items_tenant_project_material_uq')) {
      throw new DomainError(
        'STOCK_ITEM_EXISTS',
        'A stock item already exists for this material',
        409,
      );
    }
    throw error;
  }
}

export async function updateStockItem(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  stockItemId: string,
  input: UpdateStockItemInput,
): Promise<StockItemRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadStockItemRow(tx, tenantId, projectId, stockItemId);
    const material = await loadMaterialRow(tx, tenantId, projectId, before.materialId);
    const values: Partial<typeof stockItems.$inferInsert> = { updatedBy: userId };
    if (input.location !== undefined) values.location = input.location;
    if (input.minQuantity !== undefined) values.minQuantity = input.minQuantity;
    const [after] = await tx
      .update(stockItems)
      .set(values)
      .where(and(eq(stockItems.tenantId, tenantId), eq(stockItems.id, stockItemId)))
      .returning();
    if (!after) {
      throw new DomainError('STOCK_ITEM_NOT_FOUND', 'Stock item not found', 404);
    }
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'stock_item.updated',
      resourceType: 'stock_item',
      resourceId: stockItemId,
      before: { location: before.location, minQuantity: before.minQuantity },
      after: { location: after.location, minQuantity: after.minQuantity },
    });
    return mapStockItem(after, material);
  });
}

export async function listStockMovements(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  stockItemId: string,
  options: { page: number; pageSize: number; type?: StockMovementType },
): Promise<PageResult<StockMovementRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadStockItemRow(tx, tenantId, projectId, stockItemId);
    const conditions = [
      eq(stockMovements.tenantId, tenantId),
      eq(stockMovements.projectId, projectId),
      eq(stockMovements.stockItemId, stockItemId),
    ];
    if (options.type) {
      conditions.push(eq(stockMovements.type, options.type));
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(stockMovements)
        .where(where)
        .orderBy(desc(stockMovements.occurredAt), stockMovements.id)
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(stockMovements)
        .where(where),
    ]);
    return {
      items: rows.map(mapStockMovement),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

/**
 * Records a stock movement and applies it to the stock item in the same transaction.
 * `in` increases the quantity, `out` and `waste` decrease it, and `adjustment` sets the
 * quantity to the counted value (stocktake correction).
 */
export async function createStockMovement(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  stockItemId: string,
  input: CreateStockMovementInput,
): Promise<StockMovementRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadStockItemRow(tx, tenantId, projectId, stockItemId);
    const current = toUnits(before.quantity);
    const quantity = toUnits(input.quantity);
    let next: bigint;
    switch (input.type) {
      case 'in':
        next = current + quantity;
        break;
      case 'out':
      case 'waste':
        next = current - quantity;
        break;
      case 'adjustment':
        next = quantity;
        break;
    }
    if (next < 0n) {
      throw new DomainError(
        'STOCK_INSUFFICIENT',
        'The stock item does not hold enough quantity for this movement',
        409,
      );
    }
    const movementId = newId();
    await tx.insert(stockMovements).values({
      id: movementId,
      tenantId,
      projectId,
      stockItemId,
      type: input.type,
      quantity: input.quantity,
      reference: input.reference ?? null,
      occurredAt: input.occurredAt,
      notes: input.notes ?? null,
      createdBy: userId,
      updatedBy: userId,
    });
    await tx
      .update(stockItems)
      .set({ quantity: fromUnits(next), updatedBy: userId })
      .where(and(eq(stockItems.tenantId, tenantId), eq(stockItems.id, stockItemId)));
    const [row] = await tx
      .select()
      .from(stockMovements)
      .where(eq(stockMovements.id, movementId))
      .limit(1);
    if (!row) {
      throw new DomainError('STOCK_ITEM_NOT_FOUND', 'Stock movement not found', 404);
    }
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'stock_movement.created',
      resourceType: 'stock_movement',
      resourceId: movementId,
      before: { quantity: before.quantity },
      after: { quantity: fromUnits(next), type: input.type, movement: input.quantity },
    });
    return mapStockMovement(row);
  });
}

export async function listEquipment(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: { page: number; pageSize: number; search?: string; status?: EquipmentStatus },
): Promise<PageResult<EquipmentRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(equipment.tenantId, tenantId),
      eq(equipment.projectId, projectId),
      isNull(equipment.deletedAt),
    ];
    if (options.status) {
      conditions.push(eq(equipment.status, options.status));
    }
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(ilike(equipment.code, pattern), ilike(equipment.name, pattern));
      if (search) {
        conditions.push(search);
      }
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(equipment)
        .where(where)
        .orderBy(equipment.name, equipment.id)
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(equipment)
        .where(where),
    ]);
    return {
      items: rows.map(mapEquipment),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function createEquipment(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateEquipmentInput,
): Promise<EquipmentRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      const equipmentId = newId();
      await tx.insert(equipment).values({
        id: equipmentId,
        tenantId,
        projectId,
        code: input.code,
        name: input.name,
        category: input.category ?? null,
        status: input.status ?? 'available',
        ownership: input.ownership ?? 'owned',
        location: input.location ?? null,
        dailyCost: input.dailyCost ?? '0',
        currency: input.currency,
        notes: input.notes ?? null,
        createdBy: userId,
        updatedBy: userId,
      });
      const row = await loadEquipmentRow(tx, tenantId, projectId, equipmentId);
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'equipment.created',
        resourceType: 'equipment',
        resourceId: equipmentId,
        after: { code: input.code, name: input.name, status: input.status ?? 'available' },
      });
      return mapEquipment(row);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'equipment_tenant_project_code_uq')) {
      throw new DomainError('EQUIPMENT_CODE_TAKEN', 'Equipment code is already in use', 409);
    }
    throw error;
  }
}

export async function updateEquipment(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  equipmentId: string,
  input: UpdateEquipmentInput,
): Promise<EquipmentRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const before = await loadEquipmentRow(tx, tenantId, projectId, equipmentId);
      const values: Partial<typeof equipment.$inferInsert> = { updatedBy: userId };
      if (input.code !== undefined) values.code = input.code;
      if (input.name !== undefined) values.name = input.name;
      if (input.category !== undefined) values.category = input.category;
      if (input.status !== undefined) values.status = input.status;
      if (input.ownership !== undefined) values.ownership = input.ownership;
      if (input.location !== undefined) values.location = input.location;
      if (input.dailyCost !== undefined) values.dailyCost = input.dailyCost;
      if (input.currency !== undefined) values.currency = input.currency;
      if (input.notes !== undefined) values.notes = input.notes;
      const [after] = await tx
        .update(equipment)
        .set(values)
        .where(and(eq(equipment.tenantId, tenantId), eq(equipment.id, equipmentId)))
        .returning();
      if (!after) {
        throw new DomainError('EQUIPMENT_NOT_FOUND', 'Equipment not found', 404);
      }
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'equipment.updated',
        resourceType: 'equipment',
        resourceId: equipmentId,
        before: { status: before.status, dailyCost: before.dailyCost },
        after: { status: after.status, dailyCost: after.dailyCost },
      });
      return mapEquipment(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'equipment_tenant_project_code_uq')) {
      throw new DomainError('EQUIPMENT_CODE_TAKEN', 'Equipment code is already in use', 409);
    }
    throw error;
  }
}

export async function listWorkforce(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: { page: number; pageSize: number; search?: string; status?: WorkforceStatus },
): Promise<PageResult<WorkforceRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(workforceAssignments.tenantId, tenantId),
      eq(workforceAssignments.projectId, projectId),
      isNull(workforceAssignments.deletedAt),
    ];
    if (options.status) {
      conditions.push(eq(workforceAssignments.status, options.status));
    }
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(
        ilike(workforceAssignments.name, pattern),
        ilike(workforceAssignments.role, pattern),
      );
      if (search) {
        conditions.push(search);
      }
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(workforceAssignments)
        .where(where)
        .orderBy(workforceAssignments.startDate, workforceAssignments.id)
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(workforceAssignments)
        .where(where),
    ]);
    return {
      items: rows.map(mapWorkforce),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function createWorkforce(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateWorkforceInput,
): Promise<WorkforceRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const workforceId = newId();
    await tx.insert(workforceAssignments).values({
      id: workforceId,
      tenantId,
      projectId,
      stakeholderId: input.stakeholderId ?? null,
      name: input.name,
      role: input.role ?? null,
      headcount: input.headcount,
      startDate: input.startDate,
      endDate: input.endDate ?? null,
      status: input.status ?? 'planned',
      notes: input.notes ?? null,
      createdBy: userId,
      updatedBy: userId,
    });
    const row = await loadWorkforceRow(tx, tenantId, projectId, workforceId);
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'workforce.created',
      resourceType: 'workforce',
      resourceId: workforceId,
      after: {
        name: input.name,
        headcount: input.headcount,
        status: input.status ?? 'planned',
      },
    });
    return mapWorkforce(row);
  });
}

export async function updateWorkforce(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  workforceId: string,
  input: UpdateWorkforceInput,
): Promise<WorkforceRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const before = await loadWorkforceRow(tx, tenantId, projectId, workforceId);
    const values: Partial<typeof workforceAssignments.$inferInsert> = { updatedBy: userId };
    if (input.stakeholderId !== undefined) values.stakeholderId = input.stakeholderId;
    if (input.name !== undefined) values.name = input.name;
    if (input.role !== undefined) values.role = input.role;
    if (input.headcount !== undefined) values.headcount = input.headcount;
    if (input.startDate !== undefined) values.startDate = input.startDate;
    if (input.endDate !== undefined) values.endDate = input.endDate;
    if (input.status !== undefined) values.status = input.status;
    if (input.notes !== undefined) values.notes = input.notes;
    const [after] = await tx
      .update(workforceAssignments)
      .set(values)
      .where(
        and(eq(workforceAssignments.tenantId, tenantId), eq(workforceAssignments.id, workforceId)),
      )
      .returning();
    if (!after) {
      throw new DomainError('WORKFORCE_NOT_FOUND', 'Workforce assignment not found', 404);
    }
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'workforce.updated',
      resourceType: 'workforce',
      resourceId: workforceId,
      before: { headcount: before.headcount, status: before.status },
      after: { headcount: after.headcount, status: after.status },
    });
    return mapWorkforce(after);
  });
}
