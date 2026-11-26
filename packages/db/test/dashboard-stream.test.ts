import { describe, expect, it } from 'vitest';
import { resolveDashboardSections } from '../src/services/dashboard-stream';

describe('dashboard stream section mapping', () => {
  it('maps project resource types to the dashboards that consume them', () => {
    expect(resolveDashboardSections('project', ['schedule_activity'])).toEqual(['field']);
    expect(resolveDashboardSections('project', ['certification'])).toEqual(['finance']);
    expect(resolveDashboardSections('project', ['stock_movement'])).toEqual(['resources']);
    expect(resolveDashboardSections('project', ['quality_check'])).toEqual(['field', 'quality']);
    expect(resolveDashboardSections('project', ['document'])).toEqual(['documents']);
    expect(resolveDashboardSections('project', ['snag', 'payment', 'workforce'])).toEqual([
      'field',
      'finance',
      'resources',
      'quality',
    ]);
  });

  it('maps quality and documentary resources to their own sections', () => {
    expect(resolveDashboardSections('project', ['snag'])).toEqual(['field', 'quality']);
    expect(resolveDashboardSections('project', ['stakeholder'])).toEqual(['quality']);
    expect(resolveDashboardSections('project', ['lot'])).toEqual(['quality']);
    expect(resolveDashboardSections('project', ['room'])).toEqual(['documents']);
  });

  it('refreshes every project section when the project itself changes', () => {
    expect(resolveDashboardSections('project', ['project'])).toEqual([
      'field',
      'finance',
      'resources',
      'quality',
      'documents',
    ]);
  });

  it('ignores project resource types that no KPI dashboard reads', () => {
    expect(resolveDashboardSections('project', ['bim_model', 'whatsapp_message'])).toEqual([]);
    expect(resolveDashboardSections('project', [])).toEqual([]);
  });

  it('maps tenant changes only for resources used by the general dashboard', () => {
    expect(resolveDashboardSections('tenant', ['project'])).toEqual(['general']);
    expect(resolveDashboardSections('tenant', ['snag', 'statement'])).toEqual(['general']);
    expect(resolveDashboardSections('tenant', ['document'])).toEqual([]);
    expect(resolveDashboardSections('tenant', [])).toEqual([]);
  });
});
