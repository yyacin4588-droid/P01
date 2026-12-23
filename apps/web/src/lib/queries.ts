'use client';

import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { apiFetch } from './api';
import {
  queryKeys,
  type AcceptanceFilters,
  type ApiKeyFilters,
  type BimClashFilters,
  type BimComparisonFilters,
  type BimElementFilters,
  type BimModelFilters,
  type CertificationFilters,
  type ContractFilters,
  type DailyReportFilters,
  type DecisionFilters,
  type DocumentFilters,
  type EquipmentFilters,
  type InvoiceFilters,
  type LabTestFilters,
  type LibraryResourceFilters,
  type MaintenanceFilters,
  type MaterialFilters,
  type MeetingFilters,
  type ObservationFilters,
  type PaymentFilters,
  type PenaltyFilters,
  type ProjectFilters,
  type QualityCheckFilters,
  type QuantityFilters,
  type RetentionFilters,
  type ScheduleActivityFilters,
  type SnagFilters,
  type StakeholderFilters,
  type StatementFilters,
  type StockItemFilters,
  type TaskFilters,
  type VisitFilters,
  type WarrantyFilters,
  type WorkforceFilters,
} from './query-keys';
import type {
  AcceptanceRecord,
  AcceptanceResponse,
  AdminSystemResponse,
  AiConversationDetail,
  AiConversationsResponse,
  AiDashboardResponse,
  AiIngestionJobsResponse,
  AiRecommendationsResponse,
  ApiKeyRecord,
  ArchitectureDashboard,
  AuditEntryRecord,
  BimClashRecord,
  BimDashboard,
  BimElementLinkRecord,
  BimElementRecord,
  BimModelRecord,
  BimPointCloudRecord,
  BimProgressRenderRecord,
  BimQuantitiesSummary,
  BuildingPassportResponse,
  CertificationRecord,
  ContractRecord,
  CriticalPathResult,
  DailyReportRecord,
  DecisionRecord,
  DocumentDashboard,
  DocumentDetail,
  DocumentPage,
  EquipmentRecord,
  FieldDashboard,
  FinanceDashboard,
  FourDTimeline,
  PlannedActualComparison,
  GeneralDashboard,
  GlobalSearchResponse,
  InvoiceRecord,
  LabTestRecord,
  LibraryResourceRecord,
  MaintenanceRecord,
  MaterialRecord,
  MeetingRecord,
  MeResponse,
  NotificationPage,
  ObservationRecord,
  PagedResponse,
  PaymentRecord,
  PenaltyRecord,
  PhotoRecord,
  ProjectMembersResponse,
  ProjectPage,
  ProjectResponse,
  ProjectStructureResponse,
  QualityCheckRecord,
  QualityDashboard,
  QuantityRecord,
  ResourcesDashboard,
  RetentionRecord,
  ScheduleActivityRecord,
  ScheduleDependencyRecord,
  SiteVisitRecord,
  SnagRecord,
  StakeholderRecord,
  StatementRecord,
  StockItemRecord,
  StockMovementRecord,
  TaskRecord,
  TechnicalDashboard,
  TenantMembersResponse,
  TenantResponse,
  McpToolsResponse,
  WarrantyRecord,
  WhatsAppConfigResponse,
  WhatsAppMessagesResponse,
  WorkforceRecord,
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

export function useGlobalSearch(
  tenantId: string | undefined,
  projectId: string | undefined,
  query: string,
  enabled = true,
): UseQueryResult<GlobalSearchResponse> {
  const trimmed = query.trim();
  return useQuery({
    queryKey: queryKeys.globalSearch(tenantId ?? 'none', projectId ?? '', trimmed),
    queryFn: ({ signal }) =>
      apiFetch<GlobalSearchResponse>(
        `/api/v1/tenants/${tenantId}/search${buildQuery({
          q: trimmed,
          projectId,
        })}`,
        { signal },
      ),
    enabled: Boolean(tenantId && trimmed.length >= 2 && enabled),
    staleTime: 5_000,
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
          pageSize: filters.pageSize ?? 20,
          search: filters.search,
          type: filters.type,
          status: filters.status,
          missingVersion: filters.missingVersion ? 'true' : undefined,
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

export function useDailyReports(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: DailyReportFilters,
): UseQueryResult<PagedResponse<DailyReportRecord>> {
  return useQuery({
    queryKey: queryKeys.dailyReports(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<DailyReportRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/daily-reports${buildQuery({
          page: filters.page ?? 1,
          pageSize: 20,
          search: filters.search,
          status: filters.status,
          from: filters.from,
          to: filters.to,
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

export function useLabTests(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: LabTestFilters,
): UseQueryResult<PagedResponse<LabTestRecord>> {
  return useQuery({
    queryKey: queryKeys.labTests(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<LabTestRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/lab-tests${buildQuery({
          page: filters.page ?? 1,
          pageSize: 20,
          search: filters.search,
          testType: filters.testType,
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
  enabled = true,
): UseQueryResult<{ dashboard: QualityDashboard }> {
  return useQuery({
    queryKey: queryKeys.qualityDashboard(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<{ dashboard: QualityDashboard }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/dashboard/quality`,
      ),
    enabled: Boolean(tenantId && projectId) && enabled,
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

export function useArchitectureDashboard(
  tenantId: string | undefined,
  projectId: string | undefined,
): UseQueryResult<{ dashboard: ArchitectureDashboard }> {
  return useQuery({
    queryKey: queryKeys.architectureDashboard(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<{ dashboard: ArchitectureDashboard }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/dashboard/architecture`,
      ),
    enabled: Boolean(tenantId && projectId),
    retry: shouldRetry,
  });
}

export function useGeneralDashboard(
  tenantId: string | undefined,
  enabled = true,
): UseQueryResult<{ dashboard: GeneralDashboard }> {
  return useQuery({
    queryKey: queryKeys.generalDashboard(tenantId ?? 'none'),
    queryFn: () =>
      apiFetch<{ dashboard: GeneralDashboard }>(`/api/v1/tenants/${tenantId}/dashboard/general`),
    enabled: Boolean(tenantId) && enabled,
    retry: shouldRetry,
  });
}

export function useFieldDashboard(
  tenantId: string | undefined,
  projectId: string | undefined,
  enabled = true,
): UseQueryResult<{ dashboard: FieldDashboard }> {
  return useQuery({
    queryKey: queryKeys.fieldDashboard(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<{ dashboard: FieldDashboard }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/dashboard/field`,
      ),
    enabled: Boolean(tenantId && projectId) && enabled,
    retry: shouldRetry,
  });
}

export function useFinanceDashboard(
  tenantId: string | undefined,
  projectId: string | undefined,
  enabled = true,
): UseQueryResult<{ dashboard: FinanceDashboard }> {
  return useQuery({
    queryKey: queryKeys.financeDashboard(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<{ dashboard: FinanceDashboard }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/dashboard/finance`,
      ),
    enabled: Boolean(tenantId && projectId) && enabled,
    retry: shouldRetry,
  });
}

export function useResourcesDashboard(
  tenantId: string | undefined,
  projectId: string | undefined,
  enabled = true,
): UseQueryResult<{ dashboard: ResourcesDashboard }> {
  return useQuery({
    queryKey: queryKeys.resourcesDashboard(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<{ dashboard: ResourcesDashboard }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/dashboard/resources`,
      ),
    enabled: Boolean(tenantId && projectId) && enabled,
    retry: shouldRetry,
  });
}

export function useStakeholders(
  tenantId: string | undefined,
  filters: StakeholderFilters,
): UseQueryResult<PagedResponse<StakeholderRecord>> {
  return useQuery({
    queryKey: queryKeys.stakeholders(tenantId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<StakeholderRecord>>(
        `/api/v1/tenants/${tenantId}/stakeholders${buildQuery({
          page: filters.page ?? 1,
          pageSize: filters.pageSize ?? 20,
          search: filters.search,
          type: filters.type,
          active: filters.active,
        })}`,
      ),
    enabled: Boolean(tenantId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useStakeholderDirectory(
  tenantId: string | undefined,
): UseQueryResult<PagedResponse<StakeholderRecord>> {
  return useQuery({
    queryKey: queryKeys.stakeholderDirectory(tenantId ?? 'none'),
    queryFn: () =>
      apiFetch<PagedResponse<StakeholderRecord>>(
        `/api/v1/tenants/${tenantId}/stakeholders?page=1&pageSize=100`,
      ),
    enabled: Boolean(tenantId),
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

export function useContracts(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: ContractFilters,
): UseQueryResult<PagedResponse<ContractRecord>> {
  return useQuery({
    queryKey: queryKeys.contracts(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<ContractRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/contracts${buildQuery({
          page: filters.page ?? 1,
          pageSize: 20,
          search: filters.search,
          status: filters.status,
          type: filters.type,
          stakeholderId: filters.stakeholderId,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useContractDirectory(
  tenantId: string | undefined,
  projectId: string | undefined,
): UseQueryResult<PagedResponse<ContractRecord>> {
  return useQuery({
    queryKey: queryKeys.contractDirectory(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<PagedResponse<ContractRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/contracts?page=1&pageSize=100`,
      ),
    enabled: Boolean(tenantId && projectId),
    staleTime: 30_000,
    retry: shouldRetry,
  });
}

export function useScheduleActivities(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: ScheduleActivityFilters,
): UseQueryResult<PagedResponse<ScheduleActivityRecord>> {
  return useQuery({
    queryKey: queryKeys.scheduleActivities(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<ScheduleActivityRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/schedule/activities${buildQuery({
          page: filters.page ?? 1,
          pageSize: 100,
          search: filters.search,
          status: filters.status,
          lotId: filters.lotId,
          buildingId: filters.buildingId,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useScheduleActivityDirectory(
  tenantId: string | undefined,
  projectId: string | undefined,
): UseQueryResult<PagedResponse<ScheduleActivityRecord>> {
  return useQuery({
    queryKey: queryKeys.scheduleActivityDirectory(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<PagedResponse<ScheduleActivityRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/schedule/activities?page=1&pageSize=100`,
      ),
    enabled: Boolean(tenantId && projectId),
    staleTime: 30_000,
    retry: shouldRetry,
  });
}

export function useScheduleDependencies(
  tenantId: string | undefined,
  projectId: string | undefined,
): UseQueryResult<{ dependencies: readonly ScheduleDependencyRecord[] }> {
  return useQuery({
    queryKey: queryKeys.scheduleDependencies(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<{ dependencies: readonly ScheduleDependencyRecord[] }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/schedule/dependencies`,
      ),
    enabled: Boolean(tenantId && projectId),
    retry: shouldRetry,
  });
}

export function useCriticalPath(
  tenantId: string | undefined,
  projectId: string | undefined,
  enabled = true,
): UseQueryResult<{ criticalPath: CriticalPathResult }> {
  return useQuery({
    queryKey: queryKeys.criticalPath(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<{ criticalPath: CriticalPathResult }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/schedule/critical-path`,
      ),
    enabled: Boolean(tenantId && projectId) && enabled,
    retry: shouldRetry,
  });
}

export function useQuantities(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: QuantityFilters,
): UseQueryResult<PagedResponse<QuantityRecord>> {
  return useQuery({
    queryKey: queryKeys.quantities(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<QuantityRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/quantities${buildQuery({
          page: filters.page ?? 1,
          pageSize: 20,
          search: filters.search,
          lotId: filters.lotId,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useQuantityDirectory(
  tenantId: string | undefined,
  projectId: string | undefined,
): UseQueryResult<PagedResponse<QuantityRecord>> {
  return useQuery({
    queryKey: queryKeys.quantityDirectory(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<PagedResponse<QuantityRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/quantities?page=1&pageSize=100`,
      ),
    enabled: Boolean(tenantId && projectId),
    staleTime: 30_000,
    retry: shouldRetry,
  });
}

export function useCertifications(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: CertificationFilters,
): UseQueryResult<PagedResponse<CertificationRecord>> {
  return useQuery({
    queryKey: queryKeys.certifications(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<CertificationRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/certifications${buildQuery({
          page: filters.page ?? 1,
          pageSize: 20,
          search: filters.search,
          status: filters.status,
          lotId: filters.lotId,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useCertificationDirectory(
  tenantId: string | undefined,
  projectId: string | undefined,
): UseQueryResult<PagedResponse<CertificationRecord>> {
  return useQuery({
    queryKey: queryKeys.certificationDirectory(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<PagedResponse<CertificationRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/certifications?page=1&pageSize=100`,
      ),
    enabled: Boolean(tenantId && projectId),
    staleTime: 30_000,
    retry: shouldRetry,
  });
}

export function useStatements(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: StatementFilters,
): UseQueryResult<PagedResponse<StatementRecord>> {
  return useQuery({
    queryKey: queryKeys.statements(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<StatementRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/statements${buildQuery({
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

export function useStatementDirectory(
  tenantId: string | undefined,
  projectId: string | undefined,
): UseQueryResult<PagedResponse<StatementRecord>> {
  return useQuery({
    queryKey: queryKeys.statementDirectory(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<PagedResponse<StatementRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/statements?page=1&pageSize=100`,
      ),
    enabled: Boolean(tenantId && projectId),
    staleTime: 30_000,
    retry: shouldRetry,
  });
}

export function useInvoices(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: InvoiceFilters,
): UseQueryResult<PagedResponse<InvoiceRecord>> {
  return useQuery({
    queryKey: queryKeys.invoices(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<InvoiceRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/invoices${buildQuery({
          page: filters.page ?? 1,
          pageSize: 20,
          search: filters.search,
          status: filters.status,
          stakeholderId: filters.stakeholderId,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useInvoiceDirectory(
  tenantId: string | undefined,
  projectId: string | undefined,
): UseQueryResult<PagedResponse<InvoiceRecord>> {
  return useQuery({
    queryKey: queryKeys.invoiceDirectory(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<PagedResponse<InvoiceRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/invoices?page=1&pageSize=100`,
      ),
    enabled: Boolean(tenantId && projectId),
    staleTime: 30_000,
    retry: shouldRetry,
  });
}

export function usePayments(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: PaymentFilters,
): UseQueryResult<PagedResponse<PaymentRecord>> {
  return useQuery({
    queryKey: queryKeys.payments(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<PaymentRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/payments${buildQuery({
          page: filters.page ?? 1,
          pageSize: 20,
          search: filters.search,
          status: filters.status,
          invoiceId: filters.invoiceId,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useRetentions(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: RetentionFilters,
): UseQueryResult<PagedResponse<RetentionRecord>> {
  return useQuery({
    queryKey: queryKeys.retentions(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<RetentionRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/retentions${buildQuery({
          page: filters.page ?? 1,
          pageSize: 20,
          status: filters.status,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function usePenalties(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: PenaltyFilters,
): UseQueryResult<PagedResponse<PenaltyRecord>> {
  return useQuery({
    queryKey: queryKeys.penalties(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<PenaltyRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/penalties${buildQuery({
          page: filters.page ?? 1,
          pageSize: 20,
          search: filters.search,
          status: filters.status,
          stakeholderId: filters.stakeholderId,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useMaterials(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: MaterialFilters,
): UseQueryResult<PagedResponse<MaterialRecord>> {
  return useQuery({
    queryKey: queryKeys.materials(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<MaterialRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/materials${buildQuery({
          page: filters.page ?? 1,
          pageSize: 20,
          search: filters.search,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useMaterialDirectory(
  tenantId: string | undefined,
  projectId: string | undefined,
): UseQueryResult<PagedResponse<MaterialRecord>> {
  return useQuery({
    queryKey: queryKeys.materialDirectory(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<PagedResponse<MaterialRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/materials?page=1&pageSize=100`,
      ),
    enabled: Boolean(tenantId && projectId),
    staleTime: 30_000,
    retry: shouldRetry,
  });
}

export function useStockItems(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: StockItemFilters,
): UseQueryResult<PagedResponse<StockItemRecord>> {
  return useQuery({
    queryKey: queryKeys.stockItems(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<StockItemRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/stock-items${buildQuery({
          page: filters.page ?? 1,
          pageSize: 20,
          search: filters.search,
          belowMinimum: filters.belowMinimum,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useStockMovements(
  tenantId: string | undefined,
  projectId: string | undefined,
  stockItemId: string | undefined,
): UseQueryResult<PagedResponse<StockMovementRecord>> {
  return useQuery({
    queryKey: ['stock-movements', tenantId ?? 'none', projectId ?? 'none', stockItemId ?? 'none'],
    queryFn: () =>
      apiFetch<PagedResponse<StockMovementRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/stock-items/${stockItemId}/movements?page=1&pageSize=100`,
      ),
    enabled: Boolean(tenantId && projectId && stockItemId),
    retry: shouldRetry,
  });
}

export function useEquipment(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: EquipmentFilters,
): UseQueryResult<PagedResponse<EquipmentRecord>> {
  return useQuery({
    queryKey: queryKeys.equipment(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<EquipmentRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/equipment${buildQuery({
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

export function useWorkforce(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: WorkforceFilters,
): UseQueryResult<PagedResponse<WorkforceRecord>> {
  return useQuery({
    queryKey: queryKeys.workforce(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<WorkforceRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/workforce${buildQuery({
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

export function useBimModels(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: BimModelFilters,
): UseQueryResult<PagedResponse<BimModelRecord>> {
  return useQuery({
    queryKey: queryKeys.bimModels(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<BimModelRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/models${buildQuery({
          page: filters.page ?? 1,
          pageSize: 20,
          search: filters.search,
          status: filters.status,
          discipline: filters.discipline,
          buildingId: filters.buildingId,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useBimModelDirectory(
  tenantId: string | undefined,
  projectId: string | undefined,
): UseQueryResult<PagedResponse<BimModelRecord>> {
  return useQuery({
    queryKey: queryKeys.bimModelDirectory(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<PagedResponse<BimModelRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/models?page=1&pageSize=100`,
      ),
    enabled: Boolean(tenantId && projectId),
    staleTime: 30_000,
    retry: shouldRetry,
  });
}

export function useBimElements(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: BimElementFilters,
): UseQueryResult<PagedResponse<BimElementRecord>> {
  return useQuery({
    queryKey: queryKeys.bimElements(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<BimElementRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/elements${buildQuery({
          page: filters.page ?? 1,
          pageSize: 50,
          modelId: filters.modelId,
          buildingId: filters.buildingId,
          storeyExpressId: filters.storeyExpressId,
          ifcType: filters.ifcType,
          search: filters.search,
          linked: filters.linked,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useBimElementLinks(
  tenantId: string | undefined,
  projectId: string | undefined,
  elementId?: string,
): UseQueryResult<{ links: readonly BimElementLinkRecord[] }> {
  return useQuery({
    queryKey: queryKeys.bimElementLinks(tenantId ?? 'none', projectId ?? 'none', elementId),
    queryFn: () =>
      apiFetch<{ links: readonly BimElementLinkRecord[] }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/element-links${buildQuery({
          elementId,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    retry: shouldRetry,
  });
}

export function useBimTimeline(
  tenantId: string | undefined,
  projectId: string | undefined,
): UseQueryResult<FourDTimeline> {
  return useQuery({
    queryKey: queryKeys.bimTimeline(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<FourDTimeline>(`/api/v1/tenants/${tenantId}/projects/${projectId}/bim/4d/timeline`),
    enabled: Boolean(tenantId && projectId),
    staleTime: 30_000,
    retry: shouldRetry,
  });
}

export function useBimComparison(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: BimComparisonFilters,
): UseQueryResult<PlannedActualComparison> {
  return useQuery({
    queryKey: queryKeys.bimComparison(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PlannedActualComparison>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/4d/planned-actual${buildQuery({
          date: filters.date,
          tolerance: filters.tolerance,
          modelId: filters.modelId,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useBimClashes(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: BimClashFilters,
): UseQueryResult<PagedResponse<BimClashRecord>> {
  return useQuery({
    queryKey: queryKeys.bimClashes(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<BimClashRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/clashes${buildQuery({
          page: filters.page ?? 1,
          pageSize: 20,
          status: filters.status,
          severity: filters.severity,
          modelId: filters.modelId,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    placeholderData: (previous) => previous,
    retry: shouldRetry,
  });
}

export function useBimClashDirectory(
  tenantId: string | undefined,
  projectId: string | undefined,
): UseQueryResult<PagedResponse<BimClashRecord>> {
  return useQuery({
    queryKey: queryKeys.bimClashDirectory(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<PagedResponse<BimClashRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/clashes?page=1&pageSize=100`,
      ),
    enabled: Boolean(tenantId && projectId),
    staleTime: 30_000,
    retry: shouldRetry,
  });
}

export function useBimPointClouds(
  tenantId: string | undefined,
  projectId: string | undefined,
): UseQueryResult<{ pointClouds: readonly BimPointCloudRecord[] }> {
  return useQuery({
    queryKey: queryKeys.bimPointClouds(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<{ pointClouds: readonly BimPointCloudRecord[] }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/point-clouds`,
      ),
    enabled: Boolean(tenantId && projectId),
    retry: shouldRetry,
  });
}

export function useBimProgressRenders(
  tenantId: string | undefined,
  projectId: string | undefined,
): UseQueryResult<{ renders: readonly BimProgressRenderRecord[] }> {
  return useQuery({
    queryKey: queryKeys.bimProgressRenders(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<{ renders: readonly BimProgressRenderRecord[] }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/progress-renders`,
      ),
    enabled: Boolean(tenantId && projectId),
    retry: shouldRetry,
  });
}

export function useBimQuantities(
  tenantId: string | undefined,
  projectId: string | undefined,
  modelId?: string,
): UseQueryResult<{ summary: BimQuantitiesSummary }> {
  return useQuery({
    queryKey: queryKeys.bimQuantities(tenantId ?? 'none', projectId ?? 'none', modelId),
    queryFn: () =>
      apiFetch<{ summary: BimQuantitiesSummary }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/quantities${buildQuery({
          modelId,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId),
    retry: shouldRetry,
  });
}

export function useBimDashboard(
  tenantId: string | undefined,
  projectId: string | undefined,
): UseQueryResult<{ dashboard: BimDashboard }> {
  return useQuery({
    queryKey: queryKeys.bimDashboard(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<{ dashboard: BimDashboard }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/dashboard/bim`,
      ),
    enabled: Boolean(tenantId && projectId),
    retry: shouldRetry,
  });
}

export function useTechnicalDashboard(
  tenantId: string | undefined,
  projectId: string | undefined,
): UseQueryResult<{ dashboard: TechnicalDashboard }> {
  return useQuery({
    queryKey: queryKeys.technicalDashboard(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<{ dashboard: TechnicalDashboard }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/dashboard/technical`,
      ),
    enabled: Boolean(tenantId && projectId),
    retry: shouldRetry,
  });
}

export function useAiDashboard(
  tenantId: string | undefined,
  projectId: string | undefined,
  enabled = true,
): UseQueryResult<AiDashboardResponse> {
  return useQuery({
    queryKey: queryKeys.aiDashboard(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<AiDashboardResponse>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/ai/dashboard`,
      ),
    enabled: Boolean(tenantId && projectId) && enabled,
    retry: shouldRetry,
  });
}

export function useAiConversations(
  tenantId: string | undefined,
  projectId: string | undefined,
  enabled = true,
): UseQueryResult<AiConversationsResponse> {
  return useQuery({
    queryKey: queryKeys.aiConversations(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<AiConversationsResponse>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/ai/conversations`,
      ),
    enabled: Boolean(tenantId && projectId) && enabled,
    retry: shouldRetry,
  });
}

export function useAiConversation(
  tenantId: string | undefined,
  projectId: string | undefined,
  conversationId: string | undefined,
): UseQueryResult<{ conversation: AiConversationDetail }> {
  return useQuery({
    queryKey: queryKeys.aiConversation(
      tenantId ?? 'none',
      projectId ?? 'none',
      conversationId ?? 'none',
    ),
    queryFn: () =>
      apiFetch<{ conversation: AiConversationDetail }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/ai/conversations/${conversationId}`,
      ),
    enabled: Boolean(tenantId && projectId && conversationId),
    retry: shouldRetry,
  });
}

export function useAiRecommendations(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: { readonly status?: string; readonly type?: string } = {},
  enabled = true,
): UseQueryResult<AiRecommendationsResponse> {
  return useQuery({
    queryKey: queryKeys.aiRecommendations(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<AiRecommendationsResponse>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/ai/recommendations${buildQuery({
          status: filters.status,
          type: filters.type,
          limit: 100,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId) && enabled,
    retry: shouldRetry,
  });
}

export function useAiIngestionJobs(
  tenantId: string | undefined,
  projectId: string | undefined,
  enabled = true,
): UseQueryResult<AiIngestionJobsResponse> {
  return useQuery({
    queryKey: queryKeys.aiIngestionJobs(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<AiIngestionJobsResponse>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/ai/ingestion`,
      ),
    enabled: Boolean(tenantId && projectId) && enabled,
    retry: shouldRetry,
  });
}

export function useAiMcpTools(
  tenantId: string | undefined,
  projectId: string | undefined,
  enabled = true,
): UseQueryResult<McpToolsResponse> {
  return useQuery({
    queryKey: queryKeys.aiMcpTools(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<McpToolsResponse>(`/api/v1/tenants/${tenantId}/projects/${projectId}/ai/mcp`, {
        method: 'POST',
        body: JSON.stringify({ jsonrpc: '2.0', id: 'tools', method: 'tools/list' }),
      }),
    enabled: Boolean(tenantId && projectId) && enabled,
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

export function useWhatsAppConfig(
  tenantId: string | undefined,
  enabled = true,
): UseQueryResult<WhatsAppConfigResponse> {
  return useQuery({
    queryKey: queryKeys.whatsappConfig(tenantId ?? 'none'),
    queryFn: () => apiFetch<WhatsAppConfigResponse>(`/api/v1/tenants/${tenantId}/whatsapp/config`),
    enabled: Boolean(tenantId) && enabled,
    retry: shouldRetry,
  });
}

export function useWhatsAppMessages(
  tenantId: string | undefined,
  direction?: 'inbound' | 'outbound',
  enabled = true,
): UseQueryResult<WhatsAppMessagesResponse> {
  return useQuery({
    queryKey: queryKeys.whatsappMessages(tenantId ?? 'none', direction),
    queryFn: () =>
      apiFetch<WhatsAppMessagesResponse>(
        `/api/v1/tenants/${tenantId}/whatsapp/messages${buildQuery({ direction, limit: 100 })}`,
      ),
    enabled: Boolean(tenantId) && enabled,
    retry: shouldRetry,
  });
}

export function useAcceptances(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: AcceptanceFilters = {},
  enabled = true,
): UseQueryResult<PagedResponse<AcceptanceRecord>> {
  return useQuery({
    queryKey: queryKeys.acceptances(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<AcceptanceRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/acceptances${buildQuery({
          search: filters.search,
          status: filters.status,
          type: filters.type,
          page: filters.page,
          pageSize: 20,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId) && enabled,
    retry: shouldRetry,
  });
}

export function useAcceptanceDirectory(
  tenantId: string | undefined,
  projectId: string | undefined,
  enabled = true,
): UseQueryResult<PagedResponse<AcceptanceRecord>> {
  return useQuery({
    queryKey: queryKeys.acceptancesDirectory(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<PagedResponse<AcceptanceRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/acceptances?page=1&pageSize=100`,
      ),
    enabled: Boolean(tenantId && projectId) && enabled,
    retry: shouldRetry,
  });
}

export function useAcceptance(
  tenantId: string | undefined,
  projectId: string | undefined,
  acceptanceId: string | undefined,
): UseQueryResult<AcceptanceResponse> {
  return useQuery({
    queryKey: ['acceptance', tenantId ?? 'none', projectId ?? 'none', acceptanceId ?? 'none'],
    queryFn: () =>
      apiFetch<AcceptanceResponse>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/acceptances/${acceptanceId}`,
      ),
    enabled: Boolean(tenantId && projectId && acceptanceId),
    retry: shouldRetry,
  });
}

export function useWarranties(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: WarrantyFilters = {},
  enabled = true,
): UseQueryResult<PagedResponse<WarrantyRecord>> {
  return useQuery({
    queryKey: queryKeys.warranties(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<WarrantyRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/warranties${buildQuery({
          search: filters.search,
          status: filters.status,
          type: filters.type,
          page: filters.page,
          pageSize: 20,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId) && enabled,
    retry: shouldRetry,
  });
}

export function useMaintenance(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: MaintenanceFilters = {},
  enabled = true,
): UseQueryResult<PagedResponse<MaintenanceRecord>> {
  return useQuery({
    queryKey: queryKeys.maintenance(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<MaintenanceRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/maintenance${buildQuery({
          search: filters.search,
          status: filters.status,
          type: filters.type,
          page: filters.page,
          pageSize: 20,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId) && enabled,
    retry: shouldRetry,
  });
}

export function useMaintenanceDirectory(
  tenantId: string | undefined,
  projectId: string | undefined,
  enabled = true,
): UseQueryResult<PagedResponse<MaintenanceRecord>> {
  return useQuery({
    queryKey: queryKeys.maintenanceDirectory(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<PagedResponse<MaintenanceRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/maintenance?page=1&pageSize=100`,
      ),
    enabled: Boolean(tenantId && projectId) && enabled,
    retry: shouldRetry,
  });
}

export function useLibraryResources(
  tenantId: string | undefined,
  projectId: string | undefined,
  filters: LibraryResourceFilters = {},
  enabled = true,
): UseQueryResult<PagedResponse<LibraryResourceRecord>> {
  return useQuery({
    queryKey: queryKeys.libraryResources(tenantId ?? 'none', projectId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<LibraryResourceRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/library${buildQuery({
          search: filters.search,
          category: filters.category,
          status: filters.status,
          language: filters.language,
          page: filters.page,
          pageSize: 20,
        })}`,
      ),
    enabled: Boolean(tenantId && projectId) && enabled,
    retry: shouldRetry,
  });
}

export function useBuildingPassport(
  tenantId: string | undefined,
  projectId: string | undefined,
  enabled = true,
): UseQueryResult<BuildingPassportResponse> {
  return useQuery({
    queryKey: queryKeys.buildingPassport(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<BuildingPassportResponse>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/passport`,
      ),
    enabled: Boolean(tenantId && projectId) && enabled,
    retry: shouldRetry,
  });
}

export function useApiKeys(
  tenantId: string | undefined,
  filters: ApiKeyFilters = {},
  enabled = true,
): UseQueryResult<PagedResponse<ApiKeyRecord>> {
  return useQuery({
    queryKey: queryKeys.apiKeys(tenantId ?? 'none', filters),
    queryFn: () =>
      apiFetch<PagedResponse<ApiKeyRecord>>(
        `/api/v1/tenants/${tenantId}/api-keys${buildQuery({
          includeRevoked: filters.includeRevoked ? 'true' : undefined,
          page: filters.page,
          pageSize: 50,
        })}`,
      ),
    enabled: Boolean(tenantId) && enabled,
    retry: shouldRetry,
  });
}

export function useEquipmentDirectory(
  tenantId: string | undefined,
  projectId: string | undefined,
  enabled = true,
): UseQueryResult<PagedResponse<EquipmentRecord>> {
  return useQuery({
    queryKey: queryKeys.equipmentDirectory(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<PagedResponse<EquipmentRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/equipment?page=1&pageSize=100`,
      ),
    enabled: Boolean(tenantId && projectId) && enabled,
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

export function useSnagDirectory(
  tenantId: string | undefined,
  projectId: string | undefined,
  enabled = true,
): UseQueryResult<PagedResponse<SnagRecord>> {
  return useQuery({
    queryKey: queryKeys.snagsDirectory(tenantId ?? 'none', projectId ?? 'none'),
    queryFn: () =>
      apiFetch<PagedResponse<SnagRecord>>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/snags?page=1&pageSize=100`,
      ),
    enabled: Boolean(tenantId && projectId) && enabled,
    staleTime: 60_000,
    retry: shouldRetry,
  });
}

export function useAdminSystem(
  tenantId: string | undefined,
  enabled = true,
): UseQueryResult<AdminSystemResponse> {
  return useQuery({
    queryKey: queryKeys.adminSystem(tenantId ?? 'none'),
    queryFn: () => apiFetch<AdminSystemResponse>(`/api/v1/tenants/${tenantId}/admin/system`),
    enabled: Boolean(tenantId) && enabled,
    staleTime: 30_000,
    retry: shouldRetry,
  });
}

export function useAuditEntries(
  tenantId: string | undefined,
  page: number,
  enabled = true,
): UseQueryResult<PagedResponse<AuditEntryRecord>> {
  return useQuery({
    queryKey: queryKeys.auditEntries(tenantId ?? 'none', page),
    queryFn: () =>
      apiFetch<PagedResponse<AuditEntryRecord>>(
        `/api/v1/tenants/${tenantId}/audit${buildQuery({ page, pageSize: 20 })}`,
      ),
    enabled: Boolean(tenantId) && enabled,
    retry: shouldRetry,
  });
}
