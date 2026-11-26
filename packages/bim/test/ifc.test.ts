import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { detectClashes, parseIfc, summarizePointCloud } from '../src/index.js';
import type { BimBounds, ClashElement } from '../src/index.js';

const fixtures = join(process.cwd(), 'test', 'fixtures');
const minimalIfc = readFileSync(join(fixtures, 'minimal.ifc'));
const fullBuildingIfc = readFileSync(join(fixtures, 'full-building.ifc'));

const box = (
  min: readonly [number, number, number],
  max: readonly [number, number, number],
): BimBounds => ({
  min,
  max,
});

const element = (expressId: number, ifcType: string, bounds: BimBounds | null): ClashElement => ({
  expressId,
  ifcType,
  name: `${ifcType} ${expressId}`,
  bounds,
});

describe('parseIfc', () => {
  it('extracts the project, hierarchy and element bounds', async () => {
    const model = await parseIfc(new Uint8Array(minimalIfc));

    expect(model.schema).toBe('IFC4');
    expect(model.projectName).toBe('P1');
    expect(model.buildings).toHaveLength(1);
    expect(model.buildings[0]?.name).toBe('Building');
    expect(model.storeys).toHaveLength(1);
    expect(model.storeys[0]?.name).toBe('Level 1');
    expect(model.storeys[0]?.buildingExpressId).toBe(model.buildings[0]?.expressId);
    expect(model.elementCount).toBe(1);

    const wall = model.elements[0];
    expect(wall?.ifcType).toBe('IFCWALL');
    expect(wall?.name).toBe('Wall 1');
    expect(wall?.globalId).toBe('3vB2YO$MX4xv5uCqZZG05x');
    expect(wall?.storeyName).toBe('Level 1');
    expect(wall?.buildingName).toBe('Building');
    expect(wall?.bounds).not.toBeNull();
    expect(model.bounds).not.toBeNull();
    expect(wall?.quantities.Length).toBeCloseTo(5, 5);
    expect(wall?.quantities.Volume).toBeCloseTo(0.6, 5);
    expect(wall?.properties.IsExternal).toBe(false);

    const bounds = wall!.bounds!;
    expect(bounds.max[0] - bounds.min[0]).toBeCloseTo(5, 1);
    expect(bounds.max[1] - bounds.min[1]).toBeCloseTo(3, 1);
    expect(bounds.max[2] - bounds.min[2]).toBeCloseTo(0.2, 1);
  });

  it('parses a multi-storey building with meshes, quantities and properties', async () => {
    const model = await parseIfc(new Uint8Array(fullBuildingIfc));

    expect(model.schema).toBe('IFC4');
    expect(model.projectName).toBe('P01 Full Building');
    expect(model.buildings.map((building) => building.name)).toEqual(['Building A']);
    expect(model.storeys.map((storey) => storey.name)).toEqual([
      'Ground floor',
      'Level 1',
      'Level 2',
    ]);
    expect(model.elementCount).toBe(48);
    expect(model.bounds).not.toBeNull();

    const counts = new Map<string, number>();
    for (const element of model.elements) {
      counts.set(element.ifcType, (counts.get(element.ifcType) ?? 0) + 1);
      expect(element.storeyName).toBeTruthy();
      expect(element.buildingName).toBe('Building A');
      expect(element.bounds).not.toBeNull();
      expect(element.quantities.Length).toBeGreaterThan(0);
      expect(element.quantities.Volume).toBeGreaterThan(0);
      expect(element.properties.Material).toBeTruthy();
    }
    expect(counts.get('IFCWALL')).toBe(18);
    expect(counts.get('IFCCOLUMN')).toBe(12);
    expect(counts.get('IFCSLAB')).toBe(3);
    expect(counts.get('IFCBEAM')).toBe(3);
    expect(counts.get('IFCDOOR')).toBe(6);
    expect(counts.get('IFCWINDOW')).toBe(6);
  });

  it('rejects a buffer that is not an IFC file', async () => {
    await expect(parseIfc(new TextEncoder().encode('not an ifc file'))).rejects.toBeTruthy();
  });
});

