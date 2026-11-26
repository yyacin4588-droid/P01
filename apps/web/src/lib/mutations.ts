'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type {
  addProjectMemberSchema,
  archiveDocumentSchema,
  askAiSchema,
  createAcceptanceSchema,
  createApiKeySchema,
  createBimElementLinkSchema,
  createBimModelSchema,
  createBimPointCloudSchema,
  createBimProgressRenderSchema,
  createBuildingSchema,
  createCertificationSchema,
  createContractSchema,
  createDecisionSchema,
  createDecisionTaskSchema,
  createDailyReportSchema,
  createDocumentSchema,
  createDocumentVersionSchema,
  createDocumentVisaSchema,
  createEquipmentSchema,
  createFloorSchema,
  createInvoiceSchema,
  createLabTestSchema,
  createLibraryResourceSchema,
  createLotSchema,
  createMaintenanceSchema,
  createMaterialSchema,
  createMeetingSchema,
  createObservationSchema,
  createPaymentSchema,
  createPenaltySchema,
  createPhotoSchema,
  createProjectSchema,
  createQualityCheckSchema,
  createQuantitySchema,
  createRoomSchema,
  createScheduleActivitySchema,
  createScheduleDependencySchema,
  createSiteVisitSchema,
  createSnagSchema,
  createSnagFromClashSchema,
  createStakeholderSchema,
  createStatementSchema,
  createStockItemSchema,
  createStockMovementSchema,
  createTaskSchema,
  createTenantSchema,
  createWarrantySchema,
  createWorkforceSchema,
  createZoneSchema,
  detectBimClashesSchema,
  ingestDocumentSchema,
  linkAcceptanceSnagSchema,
  sendWhatsAppSchema,
  updateAiRecommendationSchema,
  updateAcceptanceSchema,
  updateBimClashSchema,
  updateBimModelSchema,
  updateBuildingSchema,
  updateCertificationSchema,
  updateContractSchema,
  updateDecisionSchema,
  updateDailyReportSchema,
  updateDocumentSchema,
  updateEquipmentSchema,
  updateFloorSchema,
  updateInvoiceSchema,
  updateLabTestSchema,
  updateLibraryResourceSchema,
  updateLotSchema,
  updateMaintenanceSchema,
  updateMaterialSchema,
  updateMeetingSchema,
  updateObservationSchema,
  updatePenaltySchema,
  updateProjectMemberSchema,
  updateProjectSchema,
  updateQualityCheckSchema,
  updateQuantitySchema,
  updateRoomSchema,
  updateScheduleActivitySchema,
  updateSiteVisitSchema,
  updateSnagSchema,
  updateStakeholderSchema,
  updateStockItemSchema,
  updateTaskSchema,
  updateWarrantySchema,
  updateWorkforceSchema,
  updateZoneSchema,
  upsertWhatsAppConfigSchema,
} from '@p01/schemas';
import type { z } from 'zod';
import { apiFetch } from './api';
import { queryKeys } from './query-keys';
import type {
  AcceptanceResponse,
  AiAskResponse,
  AiGenerateRecommendationsResponse,
  AiIngestionResponse,
  AiRecommendationResponse,
  ApiKeyResponse,
  ArchivedResponse,
  BimClashDetectionResult,
  BimClashRecord,
  BimElementLinkRecord,
  BimModelRecord,
  BimPointCloudRecord,
  BimProgressRenderRecord,
  Building,
  CertificationRecord,
  ContractRecord,
  CreatedApiKeyResponse,
  DailyReportRecord,
  DecisionRecord,
  DocumentRecord,
  DocumentVersionRecord,
  DocumentVisaRecord,
  EquipmentRecord,
  Floor,
  InvoiceRecord,
  LabTestRecord,
  LibraryResourceResponse,
  Lot,
  MaintenanceResponse,
  MaterialRecord,
  MeetingRecord,
  NotificationPage,
  NotificationRecord,
  ObservationRecord,
  PaymentRecord,
  PenaltyRecord,
  PhotoRecord,
  ProjectMember,
  ProjectMembersResponse,
  ProjectResponse,
  ProjectStructureResponse,
  QualityCheckRecord,
  QuantityRecord,
  RemovedResponse,
  RetentionRecord,
  Room,
  ScheduleActivityRecord,
  ScheduleDependencyRecord,
  SiteVisitRecord,
  SnagRecord,
  StakeholderRecord,
  StatementRecord,
  StockItemRecord,
  StockMovementRecord,
  TaskRecord,
  TenantCreateResponse,
  WarrantyResponse,
  WhatsAppConfigResponse,
  WhatsAppSendResponse,
  WorkforceRecord,
  Zone,
} from './types';

type Input<T extends z.ZodType> = z.input<T>;

function structureKey(tenantId: string | undefined, projectId: string | undefined) {
  return ['structure', tenantId ?? 'none', projectId ?? 'none'] as const;
}

export function useCreateTenant() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createTenantSchema>) =>
      apiFetch<TenantCreateResponse>('/api/v1/tenants', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.me });
    },
  });
}

export function useCreateProject(tenantId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createProjectSchema>) =>
      apiFetch<ProjectResponse>(`/api/v1/tenants/${tenantId}/projects`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({ queryKey: ['projects', tenantId] });
      queryClient.setQueryData(queryKeys.project(tenantId ?? 'none', data.project.id), data);
    },
  });
}

