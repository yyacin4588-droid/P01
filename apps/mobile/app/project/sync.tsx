import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  AppHeader,
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingState,
  Screen,
  SectionTitle,
  confirmAction,
  type Tone,
} from '../../src/components/ui';
import type { MediaQueueItem } from '../../src/db/sqlite-store';
import { useI18n, type TranslationKey } from '../../src/i18n';
import { formatDateTime } from '../../src/lib/format';
import { useSync } from '../../src/sync/context';
import { useTheme } from '../../src/theme';
import type { OutboxOperation, SyncConflict } from '@p01/offline';
import type { SyncEntity } from '@p01/shared';

const ENTITY_KEYS: Partial<Record<SyncEntity, TranslationKey>> = {
  site_visit: 'entity.visits',
  observation: 'entity.observations',
  snag: 'entity.snags',
  quality_check: 'entity.quality',
  photo: 'capture.photo',
  video: 'capture.video',
  task: 'entity.tasks',
  building: 'field.building',
  floor: 'field.floor',
  zone: 'field.zone',
  room: 'field.room',
  lot: 'field.lot',
  document: 'module.plans',
  schedule_activity: 'module.planning',
  library_resource: 'module.library',
  meeting: 'entity.meetings',
};

function entityLabel(t: (key: TranslationKey) => string, entity: SyncEntity): string {
  const key = ENTITY_KEYS[entity];
  return key ? t(key) : entity;
}

const MEDIA_STATUS_KEYS: Readonly<Record<string, TranslationKey>> = {
  pending: 'capture.queued',
  uploading: 'capture.uploading',
  scanning: 'capture.scanning',
  queued: 'capture.queued',
  attached: 'capture.ready',
  failed: 'capture.failed',
};

const MEDIA_STATUS_TONE: Readonly<Record<string, Tone>> = {
  pending: 'neutral',
  uploading: 'info',
  scanning: 'info',
  queued: 'warning',
  attached: 'success',
  failed: 'danger',
};

