export interface Bounds3 {
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
}

export interface PreviewElement {
  readonly id: string;
  readonly ifcType: string;
  readonly bounds: Bounds3 | null;
}

export interface SceneViewport {
  readonly width: number;
  readonly height: number;
  readonly padding?: number;
  readonly yawDeg: number;
  readonly pitchDeg: number;
  readonly zoom: number;
}

export interface ProjectedBox {
  readonly id: string;
  readonly ifcType: string;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  readonly opacity: number;
  readonly color: string;
}

export interface ProjectedPoint {
  readonly x: number;
  readonly y: number;
  readonly depth: number;
}

const DEG_TO_RAD = Math.PI / 180;
const MIN_PITCH = 8;
const MAX_PITCH = 82;
const EPSILON = 1e-6;

export const MAX_PREVIEW_ELEMENTS = 400;

const PALETTE = [
  '#0e7490',
  '#2563eb',
  '#7c3aed',
  '#0d9488',
  '#b45309',
  '#be123c',
  '#4d7c0f',
  '#475569',
] as const;

/**
 * Orthographic isometric projection. `z` is the vertical axis, `yaw` rotates
 * the scene around it and `pitch` tilts the camera. The projection is
 * intentionally deterministic so the same element set always yields the same
 * drawing on every device.
 */
export function projectPoint(
  x: number,
  y: number,
  z: number,
  yawRad: number,
  pitchRad: number,
): ProjectedPoint {
  const rotatedX = x * Math.cos(yawRad) - y * Math.sin(yawRad);
  const rotatedY = x * Math.sin(yawRad) + y * Math.cos(yawRad);
  return {
    x: rotatedX,
    y: -z * Math.cos(pitchRad) + rotatedY * Math.sin(pitchRad),
    depth: rotatedY * Math.cos(pitchRad) + z * Math.sin(pitchRad),
  };
}

export function boundsVolume(bounds: Bounds3): number {
  const width = Math.max(0, bounds.max[0] - bounds.min[0]);
  const depth = Math.max(0, bounds.max[1] - bounds.min[1]);
  const height = Math.max(0, bounds.max[2] - bounds.min[2]);
  return width * depth * height;
}

/**
 * Keeps the largest elements so a very large model still renders a readable
 * silhouette. Elements are ordered by volume then id, making the selection
 * stable across reloads.
 */
export function selectPreviewElements(
  elements: readonly PreviewElement[],
  limit = MAX_PREVIEW_ELEMENTS,
): readonly PreviewElement[] {
  const withBounds = elements.filter(
    (element): element is PreviewElement & { bounds: Bounds3 } => element.bounds !== null,
  );
  if (withBounds.length <= limit) {
    return withBounds;
  }
  return [...withBounds]
    .sort((left, right) => {
      const byVolume = boundsVolume(right.bounds) - boundsVolume(left.bounds);
      return byVolume !== 0 ? byVolume : left.id.localeCompare(right.id);
    })
    .slice(0, Math.max(0, limit));
}

export function colorForIfcType(ifcType: string): string {
  let hash = 0;
  for (let index = 0; index < ifcType.length; index += 1) {
    hash = (hash * 31 + ifcType.charCodeAt(index)) >>> 0;
  }
  return PALETTE[hash % PALETTE.length] ?? PALETTE[0];
}

interface BoxCorners {
  readonly points: readonly ProjectedPoint[];
  readonly depth: number;
}

function boxCorners(bounds: Bounds3, yawRad: number, pitchRad: number): BoxCorners {
  const [minX, minY, minZ] = bounds.min;
  const [maxX, maxY, maxZ] = bounds.max;
  const points: ProjectedPoint[] = [];
  for (const x of [minX, maxX]) {
    for (const y of [minY, maxY]) {
      for (const z of [minZ, maxZ]) {
        points.push(projectPoint(x, y, z, yawRad, pitchRad));
      }
    }
  }
  const depth = points.reduce((total, point) => total + point.depth, 0) / points.length;
  return { points, depth };
}

/**
 * Projects every box into viewport pixels, fits the whole scene into the
 * viewport and sorts far boxes first so near boxes paint on top.
 */
export function projectScene(
  elements: readonly PreviewElement[],
  viewport: SceneViewport,
): readonly ProjectedBox[] {
  const withBounds = elements.filter(
    (element): element is PreviewElement & { bounds: Bounds3 } => element.bounds !== null,
  );
  if (withBounds.length === 0 || viewport.width <= 0 || viewport.height <= 0) {
    return [];
  }
  const yawRad = viewport.yawDeg * DEG_TO_RAD;
  const pitchRad = Math.min(MAX_PITCH, Math.max(MIN_PITCH, viewport.pitchDeg)) * DEG_TO_RAD;
  const projected = withBounds.map((element) => ({
    element,
    corners: boxCorners(element.bounds, yawRad, pitchRad),
  }));

  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let minDepth = Number.POSITIVE_INFINITY;
  let maxDepth = Number.NEGATIVE_INFINITY;
  for (const { corners } of projected) {
    for (const point of corners.points) {
      minX = Math.min(minX, point.x);
      maxX = Math.max(maxX, point.x);
      minY = Math.min(minY, point.y);
      maxY = Math.max(maxY, point.y);
    }
    minDepth = Math.min(minDepth, corners.depth);
    maxDepth = Math.max(maxDepth, corners.depth);
  }

  const padding = Math.max(0, viewport.padding ?? 16);
  const availableWidth = Math.max(1, viewport.width - padding * 2);
  const availableHeight = Math.max(1, viewport.height - padding * 2);
  const spanX = Math.max(EPSILON, maxX - minX);
  const spanY = Math.max(EPSILON, maxY - minY);
  const zoom = Number.isFinite(viewport.zoom) ? Math.max(0.2, Math.min(6, viewport.zoom)) : 1;
  const scale = Math.min(availableWidth / spanX, availableHeight / spanY) * zoom;
  const offsetX = (viewport.width - spanX * scale) / 2 - minX * scale;
  const offsetY = (viewport.height - spanY * scale) / 2 - minY * scale;
  const depthSpan = Math.max(EPSILON, maxDepth - minDepth);

  return projected
    .map(({ element, corners }) => {
      const xs = corners.points.map((point) => point.x * scale + offsetX);
      const ys = corners.points.map((point) => point.y * scale + offsetY);
      const left = Math.min(...xs);
      const top = Math.min(...ys);
      const normalized = (corners.depth - minDepth) / depthSpan;
      return {
        id: element.id,
        ifcType: element.ifcType,
        left,
        top,
        width: Math.max(2, Math.max(...xs) - left),
        height: Math.max(2, Math.max(...ys) - top),
        depth: normalized,
        opacity: 0.28 + normalized * 0.6,
        color: colorForIfcType(element.ifcType),
      };
    })
    .sort((left, right) => left.depth - right.depth);
}
