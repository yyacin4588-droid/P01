import {
  SYNC_READ_PERMISSIONS,
  SYNC_UPDATE_PERMISSIONS,
  type SyncPushableEntity,
} from '@p01/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Text } from '../../../src/components/text';
import { usePermissions } from '../../../src/auth/permissions';
import { EntityForm } from '../../../src/components/entity-form';
import {
  AppHeader,
  Badge,
  Button,
  Card,
  EmptyState,
  KeyValueRow,
  LoadingState,
  Screen,
  SectionTitle,
} from '../../../src/components/ui';
import { useI18n, type TranslationKey } from '../../../src/i18n';
import { displayFieldValue } from '../../../src/lib/display';
import {
  ENTITY_CONFIGS,
  fieldLabel,
  fromFormValues,
  isEntityKey,
  isPushable,
  labelForOption,
  nextSnagStatuses,
  recordTitle,
  statusTone,
  type EntityKey,
} from '../../../src/lib/entities';
import {
  useEntityRecords,
  useLocalRecord,
  useSync,
  syncErrorCode,
} from '../../../src/sync/context';
import { useTheme } from '../../../src/theme';

export default function EntityDetailRoute() {
  const { entity, id } = useLocalSearchParams<{ entity: string; id: string }>();
  if (!isEntityKey(entity) || typeof id !== 'string' || id.length === 0) {
    return <InvalidEntity />;
  }
  return <EntityDetail entity={entity} id={id} />;
}

function InvalidEntity() {
  const { t } = useI18n();
  return (
    <Screen>
      <AppHeader title={t('common.notFound')} back />
      <EmptyState icon="search-off" title={t('common.notFound')} />
    </Screen>
  );
}

