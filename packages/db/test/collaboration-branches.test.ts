import { DomainError, newId } from '@p01/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../src/database';
import { users } from '../src/schema';
import {
  completeTask,
  countOpenTasksForAssignee,
  createDecision,
  createDecisionTask,
  createMeeting,
  createTask,
  getDecision,
  getMeeting,
  getTask,
  listDecisions,
  listMeetings,
  listTasks,
  updateDecision,
  updateMeeting,
  updateTask,
} from '../src/services/collaboration';
import { createDocument } from '../src/services/documents';
import { addMember } from '../src/services/members';
import {
  createBuilding,
  createFloor,
  createLot,
  createRoom,
} from '../src/services/project-structure';
import { createProject } from '../src/services/projects';
import { createTenant, type TenantRecord } from '../src/services/tenants';

const appDatabaseUrl = process.env.DATABASE_URL;
const authDatabaseUrl = process.env.AUTH_DATABASE_URL;
if (!appDatabaseUrl || !authDatabaseUrl) {
  throw new Error('DATABASE_URL and AUTH_DATABASE_URL must be configured for tests');
}

const db = new Database({ appDatabaseUrl, authDatabaseUrl, maxConnections: 4 });
const runId = newId().replace(/-/g, '').slice(0, 12);
let counter = 0;

function uniqueRef(prefix: string): string {
  counter += 1;
  return `${prefix}-${runId}-${counter}`;
}

async function createUser(label: string): Promise<{ id: string; email: string }> {
  const email = `collab-branches-${label}-${runId}@p01.test`;
  const [created] = await db.auth
    .insert(users)
    .values({ name: `Collaboration branches ${label}`, email, emailVerified: true })
    .returning({ id: users.id });
  if (!created) {
    throw new Error(`Failed to create test user ${label}`);
  }
  return { id: created.id, email };
}

async function expectDomainError(
  action: Promise<unknown>,
  code: string,
  statusCode: number,
): Promise<void> {
  let failure: unknown;
  try {
    await action;
  } catch (error) {
    failure = error;
  }
  expect(failure).toBeInstanceOf(DomainError);
  expect((failure as DomainError).code).toBe(code);
  expect((failure as DomainError).statusCode).toBe(statusCode);
}

const jan = (day: number): Date => new Date(Date.UTC(2026, 0, day, 10, 0, 0));
const yesterday = (): Date => new Date(Date.now() - 86_400_000);
const tomorrow = (): Date => new Date(Date.now() + 86_400_000);

let ownerA: { id: string; email: string };
let ownerB: { id: string; email: string };
let memberA: { id: string; email: string };
let memberB: { id: string; email: string };
let outsiderId: string;
let tenantA: TenantRecord;
let tenantB: TenantRecord;
let projectAId: string;
let projectA2Id: string;
let minutesDocumentId: string;

beforeAll(async () => {
  ownerA = await createUser('owner-a');
  ownerB = await createUser('owner-b');
  memberA = await createUser('member-a');
  memberB = await createUser('member-b');
  const outsider = await createUser('outsider');
  outsiderId = outsider.id;

  tenantA = await createTenant(db, {
    userId: ownerA.id,
    name: `Collab Branches Alpha ${runId}`,
    slug: `collab-branches-alpha-${runId}`,
    defaultLocale: 'fr',
    currency: 'MAD',
    timezone: 'Africa/Casablanca',
  });
  tenantB = await createTenant(db, {
    userId: ownerB.id,
    name: `Collab Branches Beta ${runId}`,
    slug: `collab-branches-beta-${runId}`,
    defaultLocale: 'ar',
    currency: 'EUR',
    timezone: 'Europe/Paris',
  });

  await addMember(db, tenantA.id, ownerA.id, {
    email: memberA.email,
    roleCodes: ['project_manager'],
  });
  await addMember(db, tenantA.id, ownerA.id, {
    email: memberB.email,
    roleCodes: ['project_manager'],
  });

  const projectA = await createProject(db, tenantA.id, ownerA.id, {
    code: `CB-A-${runId}`,
    name: 'Collaboration branches project',
    status: 'execution',
    currency: 'MAD',
  });
  projectAId = projectA.id;

  const projectA2 = await createProject(db, tenantA.id, ownerA.id, {
    code: `CB-A2-${runId}`,
    name: 'Collaboration branches second project',
    status: 'execution',
    currency: 'MAD',
  });
  projectA2Id = projectA2.id;

  await createProject(db, tenantB.id, ownerB.id, {
    code: `CB-B-${runId}`,
    name: 'Collaboration branches foreign project',
    status: 'execution',
    currency: 'EUR',
  });

  const building = await createBuilding(db, tenantA.id, ownerA.id, projectAId, {
    code: 'B1',
    name: 'Main building',
    floorCount: 2,
  });
  const floor = await createFloor(db, tenantA.id, ownerA.id, projectAId, {
    buildingId: building.id,
    code: 'RDC',
    name: 'Ground floor',
    level: 0,
  });
  await createRoom(db, tenantA.id, ownerA.id, projectAId, {
    floorId: floor.id,
    code: 'R-101',
    name: 'Meeting room',
  });
  await createLot(db, tenantA.id, ownerA.id, projectAId, {
    code: 'LOT-CB',
    name: 'Coordination lot',
    category: 'Genie civil',
  });

  const minutes = await createDocument(db, tenantA.id, ownerA.id, projectAId, {
    code: `MIN-${runId}`,
    title: 'Fixture minutes document',
    type: 'minutes',
  });
  minutesDocumentId = minutes.id;
});

afterAll(async () => {
  await db.close();
});