function valueLabel(value: unknown): string {
  if (value === null || value === undefined) {
    return '—';
  }
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export default function SyncRoute() {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const {
    ready,
    syncing,
    online,
    lastSyncAt,
    lastError,
    summary,
    pendingCount,
    rejectedCount,
    conflicts,
    rejectedOperations,
    pendingOperations,
    mediaItems,
    syncNow,
    retryOperation,
    discardOperation,
    clearConflicts,
    purgeMedia,
  } = useSync();
  const [busyOperation, setBusyOperation] = useState<string | null>(null);
  const [purged, setPurged] = useState<string | null>(null);

  const mediaByStatus = useMemo(() => {
    const failed = mediaItems.filter((item) => item.status === 'failed').length;
    return { total: mediaItems.length, failed };
  }, [mediaItems]);

  const summaryLine = useMemo(() => {
    if (!summary) {
      return null;
    }
    return t('sync.summary', {
      created: summary.push.applied,
      updated: summary.push.unchanged,
      conflicts: summary.push.conflicts,
    });
  }, [summary, t]);

  const retry = useCallback(
    async (operation: OutboxOperation) => {
      setBusyOperation(operation.clientOperationId);
      try {
        await retryOperation(operation.clientOperationId);
      } finally {
        setBusyOperation(null);
      }
    },
    [retryOperation],
  );

  const discard = useCallback(
    (operation: OutboxOperation) => {
      confirmAction(
        t('sync.discard'),
        t('sync.discardConfirm'),
        t('sync.discard'),
        () => {
          setBusyOperation(operation.clientOperationId);
          void (async () => {
            try {
              await discardOperation(operation.clientOperationId);
            } finally {
              setBusyOperation(null);
            }
          })();
        },
        t('common.cancel'),
      );
    },
    [discardOperation, t],
  );

  const clear = useCallback(() => {
    confirmAction(
      t('sync.clearHistory'),
      t('sync.clearHistoryConfirm'),
      t('sync.clearHistory'),
      () => {
        void clearConflicts();
      },
      t('common.cancel'),
    );
  }, [clearConflicts, t]);

  const purge = useCallback(() => {
    confirmAction(
      t('sync.purgeMedia'),
      t('sync.purgeConfirm'),
      t('common.delete'),
      () => {
        void (async () => {
          const count = await purgeMedia();
          setPurged(
            count > 0
              ? t('settings.mediaPurged')
              : t('settings.noMedia'),
          );
        })();
      },
      t('common.cancel'),
    );
  }, [purgeMedia, t]);

  if (!ready) {
    return (
      <Screen>
        <AppHeader title={t('sync.title')} back />
        <LoadingState />
      </Screen>
    );
  }

  const operations: readonly OutboxOperation[] = [
    ...rejectedOperations,
    ...pendingOperations.filter(
      (operation) =>
        !rejectedOperations.some(
          (rejected) => rejected.clientOperationId === operation.clientOperationId,
        ),
    ),
  ];

  return (
    <Screen>
      <AppHeader title={t('sync.title')} subtitle={t('sync.subtitle')} back />

      <Card style={{ marginBottom: 12 }}>
        <View style={styles.row}>
          <Badge
            label={online ? t('sync.connectionOnline') : t('sync.connectionOffline')}
            tone={online ? 'success' : 'warning'}
          />
          <Badge
            label={`${t('sync.pendingOps')}: ${pendingCount}`}
            tone={pendingCount > 0 ? 'info' : 'neutral'}
          />
          <Badge
            label={`${t('sync.rejectedOps')}: ${rejectedCount}`}
            tone={rejectedCount > 0 ? 'danger' : 'neutral'}
          />
          <Badge
            label={`${t('sync.mediaQueue')}: ${mediaByStatus.total}`}
            tone={mediaByStatus.failed > 0 ? 'warning' : 'neutral'}
          />
        </View>
        <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 10 }}>
          {t('sync.lastSync')}:{' '}
          {lastSyncAt ? formatDateTime(lastSyncAt, locale) : t('sync.never')}
        </Text>
        {summaryLine ? (
          <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }}>
            {summaryLine}
          </Text>
        ) : null}
        {lastError ? (
          <Text style={{ color: colors.danger, fontSize: 12, marginTop: 6 }}>
            {t('sync.lastAttemptFailed')}
          </Text>
        ) : null}
        <Button
          label={t('sync.syncNow')}
          icon="sync"
          fullWidth
          loading={syncing}
          disabled={!online || syncing}
          style={{ marginTop: 12 }}
          onPress={() => void syncNow()}
        />
        {!online ? (
          <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 8 }}>
            {t('sync.offlineNote')}
          </Text>
        ) : null}
      </Card>

      {rejectedOperations.length > 0 ? (
        <>
          <SectionTitle
            title={t('sync.rejectedOps')}
            action={<Badge label={String(rejectedOperations.length)} tone="danger" />}
          />
          <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 8 }}>
            {t('sync.rejectedHint')}
          </Text>
          {rejectedOperations.map((operation) => (
            <OperationCard
              key={operation.clientOperationId}
              operation={operation}
              busy={busyOperation === operation.clientOperationId}
              onRetry={() => void retry(operation)}
              onDiscard={() => discard(operation)}
            />
          ))}
        </>
      ) : null}

      <SectionTitle
        title={t('sync.pendingOps')}
        action={<Badge label={String(pendingOperations.length)} />}
      />
      {operations.filter((operation) => operation.status === 'pending').length === 0 ? (
        <EmptyState icon="cloud-done" title={t('sync.noPending')} />
      ) : (
        operations
          .filter((operation) => operation.status === 'pending')
          .map((operation) => (
            <OperationCard
              key={operation.clientOperationId}
              operation={operation}
              busy={busyOperation === operation.clientOperationId}
              onRetry={() => void retry(operation)}
              onDiscard={() => discard(operation)}
            />
          ))
      )}

      <SectionTitle
        title={t('sync.conflicts')}
        action={
          conflicts.length > 0 ? (
            <Button
              label={t('sync.clearHistory')}
              size="sm"
              variant="ghost"
              onPress={clear}
            />
          ) : undefined
        }
      />
      {conflicts.length === 0 ? (
        <EmptyState icon="check-circle" title={t('sync.noConflicts')} />
      ) : (
        <>
          <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 8 }}>
            {t('sync.conflictHint')}
          </Text>
          {conflicts.map((conflict) => (
            <ConflictCard key={conflict.id} conflict={conflict} />
          ))}
        </>
      )}

      <SectionTitle
        title={t('sync.mediaQueue')}
        action={<Badge label={String(mediaByStatus.total)} />}
      />
      {mediaItems.length === 0 ? (
        <EmptyState icon="cloud-queue" title={t('capture.noMedia')} />
      ) : (
        <>
          {mediaItems.map((item) => (
            <MediaCard key={item.id} item={item} />
          ))}
          <Button
            label={t('sync.purgeMedia')}
            icon="delete-sweep"
            variant="secondary"
            fullWidth
            onPress={purge}
          />
          {purged ? (
            <Text style={{ color: colors.success, fontSize: 12, marginTop: 8 }}>
              {purged}
            </Text>
          ) : null}
        </>
      )}

      <Card
        style={{
          marginTop: 16,
          backgroundColor: colors.surfaceMuted,
          borderColor: colors.border,
        }}
      >
        <Text style={{ color: colors.textMuted, fontSize: 12 }}>{t('sync.localOnly')}</Text>
      </Card>

      <View style={{ height: 24 }} />
    </Screen>
  );
}

