import type { PointCloudSummary, Vec3 } from './types.js';

const MAX_POINTS = 5_000_000;

type PointCloudFormat = PointCloudSummary['format'];

function detectFormat(fileName: string): PointCloudFormat {
  return fileName.toLowerCase().endsWith('.pts') ? 'pts' : 'xyz';
}

function parseCoordinate(token: string): number | null {
  const value = Number(token);
  return Number.isFinite(value) ? value : null;
}

/**
 * Summarize an ASCII point cloud (`xyz` or Leica `pts`). The full point set is
 * not retained in memory: the summary is used to validate the upload and to
 * place the cloud on the map, while the viewer streams the original file.
 */
export function summarizePointCloud(
  buffer: Uint8Array,
  fileName: string,
  maxPoints: number = MAX_POINTS,
): PointCloudSummary {
  const format = detectFormat(fileName);
  const text = new TextDecoder().decode(buffer);
  const lines = text.split(/\r?\n/);

  let start = 0;
  let declaredCount: number | null = null;
  if (format === 'pts') {
    const first = lines.find((line) => line.trim().length > 0);
    if (first) {
      const parsed = Number.parseInt(first.trim(), 10);
      if (Number.isFinite(parsed) && parsed >= 0) {
        declaredCount = parsed;
        start = lines.indexOf(first) + 1;
      }
    }
  }

  let min: Vec3 = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
  let max: Vec3 = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  let pointCount = 0;
  let truncated = false;

  for (let index = start; index < lines.length; index += 1) {
    const line = lines[index]!.trim();
    if (line.length === 0 || line.startsWith('//') || line.startsWith('#')) {
      continue;
    }
    const tokens = line.split(/[\s,;]+/);
    if (tokens.length < 3) {
      continue;
    }
    const x = parseCoordinate(tokens[0]!);
    const y = parseCoordinate(tokens[1]!);
    const z = parseCoordinate(tokens[2]!);
    if (x === null || y === null || z === null) {
      continue;
    }
    pointCount += 1;
    if (pointCount > maxPoints) {
      truncated = true;
      break;
    }
    min = [Math.min(min[0], x), Math.min(min[1], y), Math.min(min[2], z)];
    max = [Math.max(max[0], x), Math.max(max[1], y), Math.max(max[2], z)];
  }

  return {
    format,
    pointCount: truncated ? maxPoints : pointCount,
    bounds: pointCount > 0 ? { min, max } : null,
    truncated: truncated || (declaredCount !== null && declaredCount > pointCount),
  };
}
