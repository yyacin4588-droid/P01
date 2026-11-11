import type { Database } from '../database';
import { appendAudit } from './audit';

export interface RecordExportInput {
  readonly resource: string;
  readonly format: string;
  readonly locale: string;
  readonly rowCount: number;
}

/**
 * Appends an `export.generated` audit entry. Exports are data extractions, so
 * every generation is traceable (who, when, which resource, how many rows).
 */
export async function recordExportAudit(
  db: Database,
  tenantId: string,
  userId: string,
  projectId: string,
  input: RecordExportInput,
): Promise<void> {
  await db.withTenant(tenantId, userId, async (tx) => {
    await appendAudit(tx, {
      tenantId,
      projectId,
      actorUserId: userId,
      action: 'export.generated',
      resourceType: 'export',
      resourceId: `${input.resource}:${projectId}`,
      after: {
        resource: input.resource,
        format: input.format,
        locale: input.locale,
        rowCount: input.rowCount,
      },
    });
  });
}