function EntityDetail({ entity, id }: { readonly entity: EntityKey; readonly id: string }) {
  const config = ENTITY_CONFIGS[entity];
  const { colors, radii } = useTheme();
  const { t, locale } = useI18n();
  const router = useRouter();
  const { can } = usePermissions();
  const { updateRecord, mediaItems } = useSync();
  const { record, loading } = useLocalRecord(config.entity, id);
  const members = useEntityRecords('member');
  const visits = useEntityRecords('site_visit');
  const observations = useEntityRecords('observation');
  const buildings = useEntityRecords('building');
  const floors = useEntityRecords('floor');
  const zones = useEntityRecords('zone');
  const rooms = useEntityRecords('room');
  const lots = useEntityRecords('lot');
  const [editing, setEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resolveReference = useMemo(() => {
    const memberById = new Map(
      members.records.map((row) => [
        String(row.data.userId ?? row.id),
        String(row.data.name ?? row.data.email ?? row.id),
      ]),
    );
    const visitById = new Map(
      visits.records.map((row) => [row.id, recordTitle(ENTITY_CONFIGS.visits, row.data)]),
    );
    const observationById = new Map(
      observations.records.map((row) => [
        row.id,
        recordTitle(ENTITY_CONFIGS.observations, row.data),
      ]),
    );
    const hierarchy = new Map<string, string>();
    for (const row of buildings.records) {
      hierarchy.set(row.id, String(row.data.name ?? row.data.code ?? row.id));
    }
    for (const row of floors.records) {
      hierarchy.set(row.id, String(row.data.name ?? row.data.code ?? row.id));
    }
    for (const row of zones.records) {
      hierarchy.set(row.id, String(row.data.name ?? row.data.code ?? row.id));
    }
    for (const row of rooms.records) {
      hierarchy.set(row.id, String(row.data.name ?? row.data.code ?? row.id));
    }
    for (const row of lots.records) {
      hierarchy.set(row.id, String(row.data.name ?? row.data.code ?? row.id));
    }
    return (key: string, value: string): string | null => {
      if (key === 'assignedTo') {
        return memberById.get(value) ?? null;
      }
      if (key === 'visitId') {
        return visitById.get(value) ?? null;
      }
      if (key === 'observationId') {
        return observationById.get(value) ?? null;
      }
      return hierarchy.get(value) ?? null;
    };
  }, [
    buildings.records,
    floors.records,
    lots.records,
    members.records,
    observations.records,
    rooms.records,
    visits.records,
    zones.records,
  ]);

  const hasProof = mediaItems.some(
    (item) =>
      item.parentField === 'snagId' &&
      item.parentId === id &&
      item.role === 'proof' &&
      item.status === 'attached',
  );

  if (!can(SYNC_READ_PERMISSIONS[config.entity])) {
    return (
      <Screen>
        <AppHeader title={t(config.listTitle)} back />
        <EmptyState icon="lock" title={t('common.permissionDenied')} />
      </Screen>
    );
  }

  if (loading) {
    return (
      <Screen>
        <AppHeader title={t(config.listTitle)} back />
        <LoadingState />
      </Screen>
    );
  }

  if (!record || record.deletedAt !== null) {
    return (
      <Screen>
        <AppHeader title={t(config.listTitle)} back />
        <EmptyState icon="search-off" title={t('common.notFound')} />
      </Screen>
    );
  }

  const data = record.data;
  const title = recordTitle(config, data) || t(config.singular);
  const reference = config.referenceField ? data[config.referenceField] : null;
  const statusValue = config.statusField ? data[config.statusField] : null;
  const statusLabel = labelForOption(config.statusOptions, statusValue);
  const resultValue = config.resultField ? data[config.resultField] : null;
  const resultLabel = labelForOption(config.resultOptions, resultValue);
  const canUpdate =
    config.updatable &&
    isPushable(config.entity) &&
    can(SYNC_UPDATE_PERMISSIONS[config.entity as SyncPushableEntity]);
  const transitions = entity === 'snags' ? nextSnagStatuses(statusValue, hasProof) : [];

  const save = async (values: Readonly<Record<string, string>>) => {
    setSubmitting(true);
    setError(null);
    try {
      const payload = fromFormValues(config, values, 'update');
      await updateRecord(config.entity as SyncPushableEntity, id, payload);
      setEditing(false);
    } catch (caught) {
      const code = syncErrorCode(caught);
      const key = `errors.${code}` as TranslationKey;
      setError(t(key) === key ? t('entity.updateFailed') : t(key));
    } finally {
      setSubmitting(false);
    }
  };

  const transition = async (next: string) => {
    if (next === 'closed' && !hasProof) {
      setError(t('entity.proofMissing'));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await updateRecord('snag', id, { status: next });
    } catch (caught) {
      const code = syncErrorCode(caught);
      const key = `errors.${code}` as TranslationKey;
      setError(t(key) === key ? t('entity.updateFailed') : t(key));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen>
      <AppHeader
        title={title}
        subtitle={typeof reference === 'string' ? reference : t(config.listTitle)}
        back
        right={
          canUpdate && !editing ? (
            <Button
              label={t('common.edit')}
              icon="edit"
              size="sm"
              variant="secondary"
              onPress={() => setEditing(true)}
            />
          ) : undefined
        }
      />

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
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {statusLabel ? <Badge label={t(statusLabel)} tone={statusTone(statusValue)} /> : null}
          {resultLabel ? <Badge label={t(resultLabel)} tone={statusTone(resultValue)} /> : null}
          <Badge
            label={
              record.syncState === 'pending'
                ? t('common.pending')
                : record.syncState === 'rejected'
                  ? t('common.rejected')
                  : t('common.synced')
            }
            tone={
              record.syncState === 'pending'
                ? 'warning'
                : record.syncState === 'rejected'
                  ? 'danger'
                  : 'success'
            }
          />
        </View>
        <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 10 }}>
          {t('sync.localOnly')}
        </Text>
      </Card>

      {editing ? (
        <EntityForm
          config={config}
          mode="update"
          initial={data}
          submitting={submitting}
          onSubmit={(values) => {
            void save(values);
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <>
          <Card>
            {config.detailFields.map((key) => (
              <KeyValueRow
                key={key}
                label={t(fieldLabel(config, key))}
                value={displayFieldValue(key, data[key], {
                  config,
                  t,
                  locale,
                  resolveReference,
                })}
              />
            ))}
          </Card>

          {entity === 'snags' ? (
            <>
              <SectionTitle title={t('entity.transition')} />
              <Card>
                {hasProof ? null : (
                  <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 10 }}>
                    {t('entity.proofPhoto')}
                  </Text>
                )}
                {transitions.length === 0 ? (
                  <Text style={{ color: colors.textMuted, fontSize: 13 }}>
                    {t('entity.noTransitions')}
                  </Text>
                ) : (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {transitions.map((option) => (
                      <Button
                        key={option.value}
                        label={t(option.label)}
                        size="sm"
                        variant={option.value === 'closed' ? 'primary' : 'secondary'}
                        disabled={submitting}
                        onPress={() => {
                          void transition(option.value);
                        }}
                      />
                    ))}
                  </View>
                )}
                <Button
                  label={t('snags.attachProof')}
                  icon="photo-camera"
                  size="sm"
                  variant="secondary"
                  style={{ marginTop: 10 }}
                  onPress={() =>
                    router.push(`/project/capture?parentType=snag&parentId=${id}&role=proof`)
                  }
                />
              </Card>
            </>
          ) : null}
        </>
      )}

      <View style={{ height: 24 }} />
    </Screen>
  );
}
