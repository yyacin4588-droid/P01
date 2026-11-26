import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from './text';
import { MaterialIcons } from '@expo/vector-icons';
import { useSpeechEvents, useSpeechModule } from '../speech';
import { useI18n, type Locale } from '../i18n';
import {
  createExcludedKeys,
  formFieldsFor,
  toFormValues,
  type EntityConfig,
  type EntityField,
  type SelectOption,
} from '../lib/entities';
import { isDateOnlyInput, parseDateInput, required } from '../lib/validation';
import { useEntityRecords } from '../sync/context';
import { useTheme } from '../theme';
import { Button, SelectField, TextField } from './ui';

const SPEECH_LOCALES: Record<Locale, string> = {
  ar: 'ar-MA',
  fr: 'fr-FR',
  en: 'en-US',
};

function DictationButton({ onTranscript }: { readonly onTranscript: (text: string) => void }) {
  const { colors, radii } = useTheme();
  const { t, locale } = useI18n();
  const speech = useSpeechModule();
  const [listening, setListening] = useState(false);
  const [failed, setFailed] = useState(false);

  const handleResult = useCallback((text: string) => onTranscript(text), [onTranscript]);
  const handleEnd = useCallback(() => setListening(false), []);
  const handleError = useCallback(() => {
    setListening(false);
    setFailed(true);
  }, []);
  useSpeechEvents(speech, {
    onResult: handleResult,
    onEnd: handleEnd,
    onError: handleError,
  });

  const unavailable = failed || speech === null;

  const toggle = useCallback(async () => {
    if (!speech) {
      setFailed(true);
      return;
    }
    if (listening) {
      speech.stop();
      setListening(false);
      return;
    }
    try {
      const permission = await speech.requestPermissionsAsync();
      if (!permission.granted) {
        setFailed(true);
        return;
      }
      setFailed(false);
      speech.start({
        lang: SPEECH_LOCALES[locale],
        interimResults: false,
        continuous: false,
        addsPunctuation: true,
      });
      setListening(true);
    } catch {
      setFailed(true);
      setListening(false);
    }
  }, [listening, locale, speech]);

  return (
    <View style={{ alignItems: 'flex-end', marginTop: 6, gap: 4 }}>
      <Pressable
        onPress={() => {
          void toggle();
        }}
        accessibilityRole="button"
        accessibilityLabel={listening ? t('field.listening') : t('field.dictate')}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          minHeight: 38,
          paddingHorizontal: 12,
          borderRadius: radii.pill,
          borderWidth: 1,
          borderColor: listening ? colors.primary : colors.border,
          backgroundColor: listening ? colors.primaryMuted : colors.surface,
        }}
      >
        <MaterialIcons
          name={listening ? 'stop' : 'mic'}
          size={18}
          color={listening ? colors.primary : colors.textMuted}
        />
        <Text
          style={{
            color: listening ? colors.primary : colors.textMuted,
            fontSize: 12,
            fontWeight: '600',
          }}
        >
          {listening ? t('field.listening') : t('field.dictate')}
        </Text>
      </Pressable>
      {unavailable ? (
        <Text style={{ color: colors.warning, fontSize: 11 }}>
          {t('field.dictationUnavailable')}
        </Text>
      ) : null}
    </View>
  );
}

function ReferenceSelect({
  field,
  value,
  onSelect,
}: {
  readonly field: EntityField;
  readonly value: string;
  readonly onSelect: (value: string | null) => void;
}) {
  const { t } = useI18n();
  const entity = field.sourceEntity ?? 'member';
  const { records } = useEntityRecords(entity);
  const options = useMemo(
    () =>
      records
        .filter((record) => record.deletedAt === null)
        .map((record) => {
          const data = record.data;
          if (entity === 'member') {
            const label =
              (typeof data.name === 'string' && data.name) ||
              (typeof data.email === 'string' && data.email) ||
              record.id;
            return { value: String(data.userId ?? record.id), label };
          }
          const label =
            (typeof data.title === 'string' && data.title) ||
            (typeof data.name === 'string' && data.name) ||
            (typeof data.reference === 'string' && data.reference) ||
            record.id;
          return { value: record.id, label };
        }),
    [entity, records],
  );
  return (
    <SelectField
      label={t(field.label)}
      value={value.length > 0 ? value : null}
      options={options}
      onSelect={onSelect}
      placeholder={t('common.select')}
    />
  );
}

function SelectOptionsField({
  field,
  value,
  error,
  onSelect,
}: {
  readonly field: EntityField;
  readonly value: string;
  readonly error: string | null;
  readonly onSelect: (value: string | null) => void;
}) {
  const { t } = useI18n();
  const options = (field.options ?? []).map((option: SelectOption) => ({
    value: option.value,
    label: t(option.label),
  }));
  return (
    <SelectField
      label={t(field.label)}
      value={value.length > 0 ? value : null}
      options={options}
      onSelect={onSelect}
      error={error}
      required={field.required}
    />
  );
}