export function useUpdateProject(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof updateProjectSchema>) =>
      apiFetch<ProjectResponse>(`/api/v1/tenants/${tenantId}/projects/${projectId}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    onSuccess: async (data) => {
      queryClient.setQueryData(queryKeys.project(tenantId ?? 'none', projectId), data);
      await queryClient.invalidateQueries({ queryKey: ['projects', tenantId] });
    },
  });
}

export function useArchiveProject(tenantId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (projectId: string) =>
      apiFetch<ArchivedResponse>(`/api/v1/tenants/${tenantId}/projects/${projectId}`, {
        method: 'DELETE',
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['projects', tenantId] });
    },
  });
}

export function useCreateBuilding(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createBuildingSchema>) =>
      apiFetch<{ building: Building }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/buildings`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: structureKey(tenantId, projectId) });
    },
  });
}

export function useUpdateBuilding(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      buildingId,
      input,
    }: {
      buildingId: string;
      input: Input<typeof updateBuildingSchema>;
    }) =>
      apiFetch<{ building: Building }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/buildings/${buildingId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: structureKey(tenantId, projectId) });
    },
  });
}

export function useCreateFloor(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createFloorSchema>) =>
      apiFetch<{ floor: Floor }>(`/api/v1/tenants/${tenantId}/projects/${projectId}/floors`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: structureKey(tenantId, projectId) });
    },
  });
}

export function useUpdateFloor(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ floorId, input }: { floorId: string; input: Input<typeof updateFloorSchema> }) =>
      apiFetch<{ floor: Floor }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/floors/${floorId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: structureKey(tenantId, projectId) });
    },
  });
}

export function useCreateZone(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createZoneSchema>) =>
      apiFetch<{ zone: Zone }>(`/api/v1/tenants/${tenantId}/projects/${projectId}/zones`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: structureKey(tenantId, projectId) });
    },
  });
}

export function useUpdateZone(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ zoneId, input }: { zoneId: string; input: Input<typeof updateZoneSchema> }) =>
      apiFetch<{ zone: Zone }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/zones/${zoneId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: structureKey(tenantId, projectId) });
    },
  });
}

export function useCreateRoom(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createRoomSchema>) =>
      apiFetch<{ room: Room }>(`/api/v1/tenants/${tenantId}/projects/${projectId}/rooms`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: structureKey(tenantId, projectId) });
    },
  });
}

export function useUpdateRoom(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ roomId, input }: { roomId: string; input: Input<typeof updateRoomSchema> }) =>
      apiFetch<{ room: Room }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/rooms/${roomId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: structureKey(tenantId, projectId) });
    },
  });
}

export function useCreateLot(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createLotSchema>) =>
      apiFetch<{ lot: Lot }>(`/api/v1/tenants/${tenantId}/projects/${projectId}/lots`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: structureKey(tenantId, projectId) });
    },
  });
}

export function useUpdateLot(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ lotId, input }: { lotId: string; input: Input<typeof updateLotSchema> }) =>
      apiFetch<{ lot: Lot }>(`/api/v1/tenants/${tenantId}/projects/${projectId}/lots/${lotId}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: structureKey(tenantId, projectId) });
    },
  });
}

export function useAddProjectMember(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof addProjectMemberSchema>) =>
      apiFetch<{ member: ProjectMember }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/members`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.projectMembers(tenantId ?? 'none', projectId),
      });
    },
  });
}

export function useUpdateProjectMember(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      projectMembershipId,
      input,
    }: {
      projectMembershipId: string;
      input: Input<typeof updateProjectMemberSchema>;
    }) =>
      apiFetch<{ member: ProjectMember }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/members/${projectMembershipId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.projectMembers(tenantId ?? 'none', projectId),
      });
    },
  });
}

export function useRemoveProjectMember(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (projectMembershipId: string) =>
      apiFetch<RemovedResponse>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/members/${projectMembershipId}`,
        { method: 'DELETE' },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.projectMembers(tenantId ?? 'none', projectId),
      });
    },
  });
}

export function useMarkNotificationRead(tenantId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (notificationId: string) =>
      apiFetch<{ notification: NotificationRecord }>(
        `/api/v1/tenants/${tenantId}/notifications/${notificationId}/read`,
        { method: 'PATCH' },
      ),
    onSuccess: ({ notification }) => {
      queryClient.setQueryData<NotificationPage>(
        queryKeys.notifications(tenantId ?? 'none'),
        (current) => {
          if (!current) {
            return current;
          }
          const wasUnread = notification.readAt === null;
          return {
            ...current,
            items: current.items.map((item) => (item.id === notification.id ? notification : item)),
            unreadCount: wasUnread ? Math.max(0, current.unreadCount - 1) : current.unreadCount,
          };
        },
      );
    },
  });
}

export function useMarkAllNotificationsRead(tenantId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<{ updated: number }>(`/api/v1/tenants/${tenantId}/notifications/read-all`, {
        method: 'PATCH',
      }),
    onSuccess: () => {
      const now = new Date().toISOString();
      queryClient.setQueryData<NotificationPage>(
        queryKeys.notifications(tenantId ?? 'none'),
        (current) => {
          if (!current) {
            return current;
          }
          return {
            ...current,
            items: current.items.map((item) =>
              item.readAt === null ? { ...item, readAt: now } : item,
            ),
            unreadCount: 0,
          };
        },
      );
    },
  });
}

export type ProjectStructureQueryData = ProjectStructureResponse;
export type ProjectMembersQueryData = ProjectMembersResponse;

function documentsPrefix(tenantId: string | undefined, projectId: string) {
  return ['documents', tenantId ?? 'none', projectId] as const;
}

async function invalidateDocuments(
  queryClient: ReturnType<typeof useQueryClient>,
  tenantId: string | undefined,
  projectId: string,
  documentId?: string,
) {
  await queryClient.invalidateQueries({ queryKey: documentsPrefix(tenantId, projectId) });
  await queryClient.invalidateQueries({
    queryKey: queryKeys.documentDashboard(tenantId ?? 'none', projectId),
  });
  if (documentId) {
    await queryClient.invalidateQueries({
      queryKey: queryKeys.document(tenantId ?? 'none', projectId, documentId),
    });
  }
}

export function useCreateDocument(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createDocumentSchema>) =>
      apiFetch<{ document: DocumentRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/documents`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateDocuments(queryClient, tenantId, projectId);
    },
  });
}

