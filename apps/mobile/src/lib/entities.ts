import type { SyncEntity, SyncPushableEntity } from '@p01/shared';
import type { TranslationKey } from '../i18n/en';
import { compactValues, isDateOnlyInput, toDateInput } from './validation';

export const ENTITY_KEYS = [
  'visits',
  'observations',
  'snags',
  'quality',
  'dailyReports',
  'tasks',
  'meetings',
  'library',
] as const;

export type EntityKey = (typeof ENTITY_KEYS)[number];

export type FieldKind =
  'text' | 'textarea' | 'date' | 'dateOnly' | 'number' | 'select' | 'member' | 'record' | 'lines';

export interface SelectOption {
  readonly value: string;
  readonly label: TranslationKey;
}

export interface EntityField {
  readonly key: string;
  readonly label: TranslationKey;
  readonly kind: FieldKind;
  readonly required?: boolean;
  readonly maxLength?: number;
  readonly integer?: boolean;
  readonly nullable?: boolean;
  readonly min?: number;
  readonly max?: number;
  readonly options?: readonly SelectOption[];
  readonly sourceEntity?: SyncEntity;
}

export interface EntityConfig {
  readonly key: EntityKey;
  readonly entity: SyncEntity;
  readonly icon: string;
  readonly listTitle: TranslationKey;
  readonly singular: TranslationKey;
  readonly newTitle: TranslationKey;
  readonly empty: TranslationKey;
  readonly creatable: boolean;
  readonly updatable: boolean;
  readonly titleField: string;
  readonly referenceField: string | null;
  readonly statusField: string | null;
  readonly statusOptions: readonly SelectOption[];
  readonly resultField: string | null;
  readonly resultOptions: readonly SelectOption[];
  readonly dateField: string | null;
  readonly detailFields: readonly string[];
  readonly formFields: readonly EntityField[];
  readonly createFields?: readonly EntityField[];
  readonly searchFields: readonly string[];
}

const visitStatus: readonly SelectOption[] = [
  { value: 'planned', label: 'visits.status.planned' },
  { value: 'completed', label: 'visits.status.completed' },
  { value: 'cancelled', label: 'visits.status.cancelled' },
];

const observationStatus: readonly SelectOption[] = [
  { value: 'open', label: 'observations.status.open' },
  { value: 'in_progress', label: 'observations.status.in_progress' },
  { value: 'resolved', label: 'observations.status.resolved' },
  { value: 'closed', label: 'observations.status.closed' },
];

const observationSeverity: readonly SelectOption[] = [
  { value: 'low', label: 'observations.severity.low' },
  { value: 'medium', label: 'observations.severity.medium' },
  { value: 'high', label: 'observations.severity.high' },
  { value: 'critical', label: 'observations.severity.critical' },
];

const snagStatus: readonly SelectOption[] = [
  { value: 'open', label: 'snags.status.open' },
  { value: 'raised', label: 'snags.status.raised' },
  { value: 'verified', label: 'snags.status.verified' },
  { value: 'closed', label: 'snags.status.closed' },
];

const snagPriority: readonly SelectOption[] = [
  { value: 'low', label: 'snags.priority.low' },
  { value: 'medium', label: 'snags.priority.medium' },
  { value: 'high', label: 'snags.priority.high' },
  { value: 'critical', label: 'snags.priority.critical' },
];

const qualityStatus: readonly SelectOption[] = [
  { value: 'planned', label: 'quality.status.planned' },
  { value: 'completed', label: 'quality.status.completed' },
  { value: 'cancelled', label: 'quality.status.cancelled' },
];

const qualityResult: readonly SelectOption[] = [
  { value: 'pending', label: 'quality.result.pending' },
  { value: 'pass', label: 'quality.result.pass' },
  { value: 'fail', label: 'quality.result.fail' },
  { value: 'partial', label: 'quality.result.partial' },
];

