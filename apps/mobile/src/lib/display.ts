import type { TranslationKey } from '../i18n/en';
import type { Locale } from '../i18n';
import { formatDate, formatDateTime } from './format';
import {
  labelForOption,
  libraryCategoryLabel,
  meetingTypeLabel,
  type EntityConfig,
} from './entities';

const OBSERVATION_SEVERITY: readonly { value: string; label: TranslationKey }[] = [
  { value: 'low', label: 'observations.severity.low' },
  { value: 'medium', label: 'observations.severity.medium' },
  { value: 'high', label: 'observations.severity.high' },
  { value: 'critical', label: 'observations.severity.critical' },
];

const SNAG_PRIORITY: readonly { value: string; label: TranslationKey }[] = [
  { value: 'low', label: 'snags.priority.low' },
  { value: 'medium', label: 'snags.priority.medium' },
  { value: 'high', label: 'snags.priority.high' },
  { value: 'critical', label: 'snags.priority.critical' },
];

const LIBRARY_LANGUAGE: readonly { value: string; label: TranslationKey }[] = [
  { value: 'ar', label: 'library.language.ar' },
  { value: 'fr', label: 'library.language.fr' },
  { value: 'en', label: 'library.language.en' },
];

const PHOTO_ROLE: readonly { value: string; label: TranslationKey }[] = [
  { value: 'evidence', label: 'capture.role.evidence' },
  { value: 'proof', label: 'capture.role.proof' },
];

const ROLE_LABELS: readonly { value: string; label: TranslationKey }[] = [
  { value: 'owner', label: 'roles.owner' },
  { value: 'general_director', label: 'roles.general_director' },
  { value: 'project_manager', label: 'roles.project_manager' },
  { value: 'design_engineer', label: 'roles.design_engineer' },
  { value: 'site_engineer', label: 'roles.site_engineer' },
  { value: 'technical_controller', label: 'roles.technical_controller' },
  { value: 'quality_manager', label: 'roles.quality_manager' },
  { value: 'accountant', label: 'roles.accountant' },
  { value: 'procurement_manager', label: 'roles.procurement_manager' },
  { value: 'resource_manager', label: 'roles.resource_manager' },
  { value: 'worker', label: 'roles.worker' },
  { value: 'it_admin', label: 'roles.it_admin' },
];

const DATE_ONLY_KEYS = new Set([
  'visitDate',
  'reportDate',
  'dueDate',
  'checkedAt',
  'raisedAt',
  'verifiedAt',
  'closedAt',
  'publishedAt',
  'startDate',
  'endDate',
]);

const DATE_TIME_KEYS = new Set([
  'createdAt',
  'updatedAt',
  'scheduledAt',
  'takenAt',
  'recordedAt',
  'completedDate',
  'actualDate',
]);

type Translate = (
  key: TranslationKey,
  params?: Readonly<Record<string, string | number>>,
) => string;

export interface DisplayOptions {
  readonly config: EntityConfig;
  readonly t: Translate;
  readonly locale: Locale;
  readonly resolveReference?: (key: string, id: string) => string | null;
}

export function displayFieldValue(key: string, value: unknown, options: DisplayOptions): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  if (Array.isArray(value)) {
    const names = value
      .map((item) => {
        if (typeof item === 'string') {
          return item;
        }
        if (item && typeof item === 'object') {
          const record = item as Record<string, unknown>;
          const name = record.name ?? record.label;
          const result = typeof record.result === 'string' ? record.result : null;
          if (typeof name === 'string' && name.length > 0) {
            if (result === 'pass') {
              return `${name} · ${options.t('quality.item.pass')}`;
            }
            if (result === 'fail') {
              return `${name} · ${options.t('quality.item.fail')}`;
            }
            if (result === 'na') {
              return `${name} · ${options.t('quality.item.na')}`;
            }
            return name;
          }
        }
        return '';
      })
      .filter((name) => name.length > 0);
    return names.length > 0 ? names.join(', ') : '—';
  }
  if (typeof value === 'boolean') {
    return value ? options.t('common.yes') : options.t('common.no');
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  if (typeof value === 'string' && (DATE_ONLY_KEYS.has(key) || DATE_TIME_KEYS.has(key))) {
    return DATE_TIME_KEYS.has(key)
      ? formatDateTime(value, options.locale)
      : formatDate(value, options.locale);
  }
  if (key === 'status' || key === 'result') {
    const translated = labelForOption(
      key === 'status' ? options.config.statusOptions : options.config.resultOptions,
      value,
    );
    if (translated) {
      return options.t(translated);
    }
  }
  if (key === 'severity') {
    const translated = labelForOption(OBSERVATION_SEVERITY, value);
    if (translated) {
      return options.t(translated);
    }
  }
  if (key === 'priority') {
    const translated = labelForOption(SNAG_PRIORITY, value);
    if (translated) {
      return options.t(translated);
    }
  }
  if (key === 'type') {
    const translated = meetingTypeLabel(value);
    if (translated) {
      return options.t(translated);
    }
  }
  if (key === 'category') {
    const translated = libraryCategoryLabel(value);
    if (translated) {
      return options.t(translated);
    }
  }
  if (key === 'language') {
    const translated = labelForOption(LIBRARY_LANGUAGE, value);
    if (translated) {
      return options.t(translated);
    }
  }
  if (key === 'role') {
    const translated = labelForOption(PHOTO_ROLE, value);
    if (translated) {
      return options.t(translated);
    }
  }
  if (typeof value === 'string' && options.resolveReference) {
    const resolved = options.resolveReference(key, value);
    if (resolved) {
      return resolved;
    }
  }
  return String(value);
}

export function formatRoles(roles: readonly string[], t: Translate): string {
  if (roles.length === 0) {
    return t('common.none');
  }
  return roles
    .map((role) => {
      const key = labelForOption(ROLE_LABELS, role);
      return key ? t(key) : role;
    })
    .join(', ');
}

export function formatSyncState(state: 'synced' | 'pending' | 'rejected', t: Translate): string {
  if (state === 'pending') {
    return t('common.pending');
  }
  if (state === 'rejected') {
    return t('common.rejected');
  }
  return t('common.synced');
}
