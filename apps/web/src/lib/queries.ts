'use client';

import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { apiFetch } from './api';
import {
  queryKeys,
  type DecisionFilters,
  type DocumentFilters,
  type MeetingFilters,
  type ObservationFilters,
  type ProjectFilters,
  type QualityCheckFilters,
  type SnagFilters,
  type TaskFilters,
  type VisitFilters,
} from './query-keys';
import type {
  DecisionRecord,
  DocumentDashboard,
  DocumentDetail,
  DocumentPage,
  MeetingRecord,
  MeResponse,
  NotificationPage,
  ObservationRecord,
  PagedResponse,
  PhotoRecord,
  ProjectMembersResponse,
  ProjectPage,
  ProjectResponse,
  ProjectStructureResponse,
  QualityCheckRecord,
  QualityDashboard,
  SiteVisitRecord,
  SnagRecord,
  TaskRecord,
  TenantMembersResponse,
  TenantResponse,
} from './types';

function shouldRetry(failureCount: number, error: Error): boolean {
  if (failureCount >= 2) {
    return false;
  }
  if (typeof error === 'object' && error !== null && 'status' in error) {
    const status = (error as { status?: unknown }).status;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      return false;
    }
  }
  return true;
}

export function useMe(): UseQueryResult<MeResponse> {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: () => apiFetch<MeResponse>('/api/v1/me'),
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

export function useTenant(tenantId: string | undefined): UseQueryResult<TenantResponse> {
  return useQuery({
    queryKey: queryKeys.tenant(tenantId ?? 'none'),
    queryFn: () => apiFetch<TenantResponse>(`/api/v1/tenants/${tenantId}`),
    enabled: Boolean(tenantId),
    staleTime: 120_000,
    retry: shouldRetry,
  });
}

export function useProjects(
  tenantId: string | undefined,
  filters: ProjectFilters,
): UseQueryResult<ProjectPage> {
  const params = new URLSearchParams();
  if (filters.search) {
    params.set('search', filters.search);
  }
  if (filters.status) {
    params.set('status', filters.status);
  }
  params.set('page', String(filters.page ?? 1));
  params.set('pageSize', '20');

  return useQuery({
    queryKey: queryKeys.projects(tenantId ?? 'none', filters),
    queryFn: () =>
      apiFetch<ProjectPage>(`/api/v1/tenants/${tenantId}/projects?${params.toString()}`),
    enabled: Boolean(tenantId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useProjectDirectory(tenantId: string | undefined): UseQueryResult<ProjectPage> {
  return useQuery({
    queryKey: queryKeys.projectDirectory(tenantId ?? 'none'),
    queryFn: () =>
      apiFetch<ProjectPage>(`/api/v1/tenants/${tenantId}/projects?page=1&pageSize=100`),
    enabled: Boolean(tenantId),
    staleTime: 30_000,
    retry: shouldRetry,
  });
}

export function useProject(
  tenantId: string | undefined,
  projectId: string | undefined,
): UseQueryResult<ProjectResponse> {
  return useQuery({
    queryKey: queryKeys.project(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () => apiFetch<ProjectResponse>(`/api/v1/tenants/${tenantId}/projects/${projectId}`),
    enabled: Boolean(tenantId && projectId),
    retry: shouldRetry,
  });
}

export function useStructure(
  tenantId: string | undefined,
  projectId: string | undefined,
): UseQueryResult<ProjectStructureResponse> {
  return useQuery({
    queryKey: queryKeys.structure(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<ProjectStructureResponse>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/structure`,
      ),
    enabled: Boolean(tenantId && projectId),
    retry: shouldRetry,
  });
}

export function useProjectMembers(
  tenantId: string | undefined,
  projectId: string | undefined,
): UseQueryResult<ProjectMembersResponse> {
  return useQuery({
    queryKey: queryKeys.projectMembers(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<ProjectMembersResponse>(`/api/v1/tenants/${tenantId}/projects/${projectId}/members`),
    enabled: Boolean(tenantId && projectId),
    retry: shouldRetry,
  });
}

export function useTenantMembers(
  tenantId: string | undefined,
  enabled = true,
): UseQueryResult<TenantMembersResponse> {
  return useQuery({
    queryKey: queryKeys.tenantMembers(tenantId ?? 'none'),
    queryFn: () => apiFetch<TenantMembersResponse>(`/api/v1/tenants/${tenantId}/members`),
    enabled: Boolean(tenantId) && enabled,
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

export function useNotifications(tenantId: string | undefined): UseQueryResult<NotificationPage> {
  return useQuery({
    queryKey: queryKeys.notifications(tenantId ?? 'none'),
    queryFn: () =>
      apiFetch<NotificationPage>(`/api/v1/tenants/${tenantId}/notifications?page=1&pageSize=20`),
    enabled: Boolean(tenantId),
    retry: shouldRetry,
  });
}

type QueryValue = string | number | boolean | undefined;

function buildQuery(values: Readonly<Record<string, QueryValue>>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === '' || value === false) {
      continue;
    }
    params.set(key, String(value));
  }
  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
}

export function useDocuments(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: DocumentFilters,
): UseQueryResult<DocumentPage> {
  return useQuery({
    queryKey: queryKeys.documents(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<DocumentPage>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/documents${buildQuery({
          page: filters.page ?? 1,
          pageSize: 20,
          search: filters.search,
          type: filters.type,
          status: filters.status,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useDocument(
  tenantId: string | undefined,
  projectId: string | undefined,
  documentId: string | undefined,
): UseQueryResult<{ document: DocumentDetail }> {
  return useQuery({
    queryKey: queryKeys.document(tenantId ?? 'none', projectId ?? 'none', documentId ?? 'none'),
    queryFn: () =>
      apiFetch<{ document: DocumentDetail }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/documents/${documentId}`,
      ),
    enabled: Boolean(tenantId && projectId && documentId),
    retry: shouldRetry,
  });
}

export function useSiteVisits(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: VisitFilters,
): UseQueryResult<PagedResponse<SiteVisitRecord>> {
  return useQuery({
    queryKey: queryKeys.visits(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<SiteVisitRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/visits${buildQuery({
          page: filters.page ?? 1,
          pageSize: 20,
          search: filters.search,
          status: filters.status,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useObservations(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: ObservationFilters,
): UseQueryResult<PagedResponse<ObservationRecord>> {
  return useQuery({
    queryKey: queryKeys.observations(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<ObservationRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/observations${buildQuery({
          page: filters.page ?? 1,
          pageSize: 20,
          search: filters.search,
          status: filters.status,
          severity: filters.severity,
          visitId: filters.visitId,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useSnags(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: SnagFilters,
): UseQueryResult<PagedResponse<SnagRecord>> {
  return useQuery({
    queryKey: queryKeys.snags(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<SnagRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/snags${buildQuery({
          page: filters.page ?? 1,
          pageSize: 20,
          search: filters.search,
          status: filters.status,
          priority: filters.priority,
          overdue: filters.overdue,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useQualityChecks(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: QualityCheckFilters,
): UseQueryResult<PagedResponse<QualityCheckRecord>> {
  return useQuery({
    queryKey: queryKeys.qualityChecks(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<QualityCheckRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/quality-checks${buildQuery({
          page: filters.page ?? 1,
          pageSize: 20,
          search: filters.search,
          status: filters.status,
          result: filters.result,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useSnagPhotos(
  tenantId: string | undefined,
  projectId: string | undefined,
  snagId: string | undefined,
): UseQueryResult<PagedResponse<PhotoRecord>> {
  return useQuery({
    queryKey: queryKeys.photos(tenantId ?? 'none', projectId ?? 'none', snagId ?? 'none'),
    queryFn: () =>
      apiFetch<PagedResponse<PhotoRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/photos?snagId=${snagId}&page=1&pageSize=100`,
      ),
    enabled: Boolean(tenantId && projectId && snagId),
    retry: shouldRetry,
  });
}

export function useMeetings(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: MeetingFilters,
): UseQueryResult<PagedResponse<MeetingRecord>> {
  return useQuery({
    queryKey: queryKeys.meetings(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<MeetingRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/meetings${buildQuery({
          page: filters.page ?? 1,
          pageSize: 20,
          search: filters.search,
          status: filters.status,
          type: filters.type,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useDecisions(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: DecisionFilters,
): UseQueryResult<PagedResponse<DecisionRecord>> {
  return useQuery({
    queryKey: queryKeys.decisions(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<DecisionRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/decisions${buildQuery({
          page: filters.page ?? 1,
          pageSize: 20,
          search: filters.search,
          status: filters.status,
          meetingId: filters.meetingId,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useTasks(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: TaskFilters,
): UseQueryResult<PagedResponse<TaskRecord>> {
  return useQuery({
    queryKey: queryKeys.tasks(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<TaskRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/tasks${buildQuery({
          page: filters.page ?? 1,
          pageSize: 20,
          search: filters.search,
          status: filters.status,
          priority: filters.priority,
          overdue: filters.overdue,
          decisionId: filters.decisionId,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useQualityDashboard(
  tenantId: string | undefined,
  projectId: string | undefined,
): UseQueryResult<{ dashboard: QualityDashboard }> {
  return useQuery({
    queryKey: queryKeys.qualityDashboard(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<{ dashboard: QualityDashboard }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/dashboard/quality`,
      ),
    enabled: Boolean(tenantId && projectId),
    retry: shouldRetry,
  });
}

export function useDocumentDashboard(
  tenantId: string | undefined,
  projectId: string | undefined,
): UseQueryResult<{ dashboard: DocumentDashboard }> {
  return useQuery({
    queryKey: queryKeys.documentDashboard(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<{ dashboard: DocumentDashboard }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/dashboard/documents`,
      ),
    enabled: Boolean(tenantId && projectId),
    retry: shouldRetry,
  });
}
