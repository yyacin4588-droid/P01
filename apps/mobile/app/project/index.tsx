import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../src/components/text';
import { usePermissions } from '../../src/auth/permissions';
import {
  AppHeader,
  Badge,
  Button,
  Card,
  EmptyState,
  IconButton,
  ListRow,
  Screen,
  SectionTitle,
  type IconName,
} from '../../src/components/ui';
import { SyncBanner } from '../../src/components/sync-banner';
import { useI18n, type TranslationKey } from '../../src/i18n';
import { ENTITY_CONFIGS, recordTitle, type EntityKey } from '../../src/lib/entities';
import { formatDate } from '../../src/lib/format';
import { useSync, useEntityRecords } from '../../src/sync/context';
import { useTheme } from '../../src/theme';
import { useWorkspace } from '../../src/workspace/context';

interface ModuleDefinition {
  readonly key: string;
  readonly label: TranslationKey;
  readonly icon: IconName;
  readonly route: string;
  readonly permission: string | null;
}

const MODULES: readonly ModuleDefinition[] = [
  {
    key: 'structure',
    label: 'module.structure',
    icon: 'account-tree',
    route: '/project/structure',
    permission: 'project:read',
  },
  {
    key: 'visits',
    label: 'module.visits',
    icon: 'event',
    route: '/project/visits',
    permission: 'site_visit:read',
  },
  {
    key: 'observations',
    label: 'module.observations',
    icon: 'visibility',
    route: '/project/observations',
    permission: 'observation:read',
  },
  {
    key: 'snags',
    label: 'module.snags',
    icon: 'report-problem',
    route: '/project/snags',
    permission: 'snag:read',
  },
  {
    key: 'quality',
    label: 'module.quality',
    icon: 'verified',
    route: '/project/quality',
    permission: 'quality_check:read',
  },
  {
    key: 'dailyReports',
    label: 'module.dailyReports',
    icon: 'description',
    route: '/project/dailyReports',
    permission: 'site_visit:read',
  },
  {
    key: 'plans',
    label: 'module.plans',
    icon: 'map',
    route: '/project/plans',
    permission: 'document:read',
  },
  {
    key: 'capture',
    label: 'module.capture',
    icon: 'photo-camera',
    route: '/project/capture',
    permission: 'photo:upload',
  },
  {
    key: 'planning',
    label: 'module.planning',
    icon: 'timeline',
    route: '/project/planning',
    permission: 'schedule:read',
  },
  {
    key: 'tasks',
    label: 'module.tasks',
    icon: 'assignment',
    route: '/project/tasks',
    permission: 'task:read',
  },
  {
    key: 'meetings',
    label: 'module.meetings',
    icon: 'groups',
    route: '/project/meetings',
    permission: 'meeting:read',
  },
  {
    key: 'library',
    label: 'module.library',
    icon: 'menu-book',
    route: '/project/library',
    permission: 'library:read',
  },
  {
    key: 'bim',
    label: 'module.bim',
    icon: 'view-in-ar',
    route: '/project/bim',
    permission: 'bim:read',
  },
  {
    key: 'report',
    label: 'module.report',
    icon: 'picture-as-pdf',
    route: '/project/report',
    permission: 'site_visit:read',
  },
  {
    key: 'delay',
    label: 'module.delay',
    icon: 'schedule',
    route: '/project/delay',
    permission: 'observation:create',
  },
  {
    key: 'sync',
    label: 'module.sync',
    icon: 'sync',
    route: '/project/sync',
    permission: null,
  },
  {
    key: 'settings',
    label: 'module.settings',
    icon: 'settings',
    route: '/project/settings',
    permission: null,
  },
];