function OperationCard({
  operation,
  busy,
  onRetry,
  onDiscard,
}: {
  readonly operation: OutboxOperation;
  readonly busy: boolean;
  readonly onRetry: () => void;
  readonly onDiscard: () => void;
}) {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const entityName = entityLabel(t, operation.entity);
  const actionLabel =
    operation.action === 'create' ? t('sync.pendingCreate') : t('sync.pendingUpdate');
  return (
    <Card style={{ marginBottom: 8 }}>
      <View style={styles.row}>
        <Badge
          label={`${actionLabel} · ${entityName}`}
          tone={operation.status === 'rejected' ? 'danger' : 'info'}
        />
        <Badge
          label={`${t('sync.attempts')}: ${operation.attempts}`}
          tone="neutral"
        />
      </View>
      <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 6 }}>
        {formatDateTime(operation.clientUpdatedAt, locale)}
      </Text>
      {operation.lastError ? (
        <Text style={{ color: colors.danger, fontSize: 12, marginTop: 6 }}>
          {t('sync.lastError')}: {operation.lastError}
        </Text>
      ) : null}
      <View style={[styles.row, { marginTop: 10 }]}>
        <Button
          label={t('sync.retry')}
          size="sm"
          variant="secondary"
          loading={busy}
          onPress={onRetry}
        />
        <Button
          label={t('sync.discard')}
          size="sm"
          variant="ghost"
          disabled={busy}
          onPress={onDiscard}
        />
      </View>
    </Card>
  );
}

function ConflictCard({ conflict }: { readonly conflict: SyncConflict }) {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  return (
    <Card style={{ marginBottom: 8 }}>
      <View style={styles.row}>
        <Badge
          label={`${entityLabel(t, conflict.entity)} · ${conflict.field}`}
          tone="warning"
        />
        <Badge label={t('sync.serverWins')} tone="info" />
      </View>
      <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 6 }}>
        {formatDateTime(conflict.detectedAt, locale)}
      </Text>
      <View style={{ marginTop: 8, gap: 4 }}>
        <Text style={{ color: colors.textMuted, fontSize: 12 }}>
          {t('sync.clientValue')}:{' '}
          <Text style={{ color: colors.text }}>{valueLabel(conflict.clientValue)}</Text>
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: 12 }}>
          {t('sync.serverValue')}:{' '}
          <Text style={{ color: colors.text }}>{valueLabel(conflict.serverValue)}</Text>
        </Text>
      </View>
    </Card>
  );
}

function MediaCard({ item }: { readonly item: MediaQueueItem }) {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const statusKey = MEDIA_STATUS_KEYS[item.status];
  return (
    <Card style={{ marginBottom: 8 }}>
      <View style={styles.row}>
        <Badge
          label={item.kind === 'photo' ? t('capture.photo') : t('capture.video')}
          tone="neutral"
        />
        {statusKey ? (
          <Badge
            label={t(statusKey)}
            tone={MEDIA_STATUS_TONE[item.status] ?? 'neutral'}
          />
        ) : null}
      </View>
      <Text style={{ color: colors.text, fontSize: 13, marginTop: 6 }} numberOfLines={1}>
        {item.caption ?? item.originalName}
      </Text>
      <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 3 }}>
        {formatDateTime(item.takenAt ?? item.createdAt, locale)} ·{' '}
        {t('sync.attempts')}: {item.attempts}
      </Text>
      {item.lastError ? (
        <Text style={{ color: colors.danger, fontSize: 11, marginTop: 4 }}>
          {item.lastError}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
});
