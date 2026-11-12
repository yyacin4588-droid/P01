import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  decryptString,
  DomainError,
  encryptString,
  type WhatsAppMessageStatus,
} from '@p01/shared';
import {
  findWhatsAppUser,
  getWhatsAppConfig,
  listWhatsAppMessages,
  markOutboundWhatsAppFailed,
  markOutboundWhatsAppSent,
  recordInboundWhatsAppMessage,
  recordOutboundWhatsAppMessage,
  resolveWhatsAppTenant,
  updateWhatsAppMessageStatus,
  upsertWhatsAppConfig,
  deleteWhatsAppConfig,
} from '@p01/db';
import type { WhatsAppConfigRecord, WhatsAppMessageRecord } from '@p01/db';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import { DatabaseService } from '../core/database.service.js';
import { AiService } from '../ai/ai.service.js';

interface WhatsAppApiMessageResponse {
  readonly messages?: readonly { readonly id?: string }[];
  readonly error?: { readonly message?: string };
}

export interface WhatsAppConfigView {
  readonly id: string;
  readonly phoneNumberId: string;
  readonly businessAccountId: string;
  readonly displayPhone: string;
  readonly templateNamespace: string | null;
  readonly isActive: boolean;
  readonly hasAccessToken: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface UpsertWhatsAppConfigCommand {
  readonly phoneNumberId: string;
  readonly businessAccountId: string;
  readonly displayPhone: string;
  readonly accessToken?: string;
  readonly templateNamespace?: string | null;
  readonly isActive?: boolean;
}

export interface SendWhatsAppCommand {
  readonly toPhone: string;
  readonly projectId?: string | null;
  readonly messageType: 'text' | 'template';
  readonly body?: string;
  readonly templateName?: string;
  readonly languageCode: string;
  readonly parameters: readonly { readonly type: 'text'; readonly text: string }[];
}

export interface WhatsAppWebhookPayload {
  readonly object?: string;
  readonly entry?: readonly {
    readonly id?: string;
    readonly changes?: readonly {
      readonly field?: string;
      readonly value?: {
        readonly metadata?: {
          readonly phone_number_id?: string;
          readonly display_phone_number?: string;
        };
        readonly messages?: readonly {
          readonly id?: string;
          readonly from?: string;
          readonly timestamp?: string;
          readonly type?: string;
          readonly text?: { readonly body?: string };
          readonly button?: { readonly text?: string };
          readonly interactive?: {
            readonly button_reply?: { readonly title?: string };
            readonly list_reply?: { readonly title?: string };
          };
        }[];
        readonly statuses?: readonly {
          readonly id?: string;
          readonly status?: string;
          readonly errors?: readonly { readonly title?: string; readonly message?: string }[];
        }[];
      };
    }[];
  }[];
}

function toConfigView(config: WhatsAppConfigRecord): WhatsAppConfigView {
  return {
    id: config.id,
    phoneNumberId: config.phoneNumberId,
    businessAccountId: config.businessAccountId,
    displayPhone: config.displayPhone,
    templateNamespace: config.templateNamespace,
    isActive: config.isActive,
    hasAccessToken: config.accessTokenCiphertext.length > 0,
    createdAt: config.createdAt,
    updatedAt: config.updatedAt,
  };
}

function normalizePhone(phone: string): string {
  const digits = phone.replace(/[^0-9]/gu, '');
  if (digits.length < 6) {
    throw new DomainError('VALIDATION_FAILED', 'Invalid phone number', 400);
  }
  return digits;
}

@Injectable()
export class WhatsAppService {
  private readonly logger = new Logger(WhatsAppService.name);

  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(AiService) private readonly ai: AiService,
  ) {}

  async getConfig(tenantId: string, userId: string): Promise<WhatsAppConfigView | null> {
    const config = await getWhatsAppConfig(this.db, tenantId, userId);
    return config ? toConfigView(config) : null;
  }

  async upsertConfig(
    tenantId: string,
    userId: string,
    command: UpsertWhatsAppConfigCommand,
  ): Promise<WhatsAppConfigView> {
    const existing = await getWhatsAppConfig(this.db, tenantId, userId);
    const accessTokenCiphertext = command.accessToken
      ? encryptString(command.accessToken.trim())
      : existing?.accessTokenCiphertext;
    if (!accessTokenCiphertext) {
      throw new DomainError(
        'VALIDATION_FAILED',
        'An access token is required when creating the WhatsApp configuration',
        400,
      );
    }
    const config = await upsertWhatsAppConfig(this.db, tenantId, userId, {
      phoneNumberId: command.phoneNumberId.trim(),
      businessAccountId: command.businessAccountId.trim(),
      displayPhone: command.displayPhone.trim(),
      accessTokenCiphertext,
      templateNamespace: command.templateNamespace ?? null,
      isActive: command.isActive ?? true,
    });
    return toConfigView(config);
  }

  async removeConfig(tenantId: string, userId: string): Promise<void> {
    await deleteWhatsAppConfig(this.db, tenantId, userId);
  }

