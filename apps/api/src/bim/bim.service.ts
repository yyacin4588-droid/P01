import { Inject, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { buffer as readStreamBuffer } from 'node:stream/consumers';
import {
  comparePlannedActual,
  parseIfc,
  ProgressVideoUnavailableError,
  renderProgressGif,
  renderProgressMp4,
  summarizePointCloud,
  type PlannedActualComparison,
} from '@p01/bim';
import {
  completeBimModelImport,
  completeBimPointCloud,
  completeBimProgressRender,
  createBimModel,
  createBimPointCloud,
  createBimProgressRender,
  createFileRecord,
  failBimModelImport,
  failBimPointCloud,
  failBimProgressRender,
  getBimModel,
  getBimModelFileId,
  getBimPointCloud,
  getBimPointCloudFileId,
  getBimProgressRender,
  getFileRecord,
  getFourDTimeline,
  markFileScanResult,
  type BimModelRecord,
  type BimPointCloudRecord,
  type BimProgressRenderRecord,
  type CreateBimModelInput,
  type CreateBimPointCloudInput,
} from '@p01/db';
import { DomainError, MAX_UPLOAD_SIZE_BYTES, newId } from '@p01/shared';
import { env } from '../config/env.js';
import { DatabaseService } from '../core/database.service.js';
import { StorageService } from '../storage/storage.service.js';

const DOWNLOAD_TTL_SECONDS = 300;

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return 'Unknown processing error';
}

async function readObject(
  storage: StorageService,
  key: string,
  sizeBytes: number,
): Promise<Buffer> {
  if (sizeBytes > MAX_UPLOAD_SIZE_BYTES) {
    throw new DomainError('FILE_TOO_LARGE', 'The file exceeds the maximum allowed size', 413, {
      sizeBytes,
      maxSizeBytes: MAX_UPLOAD_SIZE_BYTES,
    });
  }
  const stream = await storage.getObject(key);
  const buffer = await readStreamBuffer(stream);
  if (buffer.byteLength > MAX_UPLOAD_SIZE_BYTES) {
    throw new DomainError('FILE_TOO_LARGE', 'The file exceeds the maximum allowed size', 413, {
      sizeBytes: buffer.byteLength,
      maxSizeBytes: MAX_UPLOAD_SIZE_BYTES,
    });
  }
  return buffer;
}

function assertIfcName(originalName: string): void {
  if (!originalName.toLowerCase().endsWith('.ifc')) {
    throw new DomainError('BIM_MODEL_FILE_TYPE', 'The BIM model must be an IFC file', 400, {
      originalName,
    });
  }
}

function assertPointCloudName(originalName: string): void {
  const lower = originalName.toLowerCase();
  if (!lower.endsWith('.xyz') && !lower.endsWith('.pts')) {
    throw new DomainError(
      'BIM_POINT_CLOUD_FORMAT',
      'The point cloud must be an .xyz or .pts file',
      400,
      { originalName },
    );
  }
}