const taskStatus: readonly SelectOption[] = [
  { value: 'todo', label: 'tasks.status.todo' },
  { value: 'in_progress', label: 'tasks.status.in_progress' },
  { value: 'blocked', label: 'tasks.status.blocked' },
  { value: 'done', label: 'tasks.status.done' },
  { value: 'cancelled', label: 'tasks.status.cancelled' },
];

const meetingStatus: readonly SelectOption[] = [
  { value: 'scheduled', label: 'meetings.status.scheduled' },
  { value: 'held', label: 'meetings.status.held' },
  { value: 'cancelled', label: 'meetings.status.cancelled' },
];

const meetingType: readonly SelectOption[] = [
  { value: 'coordination', label: 'meetings.type.coordination' },
  { value: 'site', label: 'meetings.type.site' },
  { value: 'technical', label: 'meetings.type.technical' },
  { value: 'steering', label: 'meetings.type.steering' },
  { value: 'other', label: 'meetings.type.other' },
];

const dailyReportStatus: readonly SelectOption[] = [
  { value: 'draft', label: 'dailyReports.status.draft' },
  { value: 'submitted', label: 'dailyReports.status.submitted' },
  { value: 'approved', label: 'dailyReports.status.approved' },
];

const libraryStatus: readonly SelectOption[] = [
  { value: 'draft', label: 'library.status.draft' },
  { value: 'published', label: 'library.status.published' },
  { value: 'archived', label: 'library.status.archived' },
];

const libraryCategory: readonly SelectOption[] = [
  { value: 'norm', label: 'library.category.norm' },
  { value: 'dtr', label: 'library.category.dtr' },
  { value: 'regulation', label: 'library.category.regulation' },
  { value: 'guide', label: 'library.category.guide' },
  { value: 'material', label: 'library.category.material' },
  { value: 'detail', label: 'library.category.detail' },
  { value: 'template', label: 'library.category.template' },
  { value: 'feedback', label: 'library.category.feedback' },
  { value: 'other', label: 'library.category.other' },
];

