export type Vec3 = readonly [number, number, number];

export interface BimBounds {
  readonly min: Vec3;
  readonly max: Vec3;
}

export interface BimStorey {
  readonly expressId: number;
  readonly globalId: string | null;
  readonly name: string;
  readonly buildingExpressId: number | null;
}

export interface BimBuilding {
  readonly expressId: number;
  readonly globalId: string | null;
  readonly name: string;
}

export interface BimElementData {
  readonly expressId: number;
  readonly globalId: string | null;
  readonly ifcType: string;
  readonly name: string | null;
  readonly storeyExpressId: number | null;
  readonly storeyName: string | null;
  readonly buildingExpressId: number | null;
  readonly buildingName: string | null;
  readonly quantities: Readonly<Record<string, number>>;
  readonly properties: Readonly<Record<string, string | number | boolean | null>>;
  readonly bounds: BimBounds | null;
}

export interface ParsedIfcModel {
  readonly schema: string | null;
  readonly projectName: string | null;
  readonly buildings: readonly BimBuilding[];
  readonly storeys: readonly BimStorey[];
  readonly elements: readonly BimElementData[];
  readonly bounds: BimBounds | null;
  readonly elementCount: number;
  readonly storeyCount: number;
}

export interface ClashElement {
  readonly expressId: number;
  readonly ifcType: string;
  readonly name?: string | null;
  readonly bounds: BimBounds | null;
}

export type ClashSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface DetectedClash {
  readonly elementAExpressId: number;
  readonly elementBExpressId: number;
  readonly elementAType: string;
  readonly elementBType: string;
  readonly elementAName: string | null;
  readonly elementBName: string | null;
  readonly overlapVolume: number;
  readonly severity: ClashSeverity;
}

export interface ClashDetectionOptions {
  readonly tolerance?: number;
  readonly maxClashes?: number;
  readonly maxPairChecks?: number;
}

export interface PointCloudSummary {
  readonly format: 'xyz' | 'pts';
  readonly pointCount: number;
  readonly bounds: BimBounds | null;
  readonly truncated: boolean;
}
