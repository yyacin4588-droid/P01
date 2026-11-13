import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { usePermissions } from '../../../src/auth/permissions';
import {
  AppHeader,
  Badge,
  EmptyState,
  ListRow,
  LoadingState,
  Screen,
  SearchBar,
  SectionTitle,
} from '../../../src/components/ui';
import type { CachedFile } from '../../../src/db/sqlite-store';
import { useI18n, type TranslationKey } from '../../../src/i18n';
import { formatDate } from '../../../src/lib/format';
import { useEntityRecords, useSync } from '../../../src/sync/context';
import { useTheme } from '../../../src/theme';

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

function planTitle(data: Readonly<Record<string, unknown>>): string {
  const title = text(data.title);
  const code = text(data.code);
  return title.length > 0 ? title : code;
}

export default function PlansRoute() {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const router = useRouter();
  const { can } = usePermissions();
  const { store, revision, online } = useSync();
  const documents = useEntityRecords('document');
  const [search, setSearch] = useState('');
  const [cached, setCached] = useState<readonly CachedFile[]>([]);

  const loadCached = useCallback(async () => {
    if (!store) {
      return;
    }
    setCached(await store.listCachedFiles());
  }, [store]);

  useEffect(() => {
    void loadCached();
  }, [loadCached, revision]);

  const cachedById = useMemo(
    () => new Map(cached.map((file) => [file.fileId, file])),
    [cached],
  );

  const plans = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return documents.records
      .filter((record) => record.deletedAt === null && record.data.type === 'plan')
      .filter((record) => {
        if (query.length === 0) {
          return true;
        }
        const haystack = [
          text(record.data.title),
          text(record.data.code),
          text(record.data.reference),
          text(record.data.revision),
        ]
          .join(' ')
          .toLocaleLowerCase();
        return haystack.includes(query);
      })
      .sort((left, right) =>
        planTitle(left.data).localeCompare(planTitle(right.data), locale),
      );
  }, [documents.records, locale, search]);

  if (!can('document:read')) {
    return (
      <Screen>
        <AppHeader title={t('plans.title')} back />
        <EmptyState icon="lock" title={t('common.permissionDenied')} />
      </Screen>
    );
  }

  return (
    <Screen>
      <AppHeader title={t('plans.title')} subtitle={t('plans.subtitle')} back />

      <SearchBar value={search} onChangeText={setSearch} placeholder={t('plans.search')} />

      {!online ? (
        <View
          style={{
            backgroundColor: colors.surfaceMuted,
            borderRadius: 10,
            padding: 12,
            marginBottom: 12,
          }}
        >
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>{t('sync.offlineNote')}</Text>
        </View>
      ) : null}

      {documents.loading ? (
        <LoadingState />
      ) : plans.length === 0 ? (
        <EmptyState
          icon="map"
          title={t('plans.empty')}
          body={search.length > 0 ? t('common.noResults') : t('plans.cacheHint')}
        />
      ) : (
        <>
          <SectionTitle
            title={t('plans.title')}
            action={<Badge label={String(plans.length)} />}
          />
          {plans.map((record) => {
            const fileId = text(record.data.fileId);
            const cachedFile = fileId.length > 0 ? cachedById.get(fileId) ?? null : null;
            const status = text(record.data.status);
            const statusKey = PLAN_STATUS_KEYS[status];
            const revision = text(record.data.revision);
            const issuedAt = text(record.data.issuedAt);
            return (
              <ListRow
                key={record.id}
                icon="map"
                title={planTitle(record.data) || t('plans.title')}
                subtitle={[
                  text(record.data.code),
                  revision.length > 0 ? `${t('plans.revision')} ${revision}` : null,
                  issuedAt.length > 0 ? formatDate(issuedAt, locale) : null,
                ]
                  .filter((part): part is string => Boolean(part))
                  .join(' · ')}
                badge={
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {statusKey ? (
                      <Badge
                        label={t(statusKey)}
                        tone={
                          status === 'approved'
                            ? 'success'
                            : status === 'rejected'
                              ? 'danger'
                              : 'info'
                        }
                      />
                    ) : null}
                    {cachedFile ? (
                      <Badge label={t('plans.downloaded')} tone="success" />
                    ) : (
                      <Badge label={t('plans.download')} tone="neutral" />
                    )}
                  </View>
                }
                onPress={() => router.push(`/project/plans/${record.id}`)}
              />
            );
          })}
          <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }}>
            {t('plans.cacheHint')}
          </Text>
        </>
      )}

      <View style={{ height: 24 }} />
    </Screen>
  );
}
