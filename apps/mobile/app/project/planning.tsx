import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../src/components/text';
import { usePermissions } from '../../src/auth/permissions';
import {
  AppHeader,
  Badge,
  Card,
  Chip,
  EmptyState,
  ListRow,
  LoadingState,
  Screen,
  SearchBar,
  SectionTitle,
} from '../../src/components/ui';
import { useI18n, type TranslationKey } from '../../src/i18n';
import { formatDate } from '../../src/lib/format';
import { statusTone } from '../../src/lib/entities';
import { useEntityRecords } from '../../src/sync/context';
import { useTheme } from '../../src/theme';

const STATUS_KEYS: Readonly<Record<string, TranslationKey>> = {
  not_started: 'planning.status.not_started',
  in_progress: 'planning.status.in_progress',
  completed: 'planning.status.completed',
  delayed: 'planning.status.delayed',
  cancelled: 'planning.status.cancelled',
};

const STATUS_OPTIONS: readonly TranslationKey[] = [
  'planning.status.not_started',
  'planning.status.in_progress',
  'planning.status.completed',
  'planning.status.delayed',
  'planning.status.cancelled',
];

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function progressOf(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.min(100, value));
  }
  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value);
    if (Number.isFinite(parsed)) {
      return Math.max(0, Math.min(100, parsed));
    }
  }
  return 0;
}

function nameMap(
  records: readonly { readonly id: string; readonly data: Readonly<Record<string, unknown>> }[],
): ReadonlyMap<string, string> {
  return new Map(
    records.map((record) => [
      record.id,
      text(record.data.name) || text(record.data.code) || record.id,
    ]),
  );
}

export default function PlanningRoute() {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const { can } = usePermissions();
  const activities = useEntityRecords('schedule_activity');
  const lots = useEntityRecords('lot');
  const buildings = useEntityRecords('building');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');

  const lotNames = useMemo(() => nameMap(lots.records), [lots.records]);
  const buildingNames = useMemo(() => nameMap(buildings.records), [buildings.records]);

  const visible = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return activities.records
      .filter((record) => record.deletedAt === null)
      .filter((record) => status.length === 0 || record.data.status === status)
      .filter((record) => {
        if (query.length === 0) {
          return true;
        }
        return [text(record.data.name), text(record.data.code)]
          .join(' ')
          .toLocaleLowerCase()
          .includes(query);
      })
      .sort((left, right) => {
        const byDate = text(left.data.startDate).localeCompare(text(right.data.startDate));
        return byDate !== 0
          ? byDate
          : text(left.data.name).localeCompare(text(right.data.name), locale);
      });
  }, [activities.records, locale, search, status]);

  const summary = useMemo(() => {
    const rows = activities.records.filter((record) => record.deletedAt === null);
    const completed = rows.filter((record) => record.data.status === 'completed').length;
    const delayed = rows.filter((record) => record.data.status === 'delayed').length;
    const average =
      rows.length === 0
        ? 0
        : Math.round(
            rows.reduce((total, record) => total + progressOf(record.data.progress), 0) /
              rows.length,
          );
    return { total: rows.length, completed, delayed, average };
  }, [activities.records]);

  if (!can('schedule:read')) {
    return (
      <Screen>
        <AppHeader title={t('planning.title')} back />
        <EmptyState icon="lock" title={t('common.permissionDenied')} />
      </Screen>
    );
  }

  return (
    <Screen>
      <AppHeader title={t('planning.title')} subtitle={t('planning.subtitle')} back />

      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        <SummaryTile
          label={t('planning.progress')}
          value={`${summary.average}%`}
          tone={colors.primary}
        />
        <SummaryTile
          label={t('planning.status.completed')}
          value={String(summary.completed)}
          tone={colors.success}
        />
        <SummaryTile
          label={t('planning.overdue')}
          value={String(summary.delayed)}
          tone={colors.danger}
        />
      </View>

      <SearchBar value={search} onChangeText={setSearch} placeholder={t('common.search')} />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        <Chip
          label={t('entity.allStatuses')}
          selected={status === ''}
          onPress={() => setStatus('')}
        />
        {STATUS_OPTIONS.map((key) => {
          const value = Object.entries(STATUS_KEYS).find(([, label]) => label === key)?.[0] ?? key;
          return (
            <Chip
              key={key}
              label={t(key)}
              selected={status === value}
              onPress={() => setStatus(value)}
            />
          );
        })}
      </ScrollView>

      {activities.loading ? (
        <LoadingState />
      ) : visible.length === 0 ? (
        <EmptyState
          icon="timeline"
          title={t('planning.empty')}
          body={
            search.length > 0 || status.length > 0
              ? t('common.noResults')
              : t('planning.offlineNote')
          }
        />
      ) : (
        <>
          <SectionTitle
            title={t('planning.title')}
            action={<Badge label={String(visible.length)} />}
          />
          {visible.map((record) => {
            const progress = progressOf(record.data.progress);
            const statusValue = text(record.data.status);
            const statusKey = STATUS_KEYS[statusValue];
            const lotName = lotNames.get(text(record.data.lotId)) ?? null;
            const buildingName = buildingNames.get(text(record.data.buildingId)) ?? null;
            const milestone = record.data.isMilestone === true;
            return (
              <ListRow
                key={record.id}
                icon={milestone ? 'flag' : 'timeline'}
                title={text(record.data.name) || text(record.data.code) || t('planning.title')}
                subtitle={[
                  text(record.data.code),
                  buildingName,
                  lotName,
                  `${formatDate(text(record.data.startDate), locale)} → ${formatDate(
                    text(record.data.endDate),
                    locale,
                  )}`,
                ]
                  .filter((part): part is string => Boolean(part))
                  .join(' · ')}
                badge={
                  <View style={{ gap: 6 }}>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {statusKey ? (
                        <Badge label={t(statusKey)} tone={statusTone(statusValue)} />
                      ) : null}
                      {milestone ? <Badge label={t('planning.milestone')} tone="info" /> : null}
                      <Badge
                        label={`${progress}%`}
                        tone={progress >= 100 ? 'success' : 'neutral'}
                      />
                    </View>
                    <View
                      style={{
                        height: 6,
                        borderRadius: 3,
                        backgroundColor: colors.surfaceMuted,
                        overflow: 'hidden',
                      }}
                    >
                      <View
                        style={{
                          width: `${progress}%`,
                          height: 6,
                          borderRadius: 3,
                          backgroundColor:
                            statusValue === 'delayed' ? colors.danger : colors.primary,
                        }}
                      />
                    </View>
                  </View>
                }
              />
            );
          })}
          <Card style={{ marginTop: 8 }}>
            <Text style={{ color: colors.textMuted, fontSize: 12 }}>
              {t('planning.offlineNote')}
            </Text>
          </Card>
        </>
      )}

      <View style={{ height: 24 }} />
    </Screen>
  );
}

function SummaryTile({
  label,
  value,
  tone,
}: {
  readonly label: string;
  readonly value: string;
  readonly tone: string;
}) {
  const { colors, radii } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.surface,
        borderRadius: radii.lg,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
        padding: 12,
        gap: 2,
      }}
    >
      <Text style={{ color: tone, fontSize: 20, fontWeight: '800' }}>{value}</Text>
      <Text style={{ color: colors.textMuted, fontSize: 11 }} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { gap: 8, paddingBottom: 12, paddingHorizontal: 1 },
});
