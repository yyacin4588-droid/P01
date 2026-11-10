import { and, eq, isNull } from 'drizzle-orm';
import type { Database } from '../database';
import { departments } from '../schema';

export interface DepartmentRecord {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly sortOrder: number;
}

export async function listDepartments(
  db: Database,
  tenantId: string,
  userId: string,
): Promise<DepartmentRecord[]> {
  return db.withTenant(tenantId, userId, async (tx) => {
    const rows = await tx
      .select({
        id: departments.id,
        code: departments.code,
        name: departments.name,
        sortOrder: departments.sortOrder,
      })
      .from(departments)
      .where(and(eq(departments.tenantId, tenantId), isNull(departments.deletedAt)))
      .orderBy(departments.sortOrder, departments.name);
    return rows;
  });
}
