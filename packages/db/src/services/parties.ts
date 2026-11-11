import {
  DomainError,
  newId,
  type ContractStatus,
  type ContractType,
  type StakeholderType,
} from '@p01/shared';
import { and, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import type { AppTransaction, Database } from '../database';
import { contracts, stakeholders } from '../schema';
import { appendAudit } from './audit';
import { isUniqueViolation, loadProjectRow } from './projects';
import type { PageResult } from './pagination';

export interface CreateStakeholderInput {
  readonly code: string;
  readonly name: string;
  readonly type?: StakeholderType;
  readonly legalId?: string | null;
  readonly contactName?: string | null;
  readonly email?: string | null;
  readonly phone?: string | null;
  readonly address?: string | null;
  readonly notes?: string | null;
  readonly isActive?: boolean;
}

export interface UpdateStakeholderInput {
  readonly code?: string;
  readonly name?: string;
  readonly type?: StakeholderType;
  readonly legalId?: string | null;
  readonly contactName?: string | null;
  readonly email?: string | null;
  readonly phone?: string | null;
  readonly address?: string | null;
  readonly notes?: string | null;
  readonly isActive?: boolean;
}

export interface CreateContractInput {
  readonly stakeholderId: string;
  readonly reference: string;
  readonly title: string;
  readonly type?: ContractType;
  readonly amount: string;
  readonly currency: string;
  readonly startDate: Date;
  readonly endDate?: Date | null;
  readonly signedAt?: Date | null;
  readonly status?: ContractStatus;
  readonly notes?: string | null;
}

export interface UpdateContractInput {
  readonly stakeholderId?: string;
  readonly reference?: string;
  readonly title?: string;
  readonly type?: ContractType;
  readonly amount?: string;
  readonly currency?: string;
  readonly startDate?: Date;
  readonly endDate?: Date | null;
  readonly signedAt?: Date | null;
  readonly status?: ContractStatus;
  readonly notes?: string | null;
}

export interface StakeholderRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly code: string;
  readonly name: string;
  readonly type: StakeholderType;
  readonly legalId: string | null;
  readonly contactName: string | null;
  readonly email: string | null;
  readonly phone: string | null;
  readonly address: string | null;
  readonly notes: string | null;
  readonly isActive: boolean;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ContractRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string;
  readonly stakeholderId: string;
  readonly reference: string;
  readonly title: string;
  readonly type: ContractType;
  readonly amount: string;
  readonly currency: string;
  readonly startDate: string;
  readonly endDate: string | null;
  readonly signedAt: string | null;
  readonly status: ContractStatus;
  readonly notes: string | null;
  readonly createdBy: string | null;
  readonly updatedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ListStakeholdersOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly search?: string;
  readonly type?: StakeholderType;
  readonly active?: boolean;
}

export interface ListContractsOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly search?: string;
  readonly status?: ContractStatus;
  readonly type?: ContractType;
  readonly stakeholderId?: string;
}

type StakeholderRow = typeof stakeholders.$inferSelect;
type ContractRow = typeof contracts.$inferSelect;

function mapStakeholder(row: StakeholderRow): StakeholderRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    code: row.code,
    name: row.name,
    type: row.type,
    legalId: row.legalId,
    contactName: row.contactName,
    email: row.email,
    phone: row.phone,
    address: row.address,
    notes: row.notes,
    isActive: row.isActive,
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapContract(row: ContractRow): ContractRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    stakeholderId: row.stakeholderId,
    reference: row.reference,
    title: row.title,
    type: row.type,
    amount: row.amount,
    currency: row.currency,
    startDate: row.startDate.toISOString(),
    endDate: row.endDate?.toISOString() ?? null,
    signedAt: row.signedAt?.toISOString() ?? null,
    status: row.status,
    notes: row.notes,
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function loadStakeholderRow(
  tx: AppTransaction,
  tenantId: string,
  stakeholderId: string,
): Promise<StakeholderRow> {
  const [row] = await tx
    .select()
    .from(stakeholders)
    .where(
      and(
        eq(stakeholders.tenantId, tenantId),
        eq(stakeholders.id, stakeholderId),
        isNull(stakeholders.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('STAKEHOLDER_NOT_FOUND', 'Stakeholder not found', 404);
  }
  return row;
}

export async function loadContractRow(
  tx: AppTransaction,
  tenantId: string,
  projectId: string,
  contractId: string,
): Promise<ContractRow> {
  const [row] = await tx
    .select()
    .from(contracts)
    .where(
      and(
        eq(contracts.tenantId, tenantId),
        eq(contracts.projectId, projectId),
        eq(contracts.id, contractId),
        isNull(contracts.deletedAt),
      ),
    )
    .limit(1);
  if (!row) {
    throw new DomainError('CONTRACT_NOT_FOUND', 'Contract not found', 404);
  }
  return row;
}

export async function listStakeholders(
  db: Database,
  tenantId: string,
  userId: string,
  options: ListStakeholdersOptions,
): Promise<PageResult<StakeholderRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const conditions = [eq(stakeholders.tenantId, tenantId), isNull(stakeholders.deletedAt)];
    if (options.type) {
      conditions.push(eq(stakeholders.type, options.type));
    }
    if (options.active !== undefined) {
      conditions.push(eq(stakeholders.isActive, options.active));
    }
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(
        ilike(stakeholders.code, pattern),
        ilike(stakeholders.name, pattern),
        ilike(stakeholders.contactName, pattern),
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
        .from(stakeholders)
        .where(where)
        .orderBy(stakeholders.name, stakeholders.id)
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(stakeholders)
        .where(where),
    ]);
    return {
      items: rows.map(mapStakeholder),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function getStakeholder(
  db: Database,
  tenantId: string,
  userId: string,
  stakeholderId: string,
): Promise<StakeholderRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const row = await loadStakeholderRow(tx, tenantId, stakeholderId);
    return mapStakeholder(row);
  });
}