describe('meetings', () => {
  it('creates a meeting with defaults when optional fields are absent', async () => {
    const meeting = await createMeeting(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('MTG-MIN'),
      title: 'Minimal weekly coordination',
      scheduledAt: jan(5),
    });
    expect(meeting.type).toBe('coordination');
    expect(meeting.status).toBe('scheduled');
    expect(meeting.location).toBeNull();
    expect(meeting.agenda).toBeNull();
    expect(meeting.attendees).toEqual([]);
    expect(meeting.notes).toBeNull();
    expect(meeting.minutesDocumentId).toBeNull();
    expect(meeting.projectId).toBe(projectAId);
  });

  it('creates a meeting with every optional field including minutes and attendees', async () => {
    const meeting = await createMeeting(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('MTG-FULL'),
      title: 'Full site meeting',
      type: 'site',
      status: 'held',
      scheduledAt: jan(6),
      location: 'Site cabin',
      agenda: 'Progress and safety',
      attendees: [
        { userId: memberA.id, role: 'lead' },
        { userId: ownerA.id, role: 'chair' },
      ],
      notes: 'Decisions recorded',
      minutesDocumentId,
    });
    expect(meeting.type).toBe('site');
    expect(meeting.status).toBe('held');
    expect(meeting.location).toBe('Site cabin');
    expect(meeting.agenda).toBe('Progress and safety');
    expect(meeting.attendees).toHaveLength(2);
    expect(meeting.attendees[0]).toMatchObject({ userId: memberA.id });
    expect(meeting.notes).toBe('Decisions recorded');
    expect(meeting.minutesDocumentId).toBe(minutesDocumentId);
    expect(meeting.scheduledAt).toBe(jan(6).toISOString());
  });

  it('rejects duplicate references case-insensitively and unknown minutes or projects', async () => {
    const reference = uniqueRef('MTG-DUP');
    await createMeeting(db, tenantA.id, ownerA.id, projectAId, {
      reference,
      title: 'First meeting with this reference',
      scheduledAt: jan(7),
    });
    await expectDomainError(
      createMeeting(db, tenantA.id, ownerA.id, projectAId, {
        reference: reference.toLowerCase(),
        title: 'Duplicate reference meeting',
        scheduledAt: jan(8),
      }),
      'MEETING_REFERENCE_TAKEN',
      409,
    );
    await expectDomainError(
      createMeeting(db, tenantA.id, ownerA.id, projectAId, {
        reference: uniqueRef('MTG-BADDOC'),
        title: 'Meeting with unknown minutes',
        scheduledAt: jan(8),
        minutesDocumentId: newId(),
      }),
      'DOCUMENT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createMeeting(db, tenantA.id, ownerA.id, newId(), {
        reference: uniqueRef('MTG-BADPROJ'),
        title: 'Meeting in unknown project',
        scheduledAt: jan(8),
      }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('gets a meeting and reports missing or cross-tenant meetings', async () => {
    const created = await createMeeting(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('MTG-GET'),
      title: 'Fetchable meeting',
      scheduledAt: jan(9),
      location: 'Office',
    });
    const fetched = await getMeeting(db, tenantA.id, ownerA.id, projectAId, created.id);
    expect(fetched.id).toBe(created.id);
    expect(fetched.location).toBe('Office');

    await expectDomainError(
      getMeeting(db, tenantA.id, ownerA.id, projectAId, newId()),
      'MEETING_NOT_FOUND',
      404,
    );
    await expectDomainError(
      getMeeting(db, tenantB.id, ownerB.id, projectAId, created.id),
      'MEETING_NOT_FOUND',
      404,
    );
  });

  it('lists meetings filtered by status, type, date range and search with pagination', async () => {
    const token = `FLT${runId}`;
    const alpha = await createMeeting(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('MTG-FLT-A'),
      title: `${token} Alpha coordination`,
      type: 'coordination',
      status: 'scheduled',
      scheduledAt: jan(10),
    });
    const beta = await createMeeting(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('MTG-FLT-B'),
      title: `${token} Beta site`,
      type: 'site',
      status: 'held',
      scheduledAt: jan(20),
    });
    const gamma = await createMeeting(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('MTG-FLT-G'),
      title: `${token} Gamma technical`,
      type: 'technical',
      status: 'cancelled',
      scheduledAt: jan(30),
    });

    const searched = await listMeetings(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
    });
    expect(searched.total).toBe(3);

    const byStatus = await listMeetings(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      status: 'held',
    });
    expect(byStatus.items.map((row) => row.id)).toEqual([beta.id]);

    const byType = await listMeetings(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      type: 'technical',
    });
    expect(byType.items.map((row) => row.id)).toEqual([gamma.id]);

    const inRange = await listMeetings(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      from: jan(15),
      to: jan(25),
    });
    expect(inRange.items.map((row) => row.id)).toEqual([beta.id]);

    const fromOnly = await listMeetings(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      from: jan(25),
    });
    expect(fromOnly.items.map((row) => row.id)).toEqual([gamma.id]);

    const toOnly = await listMeetings(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      to: jan(15),
    });
    expect(toOnly.items.map((row) => row.id)).toEqual([alpha.id]);

    const combined = await listMeetings(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      type: 'technical',
      status: 'cancelled',
      from: jan(1),
      to: jan(31),
    });
    expect(combined.items.map((row) => row.id)).toEqual([gamma.id]);

    const byReference = await listMeetings(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: alpha.reference,
    });
    expect(byReference.items.map((row) => row.id)).toEqual([alpha.id]);

    const none = await listMeetings(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: `missing-${token}`,
    });
    expect(none.total).toBe(0);
    expect(none.items).toEqual([]);

    const page1 = await listMeetings(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 2,
      search: token,
    });
    const page2 = await listMeetings(db, tenantA.id, ownerA.id, projectAId, {
      page: 2,
      pageSize: 2,
      search: token,
    });
    expect(page1.total).toBe(3);
    expect(page1.items).toHaveLength(2);
    expect(page2.items).toHaveLength(1);
    expect(page2.page).toBe(2);
    expect(page1.items[0]?.id).not.toBe(page2.items[0]?.id);

    await expectDomainError(
      listMeetings(db, tenantA.id, ownerA.id, newId(), { page: 1, pageSize: 20 }),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      listMeetings(db, tenantB.id, ownerB.id, projectAId, { page: 1, pageSize: 20 }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('updates meetings partially, fully, clears nullable fields and accepts empty patches', async () => {
    const created = await createMeeting(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('MTG-UPD'),
      title: 'Updatable meeting',
      type: 'coordination',
      status: 'scheduled',
      scheduledAt: jan(12),
      location: 'Room 1',
      agenda: 'Initial agenda',
      attendees: [{ userId: memberA.id }],
      notes: 'Initial notes',
    });

    const partial = await updateMeeting(db, tenantA.id, ownerA.id, projectAId, created.id, {
      title: 'Renamed meeting',
    });
    expect(partial.title).toBe('Renamed meeting');
    expect(partial.location).toBe('Room 1');
    expect(partial.status).toBe('scheduled');

    const newReference = uniqueRef('MTG-UPD2');
    const full = await updateMeeting(db, tenantA.id, ownerA.id, projectAId, created.id, {
      reference: newReference,
      title: 'Fully updated meeting',
      type: 'steering',
      status: 'held',
      scheduledAt: jan(13),
      location: null,
      agenda: null,
      attendees: [{ userId: memberB.id, role: 'observer' }],
      notes: null,
      minutesDocumentId,
    });
    expect(full.reference).toBe(newReference);
    expect(full.type).toBe('steering');
    expect(full.status).toBe('held');
    expect(full.scheduledAt).toBe(jan(13).toISOString());
    expect(full.location).toBeNull();
    expect(full.agenda).toBeNull();
    expect(full.notes).toBeNull();
    expect(full.attendees).toHaveLength(1);
    expect(full.minutesDocumentId).toBe(minutesDocumentId);

    const cleared = await updateMeeting(db, tenantA.id, ownerA.id, projectAId, created.id, {
      minutesDocumentId: null,
      attendees: [],
    });
    expect(cleared.minutesDocumentId).toBeNull();
    expect(cleared.attendees).toEqual([]);
    expect(cleared.title).toBe('Fully updated meeting');

    const untouched = await updateMeeting(db, tenantA.id, ownerA.id, projectAId, created.id, {});
    expect(untouched.id).toBe(created.id);
    expect(untouched.reference).toBe(newReference);
  });

  it('rejects invalid meeting updates', async () => {
    const first = await createMeeting(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('MTG-UPDERR-A'),
      title: 'Meeting A',
      scheduledAt: jan(14),
    });
    const second = await createMeeting(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('MTG-UPDERR-B'),
      title: 'Meeting B',
      scheduledAt: jan(15),
    });
    expect(second.id).toBeTruthy();

    await expectDomainError(
      updateMeeting(db, tenantA.id, ownerA.id, projectAId, first.id, {
        reference: second.reference,
      }),
      'MEETING_REFERENCE_TAKEN',
      409,
    );
    await expectDomainError(
      updateMeeting(db, tenantA.id, ownerA.id, projectAId, newId(), { title: 'Ghost' }),
      'MEETING_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateMeeting(db, tenantA.id, ownerA.id, projectAId, first.id, {
        minutesDocumentId: newId(),
      }),
      'DOCUMENT_NOT_FOUND',
      404,
    );
  });
});

