import { ApiError, apiFetch } from './api';
import type { FileRecord, InitializedUpload } from './types';

async function sha256Hex(file: File): Promise<string | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return null;
  }
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function uploadProjectFile(
  tenantId: string,
  projectId: string,
  file: File,
): Promise<FileRecord> {
  const initialized = await apiFetch<InitializedUpload>(
    `/api/v1/tenants/${tenantId}/projects/${projectId}/files`,
    {
      method: 'POST',
      body: JSON.stringify({
        originalName: file.name,
        contentType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
      }),
    },
  );

  let uploadResponse: Response;
  try {
    uploadResponse = await fetch(initialized.upload.url, {
      method: initialized.upload.method,
      headers: new Headers(initialized.upload.headers),
      body: file,
    });
  } catch {
    throw new ApiError('FILE_UPLOAD_FAILED', 'The file upload failed', 0);
  }
  if (!uploadResponse.ok) {
    throw new ApiError('FILE_UPLOAD_FAILED', 'The file upload failed', uploadResponse.status);
  }

  const checksumSha256 = await sha256Hex(file);
  const completed = await apiFetch<{ file: FileRecord }>(
    `/api/v1/tenants/${tenantId}/projects/${projectId}/files/${initialized.file.id}/complete`,
    {
      method: 'POST',
      body: JSON.stringify({ checksumSha256 }),
    },
  );

  if (completed.file.scanStatus !== 'clean') {
    throw new ApiError('FILE_NOT_CLEAN', 'The uploaded file did not pass the antivirus scan', 409, {
      scanStatus: completed.file.scanStatus,
    });
  }

  return completed.file;
}
