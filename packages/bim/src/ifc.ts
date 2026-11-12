import {
  IFCBUILDING,
  IFCBUILDINGSTOREY,
  IFCELEMENTQUANTITY,
  IFCPROJECT,
  IFCPROPERTYSET,
  IFCPROPERTYSINGLEVALUE,
  IFCRELAGGREGATES,
  IFCRELCONTAINEDINSPATIALSTRUCTURE,
  IFCRELDEFINESBYPROPERTIES,
  IfcAPI,
  type FlatMesh,
} from 'web-ifc';
import type {
  BimBounds,
  BimBuilding,
  BimElementData,
  BimStorey,
  ParsedIfcModel,
  Vec3,
} from './types.js';

const VERTEX_STRIDE = 6;

const SPATIAL_TYPES = new Set(['IFCBUILDING', 'IFCBUILDINGSTOREY', 'IFCSITE', 'IFCSPACE']);

interface IfcHandle {
  readonly value: number;
}

interface IfcLine {
  readonly GlobalId?: unknown;
  readonly Name?: unknown;
  readonly Quantities?: readonly IfcHandle[] | null;
  readonly HasProperties?: readonly IfcHandle[] | null;
  readonly NominalValue?: unknown;
  readonly LengthValue?: unknown;
  readonly AreaValue?: unknown;
  readonly VolumeValue?: unknown;
  readonly CountValue?: unknown;
  readonly WeightValue?: unknown;
  readonly TimeValue?: unknown;
  readonly RelatingStructure?: IfcHandle | null;
  readonly RelatingObject?: IfcHandle | null;
  readonly RelatedObjects?: readonly IfcHandle[] | null;
  readonly RelatedElements?: readonly IfcHandle[] | null;
  readonly RelatingPropertyDefinition?: IfcHandle | null;
}

interface PropertyTarget {
  quantities: Record<string, number>;
  properties: Record<string, string | number | boolean | null>;
}

let initPromise: Promise<IfcAPI> | null = null;

async function getApi(): Promise<IfcAPI> {
  if (!initPromise) {
    initPromise = (async () => {
      const api = new IfcAPI();
      await api.Init();
      return api;
    })();
  }
  return initPromise;
}

function unwrap(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'object' && 'value' in value) {
    const inner = (value as { value: unknown }).value;
    return inner === null || inner === undefined ? null : String(inner);
  }
  return String(value);
}

function primitiveValue(value: unknown): string | number | boolean | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'object') {
    const candidate = value as { value?: unknown; _representationValue?: unknown };
    if (candidate._representationValue !== undefined) {
      return primitiveValue(candidate._representationValue);
    }
    if (candidate.value !== undefined) {
      return primitiveValue(candidate.value);
    }
  }
  return null;
}

function unwrapProperty(value: unknown): string | number | boolean | null {
  return primitiveValue(value);
}

function mergeBounds(current: BimBounds | null, next: BimBounds): BimBounds {
  if (!current) {
    return next;
  }
  return {
    min: [
      Math.min(current.min[0], next.min[0]),
      Math.min(current.min[1], next.min[1]),
      Math.min(current.min[2], next.min[2]),
    ],
    max: [
      Math.max(current.max[0], next.max[0]),
      Math.max(current.max[1], next.max[1]),
      Math.max(current.max[2], next.max[2]),
    ],
  };
}

function meshBounds(api: IfcAPI, modelID: number, mesh: FlatMesh): BimBounds | null {
  let min: Vec3 = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
  let max: Vec3 = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  let found = false;

  for (let index = 0; index < mesh.geometries.size(); index += 1) {
    const placed = mesh.geometries.get(index);
    const geometry = api.GetGeometry(modelID, placed.geometryExpressID);
    try {
      const vertices = api.GetVertexArray(geometry.GetVertexData(), geometry.GetVertexDataSize());
      const matrix = placed.flatTransformation;
      for (let offset = 0; offset + 2 < vertices.length; offset += VERTEX_STRIDE) {
        const x = vertices[offset] ?? 0;
        const y = vertices[offset + 1] ?? 0;
        const z = vertices[offset + 2] ?? 0;
        const tx = matrix[0]! * x + matrix[4]! * y + matrix[8]! * z + matrix[12]!;
        const ty = matrix[1]! * x + matrix[5]! * y + matrix[9]! * z + matrix[13]!;
        const tz = matrix[2]! * x + matrix[6]! * y + matrix[10]! * z + matrix[14]!;
        if (!Number.isFinite(tx) || !Number.isFinite(ty) || !Number.isFinite(tz)) {
          continue;
        }
        found = true;
        min = [Math.min(min[0], tx), Math.min(min[1], ty), Math.min(min[2], tz)];
        max = [Math.max(max[0], tx), Math.max(max[1], ty), Math.max(max[2], tz)];
      }
    } finally {
      geometry.delete();
    }
  }

  return found ? { min, max } : null;
}