describe('decisions', () => {
  it('creates a decision with defaults and no embedded task', async () => {
    const decision = await createDecision(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('DEC-MIN'),
      title: 'Minimal decision',
    });
    expect(decision.status).toBe('open');
    expect(decision.description).toBeNull();
    expect(decision.meetingId).toBeNull();
    expect(decision.ownerId).toBeNull();
    expect(decision.dueDate).toBeNull();
    expect(decision.decidedAt).toBeTruthy();
    expect(decision.tasks).toEqual([]);
  });

  it('creates a decision linked to a meeting with an owner and explicit dates', async () => {
    const meeting = await createMeeting(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('MTG-DEC'),
      title: 'Meeting hosting decisions',
      scheduledAt: jan(16),
    });
    const decision = await createDecision(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('DEC-FULL'),
      title: 'Pour concrete slab',
      description: 'Slab C38 required',
      status: 'in_progress',
      meetingId: meeting.id,
      ownerId: memberA.id,
      dueDate: jan(28),
      decidedAt: jan(16),
    });
    expect(decision.status).toBe('in_progress');
    expect(decision.meetingId).toBe(meeting.id);
    expect(decision.ownerId).toBe(memberA.id);
    expect(decision.dueDate).toBe(jan(28).toISOString());
    expect(decision.decidedAt).toBe(jan(16).toISOString());
    expect(decision.description).toBe('Slab C38 required');
  });

  it('creates a decision owned by the actor without a self-notification path', async () => {
    const decision = await createDecision(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('DEC-SELF'),
      title: 'Self owned decision',
      ownerId: ownerA.id,
      status: 'done',
    });
    expect(decision.ownerId).toBe(ownerA.id);
    expect(decision.status).toBe('done');
  });

  it('creates a decision with a fully specified embedded task', async () => {
    const meeting = await createMeeting(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('MTG-DECTASK'),
      title: 'Meeting for decision task',
      scheduledAt: jan(17),
    });
    const reference = uniqueRef('DEC-TASK');
    const decision = await createDecision(db, tenantA.id, ownerA.id, projectAId, {
      reference,
      title: 'Install scaffolding',
      description: 'North facade',
      meetingId: meeting.id,
      task: {
        title: 'Erect scaffold bay 3',
        description: 'Two levels, tied every 4m',
        assigneeId: memberA.id,
        dueDate: jan(24),
        priority: 'high',
      },
    });
    expect(decision.tasks).toHaveLength(1);
    const task = decision.tasks[0];
    expect(task?.reference).toBe(`${reference}-T`);
    expect(task?.title).toBe('Erect scaffold bay 3');
    expect(task?.description).toBe('Two levels, tied every 4m');
    expect(task?.priority).toBe('high');
    expect(task?.assigneeId).toBe(memberA.id);
    expect(task?.source).toBe('decision');
    expect(task?.sourceId).toBe(decision.id);
    expect(task?.decisionId).toBe(decision.id);
    expect(task?.meetingId).toBe(meeting.id);
    expect(task?.status).toBe('todo');
  });

  it('falls back to decision title, description and medium priority for a minimal embedded task', async () => {
    const reference = uniqueRef('DEC-TASKMIN');
    const decision = await createDecision(db, tenantA.id, ownerA.id, projectAId, {
      reference,
      title: 'Fallback task decision',
      description: 'Fallback description',
      task: {
        assigneeId: memberA.id,
        dueDate: jan(25),
      },
    });
    expect(decision.tasks).toHaveLength(1);
    expect(decision.tasks[0]?.title).toBe('Fallback task decision');
    expect(decision.tasks[0]?.description).toBe('Fallback description');
    expect(decision.tasks[0]?.priority).toBe('medium');
    expect(decision.tasks[0]?.meetingId).toBeNull();
  });

  it('leaves embedded task description null when neither task nor decision describes it', async () => {
    const decision = await createDecision(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('DEC-TASKNULL'),
      title: 'Undescribed decision',
      task: {
        assigneeId: ownerA.id,
        dueDate: jan(26),
      },
    });
    expect(decision.tasks[0]?.description).toBeNull();
    expect(decision.tasks[0]?.title).toBe('Undescribed decision');
  });

  it('rejects duplicate references and unknown meeting, owner, assignee or project', async () => {
    const reference = uniqueRef('DEC-DUP');
    await createDecision(db, tenantA.id, ownerA.id, projectAId, {
      reference,
      title: 'Original decision',
    });
    await expectDomainError(
      createDecision(db, tenantA.id, ownerA.id, projectAId, {
        reference,
        title: 'Duplicate decision',
      }),
      'DECISION_REFERENCE_TAKEN',
      409,
    );
    await expectDomainError(
      createDecision(db, tenantA.id, ownerA.id, projectAId, {
        reference: uniqueRef('DEC-BADMTG'),
        title: 'Decision in unknown meeting',
        meetingId: newId(),
      }),
      'MEETING_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createDecision(db, tenantA.id, ownerA.id, projectAId, {
        reference: uniqueRef('DEC-BADOWN'),
        title: 'Decision with unknown owner',
        ownerId: outsiderId,
      }),
      'USER_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createDecision(db, tenantA.id, ownerA.id, projectAId, {
        reference: uniqueRef('DEC-BADTASK'),
        title: 'Decision with unknown task assignee',
        task: { assigneeId: outsiderId, dueDate: jan(27) },
      }),
      'USER_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createDecision(db, tenantA.id, ownerA.id, newId(), {
        reference: uniqueRef('DEC-BADPROJ'),
        title: 'Decision in unknown project',
      }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('adds tasks to an existing decision with sequential references and fallbacks', async () => {
    const meeting = await createMeeting(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('MTG-DTASK'),
      title: 'Decision task meeting',
      scheduledAt: jan(18),
    });
    const reference = uniqueRef('DEC-ADD');
    const decision = await createDecision(db, tenantA.id, ownerA.id, projectAId, {
      reference,
      title: 'Retaining wall decision',
      description: 'Wall segment W2',
      meetingId: meeting.id,
    });

    const first = await createDecisionTask(db, tenantA.id, ownerA.id, projectAId, decision.id, {
      assigneeId: memberA.id,
      dueDate: jan(29),
    });
    expect(first.reference).toBe(`${reference}-T`);
    expect(first.title).toBe('Retaining wall decision');
    expect(first.description).toBe('Wall segment W2');
    expect(first.priority).toBe('medium');
    expect(first.meetingId).toBe(meeting.id);
    expect(first.decisionId).toBe(decision.id);
    expect(first.sourceId).toBe(decision.id);

    const second = await createDecisionTask(db, tenantA.id, ownerA.id, projectAId, decision.id, {
      title: 'Pour wall W2',
      description: 'Explicit task description',
      assigneeId: ownerA.id,
      dueDate: jan(30),
      priority: 'critical',
    });
    expect(second.reference).toBe(`${reference}-T2`);
    expect(second.title).toBe('Pour wall W2');
    expect(second.priority).toBe('critical');

    const detail = await getDecision(db, tenantA.id, ownerA.id, projectAId, decision.id);
    expect(detail.tasks.map((task) => task.reference).sort()).toEqual(
      [`${reference}-T`, `${reference}-T2`].sort(),
    );

    await expectDomainError(
      createDecisionTask(db, tenantA.id, ownerA.id, projectAId, newId(), {
        assigneeId: memberA.id,
        dueDate: jan(30),
      }),
      'DECISION_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createDecisionTask(db, tenantA.id, ownerA.id, projectAId, decision.id, {
        assigneeId: outsiderId,
        dueDate: jan(30),
      }),
      'USER_NOT_FOUND',
      404,
    );
  });

  it('lists decisions filtered by status, meeting, owner and search with pagination', async () => {
    const token = `DLT${runId}`;
    const meetingA = await createMeeting(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('MTG-LIST-A'),
      title: `${token} meeting A`,
      scheduledAt: jan(19),
    });
    const meetingB = await createMeeting(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('MTG-LIST-B'),
      title: `${token} meeting B`,
      scheduledAt: jan(20),
    });
    const open = await createDecision(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('DEC-LIST-A'),
      title: `${token} Open decision`,
      status: 'open',
      meetingId: meetingA.id,
      ownerId: memberA.id,
      decidedAt: jan(19),
    });
    await createDecision(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('DEC-LIST-B'),
      title: `${token} Done decision`,
      status: 'done',
      meetingId: meetingB.id,
      ownerId: ownerA.id,
      decidedAt: jan(20),
    });
    await createDecision(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('DEC-LIST-C'),
      title: `${token} Progress decision`,
      status: 'in_progress',
      decidedAt: jan(21),
    });
    const done = await listDecisions(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      status: 'done',
    });

    const searched = await listDecisions(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
    });
    expect(searched.total).toBe(3);
    expect(done.total).toBe(1);
    expect(done.items[0]?.status).toBe('done');

    const byMeeting = await listDecisions(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      meetingId: meetingA.id,
    });
    expect(byMeeting.items.map((row) => row.id)).toEqual([open.id]);

    const byOwner = await listDecisions(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      ownerId: memberA.id,
    });
    expect(byOwner.items.map((row) => row.id)).toEqual([open.id]);

    const byActorOwner = await listDecisions(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      ownerId: ownerA.id,
    });
    expect(byActorOwner.total).toBe(1);

    const combined = await listDecisions(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      status: 'open',
      meetingId: meetingA.id,
      ownerId: memberA.id,
    });
    expect(combined.items.map((row) => row.id)).toEqual([open.id]);

    const byReference = await listDecisions(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: open.reference,
    });
    expect(byReference.items.map((row) => row.id)).toEqual([open.id]);

    const page1 = await listDecisions(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 2,
      search: token,
    });
    const page2 = await listDecisions(db, tenantA.id, ownerA.id, projectAId, {
      page: 2,
      pageSize: 2,
      search: token,
    });
    expect(page1.items).toHaveLength(2);
    expect(page2.items).toHaveLength(1);
    expect(page2.page).toBe(2);

    const none = await listDecisions(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: `missing-${token}`,
    });
    expect(none.total).toBe(0);

    await expectDomainError(
      listDecisions(db, tenantA.id, ownerA.id, newId(), { page: 1, pageSize: 20 }),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      listDecisions(db, tenantB.id, ownerB.id, projectAId, { page: 1, pageSize: 20 }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('gets decision details and reports missing or cross-tenant decisions', async () => {
    const decision = await createDecision(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('DEC-GET'),
      title: 'Fetchable decision',
      task: { assigneeId: memberA.id, dueDate: jan(31) },
    });
    const fetched = await getDecision(db, tenantA.id, ownerA.id, projectAId, decision.id);
    expect(fetched.id).toBe(decision.id);
    expect(fetched.tasks).toHaveLength(1);

    await expectDomainError(
      getDecision(db, tenantA.id, ownerA.id, projectAId, newId()),
      'DECISION_NOT_FOUND',
      404,
    );
    await expectDomainError(
      getDecision(db, tenantB.id, ownerB.id, projectAId, decision.id),
      'DECISION_NOT_FOUND',
      404,
    );
  });

  it('updates decisions partially, fully, reassigns owner and clears nullable fields', async () => {
    const meetingA = await createMeeting(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('MTG-UPDD-A'),
      title: 'Update decision meeting A',
      scheduledAt: jan(22),
    });
    const meetingB = await createMeeting(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('MTG-UPDD-B'),
      title: 'Update decision meeting B',
      scheduledAt: jan(23),
    });
    const created = await createDecision(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('DEC-UPD'),
      title: 'Updatable decision',
      description: 'Initial description',
      status: 'open',
      meetingId: meetingA.id,
      ownerId: memberA.id,
      dueDate: jan(27),
      decidedAt: jan(22),
    });

    const partial = await updateDecision(db, tenantA.id, ownerA.id, projectAId, created.id, {
      title: 'Renamed decision',
    });
    expect(partial.title).toBe('Renamed decision');
    expect(partial.description).toBe('Initial description');
    expect(partial.ownerId).toBe(memberA.id);

    const newReference = uniqueRef('DEC-UPD2');
    const reassigned = await updateDecision(db, tenantA.id, ownerA.id, projectAId, created.id, {
      reference: newReference,
      title: 'Fully updated decision',
      description: 'Updated description',
      status: 'in_progress',
      meetingId: meetingB.id,
      ownerId: memberB.id,
      dueDate: jan(28),
      decidedAt: jan(23),
    });
    expect(reassigned.reference).toBe(newReference);
    expect(reassigned.status).toBe('in_progress');
    expect(reassigned.meetingId).toBe(meetingB.id);
    expect(reassigned.ownerId).toBe(memberB.id);
    expect(reassigned.dueDate).toBe(jan(28).toISOString());
    expect(reassigned.decidedAt).toBe(jan(23).toISOString());

    const sameOwner = await updateDecision(db, tenantA.id, ownerA.id, projectAId, created.id, {
      ownerId: memberB.id,
      title: 'Same owner update',
    });
    expect(sameOwner.ownerId).toBe(memberB.id);
    expect(sameOwner.title).toBe('Same owner update');

    const selfOwned = await updateDecision(db, tenantA.id, ownerA.id, projectAId, created.id, {
      ownerId: ownerA.id,
    });
    expect(selfOwned.ownerId).toBe(ownerA.id);

    const cleared = await updateDecision(db, tenantA.id, ownerA.id, projectAId, created.id, {
      description: null,
      meetingId: null,
      ownerId: null,
      dueDate: null,
    });
    expect(cleared.description).toBeNull();
    expect(cleared.meetingId).toBeNull();
    expect(cleared.ownerId).toBeNull();
    expect(cleared.dueDate).toBeNull();
    expect(cleared.decidedAt).toBe(jan(23).toISOString());

    const untouched = await updateDecision(db, tenantA.id, ownerA.id, projectAId, created.id, {});
    expect(untouched.id).toBe(created.id);
    expect(untouched.reference).toBe(newReference);
  });

  it('rejects invalid decision updates', async () => {
    const first = await createDecision(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('DEC-UPDERR-A'),
      title: 'Decision A',
    });
    const second = await createDecision(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('DEC-UPDERR-B'),
      title: 'Decision B',
    });
    await expectDomainError(
      updateDecision(db, tenantA.id, ownerA.id, projectAId, first.id, {
        reference: second.reference,
      }),
      'DECISION_REFERENCE_TAKEN',
      409,
    );
    await expectDomainError(
      updateDecision(db, tenantA.id, ownerA.id, projectAId, first.id, { meetingId: newId() }),
      'MEETING_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateDecision(db, tenantA.id, ownerA.id, projectAId, first.id, { ownerId: outsiderId }),
      'USER_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateDecision(db, tenantA.id, ownerA.id, projectAId, newId(), { title: 'Ghost' }),
      'DECISION_NOT_FOUND',
      404,
    );
  });
});

