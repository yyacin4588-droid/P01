import { applyPalette, GIFEncoder, quantize } from 'gifenc';

export interface ProgressRenderElement {
  readonly id: string;
  readonly storeyName: string | null;
  readonly startDate: string | null;
  readonly endDate: string | null;
  readonly progress: number;
  readonly status:
    'not_started' | 'in_progress' | 'completed' | 'delayed' | 'cancelled' | 'unlinked';
}

export interface ProgressRenderOptions {
  readonly startDate: Date;
  readonly endDate: Date;
  readonly frameCount: number;
  readonly width?: number;
  readonly height?: number;
  readonly elements: readonly ProgressRenderElement[];
}

export type RenderProgressGifOptions = ProgressRenderOptions;

export interface ProgressFramePlan {
  readonly width: number;
  readonly height: number;
  readonly frameCount: number;
  readonly startMs: number;
  readonly span: number;
  readonly elements: readonly ProgressRenderElement[];
  readonly headerHeight: number;
  readonly footerHeight: number;
  readonly padding: number;
  readonly gridWidth: number;
  readonly gridHeight: number;
  readonly cell: number;
  readonly columns: number;
  readonly offsetX: number;
  readonly offsetY: number;
}

interface Rgba {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

const COLORS = {
  background: { r: 248, g: 250, b: 252 },
  header: { r: 15, g: 23, b: 42 },
  track: { r: 51, g: 65, b: 85 },
  accent: { r: 14, g: 165, b: 233 },
  future: { r: 203, g: 213, b: 225 },
  unlinked: { r: 226, g: 232, b: 240 },
  completed: { r: 22, g: 163, b: 74 },
  inProgress: { r: 37, g: 99, b: 235 },
  delayed: { r: 220, g: 38, b: 38 },
  cancelled: { r: 107, g: 114, b: 128 },
  footer: { r: 148, g: 163, b: 184 },
} as const;

function fillRect(
  buffer: Uint8Array,
  width: number,
  height: number,
  x: number,
  y: number,
  rectWidth: number,
  rectHeight: number,
  color: Rgba,
): void {
  const startX = Math.max(0, Math.floor(x));
  const startY = Math.max(0, Math.floor(y));
  const endX = Math.min(width, Math.ceil(x + rectWidth));
  const endY = Math.min(height, Math.ceil(y + rectHeight));
  for (let row = startY; row < endY; row += 1) {
    let offset = (row * width + startX) * 4;
    for (let column = startX; column < endX; column += 1) {
      buffer[offset] = color.r;
      buffer[offset + 1] = color.g;
      buffer[offset + 2] = color.b;
      buffer[offset + 3] = 255;
      offset += 4;
    }
  }
}

function statusColor(element: ProgressRenderElement, date: number): Rgba {
  if (!element.startDate || !element.endDate) {
    return COLORS.unlinked;
  }
  const start = Date.parse(element.startDate);
  const end = Date.parse(element.endDate);
  if (Number.isNaN(start) || Number.isNaN(end)) {
    return COLORS.unlinked;
  }
  if (element.status === 'cancelled') {
    return COLORS.cancelled;
  }
  if (date >= end) {
    return element.progress >= 99.999 ? COLORS.completed : COLORS.delayed;
  }
  if (date >= start) {
    return COLORS.inProgress;
  }
  return COLORS.future;
}

function progressAt(element: ProgressRenderElement, date: number): number {
  if (!element.startDate || !element.endDate) {
    return 0;
  }
  const start = Date.parse(element.startDate);
  const end = Date.parse(element.endDate);
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
    return date >= end ? element.progress : 0;
  }
  if (date <= start) {
    return 0;
  }
  if (date >= end) {
    return element.progress;
  }
  return element.progress * ((date - start) / (end - start));
}

/**
 * Resolves the geometry and frame schedule shared by the GIF and MP4
 * renderers so both formats show the exact same 4D animation.
 */
