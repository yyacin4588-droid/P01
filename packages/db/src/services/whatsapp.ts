import { DomainError, newId } from '@p01/shared';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Database } from '../database';
import { whatsappConfigs, whatsappMessages } from '../schema';
import { appendAudit } from './audit';

export type WhatsAppMessageStatus = (typeof whatsappMessages.$inferSelect)['status'];
export type WhatsAppDirection = (typeof whatsappMessages.$inferSelect)['direction'];

export interface WhatsAppConfigRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly phoneNumberId: string;
  readonly businessAccountId: string;
  readonly displayPhone: string;
  readonly accessTokenCiphertext: string;
  readonly templateNamespace: string | null;
  readonly isActive: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface UpsertWhatsAppConfigInput {
  readonly phoneNumberId: string;
  readonly businessAccountId: string;
  readonly displayPhone: string;
  readonly accessTokenCiphertext: string;
  readonly templateNamespace?: string | null;
  readonly isActive?: boolean;
}

export interface WhatsAppMessageRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string | null;
  readonly userId: string | null;
  readonly direction: WhatsAppDirection;
  readonly status: WhatsAppMessageStatus;
  readonly waMessageId: string | null;
  readonly fromPhone: string;
  readonly toPhone: string;
  readonly messageType: string;
  readonly templateName: string | null;
  readonly body: string | null;
  readonly payload: Record<string, unknown>;
  readonly errorMessage: string | null;
  readonly sentAt: string | null;
  readonly receivedAt: string | null;
  readonly createdAt: string;
}

export interface ListWhatsAppMessagesOptions {
  readonly direction?: WhatsAppDirection;
  readonly limit?: number;
}

export interface RecordOutboundWhatsAppInput {
  readonly projectId?: string | null;
  readonly waMessageId?: string | null;
  readonly fromPhone: string;
  readonly toPhone: string;
  readonly messageType: string;
  readonly templateName?: string | null;
  readonly body?: string | null;
  readonly status: WhatsAppMessageStatus;
  readonly payload?: Record<string, unknown>;
  readonly errorMessage?: string | null;
}

export interface RecordInboundWhatsAppInput {
  readonly projectId?: string | null;
  readonly waMessageId: string;
  readonly fromPhone: string;
  readonly toPhone: string;
  readonly messageType: string;
  readonly body?: string | null;
  readonly payload?: Record<string, unknown>;
  readonly receivedAt: Date;
}

export interface WhatsAppUserIdentity {
  readonly userId: string;
  readonly locale: string;
  readonly fullName: string;
}

function mapConfig(row: typeof whatsappConfigs.$inferSelect): WhatsAppConfigRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    phoneNumberId: row.phoneNumberId,
    businessAccountId: row.businessAccountId,
    displayPhone: row.displayPhone,
    accessTokenCiphertext: row.accessTokenCiphertext,
    templateNamespace: row.templateNamespace,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapMessage(row: typeof whatsappMessages.$inferSelect): WhatsAppMessageRecord {
  return {
    id: row.id,
    tenantId: row.tenantId,
    projectId: row.projectId,
    userId: row.userId,
    direction: row.direction,
    status: row.status,
    waMessageId: row.waMessageId,
    fromPhone: row.fromPhone,
    toPhone: row.toPhone,
    messageType: row.messageType,
    templateName: row.templateName,
    body: row.body,
    payload: (row.payload ?? {}) as Record<string, unknown>,
    errorMessage: row.errorMessage,
    sentAt: row.sentAt ? row.sentAt.toISOString() : null,
    receivedAt: row.receivedAt ? row.receivedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getWhatsAppConfig(
  db: Database,
  tenantId: string,
  userId: string,
): Promise<WhatsAppConfigRecord | null> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const [row] = await tx
      .select()
      .from(whatsappConfigs)
      .where(
        and(
          eq(whatsappConfigs.tenantId, tenantId),
          isNull(whatsappConfigs.deletedAt),
        ),
      )
      .limit(1);
    return row ? mapConfig(row) : null;
  });
}

