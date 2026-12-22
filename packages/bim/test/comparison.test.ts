import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  comparePlannedActual,
  PLANNED_ACTUAL_VERDICTS,
  type PlannedActualActivityInput,
  type PlannedActualElementInput,
} from '../src/index.js';

function activity(overrides: Partial<PlannedActualActivityInput> = {}): PlannedActualActivityInput {
  return {
    id: 'activity-1',
    code: 'A-001',
    name: 'Walls level 1',
    startDate: '2026-01-05T00:00:00.000Z',
    endDate: '2026-01-09T00:00:00.000Z',
    progress: '50.00',
    status: 'in_progress',
    ...overrides,
  };
}

function element(overrides: Partial<PlannedActualElementInput> = {}): PlannedActualElementInput {
  return {
    id: 'element-1',
    modelId: 'model-architecture',
    expressId: 101,
    globalId: 'GUID-101',
    ifcType: 'IFCWALL',
    name: 'Wall 101',
    storeyName: 'Level 1',
    buildingId: 'building-1',
    activities: [activity()],
    ...overrides,
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('comparePlannedActual', () => {
  it('computes planned progress before, during, at and after the activity window', () => {
    const before = comparePlannedActual([element()], { date: '2026-01-04' });
    expect(before.elements[0]?.plannedProgress).toBe(0);
    expect(before.elements[0]?.actualProgress).toBe(50);
    expect(before.elements[0]?.variance).toBe(50);
    expect(before.elements[0]?.verdict).toBe('ahead');
    expect(before.elements[0]?.late).toBe(false);

    const middle = comparePlannedActual([element()], { date: '2026-01-07' });
    expect(middle.elements[0]?.plannedProgress).toBe(50);
    expect(middle.elements[0]?.actualProgress).toBe(50);
    expect(middle.elements[0]?.variance).toBe(0);
    expect(middle.elements[0]?.verdict).toBe('on_track');
    expect(middle.elements[0]?.plannedStartDate).toBe('2026-01-05T00:00:00.000Z');
    expect(middle.elements[0]?.plannedEndDate).toBe('2026-01-09T00:00:00.000Z');
    expect(middle.elements[0]?.durationDays).toBe(5);

    const end = comparePlannedActual([element()], { date: '2026-01-09' });
    expect(end.elements[0]?.plannedProgress).toBe(100);
    expect(end.elements[0]?.actualProgress).toBe(50);
    expect(end.elements[0]?.variance).toBe(-50);
    expect(end.elements[0]?.verdict).toBe('behind');
    expect(end.elements[0]?.late).toBe(false);

    const after = comparePlannedActual([element()], { date: '2026-01-10' });
    expect(after.elements[0]?.late).toBe(true);
  });

  it('applies the tolerance and clamps invalid tolerance values', () => {
    const within = comparePlannedActual([element()], { date: '2026-01-09', tolerance: 50 });
    expect(within.tolerance).toBe(50);
    expect(within.elements[0]?.verdict).toBe('on_track');

    const outside = comparePlannedActual([element()], { date: '2026-01-09', tolerance: 49 });
    expect(outside.elements[0]?.verdict).toBe('behind');

    const clampedHigh = comparePlannedActual([element()], { date: '2026-01-09', tolerance: 90 });
    expect(clampedHigh.tolerance).toBe(50);
    expect(clampedHigh.elements[0]?.verdict).toBe('on_track');

    const clampedLow = comparePlannedActual([element()], { date: '2026-01-09', tolerance: -5 });
    expect(clampedLow.tolerance).toBe(0);
    expect(clampedLow.elements[0]?.verdict).toBe('behind');

    const invalid = comparePlannedActual([element()], {
      date: '2026-01-09',
      tolerance: Number.NaN,
    });
    expect(invalid.tolerance).toBe(5);
    expect(invalid.elements[0]?.verdict).toBe('behind');
  });

  it('weights multiple activities and parses progress safely', () => {
    const result = comparePlannedActual(
      [
        element({
          activities: [
            activity({
              id: 'a1',
              code: 'A1',
              startDate: '2026-01-05T00:00:00.000Z',
              endDate: '2026-01-09T00:00:00.000Z',
              progress: '100.00',
              status: 'completed',
            }),
            activity({
              id: 'a2',
              code: 'A2',
              name: 'Walls level 2',
              startDate: '2026-01-10T00:00:00.000Z',
              endDate: '2026-01-12T00:00:00.000Z',
              progress: 'not-a-number',
              status: 'not_started',
            }),
          ],
        }),
      ],
      { date: '2026-01-07' },
    );
    const first = result.elements[0];
    expect(first?.activities).toHaveLength(2);
    expect(first?.plannedProgress).toBe(31.25);
    expect(first?.actualProgress).toBe(62.5);
    expect(first?.variance).toBe(31.25);
    expect(first?.verdict).toBe('ahead');
    expect(first?.status).toBe('in_progress');
    expect(first?.durationDays).toBe(8);
    expect(first?.activities[1]?.actualProgress).toBe(0);
  });

  it('clamps out-of-range progress values and handles same-day activities', () => {
    const result = comparePlannedActual(
      [
        element({
          activities: [
            activity({
              id: 'over',
              startDate: '2026-01-05T00:00:00.000Z',
              endDate: '2026-01-05T00:00:00.000Z',
              progress: 150,
              status: 'completed',
            }),
            activity({
              id: 'negative',
              startDate: '2026-01-05T00:00:00.000Z',
              endDate: '2026-01-06T00:00:00.000Z',
              progress: -10,
              status: 'not_started',
            }),
          ],
        }),
      ],
      { date: '2026-01-05' },
    );
    const first = result.elements[0];
    expect(first?.activities[0]?.actualProgress).toBe(100);
    expect(first?.activities[0]?.plannedProgress).toBe(100);
    expect(first?.activities[1]?.actualProgress).toBe(0);
    expect(first?.activities[1]?.plannedProgress).toBe(0);
  });

  it('derives activity statuses and cancelled expected progress', () => {
    const result = comparePlannedActual(
      [
        element({
          id: 'delayed',
          expressId: 1,
          activities: [activity({ status: 'delayed' })],
        }),
        element({
          id: 'completed',
          expressId: 2,
          activities: [activity({ status: 'completed', progress: 100 })],
        }),
        element({
          id: 'not-started',
          expressId: 3,
          activities: [activity({ status: 'not_started', progress: 0 })],
        }),
        element({
          id: 'cancelled',
          expressId: 4,
          activities: [activity({ status: 'cancelled', progress: 0 })],
        }),
        element({
          id: 'mixed',
          expressId: 5,
          activities: [
            activity({ id: 'done', status: 'completed', progress: 100 }),
            activity({ id: 'todo', status: 'not_started', progress: 0 }),
          ],
        }),
      ],
      { date: '2026-01-04' },
    );
    const statuses = Object.fromEntries(result.elements.map((entry) => [entry.id, entry.status]));
    expect(statuses).toEqual({
      delayed: 'delayed',
      completed: 'completed',
      'not-started': 'not_started',
      cancelled: 'cancelled',
      mixed: 'in_progress',
    });
    const cancelled = result.elements.find((entry) => entry.id === 'cancelled');
    expect(cancelled?.plannedProgress).toBe(0);
    expect(cancelled?.actualProgress).toBe(0);
    expect(cancelled?.verdict).toBe('on_track');
  });

  it('marks elements without valid activities as unlinked and fills optional fields', () => {
    const result = comparePlannedActual(
      [
        element({
          id: 'no-links',
          expressId: 201,
          globalId: undefined,
          name: undefined,
          storeyName: undefined,
          buildingId: undefined,
          activities: [],
        }),
        element({
          id: 'bad-dates',
          expressId: 202,
          activities: [activity({ startDate: 'invalid', endDate: 'invalid' })],
        }),
      ],
      { date: '2026-01-07' },
    );
    expect(result.elements[0]).toMatchObject({
      globalId: null,
      name: null,
      storeyName: null,
      buildingId: null,
      plannedStartDate: null,
      plannedEndDate: null,
      durationDays: 0,
      plannedProgress: 0,
      actualProgress: 0,
      variance: 0,
      verdict: 'unlinked',
      late: false,
      status: 'unlinked',
      activities: [],
    });
    expect(result.elements[1]?.verdict).toBe('unlinked');
    expect(result.summary).toEqual({
      total: 2,
      linked: 0,
      unlinked: 2,
      ahead: 0,
      onTrack: 0,
      behind: 0,
      late: 0,
      plannedProgress: 0,
      actualProgress: 0,
      variance: 0,
    });
  });

  it('aggregates summary counts, weighted progress and late elements', () => {
    const result = comparePlannedActual(
      [
        element({
          id: 'ahead',
          expressId: 1,
          activities: [
            activity({
              startDate: '2026-01-01T00:00:00.000Z',
              endDate: '2026-01-10T00:00:00.000Z',
              progress: 90,
              status: 'in_progress',
            }),
          ],
        }),
        element({
          id: 'behind',
          expressId: 2,
          activities: [
            activity({
              startDate: '2026-01-01T00:00:00.000Z',
              endDate: '2026-01-05T00:00:00.000Z',
              progress: 20,
              status: 'delayed',
            }),
          ],
        }),
        element({ id: 'unlinked', expressId: 3, activities: [] }),
      ],
      { date: '2026-01-08', tolerance: 5 },
    );
    expect(result.summary).toEqual({
      total: 3,
      linked: 2,
      unlinked: 1,
      ahead: 1,
      onTrack: 0,
      behind: 1,
      late: 1,
      plannedProgress: 85.19,
      actualProgress: 66.67,
      variance: -18.52,
    });
    expect(result.elements[0]?.verdict).toBe('ahead');
    expect(result.elements[1]?.verdict).toBe('behind');
    expect(result.elements[1]?.late).toBe(true);
  });

  it('filters by model and returns the normalized date metadata', () => {
    const result = comparePlannedActual(
      [
        element({ id: 'arch', modelId: 'model-architecture', expressId: 1 }),
        element({ id: 'struct', modelId: 'model-structure', expressId: 2 }),
      ],
      { date: new Date('2026-01-07T15:45:00.000Z'), modelId: 'model-structure' },
    );
    expect(result.date).toBe('2026-01-07');
    expect(result.modelId).toBe('model-structure');
    expect(result.summary.total).toBe(1);
    expect(result.elements[0]?.id).toBe('struct');
    expect(result.generatedAt).toBeTruthy();
    expect(PLANNED_ACTUAL_VERDICTS).toContain(result.elements[0]?.verdict);
  });

  it('uses the current UTC day when no date is provided', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-07T23:30:00.000Z'));
    const result = comparePlannedActual([element()]);
    expect(result.date).toBe('2026-01-07');
    expect(result.tolerance).toBe(5);
    expect(result.modelId).toBeNull();
    expect(result.elements[0]?.plannedProgress).toBe(50);
  });

  it('rejects invalid comparison dates', () => {
    expect(() => comparePlannedActual([element()], { date: 'not-a-date' })).toThrow(RangeError);
    expect(() => comparePlannedActual([element()], { date: new Date('invalid') })).toThrow(
      RangeError,
    );
  });
});