  listMessages(
    tenantId: string,
    userId: string,
    options: { direction?: 'inbound' | 'outbound'; limit?: number },
  ): Promise<readonly WhatsAppMessageRecord[]> {
    return listWhatsAppMessages(this.db, tenantId, userId, options);
  }

  private async postMessage(
    phoneNumberId: string,
    accessToken: string,
    body: Record<string, unknown>,
  ): Promise<string> {
    const url = `${env.whatsapp.graphBaseUrl}/${env.whatsapp.apiVersion}/${phoneNumberId}/messages`;
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${accessToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(env.ai.requestTimeoutMs),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Network request failed';
      throw new Error(`WhatsApp Cloud API is unreachable: ${message}`, { cause: error });
    }
    const text = await response.text();
    let payload: WhatsAppApiMessageResponse | null = null;
    if (text.length > 0) {
      try {
        payload = JSON.parse(text) as WhatsAppApiMessageResponse;
      } catch {
        payload = null;
      }
    }
    if (!response.ok) {
      const message =
        payload?.error?.message ?? `WhatsApp Cloud API returned HTTP ${response.status}`;
      throw new Error(message);
    }
    const waMessageId = payload?.messages?.[0]?.id;
    if (!waMessageId) {
      throw new Error('WhatsApp Cloud API returned no message identifier');
    }
    return waMessageId;
  }

  async send(
    tenantId: string,
    userId: string,
    command: SendWhatsAppCommand,
  ): Promise<WhatsAppMessageRecord> {
    const config = await getWhatsAppConfig(this.db, tenantId, userId);
    if (!config || !config.isActive) {
      throw new DomainError(
        'WHATSAPP_CONFIG_INACTIVE',
        'WhatsApp is not configured or is disabled for this tenant',
        409,
      );
    }
    const accessToken = decryptString(config.accessTokenCiphertext);
    const toPhone = normalizePhone(command.toPhone);
    const payload: Record<string, unknown> = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: toPhone,
    };
    if (command.messageType === 'template') {
      payload.type = 'template';
      payload.template = {
        name: command.templateName,
        language: { code: command.languageCode },
        ...(command.parameters.length > 0
          ? {
              components: [
                {
                  type: 'body',
                  parameters: command.parameters.map((parameter) => ({
                    type: 'text',
                    text: parameter.text,
                  })),
                },
              ],
            }
          : {}),
      };
    } else {
      payload.type = 'text';
      payload.text = { preview_url: false, body: command.body };
    }

    const queued = await recordOutboundWhatsAppMessage(this.db, tenantId, userId, {
      projectId: command.projectId ?? null,
      fromPhone: config.displayPhone,
      toPhone,
      messageType: command.messageType,
      templateName: command.templateName ?? null,
      body: command.body ?? null,
      status: 'queued',
      payload,
    });

    try {
      const waMessageId = await this.postMessage(config.phoneNumberId, accessToken, payload);
      return await markOutboundWhatsAppSent(
        this.db,
        tenantId,
        userId,
        queued.id,
        waMessageId,
        new Date(),
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'WhatsApp send failed';
      await markOutboundWhatsAppFailed(this.db, tenantId, userId, queued.id, message).catch(
        (failure: unknown) => {
          this.logger.error(
            `Failed to record WhatsApp send failure: ${
              failure instanceof Error ? failure.message : String(failure)
            }`,
          );
        },
      );
      throw new DomainError('WHATSAPP_SEND_FAILED', `WhatsApp send failed: ${message}`, 502);
    }
  }

  verifyChallenge(
    mode: string | undefined,
    token: string | undefined,
    challenge: string | undefined,
  ): string | null {
    if (env.whatsapp.verifyToken.length === 0) {
      return null;
    }
    if (mode !== 'subscribe' || token !== env.whatsapp.verifyToken || !challenge) {
      return null;
    }
    return challenge;
  }

  verifySignature(rawBody: Buffer | undefined, signature: string | undefined): boolean {
    if (env.whatsapp.appSecret.length === 0 || !rawBody || !signature) {
      return false;
    }
    const expected = createHmac('sha256', env.whatsapp.appSecret)
      .update(rawBody)
      .digest('hex');
    const provided = signature.startsWith('sha256=') ? signature.slice(7) : signature;
    const expectedBuffer = Buffer.from(expected, 'utf8');
    const providedBuffer = Buffer.from(provided, 'utf8');
    if (expectedBuffer.length !== providedBuffer.length) {
      return false;
    }
    return timingSafeEqual(expectedBuffer, providedBuffer);
  }

  private inboundText(message: {
    readonly type?: string;
    readonly text?: { readonly body?: string };
    readonly button?: { readonly text?: string };
    readonly interactive?: {
      readonly button_reply?: { readonly title?: string };
      readonly list_reply?: { readonly title?: string };
    };
  }): string | null {
    if (message.type === 'text' && message.text?.body) {
      return message.text.body;
    }
    if (message.type === 'button' && message.button?.text) {
      return message.button.text;
    }
    if (message.type === 'interactive') {
      return (
        message.interactive?.button_reply?.title ??
        message.interactive?.list_reply?.title ??
        null
      );
    }
    return null;
  }

