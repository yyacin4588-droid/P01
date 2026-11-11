import { Controller, Get, Param, Put, Req, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { DomainError } from '@p01/shared';
import type { Request, Response } from 'express';
import { pipeline } from 'node:stream/promises';
import { verifyStorageToken } from './storage-token.js';
import { StorageService } from './storage.service.js';

@ApiExcludeController()
@Controller()
export class StorageController {
  constructor(private readonly storage: StorageService) {}

  @Put('api/v1/storage/local/upload/:token')
  async upload(
    @Param('token') token: string,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const payload = this.verify(token, 'upload');
    const declaredLength = Number(request.headers['content-length'] ?? '0');
    if (
      payload.maxSizeBytes !== undefined &&
      Number.isFinite(declaredLength) &&
      declaredLength > payload.maxSizeBytes
    ) {
      throw new DomainError('FILE_TOO_LARGE', 'The uploaded file exceeds the allowed size', 413);
    }

    try {
      await this.storage.putStream(payload.key, request, payload.maxSizeBytes);
    } catch (error) {
      if (error instanceof Error && error.message.includes('maximum allowed size')) {
        throw new DomainError('FILE_TOO_LARGE', 'The uploaded file exceeds the allowed size', 413);
      }
      throw error;
    }
    response.status(204).end();
  }

  @Get('api/v1/storage/local/download/:token')
  async download(@Param('token') token: string, @Res() response: Response): Promise<void> {
    const payload = this.verify(token, 'download');
    const head = await this.storage.headObject(payload.key);
    if (!head) {
      throw new DomainError('FILE_NOT_FOUND', 'The requested object does not exist', 404);
    }

    const fallbackName = payload.key.split('/').pop() ?? 'download';
    const fileName = (payload.downloadName ?? fallbackName).replace(/["\r\n]/g, '');
    response.setHeader('Content-Type', head.contentType ?? 'application/octet-stream');
    response.setHeader('Content-Length', String(head.sizeBytes));
    response.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    response.setHeader('Cache-Control', 'private, no-store');

    const stream = await this.storage.getObject(payload.key);
    await pipeline(stream, response);
  }

  private verify(token: string, purpose: 'upload' | 'download') {
    try {
      return verifyStorageToken(token, this.storage.urlSecret, purpose);
    } catch {
      throw new DomainError('FORBIDDEN', 'The storage link is invalid or has expired', 403);
    }
  }
}
