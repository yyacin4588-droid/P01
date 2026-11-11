import { Injectable, Logger } from '@nestjs/common';
import { createConnection, type Socket } from 'node:net';
import { once } from 'node:events';
import type { Readable } from 'node:stream';
import { env } from '../config/env.js';

export type ScanStatus = 'clean' | 'infected' | 'failed';

export interface ScanResult {
  readonly status: ScanStatus;
  readonly message: string | null;
}

const INSTREAM_CHUNK_SIZE = 64 * 1024;

@Injectable()
export class VirusScannerService {
  private readonly logger = new Logger(VirusScannerService.name);
  private readonly mode = env.clamav.mode;

  async scan(source: Readable): Promise<ScanResult> {
    if (this.mode === 'none') {
      if (env.isProduction) {
        return { status: 'failed', message: 'Antivirus scanning is not configured' };
      }
      return { status: 'clean', message: 'Antivirus scan skipped in development' };
    }

    try {
      return await this.scanWithClamd(source);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`ClamAV scan failed: ${message}`);
      return { status: 'failed', message };
    }
  }

  private async scanWithClamd(source: Readable): Promise<ScanResult> {
    const socket = createConnection({ host: env.clamav.host, port: env.clamav.port });
    socket.setTimeout(env.clamav.timeoutMs);
    try {
      await once(socket, 'connect');
      socket.write(Buffer.from('zINSTREAM\0', 'utf8'));

      for await (const chunk of source) {
        const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
        for (let offset = 0; offset < data.length; offset += INSTREAM_CHUNK_SIZE) {
          const slice = data.subarray(offset, offset + INSTREAM_CHUNK_SIZE);
          const header = Buffer.alloc(4);
          header.writeUInt32BE(slice.length, 0);
          if (!socket.write(header)) {
            await once(socket, 'drain');
          }
          if (!socket.write(slice)) {
            await once(socket, 'drain');
          }
        }
      }

      const terminator = Buffer.alloc(4);
      socket.write(terminator);
      socket.end();

      const response = await this.readResponse(socket);
      if (response.includes('FOUND')) {
        return { status: 'infected', message: response };
      }
      if (response.includes('OK')) {
        return { status: 'clean', message: null };
      }
      return { status: 'failed', message: response || 'Unexpected ClamAV response' };
    } finally {
      socket.destroy();
    }
  }

  private async readResponse(socket: Socket): Promise<string> {
    let response = '';
    for await (const chunk of socket) {
      response += chunk.toString('utf8');
      if (response.includes('\0') || response.includes('\n')) {
        break;
      }
    }
    return response.replace(/\0/g, '').trim();
  }
}