export const ENTITY_CONFIGS: Readonly<Record<EntityKey, EntityConfig>> = {
  visits: {
    key: 'visits',
    entity: 'site_visit',
    icon: 'event',
    listTitle: 'entity.visits',
    singular: 'entity.visits.singular',
    newTitle: 'entity.new.visits',
    empty: 'visits.empty',
    creatable: true,
    updatable: true,
    titleField: 'title',
    referenceField: 'reference',
    statusField: 'status',
    statusOptions: visitStatus,
    resultField: null,
    resultOptions: [],
    dateField: 'visitDate',
    detailFields: ['reference', 'visitDate', 'status', 'purpose', 'weather', 'attendees', 'notes'],
    formFields: [
      { key: 'title', label: 'visits.title', kind: 'text', required: true, maxLength: 300 },
      { key: 'visitDate', label: 'visits.visitDate', kind: 'date', required: true },
      { key: 'status', label: 'visits.status', kind: 'select', options: visitStatus },
      { key: 'purpose', label: 'visits.purpose', kind: 'textarea', maxLength: 2_000 },
      { key: 'weather', label: 'visits.weather', kind: 'text', maxLength: 120 },
      { key: 'attendees', label: 'visits.attendees', kind: 'lines' },
      { key: 'notes', label: 'visits.notes', kind: 'textarea', maxLength: 10_000 },
    ],
    searchFields: ['title', 'reference', 'purpose', 'notes'],
  },
  observations: {
    key: 'observations',
    entity: 'observation',
    icon: 'visibility',
    listTitle: 'entity.observations',
    singular: 'entity.observations.singular',
    newTitle: 'entity.new.observations',
    empty: 'observations.empty',
    creatable: true,
    updatable: true,
    titleField: 'title',
    referenceField: 'reference',
    statusField: 'status',
    statusOptions: observationStatus,
    resultField: null,
    resultOptions: [],
    dateField: 'createdAt',
    detailFields: [
      'reference',
      'description',
      'severity',
      'status',
      'dueDate',
      'visitId',
      'assignedTo',
      'createdAt',
    ],
    formFields: [
      { key: 'title', label: 'observations.title', kind: 'text', required: true, maxLength: 300 },
      {
        key: 'description',
        label: 'observations.description',
        kind: 'textarea',
        maxLength: 10_000,
      },
      {
        key: 'severity',
        label: 'observations.severity',
        kind: 'select',
        options: observationSeverity,
      },
      { key: 'status', label: 'observations.status', kind: 'select', options: observationStatus },
      { key: 'dueDate', label: 'observations.dueDate', kind: 'date' },
      { key: 'assignedTo', label: 'observations.assignedTo', kind: 'member' },
      { key: 'visitId', label: 'observations.visit', kind: 'record', sourceEntity: 'site_visit' },
    ],
    createFields: [
      { key: 'title', label: 'observations.title', kind: 'text', required: true, maxLength: 300 },
      {
        key: 'description',
        label: 'observations.description',
        kind: 'textarea',
        maxLength: 10_000,
      },
      {
        key: 'severity',
        label: 'observations.severity',
        kind: 'select',
        options: observationSeverity,
      },
      { key: 'dueDate', label: 'observations.dueDate', kind: 'date' },
      { key: 'assignedTo', label: 'observations.assignedTo', kind: 'member' },
      { key: 'visitId', label: 'observations.visit', kind: 'record', sourceEntity: 'site_visit' },
    ],
    searchFields: ['title', 'reference', 'description'],
  },
  snags: {
    key: 'snags',
    entity: 'snag',
    icon: 'report-problem',
    listTitle: 'entity.snags',
    singular: 'entity.snags.singular',
    newTitle: 'entity.new.snags',
    empty: 'snags.empty',
    creatable: true,
    updatable: true,
    titleField: 'title',
    referenceField: 'reference',
    statusField: 'status',
    statusOptions: snagStatus,
    resultField: null,
    resultOptions: [],
    dateField: 'createdAt',
    detailFields: [
      'reference',
      'description',
      'priority',
      'status',
      'dueDate',
      'observationId',
      'assignedTo',
      'createdAt',
    ],
    formFields: [
      { key: 'title', label: 'snags.title', kind: 'text', required: true, maxLength: 300 },
      { key: 'description', label: 'snags.description', kind: 'textarea', maxLength: 10_000 },
      { key: 'priority', label: 'snags.priority', kind: 'select', options: snagPriority },
      { key: 'dueDate', label: 'snags.dueDate', kind: 'date' },
      { key: 'assignedTo', label: 'snags.assignedTo', kind: 'member' },
      {
        key: 'observationId',
        label: 'snags.observation',
        kind: 'record',
        sourceEntity: 'observation',
      },
    ],
    createFields: [
      { key: 'title', label: 'snags.title', kind: 'text', required: true, maxLength: 300 },
      { key: 'description', label: 'snags.description', kind: 'textarea', maxLength: 10_000 },
      { key: 'priority', label: 'snags.priority', kind: 'select', options: snagPriority },
      { key: 'dueDate', label: 'snags.dueDate', kind: 'date' },
      { key: 'assignedTo', label: 'snags.assignedTo', kind: 'member' },
      {
        key: 'observationId',
        label: 'snags.observation',
        kind: 'record',
        sourceEntity: 'observation',
      },
    ],
    searchFields: ['title', 'reference', 'description'],
  },
  quality: {
    key: 'quality',
    entity: 'quality_check',
    icon: 'verified',
    listTitle: 'entity.quality',
    singular: 'entity.quality.singular',
    newTitle: 'entity.new.quality',
    empty: 'quality.empty',
    creatable: true,
    updatable: true,
    titleField: 'title',
    referenceField: 'reference',
    statusField: 'status',
    statusOptions: qualityStatus,
    resultField: 'result',
    resultOptions: qualityResult,
    dateField: 'checkedAt',
    detailFields: ['reference', 'status', 'result', 'checkedAt', 'notes', 'createdAt'],
    formFields: [
      { key: 'title', label: 'quality.title', kind: 'text', required: true, maxLength: 300 },
      { key: 'status', label: 'quality.status', kind: 'select', options: qualityStatus },
      { key: 'result', label: 'quality.result', kind: 'select', options: qualityResult },
      { key: 'checkedAt', label: 'quality.checkedAt', kind: 'date' },
      { key: 'checklist', label: 'quality.checklist', kind: 'lines' },
      { key: 'notes', label: 'quality.notes', kind: 'textarea', maxLength: 10_000 },
    ],
    searchFields: ['title', 'reference', 'notes'],
  },
  dailyReports: {
    key: 'dailyReports',
    entity: 'daily_report',
    icon: 'description',
    listTitle: 'entity.dailyReports',
    singular: 'entity.dailyReports.singular',
    newTitle: 'entity.new.dailyReports',
    empty: 'dailyReports.empty',
    creatable: true,
    updatable: true,
    titleField: 'reportDate',
    referenceField: null,
    statusField: 'status',
    statusOptions: dailyReportStatus,
    resultField: null,
    resultOptions: [],
    dateField: 'reportDate',
    detailFields: [
      'reportDate',
      'status',
      'weather',
      'temperatureCelsius',
      'workforceCount',
      'equipmentCount',
      'worksExecuted',
      'incidents',
      'deliveries',
      'notes',
    ],
    formFields: [
      { key: 'reportDate', label: 'dailyReports.reportDate', kind: 'dateOnly', required: true },
      { key: 'weather', label: 'dailyReports.weather', kind: 'text', maxLength: 120 },
      {
        key: 'temperatureCelsius',
        label: 'dailyReports.temperatureCelsius',
        kind: 'number',
        nullable: true,
        min: -80,
        max: 80,
      },
      {
        key: 'workforceCount',
        label: 'dailyReports.workforceCount',
        kind: 'number',
        integer: true,
        min: 0,
        max: 100_000,
      },
      {
        key: 'equipmentCount',
        label: 'dailyReports.equipmentCount',
        kind: 'number',
        integer: true,
        min: 0,
        max: 100_000,
      },
      {
        key: 'worksExecuted',
        label: 'dailyReports.worksExecuted',
        kind: 'textarea',
        maxLength: 20_000,
      },
      { key: 'incidents', label: 'dailyReports.incidents', kind: 'textarea', maxLength: 20_000 },
      { key: 'deliveries', label: 'dailyReports.deliveries', kind: 'textarea', maxLength: 20_000 },
      { key: 'notes', label: 'field.notes', kind: 'textarea', maxLength: 20_000 },
      { key: 'status', label: 'field.status', kind: 'select', options: dailyReportStatus },
    ],
    createFields: [
      { key: 'reportDate', label: 'dailyReports.reportDate', kind: 'dateOnly', required: true },
      { key: 'weather', label: 'dailyReports.weather', kind: 'text', maxLength: 120 },
      {
        key: 'temperatureCelsius',
        label: 'dailyReports.temperatureCelsius',
        kind: 'number',
        nullable: true,
        min: -80,
        max: 80,
      },
      {
        key: 'workforceCount',
        label: 'dailyReports.workforceCount',
        kind: 'number',
        integer: true,
        min: 0,
        max: 100_000,
      },
      {
        key: 'equipmentCount',
        label: 'dailyReports.equipmentCount',
        kind: 'number',
        integer: true,
        min: 0,
        max: 100_000,
      },
      {
        key: 'worksExecuted',
        label: 'dailyReports.worksExecuted',
        kind: 'textarea',
        maxLength: 20_000,
      },
      { key: 'incidents', label: 'dailyReports.incidents', kind: 'textarea', maxLength: 20_000 },
      { key: 'deliveries', label: 'dailyReports.deliveries', kind: 'textarea', maxLength: 20_000 },
      { key: 'notes', label: 'field.notes', kind: 'textarea', maxLength: 20_000 },
    ],
    searchFields: ['reportDate', 'weather', 'worksExecuted', 'notes'],
  },
  tasks: {
    key: 'tasks',
    entity: 'task',
    icon: 'assignment',
    listTitle: 'entity.tasks',
    singular: 'entity.tasks.singular',
    newTitle: 'entity.new.tasks',
    empty: 'tasks.empty',
    creatable: false,
    updatable: true,
    titleField: 'title',
    referenceField: null,
    statusField: 'status',
    statusOptions: taskStatus,
    resultField: null,
    resultOptions: [],
    dateField: 'dueDate',
    detailFields: ['status', 'dueDate', 'assignedTo', 'createdAt'],
    formFields: [{ key: 'status', label: 'tasks.status', kind: 'select', options: taskStatus }],
    searchFields: ['title', 'description'],
  },
  meetings: {
    key: 'meetings',
    entity: 'meeting',
    icon: 'groups',
    listTitle: 'entity.meetings',
    singular: 'entity.meetings.singular',
    newTitle: 'entity.new.meetings',
    empty: 'meetings.empty',
    creatable: false,
    updatable: false,
    titleField: 'title',
    referenceField: null,
    statusField: 'status',
    statusOptions: meetingStatus,
    resultField: null,
    resultOptions: [],
    dateField: 'scheduledAt',
    detailFields: ['type', 'status', 'scheduledAt', 'location', 'agenda', 'minutes'],
    formFields: [],
    searchFields: ['title', 'agenda', 'location'],
  },
  library: {
    key: 'library',
    entity: 'library_resource',
    icon: 'menu-book',
    listTitle: 'entity.library',
    singular: 'entity.library.singular',
    newTitle: 'entity.new.library',
    empty: 'library.empty',
    creatable: false,
    updatable: false,
    titleField: 'title',
    referenceField: 'reference',
    statusField: 'status',
    statusOptions: libraryStatus,
    resultField: null,
    resultOptions: [],
    dateField: 'publishedAt',
    detailFields: ['reference', 'category', 'status', 'language', 'issuer', 'version', 'summary'],
    formFields: [],
    searchFields: ['title', 'reference', 'summary', 'issuer'],
  },
};