describe('tasks', () => {
  it('creates a task with defaults', async () => {
    const task = await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('TSK-MIN'),
      title: 'Minimal task',
    });
    expect(task.status).toBe('todo');
    expect(task.priority).toBe('medium');
    expect(task.source).toBe('manual');
    expect(task.assigneeId).toBeNull();
    expect(task.dueDate).toBeNull();
    expect(task.completedAt).toBeNull();
    expect(task.description).toBeNull();
    expect(task.sourceId).toBeNull();
    expect(task.meetingId).toBeNull();
    expect(task.decisionId).toBeNull();
  });

  it('creates an already done task with a completion timestamp', async () => {
    const task = await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('TSK-DONE'),
      title: 'Pre-completed task',
      status: 'done',
    });
    expect(task.status).toBe('done');
    expect(task.completedAt).not.toBeNull();
  });

  it('creates a fully specified task linked to a meeting and a decision', async () => {
    const meeting = await createMeeting(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('MTG-TSK'),
      title: 'Task meeting',
      scheduledAt: jan(24),
    });
    const decision = await createDecision(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('DEC-TSK'),
      title: 'Task decision',
      meetingId: meeting.id,
    });
    const dueDate = tomorrow();
    const task = await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('TSK-FULL'),
      title: 'Linked task',
      description: 'Linked description',
      status: 'in_progress',
      priority: 'critical',
      assigneeId: memberA.id,
      dueDate,
      source: 'meeting',
      sourceId: meeting.id,
      meetingId: meeting.id,
      decisionId: decision.id,
    });
    expect(task.status).toBe('in_progress');
    expect(task.priority).toBe('critical');
    expect(task.assigneeId).toBe(memberA.id);
    expect(task.source).toBe('meeting');
    expect(task.sourceId).toBe(meeting.id);
    expect(task.meetingId).toBe(meeting.id);
    expect(task.decisionId).toBe(decision.id);
    expect(task.completedAt).toBeNull();
    expect(task.dueDate).toBe(dueDate.toISOString());
  });

  it('creates tasks assigned to the actor and explicitly unassigned', async () => {
    const selfAssigned = await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('TSK-SELF'),
      title: 'Self assigned task',
      assigneeId: ownerA.id,
      source: 'snag',
      sourceId: newId(),
    });
    expect(selfAssigned.assigneeId).toBe(ownerA.id);
    expect(selfAssigned.source).toBe('snag');

    const unassigned = await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('TSK-NONE'),
      title: 'Explicitly unassigned task',
      assigneeId: null,
      dueDate: null,
      description: null,
      source: 'observation',
      sourceId: newId(),
      priority: 'low',
      status: 'blocked',
    });
    expect(unassigned.assigneeId).toBeNull();
    expect(unassigned.status).toBe('blocked');
    expect(unassigned.priority).toBe('low');
  });

  it('rejects duplicate references and unknown assignee, meeting, decision or project', async () => {
    const reference = uniqueRef('TSK-DUP');
    await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference,
      title: 'Original task',
    });
    await expectDomainError(
      createTask(db, tenantA.id, ownerA.id, projectAId, {
        reference: reference.toLowerCase(),
        title: 'Duplicate task',
      }),
      'TASK_REFERENCE_TAKEN',
      409,
    );
    await expectDomainError(
      createTask(db, tenantA.id, ownerA.id, projectAId, {
        reference: uniqueRef('TSK-BADASSIGNEE'),
        title: 'Task with unknown assignee',
        assigneeId: outsiderId,
      }),
      'USER_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createTask(db, tenantA.id, ownerA.id, projectAId, {
        reference: uniqueRef('TSK-BADMTG'),
        title: 'Task in unknown meeting',
        meetingId: newId(),
      }),
      'MEETING_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createTask(db, tenantA.id, ownerA.id, projectAId, {
        reference: uniqueRef('TSK-BADDEC'),
        title: 'Task in unknown decision',
        decisionId: newId(),
      }),
      'DECISION_NOT_FOUND',
      404,
    );
    await expectDomainError(
      createTask(db, tenantA.id, ownerA.id, newId(), {
        reference: uniqueRef('TSK-BADPROJ'),
        title: 'Task in unknown project',
      }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('lists tasks filtered by status, priority, assignee, meeting, decision, overdue and search', async () => {
    const token = `TLT${runId}`;
    const meeting = await createMeeting(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('MTG-LISTTSK'),
      title: 'Task list meeting',
      scheduledAt: jan(25),
    });
    const decision = await createDecision(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('DEC-LISTTSK'),
      title: 'Task list decision',
    });
    const overdueOpen = await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('TSK-LIST-A'),
      title: `${token} Alpha overdue`,
      status: 'todo',
      priority: 'low',
      assigneeId: memberA.id,
      dueDate: yesterday(),
    });
    const inProgress = await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('TSK-LIST-B'),
      title: `${token} Beta progress`,
      status: 'in_progress',
      priority: 'high',
      assigneeId: ownerA.id,
      dueDate: tomorrow(),
      meetingId: meeting.id,
    });
    const doneOverdue = await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('TSK-LIST-C'),
      title: `${token} Gamma finished`,
      status: 'done',
      priority: 'high',
      assigneeId: memberA.id,
      dueDate: yesterday(),
      decisionId: decision.id,
    });
    await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('TSK-LIST-D'),
      title: `${token} Delta cancelled`,
      status: 'cancelled',
      priority: 'low',
      dueDate: yesterday(),
    });

    const searched = await listTasks(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
    });
    expect(searched.total).toBe(4);

    const byStatus = await listTasks(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      status: 'done',
    });
    expect(byStatus.items.map((row) => row.id)).toEqual([doneOverdue.id]);

    const byPriority = await listTasks(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      priority: 'high',
    });
    expect(byPriority.items.map((row) => row.id).sort()).toEqual(
      [inProgress.id, doneOverdue.id].sort(),
    );

    const byAssignee = await listTasks(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      assigneeId: memberA.id,
    });
    expect(byAssignee.items.map((row) => row.id).sort()).toEqual(
      [overdueOpen.id, doneOverdue.id].sort(),
    );

    const byMeeting = await listTasks(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      meetingId: meeting.id,
    });
    expect(byMeeting.items.map((row) => row.id)).toEqual([inProgress.id]);

    const byDecision = await listTasks(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      decisionId: decision.id,
    });
    expect(byDecision.items.map((row) => row.id)).toEqual([doneOverdue.id]);

    const overdue = await listTasks(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      overdue: true,
    });
    expect(overdue.items.map((row) => row.id)).toEqual([overdueOpen.id]);

    const notOverdueFilter = await listTasks(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      overdue: false,
    });
    expect(notOverdueFilter.total).toBe(4);

    const combined = await listTasks(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: token,
      status: 'todo',
      priority: 'low',
      assigneeId: memberA.id,
      overdue: true,
    });
    expect(combined.items.map((row) => row.id)).toEqual([overdueOpen.id]);

    const byReference = await listTasks(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: inProgress.reference,
    });
    expect(byReference.items.map((row) => row.id)).toEqual([inProgress.id]);

    const page1 = await listTasks(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 3,
      search: token,
    });
    const page2 = await listTasks(db, tenantA.id, ownerA.id, projectAId, {
      page: 2,
      pageSize: 3,
      search: token,
    });
    expect(page1.items).toHaveLength(3);
    expect(page2.items).toHaveLength(1);
    expect(page2.page).toBe(2);

    const none = await listTasks(db, tenantA.id, ownerA.id, projectAId, {
      page: 1,
      pageSize: 20,
      search: `missing-${token}`,
    });
    expect(none.total).toBe(0);

    await expectDomainError(
      listTasks(db, tenantA.id, ownerA.id, newId(), { page: 1, pageSize: 20 }),
      'PROJECT_NOT_FOUND',
      404,
    );
    await expectDomainError(
      listTasks(db, tenantB.id, ownerB.id, projectAId, { page: 1, pageSize: 20 }),
      'PROJECT_NOT_FOUND',
      404,
    );
  });

  it('gets a task and reports missing or cross-tenant tasks', async () => {
    const created = await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('TSK-GET'),
      title: 'Fetchable task',
    });
    const fetched = await getTask(db, tenantA.id, ownerA.id, projectAId, created.id);
    expect(fetched.id).toBe(created.id);

    await expectDomainError(
      getTask(db, tenantA.id, ownerA.id, projectAId, newId()),
      'TASK_NOT_FOUND',
      404,
    );
    await expectDomainError(
      getTask(db, tenantB.id, ownerB.id, projectAId, created.id),
      'TASK_NOT_FOUND',
      404,
    );
  });

  it('updates tasks partially and fully across every status and assignee branch', async () => {
    const created = await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('TSK-UPD'),
      title: 'Updatable task',
      description: 'Initial description',
      priority: 'medium',
      dueDate: tomorrow(),
    });

    const partial = await updateTask(db, tenantA.id, ownerA.id, projectAId, created.id, {
      title: 'Renamed task',
    });
    expect(partial.title).toBe('Renamed task');
    expect(partial.description).toBe('Initial description');
    expect(partial.completedAt).toBeNull();

    const newReference = uniqueRef('TSK-UPD2');
    const assigned = await updateTask(db, tenantA.id, ownerA.id, projectAId, created.id, {
      reference: newReference,
      title: 'Fully updated task',
      description: 'Updated description',
      priority: 'critical',
      assigneeId: memberA.id,
      dueDate: tomorrow(),
      status: 'in_progress',
    });
    expect(assigned.reference).toBe(newReference);
    expect(assigned.priority).toBe('critical');
    expect(assigned.assigneeId).toBe(memberA.id);
    expect(assigned.status).toBe('in_progress');
    expect(assigned.completedAt).toBeNull();

    const completed = await updateTask(db, tenantA.id, ownerA.id, projectAId, created.id, {
      status: 'done',
    });
    expect(completed.status).toBe('done');
    expect(completed.completedAt).not.toBeNull();

    const completedAgain = await updateTask(db, tenantA.id, ownerA.id, projectAId, created.id, {
      status: 'done',
      title: 'Still done',
    });
    expect(completedAgain.completedAt).toBe(completed.completedAt);

    const reopened = await updateTask(db, tenantA.id, ownerA.id, projectAId, created.id, {
      status: 'blocked',
    });
    expect(reopened.status).toBe('blocked');
    expect(reopened.completedAt).toBeNull();

    const sameAssignee = await updateTask(db, tenantA.id, ownerA.id, projectAId, created.id, {
      assigneeId: memberA.id,
      title: 'Same assignee update',
    });
    expect(sameAssignee.assigneeId).toBe(memberA.id);

    const selfAssigned = await updateTask(db, tenantA.id, ownerA.id, projectAId, created.id, {
      assigneeId: ownerA.id,
    });
    expect(selfAssigned.assigneeId).toBe(ownerA.id);

    const cleared = await updateTask(db, tenantA.id, ownerA.id, projectAId, created.id, {
      assigneeId: null,
      description: null,
      dueDate: null,
    });
    expect(cleared.assigneeId).toBeNull();
    expect(cleared.description).toBeNull();
    expect(cleared.dueDate).toBeNull();

    const untouched = await updateTask(db, tenantA.id, ownerA.id, projectAId, created.id, {});
    expect(untouched.id).toBe(created.id);
    expect(untouched.title).toBe('Same assignee update');
  });

  it('rejects invalid task updates', async () => {
    const first = await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('TSK-UPDERR-A'),
      title: 'Task A',
    });
    const second = await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('TSK-UPDERR-B'),
      title: 'Task B',
    });
    await expectDomainError(
      updateTask(db, tenantA.id, ownerA.id, projectAId, first.id, {
        reference: second.reference,
      }),
      'TASK_REFERENCE_TAKEN',
      409,
    );
    await expectDomainError(
      updateTask(db, tenantA.id, ownerA.id, projectAId, first.id, { assigneeId: outsiderId }),
      'USER_NOT_FOUND',
      404,
    );
    await expectDomainError(
      updateTask(db, tenantA.id, ownerA.id, projectAId, newId(), { title: 'Ghost' }),
      'TASK_NOT_FOUND',
      404,
    );
  });

  it('completes tasks idempotently including cancelled and pre-completed tasks', async () => {
    const todo = await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('TSK-COMP'),
      title: 'Completable task',
    });
    const completed = await completeTask(db, tenantA.id, ownerA.id, projectAId, todo.id);
    expect(completed.status).toBe('done');
    expect(completed.completedAt).not.toBeNull();

    const completedAgain = await completeTask(db, tenantA.id, ownerA.id, projectAId, todo.id);
    expect(completedAgain.status).toBe('done');
    expect(completedAgain.completedAt).toBe(completed.completedAt);

    const cancelled = await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('TSK-COMPCXL'),
      title: 'Cancelled then completed task',
      status: 'cancelled',
    });
    const revived = await completeTask(db, tenantA.id, ownerA.id, projectAId, cancelled.id);
    expect(revived.status).toBe('done');
    expect(revived.completedAt).not.toBeNull();

    const preDone = await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('TSK-COMPPRE'),
      title: 'Pre-completed task',
      status: 'done',
    });
    const stillDone = await completeTask(db, tenantA.id, ownerA.id, projectAId, preDone.id);
    expect(stillDone.completedAt).toBe(preDone.completedAt);

    await expectDomainError(
      completeTask(db, tenantA.id, ownerA.id, projectAId, newId()),
      'TASK_NOT_FOUND',
      404,
    );
  });

  it('counts only open tasks for the assignee in the given project', async () => {
    const baselineA = await countOpenTasksForAssignee(
      db,
      tenantA.id,
      ownerA.id,
      projectAId,
      memberA.id,
    );
    const baselineA2 = await countOpenTasksForAssignee(
      db,
      tenantA.id,
      ownerA.id,
      projectA2Id,
      memberA.id,
    );

    const todo = await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('TSK-CNT-A'),
      title: 'Counted todo',
      assigneeId: memberA.id,
    });
    await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('TSK-CNT-B'),
      title: 'Counted in progress',
      assigneeId: memberA.id,
      status: 'in_progress',
    });
    const blocked = await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('TSK-CNT-C'),
      title: 'Counted blocked',
      assigneeId: memberA.id,
      status: 'blocked',
    });
    await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('TSK-CNT-D'),
      title: 'Finished not counted',
      assigneeId: memberA.id,
      status: 'done',
    });
    await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('TSK-CNT-E'),
      title: 'Cancelled not counted',
      assigneeId: memberA.id,
      status: 'cancelled',
    });
    await createTask(db, tenantA.id, ownerA.id, projectAId, {
      reference: uniqueRef('TSK-CNT-F'),
      title: 'Other assignee not counted',
      assigneeId: ownerA.id,
    });

    expect(await countOpenTasksForAssignee(db, tenantA.id, ownerA.id, projectAId, memberA.id)).toBe(
      baselineA + 3,
    );

    await completeTask(db, tenantA.id, ownerA.id, projectAId, todo.id);
    expect(await countOpenTasksForAssignee(db, tenantA.id, ownerA.id, projectAId, memberA.id)).toBe(
      baselineA + 2,
    );

    await updateTask(db, tenantA.id, ownerA.id, projectAId, blocked.id, { status: 'cancelled' });
    expect(await countOpenTasksForAssignee(db, tenantA.id, ownerA.id, projectAId, memberA.id)).toBe(
      baselineA + 1,
    );

    await createTask(db, tenantA.id, ownerA.id, projectA2Id, {
      reference: uniqueRef('TSK-CNT-G'),
      title: 'Counted in second project',
      assigneeId: memberA.id,
    });
    expect(await countOpenTasksForAssignee(db, tenantA.id, ownerA.id, projectAId, memberA.id)).toBe(
      baselineA + 1,
    );
    expect(
      await countOpenTasksForAssignee(db, tenantA.id, ownerA.id, projectA2Id, memberA.id),
    ).toBe(baselineA2 + 1);
    expect(await countOpenTasksForAssignee(db, tenantA.id, ownerA.id, projectAId, outsiderId)).toBe(
      0,
    );
    expect(await countOpenTasksForAssignee(db, tenantA.id, ownerA.id, projectAId, newId())).toBe(0);
  });
});
