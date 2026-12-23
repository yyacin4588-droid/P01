import type { DocumentStatus, DocumentType } from '@p01/shared';
import { and, count, eq, ilike, isNull, ne, or, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../database';
import {
  documents,
  meetings,
  memberships,
  projectMemberships,
  projects,
  snags,
  tasks,
  users,
} from '../schema';
import { loadProjectRow } from './projects';

export type GlobalSearchGroupKey =
  'projects' | 'documents' | 'plans' | 'snags' | 'tasks' | 'meetings' | 'members';

export interface GlobalSearchItem {
  readonly id: string;
  readonly title: string;
  readonly reference: string;
  readonly excerpt: string | null;
  readonly status: string | null;
  readonly type: string | null;
  readonly projectId: string | null;
  readonly projectName: string | null;
  readonly projectCode: string | null;
}

export interface GlobalSearchGroup {
  readonly items: readonly GlobalSearchItem[];
  readonly total: number;
}

export interface GlobalSearchResponse {
  readonly query: string;
  readonly projectId: string | null;
  readonly groups: Partial<Record<GlobalSearchGroupKey, GlobalSearchGroup>>;
}

const LIMIT = 5;

function pattern(query: string): string {
  return `%${query.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

function excerptOf(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) {
    return null;
  }
  return trimmed.length > 140 ? `${trimmed.slice(0, 137)}…` : trimmed;
}

export async function globalSearch(
  db: Database,
  tenantId: string,
  userId: string,
  permissions: readonly string[],
  options: { readonly q: string; readonly projectId?: string },
): Promise<GlobalSearchResponse> {
  const can = (permission: string) => permissions.includes(permission);
  const query = options.q.trim();
  const like = pattern(query);

  return db.withTenant(tenantId, userId, async (tx) => {
    if (options.projectId) {
      await loadProjectRow(tx, tenantId, options.projectId);
    }
    const projectFilter = options.projectId;
    const groups: Partial<Record<GlobalSearchGroupKey, GlobalSearchGroup>> = {};

    if (can('project:read')) {
      const search = or(
        ilike(projects.name, like),
        ilike(projects.code, like),
        ilike(projects.clientName, like),
      );
      const projectConditions = [
        eq(projects.tenantId, tenantId),
        isNull(projects.deletedAt),
        search,
      ];
      if (projectFilter) {
        projectConditions.push(eq(projects.id, projectFilter));
      }
      const where = and(...projectConditions);
      const [rows, totals] = await Promise.all([
        tx
          .select({
            id: projects.id,
            title: projects.name,
            reference: projects.code,
            excerpt: projects.clientName,
            status: projects.status,
          })
          .from(projects)
          .where(where)
          .limit(LIMIT),
        tx.select({ total: count() }).from(projects).where(where),
      ]);
      groups.projects = {
        items: rows.map((row) => ({
          id: row.id,
          title: row.title,
          reference: row.reference,
          excerpt: excerptOf(row.excerpt),
          status: row.status,
          type: null,
          projectId: row.id,
          projectName: row.title,
          projectCode: row.reference,
        })),
        total: Number(totals[0]?.total ?? 0),
      };
    }

    const searchDocuments = async (group: 'documents' | 'plans', typeCondition: SQL) => {
      const search = or(
        ilike(documents.code, like),
        ilike(documents.title, like),
        ilike(documents.description, like),
      );
      const conditions = [
        eq(documents.tenantId, tenantId),
        isNull(documents.deletedAt),
        typeCondition,
        search,
      ];
      if (projectFilter) {
        conditions.push(eq(documents.projectId, projectFilter));
      }
      const where = and(...conditions);
      const [rows, totals] = await Promise.all([
        tx
          .select({
            id: documents.id,
            title: documents.title,
            reference: documents.code,
            excerpt: documents.description,
            status: documents.status,
            type: documents.type,
            projectId: documents.projectId,
            projectName: projects.name,
            projectCode: projects.code,
          })
          .from(documents)
          .innerJoin(
            projects,
            and(eq(documents.projectId, projects.id), eq(projects.tenantId, tenantId)),
          )
          .where(where)
          .limit(LIMIT),
        tx.select({ total: count() }).from(documents).where(where),
      ]);
      groups[group] = {
        items: rows.map((row) => ({
          id: row.id,
          title: row.title,
          reference: row.reference,
          excerpt: excerptOf(row.excerpt),
          status: row.status as DocumentStatus,
          type: row.type as DocumentType,
          projectId: row.projectId,
          projectName: row.projectName,
          projectCode: row.projectCode,
        })),
        total: Number(totals[0]?.total ?? 0),
      };
    };

    if (can('document:read')) {
      await searchDocuments('documents', ne(documents.type, 'plan'));
      await searchDocuments('plans', eq(documents.type, 'plan'));
    }

    if (can('snag:read')) {
      const search = or(
        ilike(snags.reference, like),
        ilike(snags.title, like),
        ilike(snags.description, like),
      );
      const conditions = [eq(snags.tenantId, tenantId), isNull(snags.deletedAt), search];
      if (projectFilter) {
        conditions.push(eq(snags.projectId, projectFilter));
      }
      const where = and(...conditions);
      const [rows, totals] = await Promise.all([
        tx
          .select({
            id: snags.id,
            title: snags.title,
            reference: snags.reference,
            excerpt: snags.description,
            status: snags.status,
            type: snags.priority,
            projectId: snags.projectId,
            projectName: projects.name,
            projectCode: projects.code,
          })
          .from(snags)
          .innerJoin(
            projects,
            and(eq(snags.projectId, projects.id), eq(projects.tenantId, tenantId)),
          )
          .where(where)
          .limit(LIMIT),
        tx.select({ total: count() }).from(snags).where(where),
      ]);
      groups.snags = {
        items: rows.map((row) => ({
          id: row.id,
          title: row.title,
          reference: row.reference,
          excerpt: excerptOf(row.excerpt),
          status: row.status,
          type: row.type,
          projectId: row.projectId,
          projectName: row.projectName,
          projectCode: row.projectCode,
        })),
        total: Number(totals[0]?.total ?? 0),
      };
    }

    if (can('task:read')) {
      const search = or(
        ilike(tasks.reference, like),
        ilike(tasks.title, like),
        ilike(tasks.description, like),
      );
      const conditions = [eq(tasks.tenantId, tenantId), isNull(tasks.deletedAt), search];
      if (projectFilter) {
        conditions.push(eq(tasks.projectId, projectFilter));
      }
      const where = and(...conditions);
      const [rows, totals] = await Promise.all([
        tx
          .select({
            id: tasks.id,
            title: tasks.title,
            reference: tasks.reference,
            excerpt: tasks.description,
            status: tasks.status,
            type: tasks.priority,
            projectId: tasks.projectId,
            projectName: projects.name,
            projectCode: projects.code,
          })
          .from(tasks)
          .innerJoin(
            projects,
            and(eq(tasks.projectId, projects.id), eq(projects.tenantId, tenantId)),
          )
          .where(where)
          .limit(LIMIT),
        tx.select({ total: count() }).from(tasks).where(where),
      ]);
      groups.tasks = {
        items: rows.map((row) => ({
          id: row.id,
          title: row.title,
          reference: row.reference,
          excerpt: excerptOf(row.excerpt),
          status: row.status,
          type: row.type,
          projectId: row.projectId,
          projectName: row.projectName,
          projectCode: row.projectCode,
        })),
        total: Number(totals[0]?.total ?? 0),
      };
    }

    if (can('meeting:read')) {
      const search = or(
        ilike(meetings.reference, like),
        ilike(meetings.title, like),
        ilike(meetings.agenda, like),
      );
      const conditions = [eq(meetings.tenantId, tenantId), isNull(meetings.deletedAt), search];
      if (projectFilter) {
        conditions.push(eq(meetings.projectId, projectFilter));
      }
      const where = and(...conditions);
      const [rows, totals] = await Promise.all([
        tx
          .select({
            id: meetings.id,
            title: meetings.title,
            reference: meetings.reference,
            excerpt: meetings.agenda,
            status: meetings.status,
            type: meetings.type,
            projectId: meetings.projectId,
            projectName: projects.name,
            projectCode: projects.code,
          })
          .from(meetings)
          .innerJoin(
            projects,
            and(eq(meetings.projectId, projects.id), eq(projects.tenantId, tenantId)),
          )
          .where(where)
          .limit(LIMIT),
        tx.select({ total: count() }).from(meetings).where(where),
      ]);
      groups.meetings = {
        items: rows.map((row) => ({
          id: row.id,
          title: row.title,
          reference: row.reference,
          excerpt: excerptOf(row.excerpt),
          status: row.status,
          type: row.type,
          projectId: row.projectId,
          projectName: row.projectName,
          projectCode: row.projectCode,
        })),
        total: Number(totals[0]?.total ?? 0),
      };
    }

    if (can('member:read')) {
      const search = or(
        ilike(users.name, like),
        ilike(users.email, like),
        ilike(memberships.jobTitle, like),
      );
      const conditions = [
        eq(memberships.tenantId, tenantId),
        eq(memberships.status, 'active'),
        isNull(memberships.deletedAt),
        isNull(users.deletedAt),
        search,
      ];
      const base = tx
        .select({
          id: users.id,
          title: users.name,
          reference: users.email,
          excerpt: memberships.jobTitle,
          projectId: sql<string | null>`null`,
          projectName: sql<string | null>`null`,
          projectCode: sql<string | null>`null`,
        })
        .from(memberships)
        .innerJoin(users, eq(memberships.userId, users.id));
      const countBase = tx
        .select({ total: count() })
        .from(memberships)
        .innerJoin(users, eq(memberships.userId, users.id));

      if (projectFilter) {
        const projectJoin = and(
          eq(projectMemberships.membershipId, memberships.id),
          eq(projectMemberships.tenantId, tenantId),
          eq(projectMemberships.projectId, projectFilter),
        );
        const projectJoinQuery = tx
          .select({
            id: users.id,
            title: users.name,
            reference: users.email,
            excerpt: memberships.jobTitle,
            projectId: projects.id,
            projectName: projects.name,
            projectCode: projects.code,
          })
          .from(memberships)
          .innerJoin(users, eq(memberships.userId, users.id))
          .innerJoin(projectMemberships, projectJoin)
          .innerJoin(
            projects,
            and(eq(projects.id, projectFilter), eq(projects.tenantId, tenantId)),
          );
        const projectCountQuery = countBase.innerJoin(projectMemberships, projectJoin);
        const [rows, totals] = await Promise.all([
          projectJoinQuery.where(and(...conditions)).limit(LIMIT),
          projectCountQuery.where(and(...conditions)),
        ]);
        groups.members = {
          items: rows.map((row) => ({
            id: row.id,
            title: row.title,
            reference: row.reference,
            excerpt: excerptOf(row.excerpt),
            status: null,
            type: null,
            projectId: row.projectId,
            projectName: row.projectName,
            projectCode: row.projectCode,
          })),
          total: Number(totals[0]?.total ?? 0),
        };
      } else {
        const [rows, totals] = await Promise.all([
          base.where(and(...conditions)).limit(LIMIT),
          countBase.where(and(...conditions)),
        ]);
        groups.members = {
          items: rows.map((row) => ({
            id: row.id,
            title: row.title,
            reference: row.reference,
            excerpt: excerptOf(row.excerpt),
            status: null,
            type: null,
            projectId: null,
            projectName: null,
            projectCode: null,
          })),
          total: Number(totals[0]?.total ?? 0),
        };
      }
    }

    return { query, projectId: projectFilter ?? null, groups };
  });
}