export function useUpdateDocument(
  tenantId: string | undefined,
  projectId: string,
  documentId: string,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof updateDocumentSchema>) =>
      apiFetch<{ document: DocumentRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/documents/${documentId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateDocuments(queryClient, tenantId, projectId, documentId);
    },
  });
}

export function useArchiveDocument(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      documentId,
      input,
    }: {
      documentId: string;
      input: Input<typeof archiveDocumentSchema>;
    }) =>
      apiFetch<{ document: DocumentRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/documents/${documentId}`,
        { method: 'DELETE', body: JSON.stringify(input) },
      ),
    onSuccess: async (_data, variables) => {
      await invalidateDocuments(queryClient, tenantId, projectId, variables.documentId);
    },
  });
}

export function useCreateDocumentVersion(
  tenantId: string | undefined,
  projectId: string,
  documentId: string,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createDocumentVersionSchema>) =>
      apiFetch<{ version: DocumentVersionRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/documents/${documentId}/versions`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateDocuments(queryClient, tenantId, projectId, documentId);
    },
  });
}

export function useCreateDocumentVisa(
  tenantId: string | undefined,
  projectId: string,
  documentId: string,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createDocumentVisaSchema>) =>
      apiFetch<{ visa: DocumentVisaRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/documents/${documentId}/visas`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateDocuments(queryClient, tenantId, projectId, documentId);
    },
  });
}

export function useCreateSiteVisit(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createSiteVisitSchema>) =>
      apiFetch<{ visit: SiteVisitRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/visits`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['visits', tenantId ?? 'none', projectId] });
    },
  });
}

export function useUpdateSiteVisit(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      visitId,
      input,
    }: {
      visitId: string;
      input: Input<typeof updateSiteVisitSchema>;
    }) =>
      apiFetch<{ visit: SiteVisitRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/visits/${visitId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['visits', tenantId ?? 'none', projectId] });
    },
  });
}

export function useCreateDailyReport(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createDailyReportSchema>) =>
      apiFetch<{ report: DailyReportRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/daily-reports`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['daily-reports', tenantId ?? 'none', projectId],
      });
    },
  });
}

export function useUpdateDailyReport(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      reportId,
      input,
    }: {
      reportId: string;
      input: Input<typeof updateDailyReportSchema>;
    }) =>
      apiFetch<{ report: DailyReportRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/daily-reports/${reportId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['daily-reports', tenantId ?? 'none', projectId],
      });
    },
  });
}

export function useDeleteDailyReport(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reportId: string) =>
      apiFetch<void>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/daily-reports/${reportId}`,
        { method: 'DELETE' },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['daily-reports', tenantId ?? 'none', projectId],
      });
    },
  });
}

export function useCreateObservation(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createObservationSchema>) =>
      apiFetch<{ observation: ObservationRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/observations`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['observations', tenantId ?? 'none', projectId],
      });
    },
  });
}

export function useUpdateObservation(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      observationId,
      input,
    }: {
      observationId: string;
      input: Input<typeof updateObservationSchema>;
    }) =>
      apiFetch<{ observation: ObservationRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/observations/${observationId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['observations', tenantId ?? 'none', projectId],
      });
    },
  });
}

export function useCreateSnag(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createSnagSchema>) =>
      apiFetch<{ snag: SnagRecord }>(`/api/v1/tenants/${tenantId}/projects/${projectId}/snags`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['snags', tenantId ?? 'none', projectId] });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.qualityDashboard(tenantId ?? 'none', projectId),
      });
    },
  });
}

export function useUpdateSnag(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ snagId, input }: { snagId: string; input: Input<typeof updateSnagSchema> }) =>
      apiFetch<{ snag: SnagRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/snags/${snagId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['snags', tenantId ?? 'none', projectId] });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.qualityDashboard(tenantId ?? 'none', projectId),
      });
    },
  });
}

export function useTransitionSnag(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ snagId, status, note }: { snagId: string; status: string; note?: string }) =>
      apiFetch<{ snag: SnagRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/snags/${snagId}/transition`,
        { method: 'POST', body: JSON.stringify({ status, note }) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['snags', tenantId ?? 'none', projectId] });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.qualityDashboard(tenantId ?? 'none', projectId),
      });
    },
  });
}