describe('detectClashes', () => {
  it('reports overlapping boxes sorted by overlap volume', () => {
    const architecture = [
      element(1, 'IFCWALL', box([0, 0, 0], [2, 2, 2])),
      element(2, 'IFCWALL', box([10, 0, 0], [12, 2, 2])),
    ];
    const structure = [
      element(101, 'IFCCOLUMN', box([1.5, 0, 0], [3.5, 1, 1])),
      element(102, 'IFCBEAM', box([10.5, 0, 0], [11.5, 1, 1])),
    ];

    const clashes = detectClashes(architecture, structure);

    expect(clashes).toHaveLength(2);
    expect(clashes[0]?.elementAExpressId).toBe(2);
    expect(clashes[0]?.elementBExpressId).toBe(102);
    expect(clashes[0]?.overlapVolume).toBeCloseTo(1, 5);
    expect(clashes[1]?.elementAExpressId).toBe(1);
    expect(clashes[1]?.elementBExpressId).toBe(101);
    expect(clashes[1]?.overlapVolume).toBeCloseTo(0.5, 5);
  });

  it('ignores touching boxes and applies the tolerance', () => {
    const a = [element(1, 'IFCWALL', box([0, 0, 0], [1, 1, 1]))];
    const b = [element(2, 'IFCDUCT', box([1, 0, 0], [2, 1, 1]))];

    expect(detectClashes(a, b)).toHaveLength(0);
    expect(detectClashes(a, b, { tolerance: -0.1 })).toHaveLength(1);
  });

  it('skips elements without bounds and enforces the clash cap', () => {
    const a = [
      element(1, 'IFCWALL', null),
      element(2, 'IFCWALL', box([0, 0, 0], [1, 1, 1])),
      element(3, 'IFCWALL', box([0, 0, 0], [1, 1, 1])),
    ];
    const b = [element(4, 'IFCDUCT', box([0.2, 0.2, 0.2], [0.8, 0.8, 0.8]))];

    expect(detectClashes(a, b)).toHaveLength(2);
    expect(detectClashes(a, b, { maxClashes: 1 })).toHaveLength(1);
  });

  it('grades severity from the penetration depth', () => {
    const a = [element(1, 'IFCWALL', box([0, 0, 0], [10, 10, 10]))];
    const shallow = detectClashes(a, [element(2, 'IFCDUCT', box([9.95, 0, 0], [11, 1, 1]))]);
    const deep = detectClashes(a, [element(3, 'IFCDUCT', box([5, 5, 5], [11, 11, 11]))]);

    expect(shallow[0]?.severity).toBe('low');
    expect(deep[0]?.severity).toBe('critical');
  });

  it('detects clashes between separate models that reuse the same expressId', () => {
    const architecture = [element(11, 'IFCWALL', box([0, 0, 0], [5, 3, 0.2]))];
    const structure = [element(11, 'IFCCOLUMN', box([1, 1, 0], [2, 2, 3]))];

    const clashes = detectClashes(architecture, structure);

    expect(clashes).toHaveLength(1);
    expect(clashes[0]?.elementAExpressId).toBe(11);
    expect(clashes[0]?.elementBExpressId).toBe(11);
    expect(clashes[0]?.elementAType).toBe('IFCWALL');
    expect(clashes[0]?.elementBType).toBe('IFCCOLUMN');
  });
});

describe('summarizePointCloud', () => {
  it('summarizes an xyz file', () => {
    const data = new TextEncoder().encode('0 0 0\n1 2 3\n-1 0 5\n');
    const summary = summarizePointCloud(data, 'scan.xyz');

    expect(summary.format).toBe('xyz');
    expect(summary.pointCount).toBe(3);
    expect(summary.bounds).toEqual({ min: [-1, 0, 0], max: [1, 2, 5] });
    expect(summary.truncated).toBe(false);
  });

  it('skips the pts header and honours the point cap', () => {
    const data = new TextEncoder().encode('3\n0 0 0 0\n1 1 1 0\n2 2 2 0\n');
    const summary = summarizePointCloud(data, 'scan.pts');
    expect(summary.pointCount).toBe(3);
    expect(summary.bounds).toEqual({ min: [0, 0, 0], max: [2, 2, 2] });

    const capped = summarizePointCloud(data, 'scan.pts', 2);
    expect(capped.pointCount).toBe(2);
    expect(capped.truncated).toBe(true);
  });

  it('returns an empty summary for a cloud without coordinates', () => {
    const summary = summarizePointCloud(new TextEncoder().encode('// comment\n'), 'empty.xyz');
    expect(summary.pointCount).toBe(0);
    expect(summary.bounds).toBeNull();
  });
});
