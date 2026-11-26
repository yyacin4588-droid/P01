import { apiRequest, ApiError, type RequestOptions } from './http';
import type {
  BimElement,
  BimModel,
  FileRecord,
  InitializedUpload,
  MeResponse,
  PageResult,
  PresignedDownload,
  Project,
} from './types';

function queryString(params: Readonly<Record<string, string | number | undefined>>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, String(value));
    }
  }
  const encoded = search.toString();
  return encoded.length > 0 ? `?${encoded}` : '';
}

export class ApiClient {
  private baseUrl: string;
  private token: string | null = null;
  private unauthorizedHandler: (() => void) | null = null;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  get origin(): string {
    return this.baseUrl;
  }

  setBaseUrl(baseUrl: string): void {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  setToken(token: string | null): void {
    this.token = token;
  }

  getToken(): string | null {
    return this.token;
  }

  onUnauthorized(handler: (() => void) | null): void {
    this.unauthorizedHandler = handler;
  }

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const response = await apiRequest<T>(this.baseUrl, path, {
      ...options,
      token: options.token ?? this.token,
    });
    return response.data;
  }

  private async projectRequest<T>(
    tenantId: string,
    projectId: string,
    suffix: string,
    options?: RequestOptions,
  ): Promise<T> {
    return this.request<T>(`/api/v1/tenants/${tenantId}/projects/${projectId}${suffix}`, options);
  }

  async getMe(): Promise<MeResponse> {
    try {
      return await this.request<MeResponse>('/api/v1/me');
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && this.unauthorizedHandler) {
        this.unauthorizedHandler();
      }
      throw error;
    }
  }

  async listProjects(
    tenantId: string,
    options: { readonly search?: string; readonly page?: number; readonly pageSize?: number } = {},
  ): Promise<PageResult<Project>> {
    const query = queryString({
      search: options.search,
      page: options.page ?? 1,
      pageSize: options.pageSize ?? 100,
    });
    return this.request<PageResult<Project>>(`/api/v1/tenants/${tenantId}/projects${query}`);
  }

  async listBimModels(
    tenantId: string,
    projectId: string,
    page = 1,
  ): Promise<PageResult<BimModel>> {
    return this.projectRequest<PageResult<BimModel>>(
      tenantId,
      projectId,
      `/bim/models${queryString({ page, pageSize: 100 })}`,
    );
  }

  async listBimElements(
    tenantId: string,
    projectId: string,
    modelId: string,
    page = 1,
  ): Promise<PageResult<BimElement>> {
    return this.projectRequest<PageResult<BimElement>>(
      tenantId,
      projectId,
      `/bim/elements${queryString({ modelId, page, pageSize: 100 })}`,
    );
  }

  async initializeFileUpload(
    tenantId: string,
    projectId: string,
    input: {
      readonly originalName: string;
      readonly contentType: string;
      readonly sizeBytes: number;
    },
  ): Promise<InitializedUpload> {
    return this.projectRequest<InitializedUpload>(tenantId, projectId, '/files', {
      method: 'POST',
      body: input,
    });
  }

  async completeFileUpload(
    tenantId: string,
    projectId: string,
    fileId: string,
  ): Promise<{ readonly file: FileRecord }> {
    return this.projectRequest<{ readonly file: FileRecord }>(
      tenantId,
      projectId,
      `/files/${fileId}/complete`,
      { method: 'POST', body: {} },
    );
  }

  async getFileRecord(
    tenantId: string,
    projectId: string,
    fileId: string,
  ): Promise<{ readonly file: FileRecord }> {
    return this.projectRequest<{ readonly file: FileRecord }>(
      tenantId,
      projectId,
      `/files/${fileId}`,
    );
  }

  async getDownloadUrl(
    tenantId: string,
    projectId: string,
    fileId: string,
  ): Promise<PresignedDownload> {
    const response = await this.projectRequest<{ readonly download: PresignedDownload }>(
      tenantId,
      projectId,
      `/files/${fileId}/download`,
    );
    return response.download;
  }

  async signOut(): Promise<void> {
    await this.request<unknown>('/api/auth/sign-out', { method: 'POST', body: {} });
  }
}
