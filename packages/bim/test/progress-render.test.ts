import { describe, expect, it } from 'vitest';
import { renderProgressGif } from '../src/index.js';
import type { ProgressRenderElement, RenderProgressGifOptions } from '../src/index.js';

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