export function useCreateQualityCheck(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createQualityCheckSchema>) =>
      apiFetch<{ qualityCheck: QualityCheckRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/quality-checks`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['quality-checks', tenantId ?? 'none', projectId],
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.qualityDashboard(tenantId ?? 'none', projectId),
      });
    },
  });
}

export function useUpdateQualityCheck(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      qualityCheckId,
      input,
    }: {
      qualityCheckId: string;
      input: Input<typeof updateQualityCheckSchema>;
    }) =>
      apiFetch<{ qualityCheck: QualityCheckRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/quality-checks/${qualityCheckId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['quality-checks', tenantId ?? 'none', projectId],
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.qualityDashboard(tenantId ?? 'none', projectId),
      });
    },
  });
}

export function useCloseQualityCheck(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (qualityCheckId: string) =>
      apiFetch<{ qualityCheck: QualityCheckRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/quality-checks/${qualityCheckId}/close`,
        { method: 'POST' },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['quality-checks', tenantId ?? 'none', projectId],
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.qualityDashboard(tenantId ?? 'none', projectId),
      });
    },
  });
}

export function useCreateLabTest(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createLabTestSchema>) =>
      apiFetch<{ labTest: LabTestRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/lab-tests`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['lab-tests', tenantId ?? 'none', projectId],
      });
    },
  });
}

export function useUpdateLabTest(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      labTestId,
      input,
    }: {
      labTestId: string;
      input: Input<typeof updateLabTestSchema>;
    }) =>
      apiFetch<{ labTest: LabTestRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/lab-tests/${labTestId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['lab-tests', tenantId ?? 'none', projectId],
      });
    },
  });
}

export function useDeleteLabTest(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (labTestId: string) =>
      apiFetch<{ deleted: boolean }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/lab-tests/${labTestId}`,
        { method: 'DELETE' },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['lab-tests', tenantId ?? 'none', projectId],
      });
    },
  });
}

export function useCreatePhoto(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createPhotoSchema>) =>
      apiFetch<{ photo: PhotoRecord }>(`/api/v1/tenants/${tenantId}/projects/${projectId}/photos`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['photos', tenantId ?? 'none', projectId],
      });
      await queryClient.invalidateQueries({ queryKey: ['snags', tenantId ?? 'none', projectId] });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.qualityDashboard(tenantId ?? 'none', projectId),
      });
    },
  });
}

export function useCreateMeeting(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createMeetingSchema>) =>
      apiFetch<{ meeting: MeetingRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/meetings`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['meetings', tenantId ?? 'none', projectId],
      });
    },
  });
}

export function useUpdateMeeting(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      meetingId,
      input,
    }: {
      meetingId: string;
      input: Input<typeof updateMeetingSchema>;
    }) =>
      apiFetch<{ meeting: MeetingRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/meetings/${meetingId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['meetings', tenantId ?? 'none', projectId],
      });
    },
  });
}

export function useCreateDecision(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createDecisionSchema>) =>
      apiFetch<{ decision: DecisionRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/decisions`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['decisions', tenantId ?? 'none', projectId],
      });
      await queryClient.invalidateQueries({ queryKey: ['tasks', tenantId ?? 'none', projectId] });
    },
  });
}

export function useUpdateDecision(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      decisionId,
      input,
    }: {
      decisionId: string;
      input: Input<typeof updateDecisionSchema>;
    }) =>
      apiFetch<{ decision: DecisionRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/decisions/${decisionId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['decisions', tenantId ?? 'none', projectId],
      });
    },
  });
}

export function useCreateDecisionTask(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      decisionId,
      input,
    }: {
      decisionId: string;
      input: Input<typeof createDecisionTaskSchema>;
    }) =>
      apiFetch<{ task: TaskRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/decisions/${decisionId}/tasks`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['decisions', tenantId ?? 'none', projectId],
      });
      await queryClient.invalidateQueries({ queryKey: ['tasks', tenantId ?? 'none', projectId] });
    },
  });
}

export function useCreateTask(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createTaskSchema>) =>
      apiFetch<{ task: TaskRecord }>(`/api/v1/tenants/${tenantId}/projects/${projectId}/tasks`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['tasks', tenantId ?? 'none', projectId] });
    },
  });
}

export function useUpdateTask(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, input }: { taskId: string; input: Input<typeof updateTaskSchema> }) =>
      apiFetch<{ task: TaskRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/tasks/${taskId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['tasks', tenantId ?? 'none', projectId] });
    },
  });
}

export function useCompleteTask(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (taskId: string) =>
      apiFetch<{ task: TaskRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/tasks/${taskId}/complete`,
        { method: 'POST' },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['tasks', tenantId ?? 'none', projectId] });
    },
  });
}

type QueryClient = ReturnType<typeof useQueryClient>;

async function invalidatePlanning(
  queryClient: QueryClient,
  tenantId: string | undefined,
  projectId: string,
) {
  await Promise.all([
    queryClient.invalidateQueries({
      queryKey: ['schedule-activities', tenantId ?? 'none', projectId],
    }),
    queryClient.invalidateQueries({
      queryKey: queryKeys.scheduleDependencies(tenantId ?? 'none', projectId),
    }),
    queryClient.invalidateQueries({
      queryKey: queryKeys.criticalPath(tenantId ?? 'none', projectId),
    }),
    queryClient.invalidateQueries({
      queryKey: queryKeys.fieldDashboard(tenantId ?? 'none', projectId),
    }),
    queryClient.invalidateQueries({
      queryKey: queryKeys.generalDashboard(tenantId ?? 'none'),
    }),
  ]);
}

