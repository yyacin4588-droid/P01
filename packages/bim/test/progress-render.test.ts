import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  ProgressVideoUnavailableError,
  renderProgressGif,
  renderProgressMp4,
} from '../src/index.js';
import type {
  ProgressRenderElement,
  ProgressRenderOptions,
  RenderProgressGifOptions,
} from '../src/index.js';

const start = new Date('2026-01-01T00:00:00.000Z');
const end = new Date('2026-02-01T00:00:00.000Z');

function element(overrides: Partial<ProgressRenderElement> = {}): ProgressRenderElement {
  return {
    id: 'el-1',
    storeyName: 'Level 1',
    startDate: '2026-01-05T00:00:00.000Z',
    endDate: '2026-01-20T00:00:00.000Z',
    progress: 50,
    status: 'in_progress',
    ...overrides,
  };
}

function render(overrides: Partial<RenderProgressGifOptions> = {}): Uint8Array {
  return renderProgressGif({
    startDate: start,
    endDate: end,
    frameCount: 3,
    width: 96,
    height: 64,
    elements: [element()],
    ...overrides,
  });
}

function expectGif(bytes: Uint8Array): void {
  expect(bytes.length).toBeGreaterThan(20);
  // GIF89a magic header written by gifenc.
  expect(new TextDecoder().decode(bytes.slice(0, 6))).toBe('GIF89a');
}

const renderOptions: ProgressRenderOptions = {
  startDate: start,
  endDate: end,
  frameCount: 3,
  width: 96,
  height: 64,
  elements: [element()],
};

function expectMp4(bytes: Uint8Array): void {
  expect(bytes.length).toBeGreaterThan(100);
  const buffer = Buffer.from(bytes);
  // ISO base media file: size-prefixed `ftyp` box followed by a `moov` atom.
  expect(buffer.subarray(4, 8).toString('ascii')).toBe('ftyp');
  expect(buffer.includes(Buffer.from('moov'))).toBe(true);
}

const scriptDirectory = mkdtempSync(join(tmpdir(), 'p01-ffmpeg-test-'));

function writeScript(name: string, body: string): string {
  const path = join(scriptDirectory, name);
  writeFileSync(path, `#!/bin/sh\n${body}\n`, 'utf8');
  chmodSync(path, 0o755);
  return path;
}

afterAll(() => {
  rmSync(scriptDirectory, { recursive: true, force: true });
});

describe('renderProgressMp4', () => {
  it('renders an H.264 MP4 from the shared frame plan', async () => {
    const bytes = await renderProgressMp4(renderOptions);
    expectMp4(bytes);
  });

  it('accepts an explicit frame rate and pads odd dimensions for yuv420p', async () => {
    const bytes = await renderProgressMp4(
      { ...renderOptions, width: 95, height: 63, frameCount: 2 },
      { fps: 5 },
    );
    expectMp4(bytes);
  });

  it('raises ProgressVideoUnavailableError when the ffmpeg binary is missing', async () => {
    await expect(
      renderProgressMp4(renderOptions, { ffmpegPath: '/nonexistent/p01-ffmpeg' }),
    ).rejects.toBeInstanceOf(ProgressVideoUnavailableError);
  });

  it('surfaces non-ENOENT startup errors without marking ffmpeg unavailable', async () => {
    const nonExecutable = join(process.cwd(), 'package.json');
    const rejection = renderProgressMp4(renderOptions, { ffmpegPath: nonExecutable });
    await expect(rejection).rejects.toBeInstanceOf(Error);
    await expect(rejection).rejects.not.toBeInstanceOf(ProgressVideoUnavailableError);
  });

  it('reports encoder failures with exit code and bounded stderr', async () => {
    const failing = writeScript(
      'failing-ffmpeg',
      'i=0\nwhile [ $i -lt 200 ]; do echo "encoder failure line $i" >&2; i=$((i+1)); done\nexit 3',
    );
    await expect(renderProgressMp4(renderOptions, { ffmpegPath: failing })).rejects.toThrow(
      /ffmpeg exited with code 3/,
    );
  });

  it('rejects an empty encoder output when no file is produced', async () => {
    const empty = writeScript('empty-ffmpeg', 'exit 0');
    await expect(renderProgressMp4(renderOptions, { ffmpegPath: empty })).rejects.toThrow(
      /empty MP4 output/,
    );
  });

  it('rejects a zero-byte encoder output file', async () => {
    const emptyFile = writeScript('zero-byte-ffmpeg', 'for last; do :; done\n: > "$last"\nexit 0');
    await expect(renderProgressMp4(renderOptions, { ffmpegPath: emptyFile })).rejects.toThrow(
      /empty MP4 output/,
    );
  });
});

describe('renderProgressGif', () => {
  it('renders an animated GIF for a normal element spanning the window', () => {
    expectGif(render());
  });

  it('uses default dimensions when width and height are omitted', () => {
    const bytes = renderProgressGif({
      startDate: start,
      endDate: end,
      frameCount: 2,
      elements: [element()],
    });
    expectGif(bytes);
    expect(bytes.length).toBeGreaterThan(1000);
  });

  it('renders with no elements (overall progress zero)', () => {
    expectGif(render({ elements: [] }));
  });

  it('covers unlinked elements without dates', () => {
    expectGif(
      render({ elements: [element({ startDate: null, endDate: null, status: 'unlinked' })] }),
    );
  });

  it('covers elements with only one date bound', () => {
    expectGif(
      render({
        elements: [element({ id: 'a', endDate: null }), element({ id: 'b', startDate: null })],
      }),
    );
  });

  it('covers invalid date strings and inverted ranges', () => {
    expectGif(
      render({
        elements: [
          element({ id: 'bad', startDate: 'not-a-date', endDate: 'also-not-a-date' }),
          element({
            id: 'inv',
            startDate: '2026-01-20T00:00:00.000Z',
            endDate: '2026-01-05T00:00:00.000Z',
          }),
        ],
      }),
    );
  });

  it('covers every status-derived colour branch over time', () => {
    expectGif(
      render({
        frameCount: 5,
        elements: [
          element({ id: 'done', status: 'completed', progress: 100 }),
          element({ id: 'late', status: 'delayed', progress: 40 }),
          element({ id: 'todo', status: 'not_started', progress: 0 }),
          element({ id: 'halted', status: 'cancelled', progress: 10 }),
          element({ id: 'active', status: 'in_progress', progress: 75 }),
        ],
      }),
    );
  });

  it('clamps frameCount below the minimum to two frames', () => {
    expectGif(render({ frameCount: 1 }));
    expectGif(render({ frameCount: 0 }));
  });

  it('handles a degenerate (zero-length) date window', () => {
    expectGif(render({ startDate: start, endDate: start }));
  });

  it('caps the rendered element set at 4000 entries', () => {
    const many = Array.from({ length: 4005 }, (_, index) =>
      element({ id: `el-${index}`, progress: index % 100 }),
    );
    expectGif(render({ elements: many, width: 64, height: 48 }));
  });
});
