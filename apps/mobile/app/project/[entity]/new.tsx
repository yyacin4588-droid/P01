import { SYNC_CREATE_PERMISSIONS, type SyncPushableEntity } from '@p01/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '../../../src/components/text';
import { usePermissions } from '../../../src/auth/permissions';
import { EntityForm } from '../../../src/components/entity-form';
import { AppHeader, EmptyState, Screen } from '../../../src/components/ui';
import { useI18n, type TranslationKey } from '../../../src/i18n';
import {
  ENTITY_CONFIGS,
  fromFormValues,
  isEntityKey,
  isPushable,
  type EntityKey,
} from '../../../src/lib/entities';
import { useSync, syncErrorCode } from '../../../src/sync/context';
import { useTheme } from '../../../src/theme';
import { useWorkspace } from '../../../src/workspace/context';

export default function NewEntityRoute() {
  const { entity } = useLocalSearchParams<{ entity: string }>();
  if (!isEntityKey(entity)) {
    return <InvalidEntity />;
  }
  return <NewEntity entity={entity} />;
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

function NewEntity({ entity }: { readonly entity: EntityKey }) {
  const config = ENTITY_CONFIGS[entity];
  const { colors } = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const { can } = usePermissions();
  const { createRecord } = useSync();
  const { fieldContext } = useWorkspace();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allowed =
    config.creatable &&
    isPushable(config.entity) &&
    can(SYNC_CREATE_PERMISSIONS[config.entity as SyncPushableEntity]);

  if (!allowed) {
    return (
      <Screen>
        <AppHeader title={t(config.newTitle)} back />
        <EmptyState
          icon="lock"
          title={t('common.permissionDenied')}
          body={config.creatable ? null : t('entity.readOnly')}
        />
      </Screen>
    );
  }

  const submit = async (values: Readonly<Record<string, string>>) => {
    setSubmitting(true);
    setError(null);
    try {
      const payload = fromFormValues(config, values, 'create', {
        buildingId: fieldContext.buildingId,
        floorId: fieldContext.floorId,
        zoneId: fieldContext.zoneId,
        roomId: fieldContext.roomId,
        lotId: fieldContext.lotId,
      });
      const record = await createRecord(config.entity as SyncPushableEntity, payload);
      router.replace(`/project/${entity}/${record.id}`);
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
      <AppHeader title={t(config.newTitle)} subtitle={t('sync.localOnly')} back />
      {error ? (
        <View
          style={{
            backgroundColor: colors.dangerMuted,
            borderRadius: 10,
            padding: 12,
            marginBottom: 12,
          }}
        >
          <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text>
        </View>
      ) : null}
      <EntityForm
        config={config}
        mode="create"
        submitting={submitting}
        onSubmit={(values) => {
          void submit(values);
        }}
        onCancel={() => router.back()}
      />
      <View style={{ height: 24 }} />
    </Screen>
  );
}