async function invalidateFinance(
  queryClient: QueryClient,
  tenantId: string | undefined,
  projectId: string,
) {
  const prefixes = [
    'quantities',
    'certifications',
    'statements',
    'invoices',
    'payments',
    'retentions',
    'penalties',
  ];
  await Promise.all([
    ...prefixes.map((prefix) =>
      queryClient.invalidateQueries({ queryKey: [prefix, tenantId ?? 'none', projectId] }),
    ),
    queryClient.invalidateQueries({
      queryKey: queryKeys.financeDashboard(tenantId ?? 'none', projectId),
    }),
    queryClient.invalidateQueries({
      queryKey: queryKeys.generalDashboard(tenantId ?? 'none'),
    }),
  ]);
}

async function invalidateResources(
  queryClient: QueryClient,
  tenantId: string | undefined,
  projectId: string,
) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['materials', tenantId ?? 'none', projectId] }),
    queryClient.invalidateQueries({ queryKey: ['stock-items', tenantId ?? 'none', projectId] }),
    queryClient.invalidateQueries({ queryKey: ['stock-movements', tenantId ?? 'none', projectId] }),
    queryClient.invalidateQueries({ queryKey: ['equipment', tenantId ?? 'none', projectId] }),
    queryClient.invalidateQueries({ queryKey: ['workforce', tenantId ?? 'none', projectId] }),
    queryClient.invalidateQueries({
      queryKey: queryKeys.resourcesDashboard(tenantId ?? 'none', projectId),
    }),
  ]);
}

export function useCreateStakeholder(tenantId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createStakeholderSchema>) =>
      apiFetch<{ stakeholder: StakeholderRecord }>(`/api/v1/tenants/${tenantId}/stakeholders`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['stakeholders', tenantId ?? 'none'] });
    },
  });
}

export function useUpdateStakeholder(tenantId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      stakeholderId,
      input,
    }: {
      stakeholderId: string;
      input: Input<typeof updateStakeholderSchema>;
    }) =>
      apiFetch<{ stakeholder: StakeholderRecord }>(
        `/api/v1/tenants/${tenantId}/stakeholders/${stakeholderId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['stakeholders', tenantId ?? 'none'] });
    },
  });
}

export function useCreateContract(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createContractSchema>) =>
      apiFetch<{ contract: ContractRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/contracts`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['contracts', tenantId ?? 'none', projectId],
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.financeDashboard(tenantId ?? 'none', projectId),
      });
    },
  });
}

export function useUpdateContract(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      contractId,
      input,
    }: {
      contractId: string;
      input: Input<typeof updateContractSchema>;
    }) =>
      apiFetch<{ contract: ContractRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/contracts/${contractId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['contracts', tenantId ?? 'none', projectId],
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.financeDashboard(tenantId ?? 'none', projectId),
      });
    },
  });
}

export function useCreateScheduleActivity(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createScheduleActivitySchema>) =>
      apiFetch<{ activity: ScheduleActivityRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/schedule/activities`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidatePlanning(queryClient, tenantId, projectId);
    },
  });
}

export function useUpdateScheduleActivity(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      activityId,
      input,
    }: {
      activityId: string;
      input: Input<typeof updateScheduleActivitySchema>;
    }) =>
      apiFetch<{ activity: ScheduleActivityRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/schedule/activities/${activityId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidatePlanning(queryClient, tenantId, projectId);
    },
  });
}

export function useCreateScheduleDependency(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createScheduleDependencySchema>) =>
      apiFetch<{ dependency: ScheduleDependencyRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/schedule/dependencies`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidatePlanning(queryClient, tenantId, projectId);
    },
  });
}

export function useDeleteScheduleDependency(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dependencyId: string) =>
      apiFetch<void>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/schedule/dependencies/${dependencyId}`,
        { method: 'DELETE' },
      ),
    onSuccess: async () => {
      await invalidatePlanning(queryClient, tenantId, projectId);
    },
  });
}

export function useCreateQuantity(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createQuantitySchema>) =>
      apiFetch<{ quantity: QuantityRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/quantities`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateFinance(queryClient, tenantId, projectId);
    },
  });
}

export function useUpdateQuantity(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      quantityId,
      input,
    }: {
      quantityId: string;
      input: Input<typeof updateQuantitySchema>;
    }) =>
      apiFetch<{ quantity: QuantityRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/quantities/${quantityId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateFinance(queryClient, tenantId, projectId);
    },
  });
}

export function useCreateCertification(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createCertificationSchema>) =>
      apiFetch<{ certification: CertificationRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/certifications`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateFinance(queryClient, tenantId, projectId);
    },
  });
}

export function useUpdateCertification(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      certificationId,
      input,
    }: {
      certificationId: string;
      input: Input<typeof updateCertificationSchema>;
    }) =>
      apiFetch<{ certification: CertificationRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/certifications/${certificationId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateFinance(queryClient, tenantId, projectId);
    },
  });
}

export function useTransitionCertification(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      certificationId,
      status,
      note,
    }: {
      certificationId: string;
      status: string;
      note?: string | null;
    }) =>
      apiFetch<{ certification: CertificationRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/certifications/${certificationId}/transition`,
        { method: 'POST', body: JSON.stringify({ status, note }) },
      ),
    onSuccess: async () => {
      await invalidateFinance(queryClient, tenantId, projectId);
    },
  });
}

