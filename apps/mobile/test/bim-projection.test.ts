import { describe, expect, it } from 'vitest';
import {
  MAX_PREVIEW_ELEMENTS,
  boundsVolume,
  colorForIfcType,
  projectPoint,
  projectScene,
  selectPreviewElements,
  type PreviewElement,
} from '../src/lib/bim-projection';

const UNIT_BOX = {
  min: [0, 0, 0] as const,
  max: [1, 1, 1] as const,
};

function element(id: string, size = 1): PreviewElement {
  return {
    id,
    ifcType: 'IfcWall',
    bounds: {
      min: [0, 0, 0],
      max: [size, size, size],
    },
  };
}

describe('BIM projection helpers', () => {
  it('computes bounding box volume', () => {
    expect(boundsVolume(UNIT_BOX)).toBe(1);
    expect(
      boundsVolume({ min: [0, 0, 0], max: [2, 3, 4] }),
    ).toBe(24);
    expect(boundsVolume({ min: [5, 5, 5], max: [1, 1, 1] })).toBe(0);
  });

  it('projects points deterministically', () => {
    const point = projectPoint(1, 2, 3, 0, 0);
    expect(point.x).toBe(1);
    expect(point.y).toBe(-3);
    expect(point.depth).toBe(2);
    expect(projectPoint(1, 2, 3, 0, 0)).toEqual(point);
  });

  it('drops elements without bounds', () => {
    const selected = selectPreviewElements([
      element('a'),
      { id: 'b', ifcType: 'IfcSpace', bounds: null },
    ]);
    expect(selected.map((item) => item.id)).toEqual(['a']);
  });

  it('keeps the largest elements up to the limit', () => {
    const elements = [element('small', 1), element('large', 10), element('medium', 5)];
    expect(selectPreviewElements(elements, 2).map((item) => item.id)).toEqual([
      'large',
      'medium',
    ]);
    expect(selectPreviewElements(elements, MAX_PREVIEW_ELEMENTS)).toHaveLength(3);
  });

  it('assigns stable colours per IFC type', () => {
    expect(colorForIfcType('IfcWall')).toBe(colorForIfcType('IfcWall'));
    expect(colorForIfcType('IfcWall')).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('returns no boxes without bounds or viewport', () => {
    expect(projectScene([], { width: 300, height: 200, yawDeg: 30, pitchDeg: 30, zoom: 1 })).toEqual(
      [],
    );
    expect(
      projectScene([element('a')], { width: 0, height: 200, yawDeg: 30, pitchDeg: 30, zoom: 1 }),
    ).toEqual([]);
  });

  it('fits boxes inside the viewport and sorts far to near', () => {
    const boxes = projectScene(
      [element('front', 2), element('back', 2)],
      { width: 320, height: 240, padding: 10, yawDeg: 35, pitchDeg: 32, zoom: 1 },
    );
    expect(boxes).toHaveLength(2);
    for (const box of boxes) {
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.left + box.width).toBeLessThanOrEqual(320);
      expect(box.top + box.height).toBeLessThanOrEqual(240);
      expect(box.opacity).toBeGreaterThan(0);
      expect(box.opacity).toBeLessThanOrEqual(1);
    }
    expect(boxes[0]?.depth).toBeLessThanOrEqual(boxes[1]?.depth ?? 0);
  });

  it('clamps extreme pitch and zoom values', () => {
    const boxes = projectScene([element('a')], {
      width: 200,
      height: 200,
      yawDeg: 35,
      pitchDeg: 500,
      zoom: 100,
    });
    expect(boxes).toHaveLength(1);
    expect(Number.isFinite(boxes[0]?.left)).toBe(true);
    expect(Number.isFinite(boxes[0]?.top)).toBe(true);
  });
});
