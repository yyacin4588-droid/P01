import { MaterialIcons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { Text } from './text';
import { useI18n } from '../i18n';
import { formatDateTime } from '../lib/format';
import { useSync } from '../sync/context';
import { useTheme } from '../theme';

export function SyncBanner() {
  const { colors, radii } = useTheme();
  const { t, locale } = useI18n();
  const { online, syncing, pendingCount, lastError, lastSyncAt, syncNow } = useSync();
  const offline = !online || lastError === 'NETWORK';
  const tone = offline ? colors.warning : pendingCount > 0 ? colors.info : colors.success;
  const background = offline
    ? colors.warningMuted
    : pendingCount > 0
      ? colors.infoMuted
      : colors.successMuted;
  const message = syncing
    ? t('common.syncing')
    : offline
      ? t('home.offlineNotice')
      : pendingCount > 0
        ? t('home.syncPendingCount', { count: pendingCount })
        : t('home.allSynced');
  return (
    <Pressable
      onPress={() => {
        void syncNow();
      }}
      accessibilityRole="button"
      accessibilityLabel={message}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: pressed ? colors.surfaceMuted : background,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: radii.md,
        paddingHorizontal: 12,
        paddingVertical: 10,
        marginBottom: 12,
      })}
    >
      <MaterialIcons
        name={
          syncing
            ? 'sync'
            : offline
              ? 'cloud-off'
              : pendingCount > 0
                ? 'cloud-upload'
                : 'cloud-done'
        }
        size={20}
        color={tone}
      />
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontSize: 12.5, fontWeight: '600' }} numberOfLines={2}>
          {message}
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 1 }}>
          {lastSyncAt
            ? `${t('home.lastSync')}: ${formatDateTime(lastSyncAt, locale)}`
            : t('home.neverSynced')}
        </Text>
      </View>
      {!syncing ? <MaterialIcons name="chevron-right" size={20} color={colors.textMuted} /> : null}
    </Pressable>
  );
}

export function SyncStatusPill() {
  const { colors, radii } = useTheme();
  const { t } = useI18n();
  const { online, syncing, pendingCount } = useSync();
  const offline = !online;
  const label = syncing
    ? t('common.syncing')
    : offline
      ? t('common.offline')
      : pendingCount > 0
        ? String(pendingCount)
        : t('common.synced');
  const tone = offline ? colors.warning : pendingCount > 0 ? colors.info : colors.success;
  const background = offline
    ? colors.warningMuted
    : pendingCount > 0
      ? colors.infoMuted
      : colors.successMuted;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: background,
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: radii.pill,
      }}
    >
      <MaterialIcons
        name={
          offline
            ? 'cloud-off'
            : syncing
              ? 'sync'
              : pendingCount > 0
                ? 'cloud-upload'
                : 'cloud-done'
        }
        size={14}
        color={tone}
      />
      <Text style={{ color: tone, fontSize: 11, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}