export async function createStakeholder(
  db: Database,
  tenantId: string,
  userId: string,
  input: CreateStakeholderInput,
): Promise<StakeholderRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const stakeholderId = newId();
      await tx.insert(stakeholders).values({
        id: stakeholderId,
        tenantId,
        code: input.code,
        name: input.name,
        type: input.type ?? 'contractor',
        legalId: input.legalId ?? null,
        contactName: input.contactName ?? null,
        email: input.email ?? null,
        phone: input.phone ?? null,
        address: input.address ?? null,
        notes: input.notes ?? null,
        isActive: input.isActive ?? true,
        createdBy: userId,
        updatedBy: userId,
      });
      const row = await loadStakeholderRow(tx, tenantId, stakeholderId);
      await appendAudit(tx, {
        tenantId,
        actorUserId: userId,
        action: 'stakeholder.created',
        resourceType: 'stakeholder',
        resourceId: stakeholderId,
        after: { code: input.code, name: input.name, type: input.type ?? 'contractor' },
      });
      return mapStakeholder(row);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'stakeholders_tenant_code_uq')) {
      throw new DomainError('STAKEHOLDER_CODE_TAKEN', 'Stakeholder code is already in use', 409);
    }
    throw error;
  }
}

export async function updateStakeholder(
  db: Database,
  tenantId: string,
  userId: string,
  stakeholderId: string,
  input: UpdateStakeholderInput,
): Promise<StakeholderRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const before = await loadStakeholderRow(tx, tenantId, stakeholderId);
      const values: Partial<typeof stakeholders.$inferInsert> = { updatedBy: userId };
      if (input.code !== undefined) values.code = input.code;
      if (input.name !== undefined) values.name = input.name;
      if (input.type !== undefined) values.type = input.type;
      if (input.legalId !== undefined) values.legalId = input.legalId;
      if (input.contactName !== undefined) values.contactName = input.contactName;
      if (input.email !== undefined) values.email = input.email;
      if (input.phone !== undefined) values.phone = input.phone;
      if (input.address !== undefined) values.address = input.address;
      if (input.notes !== undefined) values.notes = input.notes;
      if (input.isActive !== undefined) values.isActive = input.isActive;

      const [after] = await tx
        .update(stakeholders)
        .set(values)
        .where(and(eq(stakeholders.tenantId, tenantId), eq(stakeholders.id, stakeholderId)))
        .returning();
      if (!after) {
        throw new DomainError('STAKEHOLDER_NOT_FOUND', 'Stakeholder not found', 404);
      }
      await appendAudit(tx, {
        tenantId,
        actorUserId: userId,
        action: 'stakeholder.updated',
        resourceType: 'stakeholder',
        resourceId: stakeholderId,
        before: { code: before.code, name: before.name, isActive: before.isActive },
        after: { code: after.code, name: after.name, isActive: after.isActive },
      });
      return mapStakeholder(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'stakeholders_tenant_code_uq')) {
      throw new DomainError('STAKEHOLDER_CODE_TAKEN', 'Stakeholder code is already in use', 409);
    }
    throw error;
  }
}

