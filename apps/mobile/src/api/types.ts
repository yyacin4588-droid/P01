export interface AuthUser {
  readonly id: string;
  readonly email: string;
  readonly name: string;
  readonly image: string | null;
  readonly locale: string | null;
  readonly twoFactorEnabled: boolean;
}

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

export interface MeResponse {
  readonly user: AuthUser;
  readonly memberships: readonly Membership[];
}

export type ProjectStatus = 'design' | 'execution' | 'suspended' | 'completed' | 'closed';

export interface Project {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly description: string | null;
  readonly clientName: string | null;
  readonly status: string;
  readonly plannedStartDate: string | null;
  readonly plannedEndDate: string | null;
  readonly budget: string | null;
  readonly currency: string;
  readonly siteAddress: string | null;
  readonly siteLatitude: string | null;
  readonly siteLongitude: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface PageResult<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
}

export type BimModelStatus = 'uploaded' | 'processing' | 'ready' | 'failed';
export type BimDiscipline = 'architecture' | 'structure' | 'mep' | 'vrd' | 'other';

export interface BimBounds {
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
}

export interface BimModel {
  readonly id: string;
  readonly buildingId: string | null;
  readonly fileId: string;
  readonly name: string;
  readonly discipline: BimDiscipline;
  readonly schema: string | null;
  readonly status: BimModelStatus;
  readonly projectName: string | null;
  readonly elementCount: number;
  readonly storeyCount: number;
  readonly bounds: BimBounds | null;
  readonly processingError: string | null;
  readonly processedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface BimElement {
  readonly id: string;
  readonly modelId: string;
  readonly buildingId: string | null;
  readonly expressId: number;
  readonly globalId: string | null;
  readonly ifcType: string;
  readonly name: string | null;
  readonly storeyExpressId: number | null;
  readonly storeyName: string | null;
  readonly quantities: Readonly<Record<string, number>>;
  readonly properties: Readonly<Record<string, string | number | boolean | null>>;
  readonly bounds: BimBounds | null;
}

export interface FileRecord {
  readonly id: string;
  readonly storageKey: string;
  readonly originalName: string;
  readonly contentType: string;
  readonly sizeBytes: number;
  readonly checksumSha256: string | null;
  readonly scanStatus: 'pending_upload' | 'scanning' | 'clean' | 'infected' | 'failed';
  readonly scanMessage: string | null;
  readonly scannedAt: string | null;
  readonly uploadedBy: string | null;
  readonly createdAt: string;
}

export interface PresignedUpload {
  readonly url: string;
  readonly method: 'PUT';
  readonly headers: Readonly<Record<string, string>>;
  readonly expiresAt: string;
}

export interface PresignedDownload {
  readonly url: string;
  readonly method: 'GET';
  readonly expiresAt: string;
}

export interface InitializedUpload {
  readonly file: FileRecord;
  readonly upload: PresignedUpload;
}