export async function upsertWhatsAppConfig(
  db: Database,
  tenantId: string,
  userId: string,
  input: UpsertWhatsAppConfigInput,
): Promise<WhatsAppConfigRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(whatsappConfigs)
      .where(
        and(
          eq(whatsappConfigs.tenantId, tenantId),
          isNull(whatsappConfigs.deletedAt),
        ),
      )
      .limit(1);

    const now = new Date();
    if (existing) {
      const [row] = await tx
        .update(whatsappConfigs)
        .set({
          phoneNumberId: input.phoneNumberId,
          businessAccountId: input.businessAccountId,
          displayPhone: input.displayPhone,
          accessTokenCiphertext: input.accessTokenCiphertext,
          templateNamespace: input.templateNamespace ?? null,
          isActive: input.isActive ?? true,
          updatedBy: userId,
          updatedAt: now,
        })
        .where(
          and(
            eq(whatsappConfigs.tenantId, tenantId),
            eq(whatsappConfigs.id, existing.id),
          ),
        )
        .returning();
      if (!row) {
        throw new Error('WhatsApp configuration was not updated');
      }
      await appendAudit(tx, {
        tenantId,
        actorUserId: userId,
        action: 'whatsapp.config.update',
        resourceType: 'whatsapp_config',
        resourceId: row.id,
        before: {
          phoneNumberId: existing.phoneNumberId,
          displayPhone: existing.displayPhone,
          isActive: existing.isActive,
        },
        after: {
          phoneNumberId: row.phoneNumberId,
          displayPhone: row.displayPhone,
          isActive: row.isActive,
        },
      });
      return mapConfig(row);
    }

    const [row] = await tx
      .insert(whatsappConfigs)
      .values({
        id: newId(),
        tenantId,
        phoneNumberId: input.phoneNumberId,
        businessAccountId: input.businessAccountId,
        displayPhone: input.displayPhone,
        accessTokenCiphertext: input.accessTokenCiphertext,
        templateNamespace: input.templateNamespace ?? null,
        isActive: input.isActive ?? true,
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();
    if (!row) {
      throw new Error('WhatsApp configuration was not created');
    }
    await appendAudit(tx, {
      tenantId,
      actorUserId: userId,
      action: 'whatsapp.config.create',
      resourceType: 'whatsapp_config',
      resourceId: row.id,
      after: {
        phoneNumberId: row.phoneNumberId,
        displayPhone: row.displayPhone,
        isActive: row.isActive,
      },
    });
    return mapConfig(row);
  });
}

export async function deleteWhatsAppConfig(
  db: Database,
  tenantId: string,
  userId: string,
): Promise<void> {
  await db.withTenant(tenantId, userId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(whatsappConfigs)
      .where(
        and(
          eq(whatsappConfigs.tenantId, tenantId),
          isNull(whatsappConfigs.deletedAt),
        ),
      )
      .limit(1);
    if (!existing) {
      throw new DomainError('WHATSAPP_CONFIG_NOT_FOUND', 'WhatsApp configuration not found', 404);
    }
    await tx
      .update(whatsappConfigs)
      .set({ isActive: false, deletedAt: new Date(), updatedBy: userId, updatedAt: new Date() })
      .where(
        and(
          eq(whatsappConfigs.tenantId, tenantId),
          eq(whatsappConfigs.id, existing.id),
        ),
      );
    await appendAudit(tx, {
      tenantId,
      actorUserId: userId,
      action: 'whatsapp.config.delete',
      resourceType: 'whatsapp_config',
      resourceId: existing.id,
      before: { phoneNumberId: existing.phoneNumberId },
    });
  });
}

export async function listWhatsAppMessages(
  db: Database,
  tenantId: string,
  userId: string,
  options: ListWhatsAppMessagesOptions = {},
): Promise<readonly WhatsAppMessageRecord[]> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const conditions = [eq(whatsappMessages.tenantId, tenantId)];
    if (options.direction) {
      conditions.push(eq(whatsappMessages.direction, options.direction));
    }
    const rows = await tx
      .select()
      .from(whatsappMessages)
      .where(and(...conditions))
      .orderBy(desc(whatsappMessages.createdAt))
      .limit(Math.min(Math.max(options.limit ?? 100, 1), 300));
    return rows.map(mapMessage);
  });
}

