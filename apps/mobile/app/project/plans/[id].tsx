import { useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useState } from 'react';
import { Image, Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../src/components/text';
import { useAuth } from '../../../src/auth/context';
import { usePermissions } from '../../../src/auth/permissions';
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
  confirmAction,
} from '../../../src/components/ui';
import type { CachedFile } from '../../../src/db/sqlite-store';
import { cachePlanFile, removeCachedPlan } from '../../../src/files/cache';
import { useI18n, type TranslationKey } from '../../../src/i18n';
import { formatDate, formatDateTime } from '../../../src/lib/format';
import { useLocalRecord, useSync } from '../../../src/sync/context';
import { useTheme } from '../../../src/theme';
import { useWorkspace } from '../../../src/workspace/context';

const PLAN_STATUS_KEYS: Readonly<Record<string, TranslationKey>> = {
  draft: 'plans.status.draft',
  in_review: 'plans.status.in_review',
  approved: 'plans.status.approved',
  rejected: 'plans.status.rejected',
  superseded: 'plans.status.superseded',
  archived: 'plans.status.archived',
};

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export default function PlanDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  if (typeof id !== 'string' || id.length === 0) {
    return <MissingPlan />;
  }
  return <PlanDetail id={id} />;
}

function MissingPlan() {
  const { t } = useI18n();
  return (
    <Screen>
      <AppHeader title={t('plans.title')} back />
      <EmptyState icon="search-off" title={t('common.notFound')} />
    </Screen>
  );
}

function PlanDetail({ id }: { readonly id: string }) {
  const { colors, radii } = useTheme();
  const { t, locale } = useI18n();
  const { can } = usePermissions();
  const { client: api } = useAuth();
  const { tenantId, project } = useWorkspace();
  const { store, revision, online } = useSync();
  const { record, loading } = useLocalRecord('document', id);
  const [cachedFile, setCachedFile] = useState<CachedFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileId = record ? text(record.data.fileId) : '';

  const loadCached = useCallback(async () => {
    if (!store || fileId.length === 0) {
      setCachedFile(null);
      return;
    }
    setCachedFile(await store.getCachedFile(fileId));
  }, [fileId, store]);

  useEffect(() => {
    void loadCached();
  }, [loadCached, revision]);

  if (!can('document:read')) {
    return (
      <Screen>
        <AppHeader title={t('plans.title')} back />
        <EmptyState icon="lock" title={t('common.permissionDenied')} />
      </Screen>
    );
  }

  if (loading) {
    return (
      <Screen>
        <AppHeader title={t('plans.title')} back />
        <LoadingState />
      </Screen>
    );
  }

  if (!record || record.deletedAt !== null) {
    return <MissingPlan />;
  }

  const title = text(record.data.title) || text(record.data.code) || t('plans.title');
  const status = text(record.data.status);
  const statusKey = PLAN_STATUS_KEYS[status];
  const contentType = cachedFile?.contentType ?? '';
  const isImage = contentType.startsWith('image/');

  const download = async () => {
    if (!store || !tenantId || !project || fileId.length === 0) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await cachePlanFile(store, api, tenantId, project.id, fileId, title);
      await loadCached();
    } catch {
      setError(t('plans.downloadFailed'));
    } finally {
      setBusy(false);
    }
  };

  const open = async () => {
    if (!cachedFile) {
      return;
    }
    setError(null);
    try {
      if (Platform.OS === 'web') {
        await Linking.openURL(cachedFile.localUri);
        return;
      }
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        setError(t('plans.unavailable'));
        return;
      }
      await Sharing.shareAsync(cachedFile.localUri, {
        mimeType: cachedFile.contentType,
        dialogTitle: title,
        UTI: cachedFile.contentType === 'application/pdf' ? 'com.adobe.pdf' : undefined,
      });
    } catch {
      setError(t('plans.unavailable'));
    }
  };

  const remove = () => {
    if (!store || fileId.length === 0) {
      return;
    }
    confirmAction(
      t('plans.remove'),
      t('plans.removeConfirm'),
      t('common.remove'),
      () => {
        setBusy(true);
        void (async () => {
          try {
            await removeCachedPlan(store, fileId);
            await loadCached();
          } finally {
            setBusy(false);
          }
        })();
      },
      t('common.cancel'),
    );
  };

  return (
    <Screen>
      <AppHeader title={title} subtitle={text(record.data.code) || t('plans.title')} back />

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
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
          {statusKey ? (
            <Badge
              label={t(statusKey)}
              tone={status === 'approved' ? 'success' : status === 'rejected' ? 'danger' : 'info'}
            />
          ) : null}
          {cachedFile ? (
            <Badge label={t('plans.downloaded')} tone="success" />
          ) : (
            <Badge label={t('plans.unavailable')} tone="warning" />
          )}
        </View>
        <KeyValueRow label={t('plans.revision')} value={text(record.data.revision) || '—'} />
        <KeyValueRow label={t('common.status')} value={statusKey ? t(statusKey) : status || '—'} />
        <KeyValueRow
          label={t('field.date')}
          value={
            text(record.data.issuedAt).length > 0
              ? formatDate(text(record.data.issuedAt), locale)
              : '—'
          }
        />
        <KeyValueRow
          label={t('common.details')}
          value={formatDateTime(record.localUpdatedAt, locale)}
        />
      </Card>

      {cachedFile ? (
        <>
          <SectionTitle title={t('plans.open')} />
          {isImage ? (
            <Card style={{ padding: 0, overflow: 'hidden', marginBottom: 12 }}>
              <ScrollView
                maximumZoomScale={4}
                minimumZoomScale={1}
                contentContainerStyle={styles.imageContainer}
              >
                <Image
                  source={{ uri: cachedFile.localUri }}
                  style={styles.image}
                  resizeMode="contain"
                  accessibilityLabel={title}
                />
              </ScrollView>
              <Text style={{ color: colors.textMuted, fontSize: 11, padding: 10 }}>
                {t('plans.imageHint')}
              </Text>
            </Card>
          ) : (
            <Card style={{ marginBottom: 12 }}>
              <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>
                {cachedFile.name}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }}>
                {cachedFile.contentType} · {formatDateTime(cachedFile.downloadedAt, locale)}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 8 }}>
                {t('plans.pdfHint')}
              </Text>
              <Button
                label={t('plans.open')}
                icon="open-in-new"
                style={{ marginTop: 12 }}
                onPress={() => void open()}
              />
            </Card>
          )}

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {isImage ? (
              <Button
                label={t('plans.share')}
                icon="share"
                variant="secondary"
                onPress={() => void open()}
              />
            ) : null}
            <Button
              label={t('plans.remove')}
              icon="delete-outline"
              variant="secondary"
              disabled={busy}
              onPress={remove}
            />
          </View>
        </>
      ) : (
        <>
          <EmptyState
            icon="cloud-download"
            title={t('plans.unavailable')}
            body={online ? t('plans.cacheHint') : t('sync.offlineNote')}
            action={
              fileId.length > 0 ? (
                <Button
                  label={t('plans.download')}
                  icon="download"
                  loading={busy}
                  disabled={!online || busy}
                  onPress={() => void download()}
                />
              ) : (
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                  {t('plans.fileMissing')}
                </Text>
              )
            }
          />
        </>
      )}

      <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 16 }}>
        {t('plans.cacheHint')}
      </Text>

      <View style={{ height: 24 }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  imageContainer: {
    minHeight: 280,
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: '100%',
    height: 360,
  },
});