export async function listContracts(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  options: ListContractsOptions,
): Promise<PageResult<ContractRecord>> {
  return db.withTenant(tenantId, userId, async (tx) => {
    await loadProjectRow(tx, tenantId, projectId);
    const conditions = [
      eq(contracts.tenantId, tenantId),
      eq(contracts.projectId, projectId),
      isNull(contracts.deletedAt),
    ];
    if (options.status) {
      conditions.push(eq(contracts.status, options.status));
    }
    if (options.type) {
      conditions.push(eq(contracts.type, options.type));
    }
    if (options.stakeholderId) {
      conditions.push(eq(contracts.stakeholderId, options.stakeholderId));
    }
    if (options.search) {
      const pattern = `%${options.search}%`;
      const search = or(ilike(contracts.reference, pattern), ilike(contracts.title, pattern));
      if (search) {
        conditions.push(search);
      }
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(contracts)
        .where(where)
        .orderBy(desc(contracts.startDate), contracts.id)
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(contracts)
        .where(where),
    ]);
    return {
      items: rows.map(mapContract),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function getContract(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  contractId: string,
): Promise<ContractRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const row = await loadContractRow(tx, tenantId, projectId, contractId);
    return mapContract(row);
  });
}

export async function createContract(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: CreateContractInput,
): Promise<ContractRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      await loadProjectRow(tx, tenantId, projectId);
      await loadStakeholderRow(tx, tenantId, input.stakeholderId);
      const contractId = newId();
      await tx.insert(contracts).values({
        id: contractId,
        tenantId,
        projectId,
        stakeholderId: input.stakeholderId,
        reference: input.reference,
        title: input.title,
        type: input.type ?? 'works',
        amount: input.amount,
        currency: input.currency,
        startDate: input.startDate,
        endDate: input.endDate ?? null,
        signedAt: input.signedAt ?? null,
        status: input.status ?? 'draft',
        notes: input.notes ?? null,
        createdBy: userId,
        updatedBy: userId,
      });
      const row = await loadContractRow(tx, tenantId, projectId, contractId);
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'contract.created',
        resourceType: 'contract',
        resourceId: contractId,
        after: {
          reference: input.reference,
          title: input.title,
          amount: input.amount,
          currency: input.currency,
          status: input.status ?? 'draft',
        },
      });
      return mapContract(row);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'contracts_tenant_project_reference_uq')) {
      throw new DomainError(
        'CONTRACT_REFERENCE_TAKEN',
        'Contract reference is already in use',
        409,
      );
    }
    throw error;
  }
}

export async function updateContract(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  contractId: string,
  input: UpdateContractInput,
): Promise<ContractRecord> {
  try {
    return await db.withTenant(tenantId, userId, async (tx) => {
      const before = await loadContractRow(tx, tenantId, projectId, contractId);
      if (input.stakeholderId) {
        await loadStakeholderRow(tx, tenantId, input.stakeholderId);
      }
      const values: Partial<typeof contracts.$inferInsert> = { updatedBy: userId };
      if (input.stakeholderId !== undefined) values.stakeholderId = input.stakeholderId;
      if (input.reference !== undefined) values.reference = input.reference;
      if (input.title !== undefined) values.title = input.title;
      if (input.type !== undefined) values.type = input.type;
      if (input.amount !== undefined) values.amount = input.amount;
      if (input.currency !== undefined) values.currency = input.currency;
      if (input.startDate !== undefined) values.startDate = input.startDate;
      if (input.endDate !== undefined) values.endDate = input.endDate;
      if (input.signedAt !== undefined) values.signedAt = input.signedAt;
      if (input.status !== undefined) values.status = input.status;
      if (input.notes !== undefined) values.notes = input.notes;

      const [after] = await tx
        .update(contracts)
        .set(values)
        .where(and(eq(contracts.tenantId, tenantId), eq(contracts.id, contractId)))
        .returning();
      if (!after) {
        throw new DomainError('CONTRACT_NOT_FOUND', 'Contract not found', 404);
      }
      await appendAudit(tx, {
        tenantId,
        projectId,
        actorUserId: userId,
        action: 'contract.updated',
        resourceType: 'contract',
        resourceId: contractId,
        before: { amount: before.amount, status: before.status },
        after: { amount: after.amount, status: after.status },
      });
      return mapContract(after);
    });
  } catch (error) {
    if (isUniqueViolation(error, 'contracts_tenant_project_reference_uq')) {
      throw new DomainError(
        'CONTRACT_REFERENCE_TAKEN',
        'Contract reference is already in use',
        409,
      );
    }
    throw error;
  }
}
