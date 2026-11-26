import { describe, expect, it } from 'vitest';
import {
  ENTITY_CONFIGS,
  createExcludedKeys,
  fieldLabel,
  formFieldsFor,
  fromFormValues,
  isEntityKey,
  isPushable,
  nextSnagStatuses,
  recordMatches,
  recordTitle,
  sortRecords,
  statusTone,
  toFormValues,
} from '../src/lib/entities';

describe('mobile entity catalog', () => {
  it('recognises supported entity keys', () => {
    expect(isEntityKey('snags')).toBe(true);
    expect(isEntityKey('observations')).toBe(true);
    expect(isEntityKey('unknown')).toBe(false);
    expect(isEntityKey(null)).toBe(false);
  });

  it('marks only field-writable entities as pushable', () => {
    expect(isPushable('observation')).toBe(true);
    expect(isPushable('snag')).toBe(true);
    expect(isPushable('document')).toBe(false);
    expect(isPushable('member')).toBe(false);
  });

  it('hides edit-only fields on create forms', () => {
    const createFields = formFieldsFor(ENTITY_CONFIGS.observations, 'create');
    const updateFields = formFieldsFor(ENTITY_CONFIGS.observations, 'update');
    expect(createFields.some((field) => field.key === 'status')).toBe(false);
    expect(updateFields.some((field) => field.key === 'status')).toBe(true);
    expect(createExcludedKeys(ENTITY_CONFIGS.observations)).toContain('status');
    expect(
      formFieldsFor(ENTITY_CONFIGS.snags, 'update').some((field) => field.key === 'status'),
    ).toBe(false);
  });

  it('converts records to editable strings', () => {
    const values = toFormValues(ENTITY_CONFIGS.observations, {
      title: 'Cracked slab',
      dueDate: '2026-03-04T00:00:00.000Z',
      severity: 'high',
      attendees: ['Amina', 'Youssef'],
    });
    expect(values.title).toBe('Cracked slab');
    expect(values.dueDate).toBe('2026-03-04');
    expect(values.severity).toBe('high');
  });

  it('builds create payloads with dates and field context', () => {
    const payload = fromFormValues(
      ENTITY_CONFIGS.observations,
      {
        title: 'Cracked slab',
        description: '  ',
        severity: 'high',
        dueDate: '2026-03-04',
        assignedTo: '',
        visitId: '',
      },
      'create',
      {
        buildingId: 'building-1',
        floorId: 'floor-1',
        zoneId: null,
        roomId: null,
        lotId: null,
      },
    );
    expect(payload.title).toBe('Cracked slab');
    expect(payload.severity).toBe('high');
    expect(payload.dueDate).toBe('2026-03-04T00:00:00.000Z');
    expect(payload.buildingId).toBe('building-1');
    expect(payload.floorId).toBe('floor-1');
    expect(payload).not.toHaveProperty('description');
    expect(payload).not.toHaveProperty('zoneId');
  });

  it('mirrors the snag transition state machine with proof gating', () => {
    expect(nextSnagStatuses('open', false).map((option) => option.value)).toEqual(['raised']);
    expect(nextSnagStatuses('open', true).map((option) => option.value)).toEqual([
      'raised',
      'closed',
    ]);
    expect(nextSnagStatuses('raised', false).map((option) => option.value)).toEqual(['verified']);
    expect(nextSnagStatuses('verified', false)).toEqual([]);
    expect(nextSnagStatuses('verified', true).map((option) => option.value)).toEqual(['closed']);
    expect(nextSnagStatuses('closed', false).map((option) => option.value)).toEqual(['open']);
    expect(nextSnagStatuses('unknown', true)).toEqual([]);
  });

  it('resolves record titles and search matches', () => {
    const config = ENTITY_CONFIGS.snags;
    expect(recordTitle(config, { title: 'Leaking pipe' })).toBe('Leaking pipe');
    expect(recordTitle(config, { reference: 'SN-001' })).toBe('SN-001');
    expect(recordTitle(config, {})).toBe('');
    expect(recordMatches(config, { title: 'Leaking pipe' }, 'leak')).toBe(true);
    expect(recordMatches(config, { title: 'Leaking pipe' }, 'roof')).toBe(false);
    expect(recordMatches(config, { title: 'Leaking pipe' }, '  ')).toBe(true);
  });

  it('sorts records by their configured date descending', () => {
    const records = [
      {
        id: 'a',
        data: { visitDate: '2026-01-01T00:00:00.000Z' },
        syncState: 'synced' as const,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'b',
        data: { visitDate: '2026-02-01T00:00:00.000Z' },
        syncState: 'synced' as const,
        updatedAt: '2026-02-01T00:00:00.000Z',
      },
    ];
    expect(sortRecords(ENTITY_CONFIGS.visits, records).map((record) => record.id)).toEqual([
      'b',
      'a',
    ]);
  });

  it('maps statuses to tones and labels', () => {
    expect(statusTone('closed')).toBe('success');
    expect(statusTone('open')).toBe('warning');
    expect(statusTone('cancelled')).toBe('neutral');
    expect(statusTone('anything-else')).toBe('info');
    expect(statusTone('submitted')).toBe('primary');
    expect(statusTone('approved')).toBe('success');
    expect(fieldLabel(ENTITY_CONFIGS.observations, 'title')).toBe('observations.title');
    expect(fieldLabel(ENTITY_CONFIGS.observations, 'status')).toBe('observations.status');
    expect(fieldLabel(ENTITY_CONFIGS.observations, 'unknown')).toBe('common.details');
  });

  it('supports offline daily reports with calendar dates and numeric fields', () => {
    expect(isEntityKey('dailyReports')).toBe(true);
    expect(isPushable('daily_report')).toBe(true);

    const config = ENTITY_CONFIGS.dailyReports;
    expect(formFieldsFor(config, 'create').some((field) => field.key === 'status')).toBe(false);
    expect(formFieldsFor(config, 'update').some((field) => field.key === 'status')).toBe(true);

    const created = fromFormValues(
      config,
      {
        reportDate: '2026-11-26',
        weather: 'Sunny',
        temperatureCelsius: '21.5',
        workforceCount: '12',
        equipmentCount: '',
        worksExecuted: 'Foundations',
        notes: 'Offline entry',
      },
      'create',
    );
    expect(created).toMatchObject({
      reportDate: '2026-11-26',
      temperatureCelsius: 21.5,
      workforceCount: 12,
      worksExecuted: 'Foundations',
    });
    expect(created).not.toHaveProperty('status');
    expect(created).not.toHaveProperty('equipmentCount');

    const updated = fromFormValues(
      config,
      {
        reportDate: '2026-11-26',
        temperatureCelsius: '',
        workforceCount: '14',
        equipmentCount: '2',
        status: 'submitted',
      },
      'update',
    );
    expect(updated).toMatchObject({
      reportDate: '2026-11-26',
      temperatureCelsius: null,
      workforceCount: 14,
      equipmentCount: 2,
      status: 'submitted',
    });
  });

  it('rejects malformed daily report dates before queuing them', () => {
    expect(
      fromFormValues(ENTITY_CONFIGS.dailyReports, { reportDate: '26/11/2026' }, 'create'),
    ).not.toHaveProperty('reportDate');
  });
});
