import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createProgressFramePlan,
  drawProgressFrame,
  type ProgressRenderOptions,
} from './progress-render.js';

export const PROGRESS_VIDEO_FPS = 10;
const MAX_STDERR_BYTES = 8_192;

/**
 * Raised when the ffmpeg binary itself cannot be started (for example it is
 * missing from the runtime image). Callers may safely fall back to GIF only
 * for this error; encoding failures surface as regular errors.
 */
export class ProgressVideoUnavailableError extends Error {
  constructor(ffmpegPath: string, cause?: unknown) {
    super(`ffmpeg is not available at "${ffmpegPath}"`, { cause });
    this.name = 'ProgressVideoUnavailableError';
  }
}

export interface RenderProgressMp4Options {
  readonly ffmpegPath?: string;
  readonly fps?: number;
}

function toStartupError(ffmpegPath: string, error: unknown): Error {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  if (code === 'ENOENT') {
    return new ProgressVideoUnavailableError(ffmpegPath, error);
  }
  return error instanceof Error ? error : new Error(String(error));
}

/**
 * Renders the 4D progress animation as an H.264 MP4 by streaming raw RGBA
 * frames to ffmpeg. The MP4 muxer needs a seekable target for faststart, so
 * ffmpeg writes to a temporary file that is read back and removed before
 * returning. The frame plan and drawing are shared with the GIF renderer, so
 * both formats stay visually identical.
 */
export async function renderProgressMp4(
  options: ProgressRenderOptions,
  videoOptions: RenderProgressMp4Options = {},
): Promise<Uint8Array> {
  const plan = createProgressFramePlan(options);
  const ffmpegPath = videoOptions.ffmpegPath ?? 'ffmpeg';
  const fps = Math.max(1, Math.min(60, Math.floor(videoOptions.fps ?? PROGRESS_VIDEO_FPS)));
  const outputDirectory = await mkdtemp(join(tmpdir(), 'p01-progress-'));
  const outputPath = join(outputDirectory, 'progress.mp4');

  try {
    const args = [
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      `${plan.width}x${plan.height}`,
      '-r',
      String(fps),
      '-i',
      'pipe:0',
      '-an',
      '-vf',
      'pad=ceil(iw/2)*2:ceil(ih/2)*2',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '23',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      '-f',
      'mp4',
      outputPath,
    ];

    const child = spawn(ffmpegPath, args, { stdio: ['pipe', 'ignore', 'pipe'] });
    const stderrChunks: Buffer[] = [];
    let stderrBytes = 0;

    child.stderr.on('data', (chunk: Buffer) => {
      if (stderrBytes >= MAX_STDERR_BYTES) {
        return;
      }
      const slice = chunk.subarray(0, MAX_STDERR_BYTES - stderrBytes);
      stderrChunks.push(slice);
      stderrBytes += slice.byteLength;
    });
    // When ffmpeg exits early, pending stdin writes fail with EPIPE. The close
    // state below carries the actionable diagnostic, so avoid an unhandled
    // stream error here.
    child.stdin.on('error', () => undefined);

    const closed = new Promise<{ code: number | null; error: Error | null }>((resolve) => {
      let settled = false;
      const settle = (value: { code: number | null; error: Error | null }) => {
        if (settled) {
          return;
        }
        settled = true;
        resolve(value);
      };
      child.once('error', (error) => settle({ code: null, error }));
      child.once('close', (code) => settle({ code, error: null }));
    });

    const frameBuffer = new Uint8Array(plan.width * plan.height * 4);
    for (let frame = 0; frame < plan.frameCount; frame += 1) {
      if (child.stdin.destroyed) {
        break;
      }
      drawProgressFrame(frameBuffer, plan, frame);
      const chunk = Buffer.from(frameBuffer);
      const outcome = await Promise.race([
        new Promise<Error | 'written'>((resolve) => {
          child.stdin.write(chunk, (error) => resolve(error ?? 'written'));
        }),
        closed.then(() => 'closed' as const),
      ]);
      if (outcome === 'closed' || outcome instanceof Error) {
        break;
      }
    }
    try {
      if (!child.stdin.destroyed) {
        child.stdin.end();
      }
    } catch {
      // The process already exited; the close state reports why.
    }

    const exit = await closed;
    if (exit.error) {
      throw toStartupError(ffmpegPath, exit.error);
    }
    if (exit.code !== 0) {
      const detail = Buffer.concat(stderrChunks).toString('utf8').trim();
      throw new Error(
        `ffmpeg exited with code ${exit.code ?? 'null'}${detail ? `: ${detail}` : ''}`,
      );
    }
    let output: Buffer;
    try {
      output = await readFile(outputPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new Error('ffmpeg produced an empty MP4 output', { cause: error });
      }
      throw error;
    }
    if (output.byteLength === 0) {
      throw new Error('ffmpeg produced an empty MP4 output');
    }
    return output;
  } finally {
    await rm(outputDirectory, { recursive: true, force: true });
  }
}
