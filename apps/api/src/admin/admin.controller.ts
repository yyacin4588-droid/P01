import {
  Controller,
  Get,
  Inject,
  Param,
  Query,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  appendAudit,
  getTenantAdminSummary,
  getWhatsAppConfig,
  listAuditEntries,
  type AuditEntryRecord,
} from '@p01/db';
import { tenantIdParamSchema, type TenantIdParam } from '@p01/schemas';
import type { Response } from 'express';
import { performance } from 'node:perf_hooks';
import { z } from 'zod';
import { CurrentUser, RequirePermission, type AuthUser } from '../auth/decorators.js';
import { SessionGuard } from '../auth/session.guard.js';
import { TenantAccessGuard } from '../auth/tenant-access.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { RATE_LIMITS } from '../common/rate-limits.js';
import { env } from '../config/env.js';
import { DatabaseService } from '../core/database.service.js';

const auditExportQuerySchema = z.object({
  format: z.enum(['jsonl', 'csv']).default('jsonl'),
});
type AuditExportQuery = z.infer<typeof auditExportQuerySchema>;

const EXPORT_PAGE_SIZE = 500;
const EXPORT_MAX_ROWS = 100_000;

function csvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return `"${text.replaceAll('"', '""')}"`;
}

function auditCsv(entries: readonly AuditEntryRecord[]): string {
  const header = [
    'id',
    'created_at',
    'actor_user_id',
    'action',
    'resource_type',
    'resource_id',
    'project_id',
    'ip',
    'user_agent',
    'before',
    'after',
    'prev_hash',
    'hash',
  ].join(',');
  const lines = entries.map((entry) =>
    [
      entry.id,
      entry.createdAt,
      entry.actorUserId,
      entry.action,
      entry.resourceType,
      entry.resourceId,
      entry.projectId,
      entry.ip,
      entry.userAgent,
      entry.before,
      entry.after,
      entry.prevHash,
      entry.hash,
    ]
      .map(csvCell)
      .join(','),
  );
  return [header, ...lines].join('\n');
}

@ApiTags('admin')
@ApiBearerAuth()
@Controller('api/v1/tenants/:tenantId/admin')
@UseGuards(SessionGuard, TenantAccessGuard)
export class AdminController {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  @Get('system')
  @RequirePermission('admin:manage')
  @ApiOperation({ summary: 'Read tenant administration status and operational counters' })
  async system(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantIdParamSchema)) params: TenantIdParam,
  ) {
    const startedAt = performance.now();
    let databaseStatus: 'up' | 'down';
    try {
      databaseStatus = (await this.db.healthCheck()) ? 'up' : 'down';
    } catch {
      databaseStatus = 'down';
    }
    const databaseLatencyMs = Math.round(performance.now() - startedAt);
    const summary = await getTenantAdminSummary(this.db, params.tenantId, user.id);
    const whatsapp = await getWhatsAppConfig(this.db, params.tenantId, user.id);

    return {
      system: {
        generatedAt: new Date().toISOString(),
        app: {
          name: 'P01 Platform',
          version: process.env.APP_VERSION ?? '0.1.0',
          environment: env.nodeEnv,
          nodeVersion: process.version,
          uptimeSeconds: Math.round(process.uptime()),
        },
        database: { status: databaseStatus, latencyMs: databaseLatencyMs },
        storage: { driver: env.storage.driver },
        scan: { mode: env.clamav.mode },
        ai: {
          provider: env.ai.provider,
          embeddingProvider: env.ai.embeddingProvider,
          embeddingDimensions: env.ai.embeddingDimensions,
        },
        whatsapp: {
          configured: Boolean(whatsapp?.isActive),
          displayPhone: whatsapp?.displayPhone ?? null,
          phoneNumberId: whatsapp?.phoneNumberId ?? null,
        },
        backup: {
          provider: 'pgBackRest',
          pointInTimeRecovery: true,
          rpoMinutes: 15,
          rtoHours: 4,
          retentionYears: 10,
          auditObjectLock: true,
          encryptedRepository: true,
        },
        counts: summary,
      },
    };
  }

  @Get('audit-export')
  @RequirePermission('audit:read')
  @Throttle({ default: RATE_LIMITS.auditExport })
  @ApiOperation({ summary: 'Export the append-only audit trail as JSONL or CSV' })
  async auditExport(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(tenantIdParamSchema)) params: TenantIdParam,
    @Query(new ZodValidationPipe(auditExportQuerySchema)) query: AuditExportQuery,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const entries: AuditEntryRecord[] = [];
    let page = 1;
    for (;;) {
      const result = await listAuditEntries(this.db, params.tenantId, user.id, {
        page,
        pageSize: EXPORT_PAGE_SIZE,
      });
      entries.push(...result.items);
      if (
        entries.length >= result.total ||
        result.items.length === 0 ||
        entries.length >= EXPORT_MAX_ROWS
      ) {
        break;
      }
      page += 1;
    }

    await this.db.withTenant(params.tenantId, user.id, async (tx) => {
      await appendAudit(tx, {
        tenantId: params.tenantId,
        actorUserId: user.id,
        action: 'audit.exported',
        resourceType: 'audit_log',
        resourceId: params.tenantId,
        after: { format: query.format, rows: entries.length },
      });
    });

    const stamp = new Date().toISOString().slice(0, 10).replaceAll('-', '');
    const isCsv = query.format === 'csv';
    const body = isCsv
      ? auditCsv(entries)
      : entries.map((entry) => JSON.stringify(entry)).join('\n');
    const buffer = Buffer.from(body.length > 0 ? `${body}\n` : '', 'utf8');
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Audit-Rows', String(entries.length));
    return new StreamableFile(buffer, {
      type: isCsv ? 'text/csv; charset=utf-8' : 'application/x-ndjson; charset=utf-8',
      disposition: `attachment; filename="audit-${params.tenantId}-${stamp}.${isCsv ? 'csv' : 'jsonl'}"`,
      length: buffer.byteLength,
    });
  }
}
