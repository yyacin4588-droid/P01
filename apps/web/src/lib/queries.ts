'use client';

import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { apiFetch } from './api';
import { queryKeys, type ProjectFilters } from './query-keys';
import type {
  MeResponse,
  NotificationPage,
  ProjectMembersResponse,
  ProjectPage,
  ProjectResponse,
  ProjectStructureResponse,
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