  private statusFromWebhook(status: string | undefined): WhatsAppMessageStatus | null {
    if (
      status === 'sent' ||
      status === 'delivered' ||
      status === 'read' ||
      status === 'failed'
    ) {
      return status;
    }
    return null;
  }

  private replyFallback(locale: string): string {
    if (locale.startsWith('fr')) {
      return "Je n'ai pas pu traiter votre message. Réessayez plus tard ou utilisez la plateforme web.";
    }
    if (locale.startsWith('en')) {
      return 'I could not process your message. Please retry later or use the web platform.';
    }
    return 'تعذر معالجة رسالتك حاليًا. أعد المحاولة لاحقًا أو استخدم منصة الويب.';
  }

  private noProjectReply(locale: string): string {
    if (locale.startsWith('fr')) {
      return "Aucun projet actif n'est associé à votre compte. Contactez votre administrateur.";
    }
    if (locale.startsWith('en')) {
      return 'No active project is associated with your account. Contact your administrator.';
    }
    return 'لا يوجد مشروع نشط مرتبط بحسابك. تواصل مع مسؤول المنصة.';
  }

  async handleWebhook(payload: WhatsAppWebhookPayload): Promise<{ processed: number }> {
    if (payload.object !== 'whatsapp_business_account') {
      return { processed: 0 };
    }
    let processed = 0;
    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const value = change.value;
        const phoneNumberId = value?.metadata?.phone_number_id;
        if (!phoneNumberId) {
          continue;
        }
        const tenantId = await resolveWhatsAppTenant(this.db, phoneNumberId);
        if (!tenantId) {
          this.logger.warn(`WhatsApp webhook for unknown phone number id ${phoneNumberId}`);
          continue;
        }

        for (const status of value?.statuses ?? []) {
          if (!status.id) {
            continue;
          }
          const mapped = this.statusFromWebhook(status.status);
          if (!mapped) {
            continue;
          }
          const errorMessage =
            status.errors?.map((item) => item.message ?? item.title).filter(Boolean).join('; ') ??
            null;
          await updateWhatsAppMessageStatus(
            this.db,
            tenantId,
            status.id,
            mapped,
            errorMessage,
          );
          processed += 1;
        }

        for (const message of value?.messages ?? []) {
          if (!message.id || !message.from) {
            continue;
          }
          const receivedAt = message.timestamp
            ? new Date(Number(message.timestamp) * 1_000)
            : new Date();
          const body = this.inboundText(message);
          const identity = await findWhatsAppUser(this.db, tenantId, message.from);
          const recorded = await recordInboundWhatsAppMessage(
            this.db,
            tenantId,
            identity?.userId ?? null,
            {
              waMessageId: message.id,
              fromPhone: message.from,
              toPhone: value?.metadata?.display_phone_number ?? phoneNumberId,
              messageType: message.type ?? 'text',
              body,
              payload: message as unknown as Record<string, unknown>,
              receivedAt,
            },
          );
          processed += 1;
          if (!recorded.created) {
            continue;
          }
          if (!identity) {
            this.logger.warn(
              `WhatsApp message from unverified number ${message.from} in tenant ${tenantId}`,
            );
            continue;
          }
          if (!body || body.trim().length === 0) {
            await this.send(tenantId, identity.userId, {
              toPhone: message.from,
              messageType: 'text',
              body: this.replyFallback(identity.locale),
              languageCode: identity.locale,
              parameters: [],
            }).catch((error: unknown) => {
              this.logger.error(
                `Failed to send WhatsApp fallback reply: ${
                  error instanceof Error ? error.message : String(error)
                }`,
              );
            });
            continue;
          }
          try {
            const projectId = await this.ai.findWhatsAppProject(tenantId, identity.userId);
            if (!projectId) {
              await this.send(tenantId, identity.userId, {
                toPhone: message.from,
                messageType: 'text',
                body: this.noProjectReply(identity.locale),
                languageCode: identity.locale,
                parameters: [],
              });
              continue;
            }
            const conversationId = await this.ai.findWhatsAppConversation(
              tenantId,
              identity.userId,
              projectId,
            );
            const result = await this.ai.ask(tenantId, identity.userId, projectId, {
              question: body,
              conversationId,
              assistantKey: 'site',
            });
            const answer = result.assistantMessage.content.slice(0, 4_000);
            await this.send(tenantId, identity.userId, {
              toPhone: message.from,
              projectId,
              messageType: 'text',
              body: answer,
              languageCode: identity.locale,
              parameters: [],
            });
          } catch (error) {
            this.logger.error(
              `WhatsApp assistant failed: ${error instanceof Error ? error.message : String(error)}`,
            );
            await this.send(tenantId, identity.userId, {
              toPhone: message.from,
              messageType: 'text',
              body: this.replyFallback(identity.locale),
              languageCode: identity.locale,
              parameters: [],
            }).catch((failure: unknown) => {
              this.logger.error(
                `Failed to send WhatsApp failure reply: ${
                  failure instanceof Error ? failure.message : String(failure)
                }`,
              );
            });
          }
        }
      }
    }
    return { processed };
  }
}
