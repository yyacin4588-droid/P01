import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Text } from '../src/components/text';
import { useRouter } from 'expo-router';
import { ApiError } from '../src/api/http';
import type { Membership, Project } from '../src/api/types';
import { useAuth } from '../src/auth/context';
import {
  AppHeader,
  Badge,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  ListRow,
  LoadingState,
  Screen,
  SearchBar,
  SelectField,
  SectionTitle,
  type Tone,
} from '../src/components/ui';
import { useI18n, type TranslationKey } from '../src/i18n';
import { formatRoles } from '../src/lib/display';
import { formatDate } from '../src/lib/format';
import { useTheme } from '../src/theme';
import { useWorkspace } from '../src/workspace/context';

const PROJECT_STATUS_KEYS: Readonly<Record<string, TranslationKey>> = {
  design: 'projects.status.design',
  execution: 'projects.status.execution',
  suspended: 'projects.status.suspended',
  completed: 'projects.status.completed',
  closed: 'projects.status.closed',
};

function projectTone(status: string): Tone {
  if (status === 'completed' || status === 'closed') {
    return 'success';
  }
  if (status === 'suspended') {
    return 'warning';
  }
  if (status === 'execution') {
    return 'primary';
  }
  return 'neutral';
}

export default function ProjectsRoute() {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const { status, memberships, client } = useAuth();
  const { tenantId, openProject } = useWorkspace();
  const router = useRouter();
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(tenantId);
  const [projects, setProjects] = useState<readonly Project[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const selectedMembership = useMemo<Membership | null>(() => {
    const fallback = memberships[0] ?? null;
    return memberships.find((item) => item.tenantId === selectedTenantId) ?? fallback;
  }, [memberships, selectedTenantId]);

  useEffect(() => {
    if (status === 'signed_out') {
      router.replace('/sign-in');
    }
  }, [router, status]);

  useEffect(() => {
    if (!selectedMembership) {
      setProjects([]);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    void client
      .listProjects(selectedMembership.tenantId)
      .then((result) => {
        if (active) {
          setProjects(result.items);
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(caught instanceof ApiError ? caught.message : t('common.errorOccurred'));
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [client, selectedMembership, t]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (needle.length === 0) {
      return projects;
    }
    return projects.filter((project) =>
      [project.name, project.code, project.clientName ?? '']
        .join(' ')
        .toLowerCase()
        .includes(needle),
    );
  }, [projects, search]);

  const tenantOptions = memberships.map((membership) => ({
    value: membership.tenantId,
    label: membership.tenantName,
  }));

  const open = async (project: Project) => {
    if (!selectedMembership) {
      return;
    }
    await openProject(selectedMembership, project);
    router.replace('/project');
  };

  return (
    <Screen>
      <AppHeader
        title={t('projects.title')}
        subtitle={t('projects.subtitle')}
        right={
          <IconButton
            icon="settings"
            label={t('common.settings')}
            onPress={() => router.push('/settings')}
          />
        }
      />

      {memberships.length === 0 ? (
        <EmptyState
          icon="business"
          title={t('projects.noTenants')}
          body={t('common.permissionDenied')}
        />
      ) : (
        <>
          {memberships.length > 1 ? (
            <SelectField
              label={t('projects.tenant')}
              value={selectedMembership?.tenantId ?? null}
              options={tenantOptions}
              onSelect={(value) => setSelectedTenantId(value)}
              allowClear={false}
            />
          ) : (
            <Card style={{ marginBottom: 12 }}>
              <Text style={{ color: colors.textMuted, fontSize: 12 }}>{t('projects.tenant')}</Text>
              <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700', marginTop: 2 }}>
                {selectedMembership?.tenantName ?? ''}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>
                {t('projects.memberOf', { count: memberships.length })} ·{' '}
                {formatRoles(selectedMembership?.roles ?? [], t)}
              </Text>
            </Card>
          )}

          <SearchBar value={search} onChangeText={setSearch} placeholder={t('projects.search')} />

          <SectionTitle
            title={t('projects.title')}
            action={<Badge label={`${filtered.length}`} tone="primary" />}
          />

          {loading ? (
            <LoadingState />
          ) : error ? (
            <ErrorState message={error} />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon="folder-open"
              title={t('projects.emptyTitle')}
              body={t('projects.emptyBody')}
            />
          ) : (
            <View>
              {filtered.map((project) => (
                <ListRow
                  key={project.id}
                  icon="apartment"
                  title={project.name}
                  subtitle={[
                    project.code,
                    project.clientName,
                    project.plannedEndDate
                      ? `${t('field.dueDate')}: ${formatDate(project.plannedEndDate, locale)}`
                      : null,
                  ]
                    .filter((part): part is string => Boolean(part))
                    .join(' · ')}
                  badge={
                    <Badge
                      label={t(PROJECT_STATUS_KEYS[project.status] ?? 'common.unknown')}
                      tone={projectTone(project.status)}
                    />
                  }
                  onPress={() => {
                    void open(project);
                  }}
                  accessibilityLabel={`${project.name} ${project.code}`}
                />
              ))}
            </View>
          )}
        </>
      )}
    </Screen>
  );
}