export function createProgressFramePlan(options: ProgressRenderOptions): ProgressFramePlan {
  const width = Math.max(1, Math.floor(options.width ?? 640));
  const height = Math.max(1, Math.floor(options.height ?? 360));
  const frameCount = Math.max(2, Math.min(120, Math.floor(options.frameCount)));
  const startMs = options.startDate.getTime();
  const endMs = options.endDate.getTime();
  const span = Math.max(1, endMs - startMs);
  const elements = options.elements.slice(0, 4_000);

  const headerHeight = Math.max(28, Math.round(height * 0.11));
  const footerHeight = Math.max(18, Math.round(height * 0.08));
  const padding = Math.max(12, Math.round(width * 0.03));
  const gridTop = headerHeight + padding;
  const gridBottom = height - footerHeight - padding;
  const gridHeight = Math.max(20, gridBottom - gridTop);
  const gridWidth = Math.max(20, width - padding * 2);

  const count = Math.max(1, elements.length);
  const cell = Math.max(3, Math.floor(Math.sqrt((gridWidth * gridHeight) / count)));
  const columns = Math.max(1, Math.floor(gridWidth / cell));
  const rows = Math.max(1, Math.ceil(count / columns));
  const usedWidth = Math.min(gridWidth, columns * cell);
  const usedHeight = Math.min(gridHeight, rows * cell);
  const offsetX = Math.round((width - usedWidth) / 2);
  const offsetY = gridTop + Math.round((gridHeight - usedHeight) / 2);

  return {
    width,
    height,
    frameCount,
    startMs,
    span,
    elements,
    headerHeight,
    footerHeight,
    padding,
    gridWidth,
    gridHeight,
    cell,
    columns,
    offsetX,
    offsetY,
  };
}

/**
 * Draws one frame of the 2D 4D progress animation into an RGBA buffer sized
 * `plan.width * plan.height * 4`.
 */
export function drawProgressFrame(
  buffer: Uint8Array,
  plan: ProgressFramePlan,
  frameIndex: number,
): void {
  const {
    width,
    height,
    frameCount,
    startMs,
    span,
    elements,
    headerHeight,
    footerHeight,
    padding,
    cell,
    columns,
    offsetX,
    offsetY,
  } = plan;
  const ratio = frameIndex / (frameCount - 1);
  const date = startMs + span * ratio;

  fillRect(buffer, width, height, 0, 0, width, height, COLORS.background);
  fillRect(buffer, width, height, 0, 0, width, headerHeight, COLORS.header);

  const trackX = padding;
  const trackY = Math.round(headerHeight * 0.38);
  const trackWidth = width - padding * 2;
  const trackHeight = Math.max(6, Math.round(headerHeight * 0.24));
  fillRect(buffer, width, height, trackX, trackY, trackWidth, trackHeight, COLORS.track);

  let weighted = 0;
  let linked = 0;
  for (const element of elements) {
    const value = progressAt(element, date);
    if (element.startDate && element.endDate) {
      weighted += Math.max(0, Math.min(100, value));
      linked += 1;
    }
  }
  const overall = linked > 0 ? weighted / linked : 0;
  fillRect(
    buffer,
    width,
    height,
    trackX,
    trackY,
    Math.max(1, (trackWidth * overall) / 100),
    trackHeight,
    COLORS.accent,
  );

  for (let index = 0; index < elements.length; index += 1) {
    const element = elements[index];
    if (!element) {
      continue;
    }
    const column = index % columns;
    const row = Math.floor(index / columns);
    const x = offsetX + column * cell;
    const y = offsetY + row * cell;
    const inset = cell >= 8 ? 1 : 0;
    fillRect(
      buffer,
      width,
      height,
      x + inset,
      y + inset,
      Math.max(1, cell - inset * 2),
      Math.max(1, cell - inset * 2),
      statusColor(element, date),
    );
  }

  const footerY = height - Math.round(footerHeight * 0.55);
  const footerWidth = Math.max(1, Math.round((width - padding * 2) * ratio));
  fillRect(
    buffer,
    width,
    height,
    padding,
    footerY,
    footerWidth,
    Math.max(2, Math.round(footerHeight * 0.12)),
    COLORS.footer,
  );
}

/**
 * Renders the 4D progress animation as an animated GIF via gifenc. Used as the
 * portable fallback when ffmpeg is unavailable on the server; the resulting
 * file is stored in the GED like any other generated document.
 */
export function renderProgressGif(options: RenderProgressGifOptions): Uint8Array {
  const plan = createProgressFramePlan(options);
  const encoder = GIFEncoder();
  const buffer = new Uint8Array(plan.width * plan.height * 4);

  for (let frame = 0; frame < plan.frameCount; frame += 1) {
    drawProgressFrame(buffer, plan, frame);

    const palette = quantize(buffer, 256, { format: 'rgb444' });
    const indexed = applyPalette(buffer, palette, 'rgb444');
    encoder.writeFrame(indexed, plan.width, plan.height, {
      palette,
      delay: 100,
      repeat: 0,
      dispose: 1,
    });
  }

  encoder.finish();
  return encoder.bytes();
}
