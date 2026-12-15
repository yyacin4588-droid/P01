import { describe, expect, it } from 'vitest';
import { detectClashes, summarizePointCloud } from '../src/index.js';
import type { BimBounds, ClashElement } from '../src/index.js';

const box = (
  min: readonly [number, number, number],
  max: readonly [number, number, number],
): BimBounds => ({ min, max });

const el = (
  expressId: number,
  ifcType: string,
  bounds: BimBounds | null,
  name: string | null = `${ifcType} ${expressId}`,
): ClashElement => ({ expressId, ifcType, name, bounds });

describe('detectClashes branch coverage', () => {
  it('grades medium and high severities between the low and critical bands', () => {
    const a = [el(1, 'IFCWALL', box([0, 0, 0], [10, 10, 10]))];
    // depth 0.2 against a 1-unit reference -> ratio 0.2 -> medium
    const medium = detectClashes(a, [el(2, 'IFCDUCT', box([9.8, 0, 0], [10.8, 1, 1]))]);
    // depth 0.5 against a 1-unit reference -> ratio 0.5 -> high
    const high = detectClashes(a, [el(3, 'IFCDUCT', box([9.5, 0, 0], [10.5, 1, 1]))]);

    expect(medium[0]?.severity).toBe('medium');
    expect(high[0]?.severity).toBe('high');
  });

  it('falls back to low severity when the reference dimension is degenerate', () => {
    const a = [el(1, 'IFCWALL', box([0, 0, 0], [2, 2, 2]))];
    // Zero-thickness plate on the x axis: overlap 0 is accepted only with a
    // negative tolerance, and the smallest dimension is 0.
    const b = [el(2, 'IFCPLATE', box([1, 0, 0], [1, 1, 1]))];

    const clashes = detectClashes(a, b, { tolerance: -0.1 });

    expect(clashes).toHaveLength(1);
    expect(clashes[0]?.severity).toBe('low');
    expect(clashes[0]?.overlapVolume).toBe(0);
  });

  it('skips the identical element object passed in both sets', () => {
    const shared = el(7, 'IFCWALL', box([0, 0, 0], [2, 2, 2]));

    expect(detectClashes([shared], [shared])).toHaveLength(0);
    // A distinct object with the same expressId is a real cross-model clash.
    const twin = el(7, 'IFCCOLUMN', box([1, 1, 1], [3, 3, 3]));
    expect(detectClashes([shared], [twin])).toHaveLength(1);
  });

  it('stops after the pair-check budget and returns what was found', () => {
    const a = [
      el(1, 'IFCWALL', box([0, 0, 0], [2, 2, 2])),
      el(2, 'IFCWALL', box([0, 0, 0], [2, 2, 2])),
      el(3, 'IFCWALL', box([0, 0, 0], [2, 2, 2])),
    ];
    const b = [el(9, 'IFCDUCT', box([1, 1, 1], [3, 3, 3]))];

    // Budget of one check: the second pair exceeds it and the run stops.
    expect(detectClashes(a, b, { maxPairChecks: 1 })).toHaveLength(1);
    // Budget of zero: no pair is ever evaluated.
    expect(detectClashes(a, b, { maxPairChecks: 0 })).toHaveLength(0);
  });

  it('breaks overlap-volume ties by express id on both sides', () => {
    const a = [
      el(5, 'IFCWALL', box([0, 0, 0], [2, 2, 2])),
      el(3, 'IFCWALL', box([0, 0, 0], [2, 2, 2])),
    ];
    const b = [
      el(8, 'IFCDUCT', box([1, 1, 1], [3, 3, 3])),
      el(4, 'IFCDUCT', box([1, 1, 1], [3, 3, 3])),
    ];

    const clashes = detectClashes(a, b);

    expect(clashes.map((c) => [c.elementAExpressId, c.elementBExpressId])).toEqual([
      [3, 4],
      [3, 8],
      [5, 4],
      [5, 8],
    ]);
  });

  it('preserves null names and honours explicit tolerance/maxClashes options', () => {
    const a = [el(1, 'IFCWALL', box([0, 0, 0], [2, 2, 2]), null)];
    const b: ClashElement[] = [
      { expressId: 2, ifcType: 'IFCDUCT', bounds: box([1, 1, 1], [3, 3, 3]) },
    ];

    const clashes = detectClashes(a, b, { tolerance: 0.01, maxClashes: 10 });

    expect(clashes).toHaveLength(1);
    expect(clashes[0]?.elementAName).toBeNull();
    expect(clashes[0]?.elementBName).toBeNull();
  });

  it('returns no clashes for empty input sets', () => {
    const bounded = el(1, 'IFCWALL', box([0, 0, 0], [1, 1, 1]));
    expect(detectClashes([], [bounded])).toHaveLength(0);
    expect(detectClashes([bounded], [])).toHaveLength(0);
    expect(detectClashes([], [])).toHaveLength(0);
  });
});

describe('summarizePointCloud branch coverage', () => {
  it('skips short lines, non-numeric tokens, comments and blank lines', () => {
    const data = new TextEncoder().encode(
      '\n# comment\n// another\n1 2\nx y z\n1 nope 3\n0 0 0\n2,3;4\n',
    );

    const summary = summarizePointCloud(data, 'mixed.xyz');

    expect(summary.pointCount).toBe(2);
    expect(summary.bounds).toEqual({ min: [0, 0, 0], max: [2, 3, 4] });
    expect(summary.truncated).toBe(false);
  });

  it('treats the pts extension case-insensitively', () => {
    const summary = summarizePointCloud(new TextEncoder().encode('1\n5 6 7'), 'SCAN.PTS');
    expect(summary.format).toBe('pts');
    expect(summary.pointCount).toBe(1);
  });

  it('flags truncation when the pts header declares more points than present', () => {
    const summary = summarizePointCloud(new TextEncoder().encode('5\n0 0 0\n1 1 1\n'), 'short.pts');
    expect(summary.pointCount).toBe(2);
    expect(summary.truncated).toBe(true);
  });

  it('ignores a non-numeric or negative pts header and parses from the first line', () => {
    const wordHeader = summarizePointCloud(new TextEncoder().encode('header\n0 0 0\n'), 'word.pts');
    expect(wordHeader.pointCount).toBe(1);

    const negativeHeader = summarizePointCloud(
      new TextEncoder().encode('-3\n1 1 1\n'),
      'negative.pts',
    );
    expect(negativeHeader.pointCount).toBe(1);
  });

  it('handles an empty pts file and a file of only blank lines', () => {
    expect(summarizePointCloud(new TextEncoder().encode(''), 'empty.pts').pointCount).toBe(0);
    expect(summarizePointCloud(new TextEncoder().encode('\n\n'), 'blank.pts')).toMatchObject({
      pointCount: 0,
      bounds: null,
      truncated: false,
    });
  });

  it('keeps Infinity/NaN tokens out of the bounds', () => {
    const summary = summarizePointCloud(
      new TextEncoder().encode('Infinity 0 0\n0 NaN 0\n1 1 1\n'),
      'bad.xyz',
    );
    expect(summary.pointCount).toBe(1);
    expect(summary.bounds).toEqual({ min: [1, 1, 1], max: [1, 1, 1] });
  });
});
