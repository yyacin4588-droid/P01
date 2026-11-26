import { describe, expect, it } from 'vitest';
import { syncOperationSchema } from '../src/sync';

const operationId = '0198f5a0-7a3c-7b2e-8c4d-123456789ac0';
const entityId = '0198f5a0-7a3c-7b2e-8c4d-123456789ac1';
const now = '2026-11-26T09:00:00.000Z';

function create(values: Record<string, unknown>) {
  return {
    clientOperationId: operationId,
    entityId,
    clientUpdatedAt: now,
    baseUpdatedAt: null,
    action: 'create',
    entity: 'daily_report',
    values,
  };
}

function update(values: Record<string, unknown>) {
  return {
    clientOperationId: operationId,
    entityId,
    clientUpdatedAt: now,
    baseUpdatedAt: now,
    action: 'update',
    entity: 'daily_report',
    values,
  };
}

describe('offline daily report schemas', () => {
  it('accepts a create payload with calendar dates and numeric counters', () => {
    const parsed = syncOperationSchema.parse(
      create({
        reportDate: '2026-11-26',
        weather: 'Sunny',
        temperatureCelsius: 21.5,
        workforceCount: 12,
        equipmentCount: 3,
        worksExecuted: 'Foundation pouring',
      }),
    );

    expect(parsed.entity).toBe('daily_report');
    expect(parsed.action).toBe('create');
    if (parsed.entity === 'daily_report' && parsed.action === 'create') {
      expect(parsed.values.workforceCount).toBe(12);
      expect(parsed.values.temperatureCelsius).toBe(21.5);
    }
  });

  it('rejects invalid dates, unknown fields and out-of-range numbers', () => {
    expect(syncOperationSchema.safeParse(create({ reportDate: '26/11/2026' })).success).toBe(false);
    expect(
      syncOperationSchema.safeParse(create({ reportDate: '2026-11-26', status: 'approved' }))
        .success,
    ).toBe(false);
    expect(
      syncOperationSchema.safeParse(create({ reportDate: '2026-11-26', workforceCount: -1 }))
        .success,
    ).toBe(false);
  });

  it('accepts status transitions only through the update schema', () => {
    const parsed = syncOperationSchema.parse(
      update({ status: 'submitted', notes: 'Ready for review' }),
    );

    expect(parsed.action).toBe('update');
    if (parsed.entity === 'daily_report' && parsed.action === 'update') {
      expect(parsed.values.status).toBe('submitted');
    }
    expect(syncOperationSchema.safeParse(update({ status: 'unknown' })).success).toBe(false);
  });
});