const LIBRARY_CATEGORY_OPTIONS = libraryCategory;
const MEETING_TYPE_OPTIONS = meetingType;

export function isEntityKey(value: string | null | undefined): value is EntityKey {
  return typeof value === 'string' && (ENTITY_KEYS as readonly string[]).includes(value);
}

export function entityConfig(key: EntityKey): EntityConfig {
  return ENTITY_CONFIGS[key];
}

export function formFieldsFor(
  config: EntityConfig,
  mode: 'create' | 'update',
): readonly EntityField[] {
  return mode === 'create' ? (config.createFields ?? config.formFields) : config.formFields;
}

/**
 * Fields shown when editing but rejected by the create endpoint. They are
 * removed from the create payload so the strict sync schema stays valid.
 */
export function createExcludedKeys(config: EntityConfig): readonly string[] {
  const allowed = new Set(formFieldsFor(config, 'create').map((field) => field.key));
  return config.formFields.map((field) => field.key).filter((key) => !allowed.has(key));
}

export function isPushable(entity: SyncEntity): entity is SyncPushableEntity {
  return (
    entity === 'site_visit' ||
    entity === 'observation' ||
    entity === 'snag' ||
    entity === 'quality_check' ||
    entity === 'daily_report' ||
    entity === 'photo' ||
    entity === 'video' ||
    entity === 'task'
  );
}

