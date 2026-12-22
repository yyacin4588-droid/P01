export const PLANNED_ACTUAL_VERDICTS = ['ahead', 'on_track', 'behind', 'unlinked'] as const;
export type PlannedActualVerdict = (typeof PLANNED_ACTUAL_VERDICTS)[number];

export type PlannedActualStatus =
  'not_started' | 'in_progress' | 'completed' | 'delayed' | 'cancelled' | 'unlinked';

export interface PlannedActualActivityInput {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly progress: number | string;
  readonly status: string;
}

export interface PlannedActualElementInput {
  readonly id: string;
  readonly modelId: string;
  readonly expressId: number;
  readonly globalId?: string | null;
  readonly ifcType: string;
  readonly name?: string | null;
  readonly storeyName?: string | null;
  readonly buildingId?: string | null;
  readonly activities: readonly PlannedActualActivityInput[];
}

export interface PlannedActualComparisonOptions {
  readonly date?: Date | string;
  readonly tolerance?: number;
  readonly modelId?: string;
}

export interface PlannedActualActivityResult {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly progress: number;
  readonly status: string;
  readonly plannedProgress: number;
  readonly actualProgress: number;
  readonly variance: number;
  readonly verdict: Exclude<PlannedActualVerdict, 'unlinked'>;
  readonly late: boolean;
}

export interface PlannedActualElementResult {
  readonly id: string;
  readonly modelId: string;
  readonly expressId: number;
  readonly globalId: string | null;
  readonly ifcType: string;
  readonly name: string | null;
  readonly storeyName: string | null;
  readonly buildingId: string | null;
  readonly activities: readonly PlannedActualActivityResult[];
  readonly plannedStartDate: string | null;
  readonly plannedEndDate: string | null;
  readonly durationDays: number;
  readonly plannedProgress: number;
  readonly actualProgress: number;
  readonly variance: number;
  readonly verdict: PlannedActualVerdict;
  readonly late: boolean;
  readonly status: PlannedActualStatus;
}

export interface PlannedActualSummary {
  readonly total: number;
  readonly linked: number;
  readonly unlinked: number;
  readonly ahead: number;
  readonly onTrack: number;
  readonly behind: number;
  readonly late: number;
  readonly plannedProgress: number;
  readonly actualProgress: number;
  readonly variance: number;
}

export interface PlannedActualComparison {
  readonly generatedAt: string;
  readonly date: string;
  readonly tolerance: number;
  readonly modelId: string | null;
  readonly summary: PlannedActualSummary;
  readonly elements: readonly PlannedActualElementResult[];
}

const DAY_MS = 86_400_000;
const DEFAULT_TOLERANCE = 5;
const COMPLETE_EPSILON = 0.001;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(100, Math.max(0, value));
}

function parseDay(value: string | Date | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return Math.floor(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / DAY_MS,
  );
}

function resolveComparisonDate(value: Date | string | undefined): {
  readonly day: number;
  readonly iso: string;
} {
  const day = value === undefined ? parseDay(new Date()) : parseDay(value);
  if (day === null) {
    throw new RangeError('Invalid comparison date');
  }
  return { day, iso: new Date(day * DAY_MS).toISOString().slice(0, 10) };
}

function resolveTolerance(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return DEFAULT_TOLERANCE;
  }
  return Math.min(50, Math.max(0, value));
}

function plannedProgressFor(startDay: number, endDay: number, day: number, status: string): number {
  if (status === 'cancelled') {
    return 0;
  }
  if (day < startDay) {
    return 0;
  }
  if (day >= endDay) {
    return 100;
  }
  return clampPercent(((day - startDay) / (endDay - startDay)) * 100);
}

function verdictFor(
  variance: number,
  tolerance: number,
): Exclude<PlannedActualVerdict, 'unlinked'> {
  if (variance > tolerance) {
    return 'ahead';
  }
  if (variance < -tolerance) {
    return 'behind';
  }
  return 'on_track';
}

function deriveStatus(activities: readonly PlannedActualActivityResult[]): PlannedActualStatus {
  if (activities.length === 0) {
    return 'unlinked';
  }
  if (activities.some((activity) => activity.status === 'delayed')) {
    return 'delayed';
  }
  if (activities.some((activity) => activity.status === 'in_progress')) {
    return 'in_progress';
  }
  if (activities.every((activity) => activity.status === 'completed')) {
    return 'completed';
  }
  if (activities.every((activity) => activity.status === 'not_started')) {
    return 'not_started';
  }
  if (activities.every((activity) => activity.status === 'cancelled')) {
    return 'cancelled';
  }
  return 'in_progress';
}