export async function recordOutboundWhatsAppMessage(
  db: Database,
  tenantId: string,
  userId: string,
  input: RecordOutboundWhatsAppInput,
): Promise<WhatsAppMessageRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const [row] = await tx
      .insert(whatsappMessages)
      .values({
        id: newId(),
        tenantId,
        projectId: input.projectId ?? null,
        userId,
        direction: 'outbound',
        status: input.status,
        waMessageId: input.waMessageId ?? null,
        fromPhone: input.fromPhone,
        toPhone: input.toPhone,
        messageType: input.messageType,
        templateName: input.templateName ?? null,
        body: input.body ?? null,
        payload: input.payload ?? {},
        errorMessage: input.errorMessage ?? null,
        sentAt: input.status === 'sent' || input.status === 'delivered' ? new Date() : null,
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();
    if (!row) {
      throw new Error('WhatsApp message was not recorded');
    }
    await appendAudit(tx, {
      tenantId,
      projectId: row.projectId,
      actorUserId: userId,
      action: 'whatsapp.message.send',
      resourceType: 'whatsapp_message',
      resourceId: row.id,
      after: {
        direction: 'outbound',
        status: row.status,
        toPhone: row.toPhone,
        templateName: row.templateName,
      },
    });
    return mapMessage(row);
  });
}

export async function markOutboundWhatsAppSent(
  db: Database,
  tenantId: string,
  userId: string,
  messageId: string,
  waMessageId: string,
  sentAt: Date,
): Promise<WhatsAppMessageRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(whatsappMessages)
      .where(
        and(
          eq(whatsappMessages.tenantId, tenantId),
          eq(whatsappMessages.id, messageId),
        ),
      )
      .limit(1);
    if (!existing) {
      throw new DomainError('WHATSAPP_MESSAGE_NOT_FOUND', 'WhatsApp message not found', 404);
    }
    const [row] = await tx
      .update(whatsappMessages)
      .set({
        status: 'sent',
        waMessageId,
        sentAt,
        errorMessage: null,
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(whatsappMessages.tenantId, tenantId),
          eq(whatsappMessages.id, messageId),
        ),
      )
      .returning();
    if (!row) {
      throw new Error('WhatsApp message was not updated');
    }
    await appendAudit(tx, {
      tenantId,
      projectId: row.projectId,
      actorUserId: userId,
      action: 'whatsapp.message.sent',
      resourceType: 'whatsapp_message',
      resourceId: row.id,
      before: { status: existing.status },
      after: { status: 'sent', waMessageId },
    });
    return mapMessage(row);
  });
}

export async function markOutboundWhatsAppFailed(
  db: Database,
  tenantId: string,
  userId: string,
  messageId: string,
  errorMessage: string,
): Promise<WhatsAppMessageRecord> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(whatsappMessages)
      .where(
        and(
          eq(whatsappMessages.tenantId, tenantId),
          eq(whatsappMessages.id, messageId),
        ),
      )
      .limit(1);
    if (!existing) {
      throw new DomainError('WHATSAPP_MESSAGE_NOT_FOUND', 'WhatsApp message not found', 404);
    }
    const [row] = await tx
      .update(whatsappMessages)
      .set({
        status: 'failed',
        errorMessage: errorMessage.slice(0, 2_000),
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(whatsappMessages.tenantId, tenantId),
          eq(whatsappMessages.id, messageId),
        ),
      )
      .returning();
    if (!row) {
      throw new Error('WhatsApp message was not updated');
    }
    await appendAudit(tx, {
      tenantId,
      projectId: row.projectId,
      actorUserId: userId,
      action: 'whatsapp.message.fail',
      resourceType: 'whatsapp_message',
      resourceId: row.id,
      before: { status: existing.status },
      after: { status: 'failed', errorMessage },
    });
    return mapMessage(row);
  });
}

/**
 * Resolves the tenant that owns a WhatsApp Business phone number id. The
 * lookup runs through a SECURITY DEFINER function because the webhook has no
 * session and therefore no tenant context yet.
 */
export async function resolveWhatsAppTenant(
  db: Database,
  phoneNumberId: string,
): Promise<string | null> {
  const result = await db.app.execute(sql`
    select app.tenant_for_whatsapp_phone(${phoneNumberId}) as tenant_id
  `);
  const row = result.rows[0] as { tenant_id: string | null } | undefined;
  return row?.tenant_id ?? null;
}

