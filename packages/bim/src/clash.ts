import type {
  BimBounds,
  ClashDetectionOptions,
  ClashElement,
  ClashSeverity,
  DetectedClash,
} from './types.js';

const DEFAULT_TOLERANCE = 0.01;
const DEFAULT_MAX_CLASHES = 5000;
const DEFAULT_MAX_PAIR_CHECKS = 2_000_000;

interface Overlap {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

function overlapExtents(a: BimBounds, b: BimBounds, tolerance: number): Overlap | null {
  const x = Math.min(a.max[0], b.max[0]) - Math.max(a.min[0], b.min[0]);
  const y = Math.min(a.max[1], b.max[1]) - Math.max(a.min[1], b.min[1]);
  const z = Math.min(a.max[2], b.max[2]) - Math.max(a.min[2], b.min[2]);
  if (x <= tolerance || y <= tolerance || z <= tolerance) {
    return null;
  }
  return { x, y, z };
}

function smallestDimension(bounds: BimBounds): number {
  return Math.min(
    bounds.max[0] - bounds.min[0],
    bounds.max[1] - bounds.min[1],
    bounds.max[2] - bounds.min[2],
  );
}

function severityFor(depth: number, reference: number): ClashSeverity {
  if (reference <= 0) {
    return depth > 0 ? 'medium' : 'low';
  }
  const ratio = depth / reference;
  if (ratio >= 0.6) {
    return 'critical';
  }
  if (ratio >= 0.3) {
    return 'high';
  }
  if (ratio >= 0.1) {
    return 'medium';
  }
  return 'low';
}

/**
 * Coarse AABB clash detection between two element sets (typically two
 * disciplines). The check is intentionally conservative: any positive box
 * overlap beyond the tolerance is reported so a human can review it. See
 * ADR-0012 for why exact triangle intersection is deferred.
 */
export function detectClashes(
  elementsA: readonly ClashElement[],
  elementsB: readonly ClashElement[],
  options: ClashDetectionOptions = {},
): readonly DetectedClash[] {
  const tolerance = options.tolerance ?? DEFAULT_TOLERANCE;
  const maxClashes = options.maxClashes ?? DEFAULT_MAX_CLASHES;
  const maxPairChecks = options.maxPairChecks ?? DEFAULT_MAX_PAIR_CHECKS;

  const withBoundsA = elementsA.filter(
    (element): element is ClashElement & { bounds: BimBounds } => element.bounds !== null,
  );
  const withBoundsB = elementsB.filter(
    (element): element is ClashElement & { bounds: BimBounds } => element.bounds !== null,
  );

  const clashes: DetectedClash[] = [];
  let checks = 0;

  for (const left of withBoundsA) {
    for (const right of withBoundsB) {
      // Only skip the very same element object. Two models can legitimately
      // use the same IFC expressId, so comparing ids here would hide real
      // cross-discipline clashes (regression covered by the package tests).
      if (left === right) {
        continue;
      }
      checks += 1;
      if (checks > maxPairChecks) {
        return sortClashes(clashes);
      }
      const overlap = overlapExtents(left.bounds, right.bounds, tolerance);
      if (!overlap) {
        continue;
      }
      const depth = Math.min(overlap.x, overlap.y, overlap.z);
      const reference = Math.min(smallestDimension(left.bounds), smallestDimension(right.bounds));
      clashes.push({
        elementAExpressId: left.expressId,
        elementBExpressId: right.expressId,
        elementAType: left.ifcType,
        elementBType: right.ifcType,
        elementAName: left.name ?? null,
        elementBName: right.name ?? null,
        overlapVolume: Number((overlap.x * overlap.y * overlap.z).toFixed(6)),
        severity: severityFor(depth, reference),
      });
      if (clashes.length >= maxClashes) {
        return sortClashes(clashes);
      }
    }
  }

  return sortClashes(clashes);
}

function sortClashes(clashes: DetectedClash[]): readonly DetectedClash[] {
  return [...clashes].sort((left, right) => {
    if (right.overlapVolume !== left.overlapVolume) {
      return right.overlapVolume - left.overlapVolume;
    }
    return (
      left.elementAExpressId - right.elementAExpressId ||
      left.elementBExpressId - right.elementBExpressId
    );
  });
}
