import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Text } from '../../src/components/text';
import { usePermissions } from '../../src/auth/permissions';
import {
  AppHeader,
  Badge,
  Button,
  Card,
  EmptyState,
  ListRow,
  Screen,
  SectionTitle,
  SelectField,
  TextField,
  type SelectOptionView,
} from '../../src/components/ui';
import { useI18n, type TranslationKey } from '../../src/i18n';
import { compactValues, parseDateInput, toIsoOrNull } from '../../src/lib/validation';
import { formatDate } from '../../src/lib/format';
import { recordTitle, ENTITY_CONFIGS } from '../../src/lib/entities';
import { useEntityRecords, useSync, syncErrorCode } from '../../src/sync/context';
import { useTheme } from '../../src/theme';
import { useWorkspace } from '../../src/workspace/context';

const SEVERITIES: readonly SelectOptionView[] = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

export default function DelayRoute() {
  const { colors, radii } = useTheme();
  const { t, locale } = useI18n();
  const router = useRouter();
  const { can } = usePermissions();
  const { createRecord } = useSync();
  const { fieldContext } = useWorkspace();
  const observations = useEntityRecords('observation');
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');
  const [severity, setSeverity] = useState<string>('medium');
  const [expectedDate, setExpectedDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const severityOptions = useMemo(
    () =>
      SEVERITIES.map((option) => ({
        value: option.value,
        label: t(`observations.severity.${option.value}` as TranslationKey),
      })),
    [t],
  );

  const recent = useMemo(
    () =>
      [...observations.records]
        .filter((record) => record.deletedAt === null)
        .sort((left, right) => right.localUpdatedAt.localeCompare(left.localUpdatedAt))
        .slice(0, 5),
    [observations.records],
  );

  if (!can('observation:create')) {
    return (
      <Screen>
        <AppHeader title={t('delay.title')} back />
        <EmptyState icon="lock" title={t('common.permissionDenied')} />
      </Screen>
    );
  }

  const submit = async () => {
    if (subject.trim().length === 0) {
      setError(t('delay.requiresTitle'));
      return;
    }
    if (expectedDate.trim().length > 0 && parseDateInput(expectedDate) === null) {
      setError(t('field.invalidDate'));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await createRecord(
        'observation',
        compactValues({
          title: subject.trim(),
          description: details.trim(),
          severity,
          dueDate: toIsoOrNull(expectedDate),
          buildingId: fieldContext.buildingId,
          floorId: fieldContext.floorId,
          zoneId: fieldContext.zoneId,
          roomId: fieldContext.roomId,
          lotId: fieldContext.lotId,
        }),
      );
      setSubject('');
      setDetails('');
      setSeverity('medium');
      setExpectedDate('');
      setSaved(true);
    } catch (caught) {
      const code = syncErrorCode(caught);
      const key = `errors.${code}` as TranslationKey;
      setError(t(key) === key ? t('common.errorOccurred') : t(key));
    } finally {
      setSubmitting(false);
    }
  };

  const contextParts = [
    fieldContext.buildingName,
    fieldContext.floorName,
    fieldContext.zoneName,
    fieldContext.roomName,
    fieldContext.lotName,
  ].filter((part): part is string => Boolean(part));

  return (
    <Screen>
      <AppHeader title={t('delay.title')} subtitle={t('delay.subtitle')} back />

      {saved ? (
        <Card
          style={{
            marginBottom: 12,
            backgroundColor: colors.successMuted,
            borderColor: colors.success,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Badge label={t('delay.saved')} tone="success" />
          </View>
          <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 6 }}>
            {t('sync.localOnly')}
          </Text>
        </Card>
      ) : null}

      {error ? (
        <View
          style={{
            backgroundColor: colors.dangerMuted,
            borderRadius: radii.md,
            padding: 12,
            marginBottom: 12,
          }}
        >
          <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text>
        </View>
      ) : null}

      <Card style={{ marginBottom: 12 }}>
        <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '600' }}>
          {t('home.fieldContext')}
        </Text>
        <Text style={{ color: colors.text, fontSize: 13, marginTop: 3 }}>
          {contextParts.length > 0 ? contextParts.join(' · ') : t('home.noFieldContext')}
        </Text>
      </Card>

      <TextField
        label={t('delay.subject')}
        value={subject}
        onChangeText={(value) => {
          setSubject(value);
          setSaved(false);
        }}
        placeholder={t('delay.subject')}
        maxLength={300}
        required
      />
      <TextField
        label={t('delay.details')}
        value={details}
        onChangeText={setDetails}
        placeholder={t('delay.details')}
        multiline
        numberOfLines={4}
        maxLength={10_000}
      />
      <SelectField
        label={t('delay.severity')}
        value={severity}
        options={severityOptions}
        onSelect={(value) => setSeverity(value ?? 'medium')}
        allowClear={false}
      />
      <TextField
        label={t('delay.expectedDate')}
        value={expectedDate}
        onChangeText={setExpectedDate}
        placeholder="YYYY-MM-DD"
        keyboardType="numbers-and-punctuation"
        hint={t('field.dateHint')}
      />

      <Button
        label={t('delay.submit')}
        icon="save"
        fullWidth
        loading={submitting}
        onPress={() => void submit()}
      />

      <Card style={{ marginTop: 12 }}>
        <Text style={{ color: colors.textMuted, fontSize: 12 }}>{t('delay.offlineNote')}</Text>
      </Card>

      <SectionTitle title={t('delay.recent')} />
      {recent.length === 0 ? (
        <EmptyState icon="schedule" title={t('delay.empty')} />
      ) : (
        recent.map((record) => {
          const dueDate = typeof record.data.dueDate === 'string' ? record.data.dueDate : null;
          const status = typeof record.data.status === 'string' ? record.data.status : '';
          return (
            <ListRow
              key={record.id}
              icon="schedule"
              title={recordTitle(ENTITY_CONFIGS.observations, record.data)}
              subtitle={[
                dueDate ? `${t('field.dueDate')}: ${formatDate(dueDate, locale)}` : null,
                status,
              ]
                .filter((part): part is string => Boolean(part))
                .join(' · ')}
              onPress={() => router.push(`/project/observations/${record.id}`)}
            />
          );
        })
      )}

      <View style={{ height: 24 }} />
    </Screen>
  );
}