export function useCreateStatement(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createStatementSchema>) =>
      apiFetch<{ statement: StatementRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/statements`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateFinance(queryClient, tenantId, projectId);
    },
  });
}

export function useTransitionStatement(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ statementId, status }: { statementId: string; status: string }) =>
      apiFetch<{ statement: StatementRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/statements/${statementId}/transition`,
        { method: 'POST', body: JSON.stringify({ status }) },
      ),
    onSuccess: async () => {
      await invalidateFinance(queryClient, tenantId, projectId);
    },
  });
}

export function useCreateInvoice(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createInvoiceSchema>) =>
      apiFetch<{ invoice: InvoiceRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/invoices`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateFinance(queryClient, tenantId, projectId);
    },
  });
}

export function useUpdateInvoice(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      invoiceId,
      input,
    }: {
      invoiceId: string;
      input: Input<typeof updateInvoiceSchema>;
    }) =>
      apiFetch<{ invoice: InvoiceRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/invoices/${invoiceId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateFinance(queryClient, tenantId, projectId);
    },
  });
}

export function useCreatePayment(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createPaymentSchema>) =>
      apiFetch<{ payment: PaymentRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/payments`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateFinance(queryClient, tenantId, projectId);
    },
  });
}

export function useReleaseRetention(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ retentionId, note }: { retentionId: string; note?: string | null }) =>
      apiFetch<{ retention: RetentionRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/retentions/${retentionId}/release`,
        { method: 'POST', body: JSON.stringify({ note }) },
      ),
    onSuccess: async () => {
      await invalidateFinance(queryClient, tenantId, projectId);
    },
  });
}

export function useCreatePenalty(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createPenaltySchema>) =>
      apiFetch<{ penalty: PenaltyRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/penalties`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateFinance(queryClient, tenantId, projectId);
    },
  });
}

export function useUpdatePenalty(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      penaltyId,
      input,
    }: {
      penaltyId: string;
      input: Input<typeof updatePenaltySchema>;
    }) =>
      apiFetch<{ penalty: PenaltyRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/penalties/${penaltyId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateFinance(queryClient, tenantId, projectId);
    },
  });
}

export function useCreateMaterial(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createMaterialSchema>) =>
      apiFetch<{ material: MaterialRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/materials`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateResources(queryClient, tenantId, projectId);
    },
  });
}

export function useUpdateMaterial(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      materialId,
      input,
    }: {
      materialId: string;
      input: Input<typeof updateMaterialSchema>;
    }) =>
      apiFetch<{ material: MaterialRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/materials/${materialId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateResources(queryClient, tenantId, projectId);
    },
  });
}

export function useCreateStockItem(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createStockItemSchema>) =>
      apiFetch<{ stockItem: StockItemRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/stock-items`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateResources(queryClient, tenantId, projectId);
    },
  });
}

export function useUpdateStockItem(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      stockItemId,
      input,
    }: {
      stockItemId: string;
      input: Input<typeof updateStockItemSchema>;
    }) =>
      apiFetch<{ stockItem: StockItemRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/stock-items/${stockItemId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateResources(queryClient, tenantId, projectId);
    },
  });
}

export function useCreateStockMovement(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      stockItemId,
      input,
    }: {
      stockItemId: string;
      input: Input<typeof createStockMovementSchema>;
    }) =>
      apiFetch<{ movement: StockMovementRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/stock-items/${stockItemId}/movements`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateResources(queryClient, tenantId, projectId);
    },
  });
}

export function useCreateEquipment(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createEquipmentSchema>) =>
      apiFetch<{ equipment: EquipmentRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/equipment`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateResources(queryClient, tenantId, projectId);
    },
  });
}

export function useUpdateEquipment(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      equipmentId,
      input,
    }: {
      equipmentId: string;
      input: Input<typeof updateEquipmentSchema>;
    }) =>
      apiFetch<{ equipment: EquipmentRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/equipment/${equipmentId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateResources(queryClient, tenantId, projectId);
    },
  });
}

export function useCreateWorkforce(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createWorkforceSchema>) =>
      apiFetch<{ workforce: WorkforceRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/workforce`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateResources(queryClient, tenantId, projectId);
    },
  });
}

export function useUpdateWorkforce(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      workforceId,
      input,
    }: {
      workforceId: string;
      input: Input<typeof updateWorkforceSchema>;
    }) =>
      apiFetch<{ workforce: WorkforceRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/workforce/${workforceId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateResources(queryClient, tenantId, projectId);
    },
  });
}

async function invalidateBim(
  queryClient: QueryClient,
  tenantId: string | undefined,
  projectId: string,
) {
  const tenant = tenantId ?? 'none';
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['bim-models', tenant, projectId] }),
    queryClient.invalidateQueries({ queryKey: ['bim-elements', tenant, projectId] }),
    queryClient.invalidateQueries({ queryKey: ['bim-element-links', tenant, projectId] }),
    queryClient.invalidateQueries({ queryKey: queryKeys.bimTimeline(tenant, projectId) }),
    queryClient.invalidateQueries({ queryKey: ['bim-clashes', tenant, projectId] }),
    queryClient.invalidateQueries({ queryKey: queryKeys.bimPointClouds(tenant, projectId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.bimProgressRenders(tenant, projectId) }),
    queryClient.invalidateQueries({ queryKey: ['bim-quantities', tenant, projectId] }),
    queryClient.invalidateQueries({ queryKey: queryKeys.bimDashboard(tenant, projectId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.technicalDashboard(tenant, projectId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.fieldDashboard(tenant, projectId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.generalDashboard(tenant) }),
  ]);
}

export function useCreateBimModel(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createBimModelSchema>) =>
      apiFetch<{ model: BimModelRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/models`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateBim(queryClient, tenantId, projectId);
    },
  });
}