export default function ProjectHomeRoute() {
  const { colors, radii, spacing } = useTheme();
  const { t, locale } = useI18n();
  const router = useRouter();
  const { project, tenantName, fieldContext } = useWorkspace();
  const { can } = usePermissions();
  const { pendingCount } = useSync();
  const visits = useEntityRecords('site_visit');
  const observations = useEntityRecords('observation');
  const snags = useEntityRecords('snag');
  const checks = useEntityRecords('quality_check');

  if (!project) {
    return null;
  }

  const activeSnags = snags.records.filter(
    (record) => record.deletedAt === null && record.data.status !== 'closed',
  );
  const activeObservations = observations.records.filter(
    (record) =>
      record.deletedAt === null &&
      record.data.status !== 'closed' &&
      record.data.status !== 'resolved',
  );
  const pendingChecks = checks.records.filter(
    (record) => record.deletedAt === null && record.data.status === 'planned',
  );

  const visibleModules = MODULES.filter(
    (module) => module.permission === null || can(module.permission),
  );

  const recent = [
    ...visits.records
      .filter((record) => record.deletedAt === null)
      .map((record) => ({ entity: 'visits' as EntityKey, record })),
    ...observations.records
      .filter((record) => record.deletedAt === null)
      .map((record) => ({ entity: 'observations' as EntityKey, record })),
    ...snags.records
      .filter((record) => record.deletedAt === null)
      .map((record) => ({ entity: 'snags' as EntityKey, record })),
  ]
    .sort((left, right) => right.record.localUpdatedAt.localeCompare(left.record.localUpdatedAt))
    .slice(0, 5);

  const contextParts = [
    fieldContext.buildingName,
    fieldContext.floorName,
    fieldContext.zoneName,
    fieldContext.roomName,
    fieldContext.lotName,
  ].filter((part): part is string => Boolean(part));

  return (
    <Screen>
      <AppHeader
        title={project.name}
        subtitle={`${tenantName ?? ''} · ${project.code}`}
        right={
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <IconButton
              icon="swap-horiz"
              label={t('projects.title')}
              onPress={() => router.push('/projects')}
            />
            <IconButton
              icon="settings"
              label={t('common.settings')}
              onPress={() => router.push('/project/settings')}
            />
          </View>
        }
      />

      <SyncBanner />

      <Card style={{ marginBottom: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: radii.md,
              backgroundColor: colors.primaryMuted,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MaterialIcons name="place" size={22} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '600' }}>
              {t('home.fieldContext')}
            </Text>
            <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600', marginTop: 2 }}>
              {contextParts.length > 0 ? contextParts.join(' · ') : t('home.noFieldContext')}
            </Text>
          </View>
          <Button
            label={t('home.changeContext')}
            size="sm"
            variant="secondary"
            onPress={() => router.push('/project/structure')}
          />
        </View>
      </Card>

      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        <StatCard
          label={t('home.openSnags')}
          value={activeSnags.length}
          tone={activeSnags.length > 0 ? 'danger' : 'success'}
          onPress={() => router.push('/project/snags')}
        />
        <StatCard
          label={t('home.openObservations')}
          value={activeObservations.length}
          tone={activeObservations.length > 0 ? 'warning' : 'success'}
          onPress={() => router.push('/project/observations')}
        />
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        <StatCard
          label={t('home.pendingChecks')}
          value={pendingChecks.length}
          tone={pendingChecks.length > 0 ? 'info' : 'neutral'}
          onPress={() => router.push('/project/quality')}
        />
        <StatCard
          label={t('home.pendingSync')}
          value={pendingCount}
          tone={pendingCount > 0 ? 'warning' : 'success'}
          onPress={() => router.push('/project/sync')}
        />
      </View>

      <SectionTitle title={t('home.quickActions')} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 }}>
        {can('photo:upload') ? (
          <Button
            label={t('capture.takePhoto')}
            icon="photo-camera"
            size="sm"
            variant="secondary"
            onPress={() => router.push('/project/capture')}
          />
        ) : null}
        {can('snag:create') ? (
          <Button
            label={t('entity.new.snags')}
            icon="report-problem"
            size="sm"
            variant="secondary"
            onPress={() => router.push('/project/snags/new')}
          />
        ) : null}
        {can('observation:create') ? (
          <Button
            label={t('entity.new.observations')}
            icon="visibility"
            size="sm"
            variant="secondary"
            onPress={() => router.push('/project/observations/new')}
          />
        ) : null}
        {can('site_visit:read') ? (
          <Button
            label={t('report.title')}
            icon="picture-as-pdf"
            size="sm"
            variant="secondary"
            onPress={() => router.push('/project/report')}
          />
        ) : null}
      </View>

      <SectionTitle title={t('home.modules')} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {visibleModules.map((module) => (
          <Pressable
            key={module.key}
            onPress={() => router.push(module.route)}
            accessibilityRole="button"
            accessibilityLabel={t(module.label)}
            style={({ pressed }) => ({
              width: '31.5%',
              minWidth: 96,
              flexGrow: 1,
              backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
              borderRadius: radii.lg,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: colors.border,
              paddingVertical: 14,
              paddingHorizontal: 8,
              alignItems: 'center',
              gap: 8,
            })}
          >
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: 14,
                backgroundColor: colors.primaryMuted,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <MaterialIcons name={module.icon} size={22} color={colors.primary} />
            </View>
            <Text
              style={{
                color: colors.text,
                fontSize: 12,
                fontWeight: '600',
                textAlign: 'center',
              }}
              numberOfLines={2}
            >
              {t(module.label)}
            </Text>
            {module.key === 'sync' && pendingCount > 0 ? (
              <Badge label={String(pendingCount)} tone="warning" />
            ) : null}
          </Pressable>
        ))}
      </View>

      <SectionTitle title={t('home.recent')} />
      {recent.length === 0 ? (
        <EmptyState icon="inbox" title={t('home.noRecent')} />
      ) : (
        <View>
          {recent.map(({ entity, record }) => {
            const config = ENTITY_CONFIGS[entity];
            const title = recordTitle(config, record.data) || t(config.listTitle);
            const reference =
              typeof record.data.reference === 'string' ? record.data.reference : null;
            const date = config.dateField ? record.data[config.dateField] : null;
            return (
              <ListRow
                key={`${entity}-${record.id}`}
                icon={config.icon as IconName}
                title={title}
                subtitle={[reference, typeof date === 'string' ? formatDate(date, locale) : null]
                  .filter((part): part is string => Boolean(part))
                  .join(' · ')}
                onPress={() => router.push(`/project/${entity}/${record.id}`)}
              />
            );
          })}
        </View>
      )}

      <View style={{ height: spacing.xl }} />
    </Screen>
  );
}

function StatCard({
  label,
  value,
  tone,
  onPress,
}: {
  readonly label: string;
  readonly value: number;
  readonly tone: 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';
  readonly onPress: () => void;
}) {
  const { colors, radii } = useTheme();
  const toneColor = {
    neutral: colors.textMuted,
    primary: colors.primary,
    success: colors.success,
    warning: colors.warning,
    danger: colors.danger,
    info: colors.info,
  }[tone];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      style={({ pressed }) => ({
        flex: 1,
        backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
        borderRadius: radii.lg,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
        padding: 12,
        gap: 2,
      })}
    >
      <Text style={{ color: toneColor, fontSize: 24, fontWeight: '800' }}>{value}</Text>
      <Text style={{ color: colors.textMuted, fontSize: 12 }} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}
