import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { useAuth } from '../../src/auth/context';
import { usePermissions } from '../../src/auth/permissions';
import {
  AppHeader,
  Badge,
  Button,
  Card,
  KeyValueRow,
  Screen,
  SectionTitle,
  Segmented,
  confirmAction,
} from '../../src/components/ui';
import { EMPTY_FIELD_CONTEXT } from '../../src/preferences/storage';
import { removeCachedPlan } from '../../src/files/cache';
import { LOCALES, useI18n, type Locale } from '../../src/i18n';
import { formatDateTime } from '../../src/lib/format';
import { useSync } from '../../src/sync/context';
import { useTheme, type ThemeMode } from '../../src/theme';
import { useWorkspace } from '../../src/workspace/context';

const LOCALE_LABELS: Record<Locale, string> = {
  ar: 'العربية',
  fr: 'Français',
  en: 'English',
};

const PROJECT_STATUS_KEYS = {
  design: 'projects.status.design',
  execution: 'projects.status.execution',
  suspended: 'projects.status.suspended',
  completed: 'projects.status.completed',
  closed: 'projects.status.closed',
} as const;

export default function ProjectSettingsRoute() {
  const { colors } = useTheme();
  const { t, locale, setLocale } = useI18n();
  const { mode, setMode } = useTheme();
  const { user, memberships } = useAuth();
  const { can } = usePermissions();
  const { tenantId, tenantName, project, fieldContext, setFieldContext, leaveProject } =
    useWorkspace();
  const {
    store,
    lastSyncAt,
    pendingCount,
    rejectedCount,
    mediaItems,
    purgeMedia,
  } = useSync();
  const router = useRouter();
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const membership = useMemo(
    () => memberships.find((item) => item.tenantId === tenantId) ?? null,
    [memberships, tenantId],
  );

  const contextParts = [
    fieldContext.buildingName,
    fieldContext.floorName,
    fieldContext.zoneName,
    fieldContext.roomName,
    fieldContext.lotName,
  ].filter((part): part is string => Boolean(part));

  const statusKey =
    project && project.status in PROJECT_STATUS_KEYS
      ? PROJECT_STATUS_KEYS[project.status as keyof typeof PROJECT_STATUS_KEYS]
      : null;

  const clearCache = useCallback(() => {
    if (!store) {
      return;
    }
    confirmAction(
      t('settings.storage'),
      t('settings.cacheCleared'),
      t('common.delete'),
      () => {
        setBusy(true);
        void (async () => {
          try {
            const cached = await store.listCachedFiles();
            for (const file of cached) {
              await removeCachedPlan(store, file.fileId);
            }
            const purged = await purgeMedia();
            setNotice(
              purged > 0
                ? `${t('settings.cacheCleared')} · ${t('settings.mediaPurged')}`
                : t('settings.cacheCleared'),
            );
          } finally {
            setBusy(false);
          }
        })();
      },
      t('common.cancel'),
    );
  }, [purgeMedia, store, t]);

  const clearContext = useCallback(() => {
    void setFieldContext(EMPTY_FIELD_CONTEXT);
    setNotice(t('structure.selected'));
  }, [setFieldContext, t]);

  const leave = useCallback(() => {
    confirmAction(
      t('settings.leaveProject'),
      t('settings.leaveConfirm'),
      t('settings.leaveProject'),
      () => {
        void (async () => {
          await leaveProject();
          router.replace('/projects');
        })();
      },
      t('common.cancel'),
    );
  }, [leaveProject, router, t]);

  if (!project) {
    return (
      <Screen>
        <AppHeader title={t('settings.projectSettings')} back />
        <Card>
          <Text style={{ color: colors.textMuted, fontSize: 13 }}>{t('common.none')}</Text>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <AppHeader title={t('settings.projectSettings')} subtitle={project.code} back />

      {notice ? (
        <Card
          style={{
            marginBottom: 12,
            backgroundColor: colors.successMuted,
            borderColor: colors.success,
          }}
        >
          <Text style={{ color: colors.text, fontSize: 13 }}>{notice}</Text>
        </Card>
      ) : null}

      <SectionTitle title={t('settings.projectInfo')} />
      <Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
          <Badge label={project.code} tone="primary" />
          {statusKey ? <Badge label={t(statusKey)} tone="info" /> : null}
        </View>
        <KeyValueRow label={t('common.name')} value={project.name} />
        <KeyValueRow label={t('settings.tenant')} value={tenantName ?? t('common.none')} />
        <KeyValueRow
          label={t('projects.client')}
          value={project.clientName ?? t('common.none')}
        />
        <KeyValueRow
          label={t('projects.budget')}
          value={project.budget ?? t('common.none')}
        />
        <KeyValueRow
          label={t('settings.account')}
          value={user?.email ?? t('common.unknown')}
        />
        <KeyValueRow
          label={t('settings.role')}
          value={membership?.roles.join(', ') ?? t('common.none')}
        />
      </Card>

      <SectionTitle title={t('settings.fieldContext')} />
      <Card>
        <Text style={{ color: colors.text, fontSize: 13 }}>
          {contextParts.length > 0 ? contextParts.join(' · ') : t('home.noFieldContext')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
          <Button
            label={t('module.structure')}
            size="sm"
            variant="secondary"
            icon="account-tree"
            onPress={() => router.push('/project/structure')}
          />
          <Button
            label={t('common.clear')}
            size="sm"
            variant="ghost"
            disabled={contextParts.length === 0}
            onPress={clearContext}
          />
        </View>
      </Card>

      <SectionTitle title={t('sync.title')} />
      <Card>
        <KeyValueRow
          label={t('sync.lastSync')}
          value={lastSyncAt ? formatDateTime(lastSyncAt, locale) : t('sync.never')}
        />
        <KeyValueRow label={t('sync.pendingOps')} value={String(pendingCount)} />
        <KeyValueRow label={t('sync.rejectedOps')} value={String(rejectedCount)} />
        <KeyValueRow label={t('sync.mediaQueue')} value={String(mediaItems.length)} />
        <Button
          label={t('module.sync')}
          size="sm"
          variant="secondary"
          icon="sync"
          style={{ marginTop: 10 }}
          onPress={() => router.push('/project/sync')}
        />
      </Card>

      <SectionTitle title={t('settings.appLanguage')} />
      <Card>
        <Segmented
          value={locale}
          onChange={(value) => setLocale(value as Locale)}
          options={LOCALES.map((item) => ({ value: item, label: LOCALE_LABELS[item] }))}
        />
      </Card>

      <SectionTitle title={t('settings.theme')} />
      <Card>
        <Segmented
          value={mode}
          onChange={(value) => setMode(value as ThemeMode)}
          options={[
            { value: 'light', label: t('settings.themeLight') },
            { value: 'dark', label: t('settings.themeDark') },
            { value: 'system', label: t('settings.themeSystem') },
          ]}
        />
      </Card>

      <SectionTitle title={t('settings.storage')} />
      <Card>
        <Text style={{ color: colors.textMuted, fontSize: 12 }}>{t('settings.storageHint')}</Text>
        <Button
          label={t('settings.purgeMedia')}
          size="sm"
          variant="secondary"
          icon="delete-sweep"
          disabled={busy}
          style={{ marginTop: 10 }}
          onPress={clearCache}
        />
      </Card>

      <SectionTitle title={t('settings.about')} />
      <Card>
        <Text style={{ color: colors.textMuted, fontSize: 12 }}>{t('settings.aboutText')}</Text>
        <Button
          label={t('settings.openGlobal')}
          size="sm"
          variant="ghost"
          icon="settings"
          style={{ marginTop: 8 }}
          onPress={() => router.push('/settings')}
        />
      </Card>

      {can('project:read') ? (
        <View style={{ marginTop: 16 }}>
          <Button
            label={t('settings.leaveProject')}
            variant="danger"
            icon="logout"
            fullWidth
            onPress={leave}
          />
          <Text
            style={{
              color: colors.textMuted,
              fontSize: 12,
              textAlign: 'center',
              marginTop: 8,
            }}
          >
            {t('settings.leaveConfirm')}
          </Text>
        </View>
      ) : null}

      <View style={{ height: 24 }} />
    </Screen>
  );
}