export function useUpdateBimModel(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      modelId,
      input,
    }: {
      modelId: string;
      input: Input<typeof updateBimModelSchema>;
    }) =>
      apiFetch<{ model: BimModelRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/models/${modelId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateBim(queryClient, tenantId, projectId);
    },
  });
}

export function useDeleteBimModel(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (modelId: string) =>
      apiFetch<void>(`/api/v1/tenants/${tenantId}/projects/${projectId}/bim/models/${modelId}`, {
        method: 'DELETE',
      }),
    onSuccess: async () => {
      await invalidateBim(queryClient, tenantId, projectId);
    },
  });
}

export function useCreateBimElementLink(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createBimElementLinkSchema>) =>
      apiFetch<{ link: BimElementLinkRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/element-links`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateBim(queryClient, tenantId, projectId);
    },
  });
}

export function useDeleteBimElementLink(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (linkId: string) =>
      apiFetch<void>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/element-links/${linkId}`,
        { method: 'DELETE' },
      ),
    onSuccess: async () => {
      await invalidateBim(queryClient, tenantId, projectId);
    },
  });
}

export function useDetectBimClashes(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof detectBimClashesSchema>) =>
      apiFetch<{ result: BimClashDetectionResult }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/clashes/detect`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateBim(queryClient, tenantId, projectId);
    },
  });
}

export function useUpdateBimClash(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      clashId,
      input,
    }: {
      clashId: string;
      input: Input<typeof updateBimClashSchema>;
    }) =>
      apiFetch<{ clash: BimClashRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/clashes/${clashId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateBim(queryClient, tenantId, projectId);
    },
  });
}

export function useCreateSnagFromClash(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      clashId,
      input,
    }: {
      clashId: string;
      input: Input<typeof createSnagFromClashSchema>;
    }) =>
      apiFetch<{ clashId: string; snagId: string }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/clashes/${clashId}/snag`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await Promise.all([
        invalidateBim(queryClient, tenantId, projectId),
        queryClient.invalidateQueries({
          queryKey: ['snags', tenantId ?? 'none', projectId],
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.qualityDashboard(tenantId ?? 'none', projectId),
        }),
      ]);
    },
  });
}

export function useCreateBimPointCloud(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createBimPointCloudSchema>) =>
      apiFetch<{ pointCloud: BimPointCloudRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/point-clouds`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateBim(queryClient, tenantId, projectId);
    },
  });
}

export function useDeleteBimPointCloud(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (pointCloudId: string) =>
      apiFetch<void>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/point-clouds/${pointCloudId}`,
        { method: 'DELETE' },
      ),
    onSuccess: async () => {
      await invalidateBim(queryClient, tenantId, projectId);
    },
  });
}

export function useCreateBimProgressRender(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createBimProgressRenderSchema>) =>
      apiFetch<{ render: BimProgressRenderRecord }>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/bim/progress-renders`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await invalidateBim(queryClient, tenantId, projectId);
    },
  });
}

export function useAskAi(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof askAiSchema>) =>
      apiFetch<AiAskResponse>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/ai/ask`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['ai-conversations', tenantId ?? 'none', projectId],
        }),
        queryClient.invalidateQueries({
          queryKey: ['ai-conversation', tenantId ?? 'none', projectId, result.conversationId],
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.aiDashboard(tenantId ?? 'none', projectId),
        }),
      ]);
    },
  });
}

export function useIngestDocument(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof ingestDocumentSchema>) =>
      apiFetch<AiIngestionResponse>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/ai/ingest`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.aiIngestionJobs(tenantId ?? 'none', projectId),
      });
    },
  });
}

export function useGenerateAiRecommendations(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<AiGenerateRecommendationsResponse>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/ai/recommendations/generate`,
        { method: 'POST' },
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['ai-recommendations', tenantId ?? 'none', projectId],
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.aiDashboard(tenantId ?? 'none', projectId),
        }),
      ]);
    },
  });
}

export function useUpdateAiRecommendation(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      recommendationId,
      input,
    }: {
      recommendationId: string;
      input: Input<typeof updateAiRecommendationSchema>;
    }) =>
      apiFetch<AiRecommendationResponse>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/ai/recommendations/${recommendationId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['ai-recommendations', tenantId ?? 'none', projectId],
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.aiDashboard(tenantId ?? 'none', projectId),
        }),
      ]);
    },
  });
}

export function useUpsertWhatsAppConfig(tenantId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof upsertWhatsAppConfigSchema>) =>
      apiFetch<WhatsAppConfigResponse>(`/api/v1/tenants/${tenantId}/whatsapp/config`, {
        method: 'PUT',
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.whatsappConfig(tenantId ?? 'none'),
      });
    },
  });
}

export function useSendWhatsApp(tenantId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof sendWhatsAppSchema>) =>
      apiFetch<WhatsAppSendResponse>(`/api/v1/tenants/${tenantId}/whatsapp/send`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['whatsapp-messages', tenantId ?? 'none'] });
    },
  });
}

/* ------------------------------------------------------------------ */
/* P6 - reception, operations, technical library and API keys          */
/* ------------------------------------------------------------------ */

function receptionKeys(tenantId: string | undefined, projectId: string) {
  return [
    ['acceptances', tenantId ?? 'none', projectId],
    ['warranties', tenantId ?? 'none', projectId],
    ['building-passport', tenantId ?? 'none', projectId],
  ] as const;
}

