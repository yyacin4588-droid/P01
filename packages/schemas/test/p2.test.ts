import { describe, expect, it } from 'vitest';
import {
  createDecisionSchema,
  createDocumentSchema,
  createMeetingSchema,
  createPhotoSchema,
  createQualityCheckSchema,
  createSiteVisitSchema,
  createSnagSchema,
  createTaskSchema,
  exportQuerySchema,
  listSnagsQuerySchema,
  updateDocumentSchema,
  updateSiteVisitSchema,
} from '../src/index';

const userId = '0198f5a0-7a3c-7b2e-8c4d-123456789abc';
const fileId = '0198f5a0-7a3c-7b2e-8c4d-123456789abd';
const snagId = '0198f5a0-7a3c-7b2e-8c4d-123456789abe';

describe('P2 document schemas', () => {
  it('treats cleared optional dates as null', () => {
    const parsed = createDocumentSchema.parse({
      code: 'DOC-001',
      title: 'Structural notes',
      correspondenceDate: '',
      issuedAt: '',
    });

    expect(parsed.correspondenceDate).toBeNull();
    expect(parsed.issuedAt).toBeNull();
  });

  it('applies document defaults and converts issued dates', () => {
    const parsed = createDocumentSchema.parse({
      code: 'DOC-002',
      title: 'Foundation plan',
      issuedAt: '2026-02-01T00:00:00.000Z',
    });

    expect(parsed.type).toBe('other');
    expect(parsed.confidentiality).toBe('internal');
    expect(parsed.issuedAt?.toISOString()).toBe('2026-02-01T00:00:00.000Z');
  });

  it('requires a direction for correspondence and rejects unknown fields', () => {
    expect(
      createDocumentSchema.safeParse({ code: 'DOC-003', title: 'Letter', type: 'correspondence' })
        .success,
    ).toBe(false);
    expect(
      createDocumentSchema.safeParse({
        code: 'DOC-003',
        title: 'Letter',
        type: 'correspondence',
        direction: 'incoming',
      }).success,
    ).toBe(true);
    expect(
      createDocumentSchema.safeParse({ code: 'DOC-004', title: 'Plan', tenantId: userId }).success,
    ).toBe(false);
  });

  it('requires at least one field when updating a document', () => {
    expect(updateDocumentSchema.safeParse({}).success).toBe(false);
    expect(updateDocumentSchema.safeParse({ title: 'Revised title' }).success).toBe(true);
  });
});

describe('P2 field schemas', () => {
  it('requires a visit date and accepts optional report documents', () => {
    expect(createSiteVisitSchema.safeParse({ reference: 'VIS-001', title: 'Visit' }).success).toBe(
      false,
    );

    const parsed = createSiteVisitSchema.parse({
      reference: 'VIS-001',
      title: 'Weekly visit',
      visitDate: '2026-03-01T00:00:00.000Z',
    });
    expect(parsed.status).toBe('planned');
    expect(parsed.attendees).toEqual([]);
    expect(updateSiteVisitSchema.safeParse({ reportDocumentId: null }).success).toBe(true);
  });

  it('applies snag defaults and normalises an empty due date', () => {
    const parsed = createSnagSchema.parse({
      reference: 'SNG-001',
      title: 'Cracked tile',
      dueDate: '',
    });

    expect(parsed.priority).toBe('medium');
    expect(parsed.dueDate).toBeNull();
    expect(createSnagSchema.safeParse({ reference: 'SNG 001', title: 'Bad ref' }).success).toBe(
      false,
    );
  });

  it('parses snag list filters including overdue booleans', () => {
    expect(listSnagsQuerySchema.parse({ overdue: 'true' }).overdue).toBe(true);
    expect(listSnagsQuerySchema.parse({ overdue: false }).overdue).toBe(false);
    expect(listSnagsQuerySchema.parse({ status: 'closed' }).pageSize).toBe(20);
    expect(listSnagsQuerySchema.safeParse({ overdue: 'yes' }).success).toBe(false);
  });

  it('applies quality check defaults and normalises checked dates', () => {
    const parsed = createQualityCheckSchema.parse({
      reference: 'QC-001',
      title: 'Concrete strength',
      checkedAt: '',
    });

    expect(parsed.result).toBe('pending');
    expect(parsed.status).toBe('planned');
    expect(parsed.checklist).toEqual([]);
    expect(parsed.checkedAt).toBeNull();
  });

  it('requires a photo attachment target', () => {
    expect(createPhotoSchema.safeParse({ fileId }).success).toBe(false);
    expect(createPhotoSchema.safeParse({ fileId, snagId }).success).toBe(true);
    expect(createPhotoSchema.safeParse({ fileId, snagId, gpsLatitude: '91' }).success).toBe(false);
  });
});

describe('P2 collaboration schemas', () => {
  it('applies meeting defaults and requires a scheduled date', () => {
    expect(
      createMeetingSchema.safeParse({ reference: 'MTG-001', title: 'Site meeting' }).success,
    ).toBe(false);

    const parsed = createMeetingSchema.parse({
      reference: 'MTG-001',
      title: 'Site meeting',
      scheduledAt: '2026-03-05T09:00:00.000Z',
      attendees: [{ name: 'Engineer' }],
    });

    expect(parsed.type).toBe('coordination');
    expect(parsed.status).toBe('scheduled');
    expect(parsed.attendees).toHaveLength(1);
  });

  it('validates the optional task created from a decision', () => {
    const parsed = createDecisionSchema.parse({
      reference: 'DEC-001',
      title: 'Approve samples',
      dueDate: '',
      task: { assigneeId: userId, dueDate: '2026-03-10T00:00:00.000Z' },
    });

    expect(parsed.status).toBe('open');
    expect(parsed.dueDate).toBeNull();
    expect(parsed.task?.priority).toBe('medium');
    expect(
      createDecisionSchema.safeParse({
        reference: 'DEC-002',
        title: 'Invalid task',
        task: { dueDate: '2026-03-10T00:00:00.000Z' },
      }).success,
    ).toBe(false);
  });

  it('applies task defaults and normalises an empty due date', () => {
    const parsed = createTaskSchema.parse({
      reference: 'TSK-001',
      title: 'Order cement',
      dueDate: '',
    });

    expect(parsed.status).toBe('todo');
    expect(parsed.priority).toBe('medium');
    expect(parsed.source).toBe('manual');
    expect(parsed.dueDate).toBeNull();
  });
});

describe('P2 export schema', () => {
  it('applies defaults and validates format, locale and document type', () => {
    const parsed = exportQuerySchema.parse({});

    expect(parsed.format).toBe('xlsx');
    expect(parsed.locale).toBe('ar');
    expect(parsed.type).toBeUndefined();
    expect(exportQuerySchema.safeParse({ format: 'csv' }).success).toBe(false);
    expect(exportQuerySchema.safeParse({ locale: 'de' }).success).toBe(false);
    expect(exportQuerySchema.safeParse({ type: 'plan' }).success).toBe(true);
  });
});
