import { DomainError, newId, type NotificationSeverity } from '@p01/shared';
import { and, asc, desc, eq, gte, isNull, sql } from 'drizzle-orm';
import type { AppTransaction, Database } from '../database';
import { notifications } from '../schema';

export interface CreateNotificationInput {
  readonly tenantId: string;
  readonly userId: string;
  readonly projectId?: string | null;
  readonly type: string;
  readonly title?: string | null;
  readonly body?: string | null;
  readonly data?: Record<string, unknown>;
  readonly severity?: NotificationSeverity;
  readonly actorUserId?: string | null;
}

export interface NotificationRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string | null;
  readonly type: string;
  readonly title: string | null;
  readonly body: string | null;
  readonly data: Record<string, unknown>;
  readonly severity: NotificationSeverity;
  readonly readAt: string | null;
  readonly createdAt: string;
}

export interface ListNotificationsOptions {
  readonly page: number;
  readonly pageSize: number;
  readonly unreadOnly?: boolean;
}

export interface NotificationPage {
  readonly items: readonly NotificationRecord[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly unreadCount: number;
}

type NotificationRow = typeof notifications.$inferSelect;

function mapNotification(row: NotificationRow): NotificationRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    type: row.type,
    title: row.title,
    body: row.body,
    data: row.data,
    severity: row.severity,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function createNotification(
  tx: AppTransaction,
  input: CreateNotificationInput,
): Promise<string> {
  const notificationId = newId();
  await tx.insert(notifications).values({
    id: notificationId,
    tenantId: input.tenantId,
    userId: input.userId,
    projectId: input.projectId ?? null,
    type: input.type,
    title: input.title ?? null,
    body: input.body ?? null,
    data: input.data ?? {},
    severity: input.severity ?? 'info',
    createdBy: input.actorUserId ?? null,
    updatedBy: input.actorUserId ?? null,
  });
  return notificationId;
}

export async function listNotifications(
  db: Database,
  tenantId: string,
  userId: string,
  options: ListNotificationsOptions,
): Promise<NotificationPage> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const conditions = [eq(notifications.tenantId, tenantId), eq(notifications.userId, userId)];
    if (options.unreadOnly) {
      conditions.push(isNull(notifications.readAt));
    }
    const where = and(...conditions);
    const offset = (options.page - 1) * options.pageSize;

    const [rows, totalRows, unreadRows] = await Promise.all([
      tx
        .select()
        .from(notifications)
        .where(where)
        .orderBy(desc(notifications.createdAt), desc(notifications.id))
        .limit(options.pageSize)
        .offset(offset),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(notifications)
        .where(where),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(notifications)
        .where(
          and(
            eq(notifications.tenantId, tenantId),
            eq(notifications.userId, userId),
            isNull(notifications.readAt),
          ),
        ),
    ]);

    return {
      items: rows.map(mapNotification),
      page: options.page,
      pageSize: options.pageSize,
      total: totalRows[0]?.count ?? 0,
      unreadCount: unreadRows[0]?.count ?? 0,
    };
  });
}

export async function markNotificationRead(
  db: Database,
  tenantId: string,
  userId: string,
  notificationId: string,
): Promise<NotificationRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const now = new Date();
    const [updated] = await tx
      .update(notifications)
      .set({ readAt: now, updatedAt: now, updatedBy: userId })
      .where(
        and(
          eq(notifications.tenantId, tenantId),
          eq(notifications.userId, userId),
          eq(notifications.id, notificationId),
        ),
      )
      .returning();
    if (!updated) {
      throw new DomainError('NOTIFICATION_NOT_FOUND', 'Notification not found', 404);
    }
    return mapNotification(updated);
  });
}

export async function markAllNotificationsRead(
  db: Database,
  tenantId: string,
  userId: string,
): Promise<number> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const now = new Date();
    const updated = await tx
      .update(notifications)
      .set({ readAt: now, updatedAt: now, updatedBy: userId })
      .where(
        and(
          eq(notifications.tenantId, tenantId),
          eq(notifications.userId, userId),
          isNull(notifications.readAt),
        ),
      )
      .returning({ id: notifications.id });
    return updated.length;
  });
}

export async function listNotificationsSince(
  db: Database,
  tenantId: string,
  userId: string,
  since: Date,
  limit = 50,
): Promise<readonly NotificationRecord[]> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const rows = await tx
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.tenantId, tenantId),
          eq(notifications.userId, userId),
          gte(notifications.createdAt, since),
        ),
      )
      .orderBy(asc(notifications.createdAt), asc(notifications.id))
      .limit(limit);
    return rows.map(mapNotification);
  });
}
