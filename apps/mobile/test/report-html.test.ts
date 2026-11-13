import { describe, expect, it } from 'vitest';
import {
  buildVisitReportHtml,
  escapeHtml,
  reportFileName,
  type ReportLabels,
  type VisitReportInput,
} from '../src/lib/report-html';

const LABELS: ReportLabels = {
  title: 'Visit report',
  project: 'Project',
  company: 'Company',
  reference: 'Reference',
  visitDate: 'Visit date',
  status: 'Status',
  purpose: 'Purpose',
  weather: 'Weather',
  attendees: 'Attendees',
  notes: 'Notes',
  observations: 'Observations',
  snags: 'Snags',
  photos: 'Photos',
  generatedAt: 'Generated at',
  noData: 'No data',
  severity: 'Severity',
  priority: 'Priority',
  description: 'Description',
  page: 'Page',
};

function input(overrides: Partial<VisitReportInput> = {}): VisitReportInput {
  return {
    locale: 'ar',
    direction: 'rtl',
    labels: LABELS,
    projectName: 'Résidence Al Aman',
    projectCode: 'PRJ-001',
    tenantName: 'BET Nord',
    generatedAt: '4 mars 2026 à 10:30',
    visit: {
      reference: 'VIS-001',
      title: 'Visite hebdomadaire',
      visitDate: '4 mars 2026',
      status: 'Completed',
      purpose: 'Suivi du gros œuvre',
      weather: 'Ensoleillé',
      attendees: ['Amina El Fassi', 'Youssef <Admin>'],
      notes: 'RAS <script>alert(1)</script>',
    },
    observations: [
      {
        reference: 'OBS-001',
        title: 'Fissure <b>',
        description: 'Fissure fine',
        level: 'High',
        status: 'Open',
      },
    ],
    snags: [
      {
        reference: 'SN-001',
        title: 'Porte manquante',
        description: 'Porte non posée',
        level: 'Major',
        status: 'Raised',
      },
    ],
    photos: [
      { caption: 'Façade <est>', dataUri: 'data:image/jpeg;base64,AAAA' },
    ],
    ...overrides,
  };
}

describe('visit report HTML', () => {
  it('escapes HTML special characters', () => {
    expect(escapeHtml('<script>alert("x")</script>')).toBe(
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;',
    );
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(12)).toBe('12');
  });

  it('renders an RTL report with escaped content', () => {
    const html = buildVisitReportHtml(input());
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('lang="ar"');
    expect(html).toContain('VIS-001');
    expect(html).toContain('Résidence Al Aman');
    expect(html).toContain('Youssef &lt;Admin&gt;');
    expect(html).toContain('Fissure &lt;b&gt;');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('data:image/jpeg;base64,AAAA');
  });

  it('omits the photo section when no photos are supplied', () => {
    const html = buildVisitReportHtml(input({ photos: [] }));
    expect(html).not.toContain('data:image');
    expect(html).not.toContain('<figure>');
  });

  it('renders an LTR report for French', () => {
    const html = buildVisitReportHtml(input({ locale: 'fr', direction: 'ltr' }));
    expect(html).toContain('dir="ltr"');
    expect(html).toContain('lang="fr"');
  });

  it('builds a safe file name', () => {
    expect(reportFileName('VIS/001 été', new Date('2026-03-04T12:00:00Z'))).toBe(
      'visite-VIS-001-t-2026-03-04.pdf',
    );
    expect(reportFileName('///', new Date('2026-03-04T12:00:00Z'))).toBe(
      'visite-rapport-2026-03-04.pdf',
    );
  });
});