function quantityValue(line: IfcLine): number | null {
  for (const key of [
    'LengthValue',
    'AreaValue',
    'VolumeValue',
    'CountValue',
    'WeightValue',
    'TimeValue',
  ] as const) {
    const value = primitiveValue(line[key]);
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
  }
  return null;
}

function collectDefinitions(
  api: IfcAPI,
  modelID: number,
): {
  quantities: Map<number, Record<string, number>>;
  properties: Map<number, Record<string, string | number | boolean | null>>;
} {
  const quantities = new Map<number, Record<string, number>>();
  const properties = new Map<number, Record<string, string | number | boolean | null>>();

  const quantityIds = api.GetLineIDsWithType(modelID, IFCELEMENTQUANTITY);
  for (let index = 0; index < quantityIds.size(); index += 1) {
    const id = quantityIds.get(index);
    const line = api.GetLine(modelID, id) as IfcLine;
    const values: Record<string, number> = {};
    for (const handle of line.Quantities ?? []) {
      const quantity = api.GetLine(modelID, handle.value) as IfcLine;
      const name = unwrap(quantity.Name);
      const value = quantityValue(quantity);
      if (name && value !== null) {
        values[name] = value;
      }
    }
    if (Object.keys(values).length > 0) {
      quantities.set(id, values);
    }
  }

  const propertySetIds = api.GetLineIDsWithType(modelID, IFCPROPERTYSET);
  for (let index = 0; index < propertySetIds.size(); index += 1) {
    const id = propertySetIds.get(index);
    const line = api.GetLine(modelID, id) as IfcLine;
    const values: Record<string, string | number | boolean | null> = {};
    for (const handle of line.HasProperties ?? []) {
      const property = api.GetLine(modelID, handle.value) as IfcLine;
      const name = unwrap(property.Name);
      if (!name) {
        continue;
      }
      if (api.GetLineType(modelID, handle.value) === IFCPROPERTYSINGLEVALUE) {
        values[name] = unwrapProperty(property.NominalValue);
      }
    }
    if (Object.keys(values).length > 0) {
      properties.set(id, values);
    }
  }

  return { quantities, properties };
}

function firstLine(api: IfcAPI, modelID: number, type: number): unknown {
  const ids = api.GetLineIDsWithType(modelID, type);
  if (ids.size() === 0) {
    return null;
  }
  return api.GetLine(modelID, ids.get(0));
}

/**
 * Parse an IFC file into a normalized element list. The function is
 * synchronous apart from the one-time WASM initialization; callers should
 * avoid invoking it on the request thread for very large models and move it
 * to a worker when BullMQ is available (see ADR-0011).
 */
