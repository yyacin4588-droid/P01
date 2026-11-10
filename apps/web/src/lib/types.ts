import type { NotificationSeverity } from '@p01/shared';

export interface Membership {
  readonly id: string;
  readonly tenantId: string;
  readonly tenantName: string;
  readonly tenantSlug: string;
  readonly status: string;
  readonly jobTitle: string | null;
  readonly roles: readonly string[];
  readonly permissions: readonly string[];
}

export interface CurrentUser {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly image: string | null;
  readonly locale: string | null;
  readonly twoFactorEnabled: boolean;
}

export interface MeResponse {
  readonly user: CurrentUser;
  readonly memberships: readonly Membership[];
}

export interface Tenant {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly legalName: string | null;
  readonly registrationNumber: string | null;
  readonly taxId: string | null;
  readonly currency: string;
  readonly defaultLocale: string;
  readonly timezone: string;
  readonly status: string;
  readonly settings: Record<string, unknown>;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface TenantResponse {
  readonly tenant: Tenant;
}

export interface Project {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly description: string | null;
  readonly clientName: string | null;
  readonly clientContact: string | null;
  readonly status: string;
  readonly plannedStartDate: string | null;
  readonly plannedEndDate: string | null;
  readonly budget: string | null;
  readonly currency: string;
  readonly siteAddress: string | null;
  readonly siteLatitude: string | null;
  readonly siteLongitude: string | null;
  readonly siteBoundary: Record<string, unknown> | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ProjectResponse {
  readonly project: Project;
}

export interface ProjectPage {
  readonly items: readonly Project[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
}

export interface Building {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly description: string | null;
  readonly floorCount: number;
  readonly sortOrder: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Floor {
  readonly id: string;
  readonly buildingId: string;
  readonly code: string;
  readonly name: string;
  readonly level: number;
  readonly elevation: string | null;
  readonly area: string | null;
  readonly sortOrder: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Zone {
  readonly id: string;
  readonly floorId: string;
  readonly code: string;
  readonly name: string;
  readonly usage: string | null;
  readonly area: string | null;
  readonly sortOrder: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Room {
  readonly id: string;
  readonly floorId: string;
  readonly zoneId: string | null;
  readonly code: string;
  readonly name: string;
  readonly usage: string | null;
  readonly area: string | null;
  readonly sortOrder: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Lot {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly category: string | null;
  readonly description: string | null;
  readonly budget: string | null;
  readonly currency: string | null;
  readonly sortOrder: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface FloorWithStructure extends Floor {
  readonly zones: readonly Zone[];
  readonly rooms: readonly Room[];
}

export interface BuildingWithStructure extends Building {
  readonly floors: readonly FloorWithStructure[];
}

export interface ProjectStructure {
  readonly project: Project;
  readonly buildings: readonly BuildingWithStructure[];
  readonly lots: readonly Lot[];
}

export interface ProjectStructureResponse {
  readonly structure: ProjectStructure;
}

export interface ProjectMember {
  readonly id: string;
  readonly membershipId: string;
  readonly userId: string;
  readonly name: string;
  readonly email: string;
  readonly projectRole: string;
  readonly createdAt: string;
}

export interface ProjectMembersResponse {
  readonly items: readonly ProjectMember[];
}

export interface TenantMember {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly email: string;
  readonly image: string | null;
  readonly status: string;
  readonly jobTitle: string | null;
  readonly department: { id: string; code: string; name: string } | null;
  readonly roles: readonly string[];
  readonly joinedAt: string | null;
  readonly createdAt: string;
}

export interface TenantMembersResponse {
  readonly items: readonly TenantMember[];
}

export interface NotificationRecord {
  readonly id: string;
  readonly tenantId: string;
  readonly projectId: string | null;
  readonly type: string;
  readonly title: string | null;
  readonly body: string | null;
  readonly data: Record<string, unknown>;
  readonly severity: NotificationSeverity;
  readonly readAt: string | null;
  readonly createdAt: string;
}

export interface NotificationPage {
  readonly items: readonly NotificationRecord[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly unreadCount: number;
}

export interface TenantCreateResponse {
  readonly tenant: Tenant;
}

export interface ArchivedResponse {
  readonly archived: true;
}

export interface RemovedResponse {
  readonly removed: true;
}