@Injectable()
export class BimService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(StorageService) private readonly storage: StorageService,
  ) {}

  async createAndImportModel(
    tenantId: string,
    userId: string,
    projectId: string,
    input: CreateBimModelInput,
  ): Promise<BimModelRecord> {
    const model = await createBimModel(this.db, tenantId, userId, projectId, input);
    try {
      const file = await getBimModelFileId(this.db, tenantId, userId, projectId, model.id);
      assertIfcName(file.originalName);
      const buffer = await readObject(this.storage, file.storageKey, file.sizeBytes);
      const parsed = await parseIfc(buffer);
      return await completeBimModelImport(this.db, tenantId, userId, projectId, model.id, {
        schema: parsed.schema,
        projectName: parsed.projectName,
        storeyCount: parsed.storeyCount,
        bounds: parsed.bounds,
        elements: parsed.elements,
      });
    } catch (error) {
      await failBimModelImport(this.db, tenantId, userId, projectId, model.id, errorMessage(error));
      return getBimModel(this.db, tenantId, userId, projectId, model.id);
    }
  }

  async createAndImportPointCloud(
    tenantId: string,
    userId: string,
    projectId: string,
    input: CreateBimPointCloudInput,
  ): Promise<BimPointCloudRecord> {
    const pointCloud = await createBimPointCloud(this.db, tenantId, userId, projectId, input);
    try {
      const file = await getBimPointCloudFileId(
        this.db,
        tenantId,
        userId,
        projectId,
        pointCloud.id,
      );
      assertPointCloudName(file.originalName);
      const buffer = await readObject(this.storage, file.storageKey, file.sizeBytes);
      const summary = summarizePointCloud(buffer, file.originalName);
      return await completeBimPointCloud(
        this.db,
        tenantId,
        userId,
        projectId,
        pointCloud.id,
        summary,
      );
    } catch (error) {
      await failBimPointCloud(
        this.db,
        tenantId,
        userId,
        projectId,
        pointCloud.id,
        errorMessage(error),
      );
      return getBimPointCloud(this.db, tenantId, userId, projectId, pointCloud.id);
    }
  }

  async createAndRenderProgress(
    tenantId: string,
    userId: string,
    projectId: string,
    input: {
      name: string;
      startDate: Date;
      endDate: Date;
      frameCount: number;
      width: number;
      height: number;
    },
  ): Promise<BimProgressRenderRecord> {
    const render = await createBimProgressRender(this.db, tenantId, userId, projectId, {
      name: input.name,
      startDate: input.startDate,
      endDate: input.endDate,
      frameCount: input.frameCount,
    });
    try {
      const timeline = await getFourDTimeline(this.db, tenantId, userId, projectId);
      const renderOptions = {
        startDate: input.startDate,
        endDate: input.endDate,
        frameCount: input.frameCount,
        width: input.width,
        height: input.height,
        elements: timeline.elements.map((element) => ({
          id: element.id,
          storeyName: element.storeyName,
          startDate: element.startDate,
          endDate: element.endDate,
          progress: element.progress,
          status: element.status,
        })),
      };
      let bytes: Uint8Array;
      let extension: 'mp4' | 'gif';
      let contentType: 'video/mp4' | 'image/gif';
      try {
        bytes = await renderProgressMp4(renderOptions, { ffmpegPath: env.bim.ffmpegPath });
        extension = 'mp4';
        contentType = 'video/mp4';
      } catch (error) {
        if (!(error instanceof ProgressVideoUnavailableError)) {
          throw error;
        }
        bytes = renderProgressGif(renderOptions);
        extension = 'gif';
        contentType = 'image/gif';
      }
      const safeName = input.name.replace(/[^\p{L}\p{N}._() -]+/gu, '_').slice(0, 120);
      const fileName = `${safeName}.${extension}`;
      const storageKey = `tenant/${tenantId}/project/${projectId}/bim/renders/${newId()}/${fileName}`;
      const file = await createFileRecord(this.db, {
        tenantId,
        projectId,
        userId,
        storageKey,
        originalName: fileName,
        contentType,
        sizeBytes: bytes.byteLength,
      });
      await this.storage.putObject(storageKey, Buffer.from(bytes), contentType);
      const checksum = createHash('sha256').update(bytes).digest('hex');
      await markFileScanResult(this.db, tenantId, userId, projectId, file.id, {
        scanStatus: 'clean',
        checksumSha256: checksum,
        scanMessage: `Generated by the P01 4D progress renderer (${extension})`,
      });
      return await completeBimProgressRender(
        this.db,
        tenantId,
        userId,
        projectId,
        render.id,
        file.id,
      );
    } catch (error) {
      await failBimProgressRender(
        this.db,
        tenantId,
        userId,
        projectId,
        render.id,
        errorMessage(error),
      );
      return getBimProgressRender(this.db, tenantId, userId, projectId, render.id);
    }
  }

  async getPlannedActualComparison(
    tenantId: string,
    userId: string,
    projectId: string,
    options: {
      readonly date?: Date | null;
      readonly tolerance: number;
      readonly modelId?: string;
    },
  ): Promise<PlannedActualComparison> {
    const timeline = await getFourDTimeline(this.db, tenantId, userId, projectId);
    return comparePlannedActual(timeline.elements, {
      date: options.date ?? undefined,
      tolerance: options.tolerance,
      modelId: options.modelId,
    });
  }

  async createModelFileDownload(
    tenantId: string,
    userId: string,
    projectId: string,
    modelId: string,
  ): Promise<{ url: string; method: 'GET'; expiresAt: string }> {
    const file = await getBimModelFileId(this.db, tenantId, userId, projectId, modelId);
    return this.storage.createDownloadUrl(file.storageKey, {
      expiresInSeconds: DOWNLOAD_TTL_SECONDS,
      downloadName: file.originalName,
    });
  }

  async createPointCloudFileDownload(
    tenantId: string,
    userId: string,
    projectId: string,
    pointCloudId: string,
  ): Promise<{ url: string; method: 'GET'; expiresAt: string }> {
    const file = await getBimPointCloudFileId(this.db, tenantId, userId, projectId, pointCloudId);
    return this.storage.createDownloadUrl(file.storageKey, {
      expiresInSeconds: DOWNLOAD_TTL_SECONDS,
      downloadName: file.originalName,
    });
  }

  async createProgressRenderDownload(
    tenantId: string,
    userId: string,
    projectId: string,
    renderId: string,
  ): Promise<{ url: string; method: 'GET'; expiresAt: string }> {
    const render = await getBimProgressRender(this.db, tenantId, userId, projectId, renderId);
    if (!render.fileId) {
      throw new DomainError(
        'BIM_PROGRESS_RENDER_NOT_FOUND',
        'The progress render has no generated file yet',
        404,
        { renderId },
      );
    }
    const file = await getFileRecord(this.db, tenantId, userId, projectId, render.fileId);
    if (file.scanStatus !== 'clean') {
      throw new DomainError(
        'BIM_PROGRESS_RENDER_NOT_FOUND',
        'The generated file is not available for download',
        404,
        { renderId },
      );
    }
    return this.storage.createDownloadUrl(file.storageKey, {
      expiresInSeconds: DOWNLOAD_TTL_SECONDS,
      downloadName: file.originalName,
    });
  }
}