export interface EntityFormProps {
  readonly config: EntityConfig;
  readonly mode: 'create' | 'update';
  readonly initial?: Readonly<Record<string, unknown>>;
  readonly submitting?: boolean;
  readonly submitLabel?: string;
  readonly onSubmit: (values: Readonly<Record<string, string>>) => void;
  readonly onCancel?: () => void;
}

/**
 * Form generated from the entity catalog. It keeps the same field list and
 * validation on both the create and edit screens, so the mobile app and the
 * sync schema cannot drift apart.
 */
export function EntityForm({
  config,
  mode,
  initial,
  submitting = false,
  submitLabel,
  onSubmit,
  onCancel,
}: EntityFormProps) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const fields = formFieldsFor(config, mode);
  const [values, setValues] = useState<Record<string, string>>(() =>
    toFormValues(config, initial ?? {}),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setValues(toFormValues(config, initial ?? {}));
    setErrors({});
  }, [config, initial]);

  const setValue = (key: string, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) {
        return current;
      }
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const submit = () => {
    const nextErrors: Record<string, string> = {};
    for (const field of fields) {
      const value = values[field.key] ?? '';
      if (field.required && !required(value)) {
        nextErrors[field.key] = t('common.requiredField');
        continue;
      }
      if (field.kind === 'date' && value.trim().length > 0 && !parseDateInput(value)) {
        nextErrors[field.key] = t('common.invalidDate');
        continue;
      }
      if (field.kind === 'dateOnly' && value.trim().length > 0 && !isDateOnlyInput(value)) {
        nextErrors[field.key] = t('common.invalidDate');
        continue;
      }
      if (field.kind === 'number' && value.trim().length > 0) {
        const parsed = Number(value);
        if (
          !Number.isFinite(parsed) ||
          (field.integer && !Number.isInteger(parsed)) ||
          (field.min !== undefined && parsed < field.min) ||
          (field.max !== undefined && parsed > field.max)
        ) {
          nextErrors[field.key] = t('common.invalidNumber');
          continue;
        }
      }
      if (field.maxLength && value.length > field.maxLength) {
        nextErrors[field.key] = t('common.requiredField');
      }
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }
    const payload: Record<string, string> = { ...values };
    if (mode === 'create') {
      for (const key of createExcludedKeys(config)) {
        delete payload[key];
      }
    }
    onSubmit(payload);
  };

  return (
    <View>
      {fields.map((field) => {
        const value = values[field.key] ?? '';
        const error = errors[field.key] ?? null;
        if (field.kind === 'select') {
          return (
            <SelectOptionsField
              key={field.key}
              field={field}
              value={value}
              error={error}
              onSelect={(next) => setValue(field.key, next ?? '')}
            />
          );
        }
        if (field.kind === 'member' || field.kind === 'record') {
          return (
            <ReferenceSelect
              key={field.key}
              field={field}
              value={value}
              onSelect={(next) => setValue(field.key, next ?? '')}
            />
          );
        }
        const multiline = field.kind === 'textarea' || field.kind === 'lines';
        return (
          <View key={field.key}>
            <TextField
              label={t(field.label)}
              value={value}
              onChangeText={(next) => setValue(field.key, next)}
              multiline={multiline}
              numberOfLines={multiline ? 5 : 1}
              maxLength={field.maxLength}
              error={error}
              required={field.required}
              keyboardType={
                field.kind === 'date' || field.kind === 'dateOnly'
                  ? 'numbers-and-punctuation'
                  : field.kind === 'number'
                    ? field.integer
                      ? 'number-pad'
                      : 'decimal-pad'
                    : undefined
              }
              placeholder={
                field.kind === 'date' || field.kind === 'dateOnly'
                  ? 'YYYY-MM-DD'
                  : field.kind === 'lines'
                    ? t('common.onePerLine')
                    : undefined
              }
              autoCapitalize={
                field.kind === 'date' || field.kind === 'dateOnly' || field.kind === 'number'
                  ? 'none'
                  : 'sentences'
              }
            />
            {field.kind === 'textarea' ? (
              <DictationButton
                onTranscript={(text) =>
                  setValue(field.key, value.length > 0 ? `${value} ${text}` : text)
                }
              />
            ) : null}
          </View>
        );
      })}
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
        <Button
          label={submitLabel ?? (mode === 'create' ? t('common.create') : t('common.save'))}
          onPress={submit}
          loading={submitting}
          fullWidth
        />
        {onCancel ? (
          <Button label={t('common.cancel')} onPress={onCancel} variant="secondary" />
        ) : null}
      </View>
      <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 10, textAlign: 'center' }}>
        {t('sync.localOnly')}
      </Text>
    </View>
  );
}
