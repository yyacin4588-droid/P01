import { describe, expect, it } from 'vitest';
import {
  mergeSyncValues,
  offlineReference,
  SYNC_CREATE_PERMISSIONS,
  SYNC_EDITABLE_FIELDS,
  SYNC_ENTITIES,
  SYNC_PUSHABLE_ENTITIES,
  SYNC_READ_PERMISSIONS,
  SYNC_UPDATE_PERMISSIONS,
} from '../src/index';

const allowedFields = ['title', 'description', 'status', 'priority'] as const;

describe('sync catalogue', () => {
  it('maps every entity to a read permission', () => {
    for (const entity of SYNC_ENTITIES) {
      expect(SYNC_READ_PERMISSIONS[entity]).toMatch(/^[a-z_]+:(read|use)$/);
    }
  });

  it('maps every pushable entity to create and update permissions', () => {
    for (const entity of SYNC_PUSHABLE_ENTITIES) {
      expect(SYNC_CREATE_PERMISSIONS[entity]).toMatch(/:[a-z_]+$/);
      expect(SYNC_UPDATE_PERMISSIONS[entity]).toMatch(/:[a-z_]+$/);
      expect(SYNC_EDITABLE_FIELDS[entity]).toBeDefined();
    }
  });

  it('exposes daily reports as field-writable records', () => {
    expect(SYNC_ENTITIES).toContain('daily_report');
    expect(SYNC_PUSHABLE_ENTITIES).toContain('daily_report');
    expect(SYNC_READ_PERMISSIONS.daily_report).toBe('site_visit:read');
    expect(SYNC_CREATE_PERMISSIONS.daily_report).toBe('site_visit:create');
    expect(SYNC_UPDATE_PERMISSIONS.daily_report).toBe('site_visit:update');
    expect(SYNC_EDITABLE_FIELDS.daily_report).toContain('reportDate');
    expect(SYNC_EDITABLE_FIELDS.daily_report).toContain('status');
  });
});

describe('mergeSyncValues', () => {
  it('applies every client field when the base version still matches', () => {
    const result = mergeSyncValues({
      allowedFields,
      base: { title: 'Old', description: null, status: 'open', priority: 'medium' },
      client: { title: 'New', status: 'closed' },
      server: { title: 'Old', description: null, status: 'open', priority: 'medium' },
    });

    expect(result.values.title).toBe('New');
    expect(result.values.status).toBe('closed');
    expect(result.appliedFields).toEqual(['title', 'status']);
    expect(result.conflicts).toEqual([]);
  });

  it('keeps concurrent server changes and reports a conflict per field', () => {
    const result = mergeSyncValues({
      allowedFields,
      base: { title: 'Old', description: 'Base', status: 'open', priority: 'medium' },
      client: { title: 'Offline title', description: 'Offline note' },
      server: {
        title: 'Server title',
        description: 'Base',
        status: 'open',
        priority: 'medium',
      },
    });

    expect(result.values.title).toBe('Server title');
    expect(result.values.description).toBe('Offline note');
    expect(result.appliedFields).toEqual(['description']);
    expect(result.conflicts).toEqual([
      {
        field: 'title',
        clientValue: 'Offline title',
        serverValue: 'Server title',
        resolved: 'server',
      },
    ]);
  });

  it('ignores fields outside the allow list', () => {
    const result = mergeSyncValues({
      allowedFields,
      base: null,
      client: { title: 'Allowed', tenantId: 'forged', id: 'forged' },
      server: { title: 'Server' },
    });

    expect(result.values.title).toBe('Allowed');
    expect(result.values.tenantId).toBeUndefined();
    expect(result.values.id).toBeUndefined();
  });

  it('treats structurally equal arrays and objects as unchanged', () => {
    const checklist = [{ label: 'A', checked: true }];
    const result = mergeSyncValues({
      allowedFields: ['checklist'],
      base: { checklist: [] },
      client: { checklist: [{ checked: true, label: 'A' }] },
      server: { checklist },
    });

    expect(result.conflicts).toEqual([]);
    expect(result.appliedFields).toEqual([]);
  });

  it('returns no changes when the client sends the current server value', () => {
    const result = mergeSyncValues({
      allowedFields,
      base: { title: 'Old' },
      client: { title: 'Current' },
      server: { title: 'Current' },
    });

    expect(result.appliedFields).toEqual([]);
    expect(result.conflicts).toEqual([]);
    expect(result.values.title).toBe('Current');
  });
});

describe('offlineReference', () => {
  it('builds a short reference accepted by the API pattern', () => {
    const reference = offlineReference(
      'SNAG',
      '0199f1c0-1234-7abc-8def-0123456789ab',
      new Date('2026-11-13T00:00:00.000Z'),
    );

    expect(reference).toBe('SNAG-20261113-6789AB');
    expect(reference).toMatch(/^[A-Za-z0-9][A-Za-z0-9._/-]*$/);
    expect(reference.length).toBeLessThanOrEqual(40);
  });
});