/**
 * Finds the verified platform user behind an inbound WhatsApp phone number.
 * Runs through a SECURITY DEFINER function scoped to the resolved tenant.
 */
export async function findWhatsAppUser(
  db: Database,
  tenantId: string,
  phone: string,
): Promise<WhatsAppUserIdentity | null> {
  const result = await db.app.execute(sql`
    select user_id, locale, full_name
    from app.find_tenant_user_by_phone(${tenantId}::uuid, ${phone})
  `);
  const row = result.rows[0] as
    | { user_id: string; locale: string; full_name: string }
    | undefined;
  if (!row) {
    return null;
  }
  return { userId: row.user_id, locale: row.locale, fullName: row.full_name };
}

/**
 * Records an inbound webhook message idempotently. Unknown senders are stored
 * with userId null so the tenant administrator can audit them, but they never
 * reach the assistant or create project records.
 */
export async function recordInboundWhatsAppMessage(
  db: Database,
  tenantId: string,
  userId: string | null,
  input: RecordInboundWhatsAppInput,
): Promise<{ readonly created: boolean; readonly message: WhatsAppMessageRecord }> {
  const run = async (tx: Parameters<Parameters<Database['withTenantScope']>[1]>[0]) => {
    const [existing] = await tx
      .select()
      .from(whatsappMessages)
      .where(
        and(
          eq(whatsappMessages.tenantId, tenantId),
          eq(whatsappMessages.waMessageId, input.waMessageId),
        ),
      )
      .limit(1);
    if (existing) {
      return { created: false, message: mapMessage(existing) };
    }
    const [row] = await tx
      .insert(whatsappMessages)
      .values({
        id: newId(),
        tenantId,
        projectId: input.projectId ?? null,
        userId,
        direction: 'inbound',
        status: 'received',
        waMessageId: input.waMessageId,
        fromPhone: input.fromPhone,
        toPhone: input.toPhone,
        messageType: input.messageType,
        body: input.body ?? null,
        payload: input.payload ?? {},
        receivedAt: input.receivedAt,
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();
    if (!row) {
      throw new Error('WhatsApp message was not recorded');
    }
    await appendAudit(tx, {
      tenantId,
      projectId: row.projectId,
      actorUserId: userId,
      action: 'whatsapp.message.receive',
      resourceType: 'whatsapp_message',
      resourceId: row.id,
      after: {
        direction: 'inbound',
        fromPhone: row.fromPhone,
        verifiedSender: userId !== null,
      },
    });
    return { created: true, message: mapMessage(row) };
  };

  if (userId) {
    return db.withTenant(tenantId, userId, run);
  }
  return db.withTenantScope(tenantId, run);
}

export async function updateWhatsAppMessageStatus(
  db: Database,
  tenantId: string,
  waMessageId: string,
  status: WhatsAppMessageStatus,
  errorMessage?: string | null,
): Promise<WhatsAppMessageRecord | null> {
  return db.withTenantScope(tenantId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(whatsappMessages)
      .where(
        and(
          eq(whatsappMessages.tenantId, tenantId),
          eq(whatsappMessages.waMessageId, waMessageId),
        ),
      )
      .limit(1);
    if (!existing) {
      return null;
    }
    const [row] = await tx
      .update(whatsappMessages)
      .set({
        status,
        errorMessage: errorMessage ? errorMessage.slice(0, 2_000) : existing.errorMessage,
        sentAt:
          status === 'sent' || status === 'delivered' || status === 'read'
            ? existing.sentAt ?? new Date()
            : existing.sentAt,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(whatsappMessages.tenantId, tenantId),
          eq(whatsappMessages.id, existing.id),
        ),
      )
      .returning();
    if (!row) {
      throw new Error('WhatsApp message status was not updated');
    }
    await appendAudit(tx, {
      tenantId,
      projectId: row.projectId,
      actorUserId: null,
      action: 'whatsapp.message.status',
      resourceType: 'whatsapp_message',
      resourceId: row.id,
      before: { status: existing.status },
      after: { status },
    });
    return mapMessage(row);
  });
}
