import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseIfc } from '../src/index.js';

const fixtures = join(process.cwd(), 'test', 'fixtures');
const minimalIfc = readFileSync(join(fixtures, 'minimal.ifc'), 'utf8');

function unnamedVariant(): Uint8Array {
  const text = minimalIfc
    .replace("'P1'", '$')
    .replace("'Building'", '$')
    .replace("'Level 1'", '$')
    .replace("'Wall 1'", '$')
    .replace("'Length'", '$');
  return new TextEncoder().encode(text);
}

describe('parseIfc unnamed entities', () => {
  it('falls back to generated names and null project/element names', async () => {
    const model = await parseIfc(unnamedVariant());

    expect(model.projectName).toBeNull();
    expect(model.buildings[0]?.name).toBe('Building 1');
    expect(model.buildings[0]?.globalId).toBeTruthy();
    expect(model.storeys[0]?.name).toBe('Level 1');
    const wall = model.elements[0];
    expect(wall?.name).toBeNull();
    expect(wall?.ifcType).toBe('IFCWALL');
    expect(wall?.storeyName).toBe('Level 1');
    // The Length quantity lost its name, so only Volume survives.
    expect(wall?.quantities.Length).toBeUndefined();
    expect(wall?.quantities.Volume).toBeCloseTo(0.6, 5);
    expect(wall?.properties.IsExternal).toBe(false);
    expect(model.bounds).not.toBeNull();
  });

  it('still rejects a truncated buffer', async () => {
    await expect(parseIfc(new TextEncoder().encode('ISO-10303-21;'))).rejects.toBeTruthy();
  });
});
