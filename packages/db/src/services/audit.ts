import { redactRecord } from '@p01/shared';
import { desc, eq, sql } from 'drizzle-orm';
import type { AppTransaction, Database } from '../database';
import { auditLog } from '../schema';

export interface AuditEventInput {
  readonly tenantId: string | null;
  readonly projectId?: string | null;
  readonly actorUserId: string | null;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string;
  readonly before?: Record<string, unknown> | null;
  readonly after?: Record<string, unknown> | null;
  readonly ip?: string | null;
  readonly userAgent?: string | null;
}

function toJson(value: Record<string, unknown> | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return JSON.stringify(redactRecord(value));
}

export async function appendAudit(tx: AppTransaction, event: AuditEventInput): Promise<string> {
  const result = await tx.execute(sql`
    select app.append_audit(
      ${event.tenantId}::uuid,
      ${event.projectId ?? null}::uuid,
      ${event.actorUserId}::uuid,
      ${event.action},
      ${event.resourceType},
      ${event.resourceId},
      ${toJson(event.before)}::jsonb,
      ${toJson(event.after)}::jsonb,
      ${event.ip ?? null},
      ${event.userAgent ?? null}
    ) as id
  `);
  const row = result.rows[0] as { id: string } | undefined;
  if (!row) {
    throw new Error('Audit entry was not created');
  }
  return row.id;
}

export interface AuditEntryRecord {
  readonly id: string;
  readonly tenantId: string | null;
  readonly projectId: string | null;
  readonly actorUserId: string | null;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string;
  readonly before: Record<string, unknown> | null;
  readonly after: Record<string, unknown> | null;
  readonly ip: string | null;
  readonly userAgent: string | null;
  readonly prevHash: string;
  readonly hash: string;
  readonly createdAt: string;
}

export interface ListAuditOptions {
  readonly page: number;
  readonly pageSize: number;
}

export interface AuditPage {
  readonly items: readonly AuditEntryRecord[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
}

export async function listAuditEntries(
  db: Database,
  tenantId: string,
  userId: string,
  options: ListAuditOptions,
): Promise<AuditPage> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const offset = (options.page - 1) * options.pageSize;
    const [rows, totalRows] = await Promise.all([
      tx
        .select()
        .from(auditLog)
        .where(eq(auditLog.tenantId, tenantId))
        .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(auditLog)
        .where(eq(auditLog.tenantId, tenantId)),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        tenantId: row.tenantId,
        projectId: row.projectId,
        actorUserId: row.actorUserId,
        action: row.action,
        resourceType: row.resourceType,
        resourceId: row.resourceId,
        before: row.before,
        after: row.after,
        ip: row.ip,
        userAgent: row.userAgent,
        prevHash: row.prevHash,
        hash: row.hash,
        createdAt: row.createdAt.toISOString(),
      })),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
    };
  });
}

export async function verifyAuditChain(
  db: Database,
  tenantId: string,
  userId: string,
): Promise<{ valid: boolean; brokenEntryId: string | null }> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const result = await tx.execute(sql`
      select app.verify_audit_chain(${tenantId}::uuid) as broken_id
    `);
    const row = result.rows[0] as { broken_id: string | null } | undefined;
    return {
      valid: !row?.broken_id,
      brokenEntryId: row?.broken_id ?? null,
    };
  });
}
