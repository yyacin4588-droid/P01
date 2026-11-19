import { MaterialIcons } from '@expo/vector-icons';
import {
  SYNC_CREATE_PERMISSIONS,
  SYNC_READ_PERMISSIONS,
  type SyncPushableEntity,
} from '@p01/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../src/components/text';
import { usePermissions } from '../../../src/auth/permissions';
import {
  AppHeader,
  Badge,
  Button,
  Chip,
  EmptyState,
  ListRow,
  LoadingState,
  Screen,
  SearchBar,
  type IconName,
} from '../../../src/components/ui';
import { useI18n } from '../../../src/i18n';
import {
  ENTITY_CONFIGS,
  isEntityKey,
  isPushable,
  labelForOption,
  recordMatches,
  recordTitle,
  sortRecords,
  statusTone,
  type EntityKey,
} from '../../../src/lib/entities';
import { formatDate, formatDateTime } from '../../../src/lib/format';
import { useEntityRecords } from '../../../src/sync/context';
import { useTheme } from '../../../src/theme';

const DATE_TIME_FIELDS = new Set(['createdAt', 'scheduledAt', 'updatedAt']);

export default function EntityListRoute() {
  const { entity } = useLocalSearchParams<{ entity: string }>();
  if (!isEntityKey(entity)) {
    return <UnknownEntity />;
  }
  return <EntityList entity={entity} />;
}

function UnknownEntity() {
  const { t } = useI18n();
  return (
    <Screen>
      <AppHeader title={t('common.notFound')} back />
      <EmptyState icon="search-off" title={t('common.notFound')} body={t('common.noResults')} />
    </Screen>
  );
}

function EntityList({ entity }: { readonly entity: EntityKey }) {
  const config = ENTITY_CONFIGS[entity];
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const router = useRouter();
  const { can } = usePermissions();
  const { records, loading } = useEntityRecords(config.entity);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>('');

  const readPermission = SYNC_READ_PERMISSIONS[config.entity];
  const createPermission = isPushable(config.entity)
    ? SYNC_CREATE_PERMISSIONS[config.entity as SyncPushableEntity]
    : null;
  const canCreate = config.creatable && createPermission !== null && can(createPermission);

  const visible = useMemo(
    () =>
      sortRecords(
        config,
        records
          .filter((record) => record.deletedAt === null)
          .filter((record) => recordMatches(config, record.data, search))
          .filter(
            (record) => status.length === 0 || record.data[config.statusField ?? ''] === status,
          )
          .map((record) => ({
            id: record.id,
            data: record.data,
            syncState: record.syncState,
            updatedAt: record.localUpdatedAt,
          })),
      ),
    [config, records, search, status],
  );

  if (!can(readPermission)) {
    return (
      <Screen>
        <AppHeader title={t(config.listTitle)} back />
        <EmptyState icon="lock" title={t('common.permissionDenied')} />
      </Screen>
    );
  }

  const filters = config.statusField ? config.statusOptions : [];

  return (
    <Screen>
      <AppHeader
        title={t(config.listTitle)}
        subtitle={t('entity.listCount', { count: visible.length })}
        back
        right={
          canCreate ? (
            <Button
              label={t('common.create')}
              icon="add"
              size="sm"
              onPress={() => router.push(`/project/${entity}/new`)}
            />
          ) : undefined
        }
      />

      {config.creatable ? null : (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: colors.surfaceMuted,
            borderRadius: 10,
            padding: 10,
            marginBottom: 12,
          }}
        >
          <MaterialIcons name="lock-outline" size={16} color={colors.textMuted} />
          <Text style={{ color: colors.textMuted, fontSize: 12, flex: 1 }}>
            {t('entity.readOnly')}
          </Text>
        </View>
      )}

      <SearchBar value={search} onChangeText={setSearch} placeholder={t('common.search')} />

      {filters.length > 0 ? (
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
          {filters.map((option) => (
            <Chip
              key={option.value}
              label={t(option.label)}
              selected={status === option.value}
              onPress={() => setStatus(option.value)}
            />
          ))}
        </ScrollView>
      ) : null}

      {loading ? (
        <LoadingState />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={config.icon as IconName}
          title={t(config.empty)}
          body={search.length > 0 || status.length > 0 ? t('common.noResults') : null}
          action={
            canCreate ? (
              <Button
                label={t(config.newTitle)}
                icon="add"
                onPress={() => router.push(`/project/${entity}/new`)}
              />
            ) : null
          }
        />
      ) : (
        <View>
          {visible.map((record) => {
            const title = recordTitle(config, record.data) || t(config.singular);
            const reference = config.referenceField ? record.data[config.referenceField] : null;
            const dateValue = config.dateField ? record.data[config.dateField] : null;
            const dateText =
              typeof dateValue === 'string'
                ? config.dateField && DATE_TIME_FIELDS.has(config.dateField)
                  ? formatDateTime(dateValue, locale)
                  : formatDate(dateValue, locale)
                : null;
            const statusValue = config.statusField ? record.data[config.statusField] : null;
            const statusLabel = labelForOption(config.statusOptions, statusValue);
            const resultValue = config.resultField ? record.data[config.resultField] : null;
            const resultLabel = labelForOption(config.resultOptions, resultValue);
            return (
              <ListRow
                key={record.id}
                icon={config.icon as IconName}
                title={title}
                subtitle={[typeof reference === 'string' ? reference : null, dateText]
                  .filter((part): part is string => Boolean(part))
                  .join(' · ')}
                badge={
                  <View style={styles.badges}>
                    {statusLabel ? (
                      <Badge label={t(statusLabel)} tone={statusTone(statusValue)} />
                    ) : null}
                    {resultLabel ? (
                      <Badge label={t(resultLabel)} tone={statusTone(resultValue)} />
                    ) : null}
                    {record.syncState !== 'synced' ? (
                      <Badge
                        label={
                          record.syncState === 'pending'
                            ? t('common.pending')
                            : t('common.rejected')
                        }
                        tone={record.syncState === 'pending' ? 'warning' : 'danger'}
                      />
                    ) : null}
                  </View>
                }
                onPress={() => router.push(`/project/${entity}/${record.id}`)}
              />
            );
          })}
        </View>
      )}

      <View style={{ height: 24 }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { gap: 8, paddingBottom: 12, paddingHorizontal: 1 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