async function invalidateReception(
  queryClient: ReturnType<typeof useQueryClient>,
  tenantId: string | undefined,
  projectId: string,
) {
  await Promise.all(
    receptionKeys(tenantId, projectId).map((queryKey) =>
      queryClient.invalidateQueries({ queryKey }),
    ),
  );
}

export function useCreateAcceptance(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createAcceptanceSchema>) =>
      apiFetch<AcceptanceResponse>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/acceptances`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => invalidateReception(queryClient, tenantId, projectId),
  });
}

export function useUpdateAcceptance(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      acceptanceId,
      input,
    }: {
      acceptanceId: string;
      input: Input<typeof updateAcceptanceSchema>;
    }) =>
      apiFetch<AcceptanceResponse>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/acceptances/${acceptanceId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => invalidateReception(queryClient, tenantId, projectId),
  });
}

export function useDeleteAcceptance(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (acceptanceId: string) =>
      apiFetch<void>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/acceptances/${acceptanceId}`,
        { method: 'DELETE' },
      ),
    onSuccess: async () => invalidateReception(queryClient, tenantId, projectId),
  });
}

export function useLinkAcceptanceSnag(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      acceptanceId,
      input,
    }: {
      acceptanceId: string;
      input: Input<typeof linkAcceptanceSnagSchema>;
    }) =>
      apiFetch<AcceptanceResponse>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/acceptances/${acceptanceId}/snags`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => invalidateReception(queryClient, tenantId, projectId),
  });
}

export function useUnlinkAcceptanceSnag(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ acceptanceId, snagId }: { acceptanceId: string; snagId: string }) =>
      apiFetch<void>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/acceptances/${acceptanceId}/snags/${snagId}`,
        { method: 'DELETE' },
      ),
    onSuccess: async () => invalidateReception(queryClient, tenantId, projectId),
  });
}

export function useCreateWarranty(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createWarrantySchema>) =>
      apiFetch<WarrantyResponse>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/warranties`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => invalidateReception(queryClient, tenantId, projectId),
  });
}

export function useUpdateWarranty(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      warrantyId,
      input,
    }: {
      warrantyId: string;
      input: Input<typeof updateWarrantySchema>;
    }) =>
      apiFetch<WarrantyResponse>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/warranties/${warrantyId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => invalidateReception(queryClient, tenantId, projectId),
  });
}

export function useDeleteWarranty(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (warrantyId: string) =>
      apiFetch<void>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/warranties/${warrantyId}`,
        { method: 'DELETE' },
      ),
    onSuccess: async () => invalidateReception(queryClient, tenantId, projectId),
  });
}

function maintenanceKeys(tenantId: string | undefined, projectId: string) {
  return [
    ['maintenance', tenantId ?? 'none', projectId],
    ['building-passport', tenantId ?? 'none', projectId],
  ] as const;
}

export function useCreateMaintenance(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createMaintenanceSchema>) =>
      apiFetch<MaintenanceResponse>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/maintenance`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await Promise.all(
        maintenanceKeys(tenantId, projectId).map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}

export function useUpdateMaintenance(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      maintenanceId,
      input,
    }: {
      maintenanceId: string;
      input: Input<typeof updateMaintenanceSchema>;
    }) =>
      apiFetch<MaintenanceResponse>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/maintenance/${maintenanceId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await Promise.all(
        maintenanceKeys(tenantId, projectId).map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}

export function useDeleteMaintenance(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (maintenanceId: string) =>
      apiFetch<void>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/maintenance/${maintenanceId}`,
        { method: 'DELETE' },
      ),
    onSuccess: async () => {
      await Promise.all(
        maintenanceKeys(tenantId, projectId).map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}

function libraryKeys(tenantId: string | undefined, projectId: string) {
  return [['library-resources', tenantId ?? 'none', projectId]] as const;
}

export function useCreateLibraryResource(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createLibraryResourceSchema>) =>
      apiFetch<LibraryResourceResponse>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/library`,
        { method: 'POST', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await Promise.all(
        libraryKeys(tenantId, projectId).map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}

export function useUpdateLibraryResource(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      resourceId,
      input,
    }: {
      resourceId: string;
      input: Input<typeof updateLibraryResourceSchema>;
    }) =>
      apiFetch<LibraryResourceResponse>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/library/${resourceId}`,
        { method: 'PATCH', body: JSON.stringify(input) },
      ),
    onSuccess: async () => {
      await Promise.all(
        libraryKeys(tenantId, projectId).map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}

export function useDeleteLibraryResource(tenantId: string | undefined, projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (resourceId: string) =>
      apiFetch<void>(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/library/${resourceId}`,
        { method: 'DELETE' },
      ),
    onSuccess: async () => {
      await Promise.all(
        libraryKeys(tenantId, projectId).map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}

export function useCreateApiKey(tenantId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input<typeof createApiKeySchema>) =>
      apiFetch<CreatedApiKeyResponse>(`/api/v1/tenants/${tenantId}/api-keys`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['api-keys', tenantId ?? 'none'] });
    },
  });
}

export function useRevokeApiKey(tenantId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (apiKeyId: string) =>
      apiFetch<ApiKeyResponse>(
        `/api/v1/tenants/${tenantId}/api-keys/${apiKeyId}/revoke`,
        { method: 'POST' },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['api-keys', tenantId ?? 'none'] });
    },
  });
}