export async function parseIfc(buffer: Uint8Array): Promise<ParsedIfcModel> {
  const api = await getApi();
  const modelID = api.OpenModel(buffer);
  try {
    const schema = api.GetModelSchema(modelID) || null;
    const projectLine = firstLine(api, modelID, IFCPROJECT) as IfcLine | null;
    const projectName = projectLine ? unwrap(projectLine.Name) : null;

    const buildings: BimBuilding[] = [];
    const buildingIds = api.GetLineIDsWithType(modelID, IFCBUILDING);
    for (let index = 0; index < buildingIds.size(); index += 1) {
      const id = buildingIds.get(index);
      const line = api.GetLine(modelID, id) as IfcLine;
      buildings.push({
        expressId: id,
        globalId: unwrap(line.GlobalId),
        name: unwrap(line.Name) ?? `Building ${index + 1}`,
      });
    }

    const storeys: BimStorey[] = [];
    const storeyIds = api.GetLineIDsWithType(modelID, IFCBUILDINGSTOREY);
    const storeyIndex = new Map<number, number>();
    for (let index = 0; index < storeyIds.size(); index += 1) {
      const id = storeyIds.get(index);
      const line = api.GetLine(modelID, id) as IfcLine;
      storeyIndex.set(id, storeys.length);
      storeys.push({
        expressId: id,
        globalId: unwrap(line.GlobalId),
        name: unwrap(line.Name) ?? `Level ${index + 1}`,
        buildingExpressId: null,
      });
    }

    const aggregateIds = api.GetLineIDsWithType(modelID, IFCRELAGGREGATES);
    for (let index = 0; index < aggregateIds.size(); index += 1) {
      const line = api.GetLine(modelID, aggregateIds.get(index)) as IfcLine;
      const parent = line.RelatingObject?.value;
      if (parent === undefined) {
        continue;
      }
      const building = buildings.find((entry) => entry.expressId === parent);
      if (!building) {
        continue;
      }
      for (const child of line.RelatedObjects ?? []) {
        const storeyPosition = storeyIndex.get(child.value);
        if (storeyPosition === undefined) {
          continue;
        }
        const storey = storeys[storeyPosition]!;
        storeys[storeyPosition] = { ...storey, buildingExpressId: parent };
      }
    }

    const elementToStorey = new Map<number, number>();
    const elementToBuilding = new Map<number, number>();
    const containedIds = api.GetLineIDsWithType(modelID, IFCRELCONTAINEDINSPATIALSTRUCTURE);
    for (let index = 0; index < containedIds.size(); index += 1) {
      const line = api.GetLine(modelID, containedIds.get(index)) as IfcLine;
      const structure = line.RelatingStructure?.value;
      if (structure === undefined) {
        continue;
      }
      const isStorey = storeyIndex.has(structure);
      const building = buildings.find((entry) => entry.expressId === structure);
      for (const element of line.RelatedElements ?? []) {
        if (isStorey) {
          elementToStorey.set(element.value, structure);
        } else if (building) {
          elementToBuilding.set(element.value, structure);
        }
      }
    }

    const definitions = collectDefinitions(api, modelID);

    const propertyTargets = new Map<number, PropertyTarget>();
    const relationIds = api.GetLineIDsWithType(modelID, IFCRELDEFINESBYPROPERTIES);
    for (let index = 0; index < relationIds.size(); index += 1) {
      const line = api.GetLine(modelID, relationIds.get(index)) as IfcLine;
      const definition = line.RelatingPropertyDefinition?.value;
      if (definition === undefined) {
        continue;
      }
      const quantityValues = definitions.quantities.get(definition);
      const propertyValues = definitions.properties.get(definition);
      if (!quantityValues && !propertyValues) {
        continue;
      }
      for (const target of line.RelatedObjects ?? []) {
        const current = propertyTargets.get(target.value) ?? { quantities: {}, properties: {} };
        propertyTargets.set(target.value, {
          quantities: { ...current.quantities, ...(quantityValues ?? {}) },
          properties: { ...current.properties, ...(propertyValues ?? {}) },
        });
      }
    }

    const meshBoundsByElement = new Map<number, BimBounds>();
    api.StreamAllMeshes(modelID, (mesh) => {
      const bounds = meshBounds(api, modelID, mesh);
      if (bounds) {
        meshBoundsByElement.set(mesh.expressID, bounds);
      }
    });

    const elementIds = new Set<number>([
      ...elementToStorey.keys(),
      ...elementToBuilding.keys(),
      ...meshBoundsByElement.keys(),
    ]);
    const elements: BimElementData[] = [];
    let modelBounds: BimBounds | null = null;

    for (const expressId of elementIds) {
      const typeCode = api.GetLineType(modelID, expressId);
      const ifcType = api.GetNameFromTypeCode(typeCode)?.toUpperCase();
      if (!ifcType || ifcType === 'IFCOPENINGELEMENT' || SPATIAL_TYPES.has(ifcType)) {
        continue;
      }
      const line = api.GetLine(modelID, expressId) as IfcLine;
      const storeyExpressId = elementToStorey.get(expressId) ?? null;
      const storey =
        storeyExpressId === null ? null : (storeys[storeyIndex.get(storeyExpressId) ?? -1] ?? null);
      const buildingExpressId =
        storey?.buildingExpressId ?? elementToBuilding.get(expressId) ?? null;
      const building = buildings.find((entry) => entry.expressId === buildingExpressId) ?? null;
      const target = propertyTargets.get(expressId);
      const bounds = meshBoundsByElement.get(expressId) ?? null;
      if (bounds) {
        modelBounds = mergeBounds(modelBounds, bounds);
      }
      elements.push({
        expressId,
        globalId: unwrap(line.GlobalId),
        ifcType,
        name: unwrap(line.Name),
        storeyExpressId,
        storeyName: storey?.name ?? null,
        buildingExpressId,
        buildingName: building?.name ?? null,
        quantities: target?.quantities ?? {},
        properties: target?.properties ?? {},
        bounds,
      });
    }

    elements.sort((left, right) => {
      const storeyOrder = (left.storeyName ?? '').localeCompare(right.storeyName ?? '');
      if (storeyOrder !== 0) {
        return storeyOrder;
      }
      const typeOrder = left.ifcType.localeCompare(right.ifcType);
      return typeOrder !== 0 ? typeOrder : left.expressId - right.expressId;
    });

    return {
      schema,
      projectName,
      buildings,
      storeys,
      elements,
      bounds: modelBounds,
      elementCount: elements.length,
      storeyCount: storeys.length,
    };
  } finally {
    api.CloseModel(modelID);
  }
}

export function resetIfcApiForTests(): void {
  initPromise = null;
}
