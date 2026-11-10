'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type {
  addProjectMemberSchema,
  createBuildingSchema,
  createFloorSchema,
  createLotSchema,
  createProjectSchema,
  createRoomSchema,
  createTenantSchema,
  createZoneSchema,
  updateBuildingSchema,
  updateFloorSchema,
  updateLotSchema,
  updateProjectMemberSchema,
  updateProjectSchema,
  updateRoomSchema,
  updateZoneSchema,
} from '@p01/schemas';
import type { z } from 'zod';
import { apiFetch } from './api';
import { queryKeys } from './query-keys';
import type {
  ArchivedResponse,
  Building,
  Floor,
  Lot,
  NotificationPage,
  NotificationRecord,
  ProjectMember,
  ProjectMembersResponse,
  ProjectResponse,
  ProjectStructureResponse,
  RemovedResponse,
  Room,
  TenantCreateResponse,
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