export function labelForOption(
  options: readonly SelectOption[],
  value: unknown,
): TranslationKey | null {
  if (typeof value !== 'string') {
    return null;
  }
  return options.find((option) => option.value === value)?.label ?? null;
}

export function meetingTypeLabel(value: unknown): TranslationKey | null {
  return labelForOption(MEETING_TYPE_OPTIONS, value);
}

export function libraryCategoryLabel(value: unknown): TranslationKey | null {
  return labelForOption(LIBRARY_CATEGORY_OPTIONS, value);
}

/**
 * Allowed snag transitions mirror the server state machine. Closing a snag is
 * only offered when a proof photo is known to be attached locally.
 */
export function nextSnagStatuses(status: unknown, hasProof: boolean): readonly SelectOption[] {
  if (status === 'open') {
    return snagStatus.filter(
      (option) => option.value === 'raised' || (option.value === 'closed' && hasProof),
    );
  }
  if (status === 'raised') {
    return snagStatus.filter(
      (option) => option.value === 'verified' || (option.value === 'closed' && hasProof),
    );
  }
  if (status === 'verified') {
    return hasProof ? snagStatus.filter((option) => option.value === 'closed') : [];
  }
  if (status === 'closed') {
    return snagStatus.filter((option) => option.value === 'open');
  }
  return [];
}