function compareElement(
  element: PlannedActualElementInput,
  day: number,
  tolerance: number,
): PlannedActualElementResult {
  const validActivities: {
    readonly activity: PlannedActualActivityInput;
    readonly startDay: number;
    readonly endDay: number;
  }[] = [];
  for (const activity of element.activities) {
    const startDay = parseDay(activity.startDate);
    const endDay = parseDay(activity.endDate);
    if (startDay !== null && endDay !== null) {
      validActivities.push({ activity, startDay, endDay });
    }
  }

  const base = {
    id: element.id,
    modelId: element.modelId,
    expressId: element.expressId,
    globalId: element.globalId ?? null,
    ifcType: element.ifcType,
    name: element.name ?? null,
    storeyName: element.storeyName ?? null,
    buildingId: element.buildingId ?? null,
  };

  if (validActivities.length === 0) {
    return {
      ...base,
      activities: [],
      plannedStartDate: null,
      plannedEndDate: null,
      durationDays: 0,
      plannedProgress: 0,
      actualProgress: 0,
      variance: 0,
      verdict: 'unlinked',
      late: false,
      status: 'unlinked',
    };
  }

  let plannedStartDay = Number.POSITIVE_INFINITY;
  let plannedEndDay = Number.NEGATIVE_INFINITY;
  let weightedPlanned = 0;
  let weightedActual = 0;
  let totalWeight = 0;
  const activityResults: PlannedActualActivityResult[] = [];

  for (const { activity, startDay, endDay } of validActivities) {
    plannedStartDay = Math.min(plannedStartDay, startDay);
    plannedEndDay = Math.max(plannedEndDay, endDay);
    const actualProgress = clampPercent(Number(activity.progress));
    const plannedProgress = plannedProgressFor(startDay, endDay, day, activity.status);
    const variance = round2(actualProgress - plannedProgress);
    const weight = Math.max(1, endDay - startDay + 1);
    weightedPlanned += plannedProgress * weight;
    weightedActual += actualProgress * weight;
    totalWeight += weight;
    activityResults.push({
      id: activity.id,
      code: activity.code,
      name: activity.name,
      startDate: activity.startDate,
      endDate: activity.endDate,
      progress: actualProgress,
      status: activity.status,
      plannedProgress: round2(plannedProgress),
      actualProgress: round2(actualProgress),
      variance,
      verdict: verdictFor(variance, tolerance),
      late: actualProgress < 100 - COMPLETE_EPSILON && day > endDay,
    });
  }

  const plannedProgress = totalWeight > 0 ? round2(weightedPlanned / totalWeight) : 0;
  const actualProgress = totalWeight > 0 ? round2(weightedActual / totalWeight) : 0;
  const variance = round2(actualProgress - plannedProgress);
  return {
    ...base,
    activities: activityResults,
    plannedStartDate: new Date(plannedStartDay * DAY_MS).toISOString(),
    plannedEndDate: new Date(plannedEndDay * DAY_MS).toISOString(),
    durationDays: Math.max(1, plannedEndDay - plannedStartDay + 1),
    plannedProgress,
    actualProgress,
    variance,
    verdict: verdictFor(variance, tolerance),
    late: actualProgress < 100 - COMPLETE_EPSILON && day > plannedEndDay,
    status: deriveStatus(activityResults),
  };
}

export function comparePlannedActual(
  inputElements: readonly PlannedActualElementInput[],
  options: PlannedActualComparisonOptions = {},
): PlannedActualComparison {
  const { day, iso } = resolveComparisonDate(options.date);
  const tolerance = resolveTolerance(options.tolerance);
  const modelId = options.modelId ?? null;
  const elements = (
    modelId === null
      ? inputElements
      : inputElements.filter((element) => element.modelId === modelId)
  ).map((element) => compareElement(element, day, tolerance));

  let plannedWeighted = 0;
  let actualWeighted = 0;
  let linkedWeight = 0;
  let ahead = 0;
  let onTrack = 0;
  let behind = 0;
  let late = 0;
  for (const element of elements) {
    if (element.verdict === 'unlinked') {
      continue;
    }
    const weight = Math.max(1, element.durationDays);
    plannedWeighted += element.plannedProgress * weight;
    actualWeighted += element.actualProgress * weight;
    linkedWeight += weight;
    if (element.verdict === 'ahead') {
      ahead += 1;
    } else if (element.verdict === 'on_track') {
      onTrack += 1;
    } else {
      behind += 1;
    }
    if (element.late) {
      late += 1;
    }
  }

  const linked = ahead + onTrack + behind;
  const plannedProgress = linkedWeight > 0 ? round2(plannedWeighted / linkedWeight) : 0;
  const actualProgress = linkedWeight > 0 ? round2(actualWeighted / linkedWeight) : 0;
  return {
    generatedAt: new Date().toISOString(),
    date: iso,
    tolerance,
    modelId,
    summary: {
      total: elements.length,
      linked,
      unlinked: elements.length - linked,
      ahead,
      onTrack,
      behind,
      late,
      plannedProgress,
      actualProgress,
      variance: round2(actualProgress - plannedProgress),
    },
    elements,
  };
}