function valueAsText(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (typeof item === 'string') {
          return item;
        }
        if (item && typeof item === 'object') {
          const record = item as Record<string, unknown>;
          if (typeof record.name === 'string') {
            return record.name;
          }
          if (typeof record.label === 'string') {
            return record.label;
          }
        }
        return '';
      })
      .filter((line) => line.length > 0)
      .join('\n');
  }
  return String(value);
}

export function toFormValues(
  config: EntityConfig,
  data: Readonly<Record<string, unknown>>,
): Record<string, string> {
  const values: Record<string, string> = {};
  for (const field of config.formFields) {
    if (field.kind === 'date' || field.kind === 'dateOnly') {
      values[field.key] = toDateInput(data[field.key]);
    } else {
      values[field.key] = valueAsText(data[field.key]);
    }
  }
  return values;
}

export interface LocationContext {
  readonly buildingId: string | null;
  readonly floorId: string | null;
  readonly zoneId: string | null;
  readonly roomId: string | null;
  readonly lotId: string | null;
}

function parseLines(value: string, key: string): readonly Record<string, string>[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => ({ [key]: line }));
}

function dateToIso(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const date = new Date(`${trimmed}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * Converts the form strings into the JSON values expected by the sync API.
 * `mode` selects whether empty fields are omitted (create, so server defaults
 * apply) or sent as `null` (update, so a cleared field is cleared on the server).
 */
export function fromFormValues(
  config: EntityConfig,
  values: Readonly<Record<string, string>>,
  mode: 'create' | 'update',
  location?: LocationContext,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const field of config.formFields) {
    const raw = values[field.key] ?? '';
    if (field.kind === 'date') {
      const iso = dateToIso(raw);
      if (iso) {
        result[field.key] = iso;
      } else if (mode === 'update') {
        result[field.key] = null;
      }
      continue;
    }
    if (field.kind === 'dateOnly') {
      const trimmed = raw.trim();
      if (isDateOnlyInput(trimmed)) {
        result[field.key] = trimmed;
      }
      continue;
    }
    if (field.kind === 'number') {
      const trimmed = raw.trim();
      if (trimmed.length > 0) {
        const parsed = Number(trimmed);
        if (Number.isFinite(parsed)) {
          result[field.key] = field.integer ? Math.trunc(parsed) : parsed;
        }
      } else if (mode === 'update' && field.nullable) {
        result[field.key] = null;
      }
      continue;
    }
    if (field.kind === 'lines') {
      const parsed = parseLines(raw, field.key === 'attendees' ? 'name' : 'label');
      if (parsed.length > 0) {
        result[field.key] = parsed;
      } else if (mode === 'update') {
        result[field.key] = [];
      }
      continue;
    }
    const trimmed = raw.trim();
    if (trimmed.length > 0) {
      result[field.key] = trimmed;
    } else if (mode === 'update') {
      result[field.key] = null;
    }
  }
  if (mode === 'create' && location) {
    if (
      config.entity === 'observation' ||
      config.entity === 'snag' ||
      config.entity === 'quality_check'
    ) {
      for (const key of ['buildingId', 'floorId', 'zoneId', 'roomId', 'lotId'] as const) {
        if (location[key]) {
          result[key] = location[key];
        }
      }
    }
  }
  const compacted = compactValues(result);
  // `compactValues` drops nulls by design; a nullable number cleared offline
  // must still be sent as null so the server can clear the stored value.
  for (const field of config.formFields) {
    if (
      mode === 'update' &&
      field.kind === 'number' &&
      field.nullable === true &&
      (values[field.key] ?? '').trim().length === 0
    ) {
      compacted[field.key] = null;
    }
  }
  return compacted;
}

const FIELD_LABEL_KEYS: Readonly<Record<string, TranslationKey>> = {
  reference: 'field.reference',
  status: 'field.status',
  result: 'field.result',
  date: 'field.date',
  dueDate: 'field.dueDate',
  assignedTo: 'field.assignedTo',
  notes: 'field.notes',
  severity: 'field.severity',
  priority: 'field.priority',
  visitId: 'field.visit',
  observationId: 'field.observation',
  createdAt: 'field.date',
  checkedAt: 'field.date',
  scheduledAt: 'field.date',
  buildingId: 'field.building',
  floorId: 'field.floor',
  zoneId: 'field.zone',
  roomId: 'field.room',
  lotId: 'field.lot',
  attendees: 'field.attendees',
  checklist: 'field.checklist',
  caption: 'field.caption',
  role: 'field.role',
};

export function fieldLabel(config: EntityConfig, key: string): TranslationKey {
  return (
    config.formFields.find((field) => field.key === key)?.label ??
    FIELD_LABEL_KEYS[key] ??
    'common.details'
  );
}

export type RecordTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

export function statusTone(value: unknown): RecordTone {
  if (
    value === 'closed' ||
    value === 'completed' ||
    value === 'done' ||
    value === 'pass' ||
    value === 'verified' ||
    value === 'approved' ||
    value === 'published'
  ) {
    return 'success';
  }
  if (value === 'fail' || value === 'critical' || value === 'blocked' || value === 'delayed') {
    return 'danger';
  }
  if (
    value === 'in_progress' ||
    value === 'raised' ||
    value === 'partial' ||
    value === 'held' ||
    value === 'submitted' ||
    value === 'execution'
  ) {
    return 'primary';
  }
  if (
    value === 'open' ||
    value === 'pending' ||
    value === 'planned' ||
    value === 'todo' ||
    value === 'suspended'
  ) {
    return 'warning';
  }
  if (value === 'cancelled' || value === 'archived' || value === 'superseded') {
    return 'neutral';
  }
  return 'info';
}

export function recordTitle(config: EntityConfig, data: Readonly<Record<string, unknown>>): string {
  const title = data[config.titleField];
  if (typeof title === 'string' && title.trim().length > 0) {
    return title;
  }
  const reference = config.referenceField ? data[config.referenceField] : null;
  if (typeof reference === 'string' && reference.trim().length > 0) {
    return reference;
  }
  return '';
}

export function recordMatches(
  config: EntityConfig,
  data: Readonly<Record<string, unknown>>,
  query: string,
): boolean {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) {
    return true;
  }
  return config.searchFields.some((field) => {
    const value = data[field];
    return typeof value === 'string' && value.toLowerCase().includes(needle);
  });
}

export function recordTimestamp(
  config: EntityConfig,
  data: Readonly<Record<string, unknown>>,
  fallback: string,
): number {
  const field = config.dateField ? data[config.dateField] : null;
  const value = typeof field === 'string' ? field : fallback;
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

export interface RecordView {
  readonly id: string;
  readonly data: Readonly<Record<string, unknown>>;
  readonly syncState: 'synced' | 'pending' | 'rejected';
  readonly updatedAt: string;
}

export function sortRecords(
  config: EntityConfig,
  records: readonly RecordView[],
): readonly RecordView[] {
  return [...records].sort((left, right) => {
    const byDate =
      recordTimestamp(config, right.data, right.updatedAt) -
      recordTimestamp(config, left.data, left.updatedAt);
    if (byDate !== 0) {
      return byDate;
    }
    return right.updatedAt.localeCompare(left.updatedAt);
  });
}
