import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { usePermissions } from '../../src/auth/permissions';
import {
  AppHeader,
  Badge,
  Button,
  Card,
  EmptyState,
  Screen,
  SectionTitle,
  Segmented,
  SelectField,
  type SelectOptionView,
} from '../../src/components/ui';
import { readImageAsDataUri } from '../../src/files/cache';
import { useI18n, type TranslationKey } from '../../src/i18n';
import { formatDate, formatDateTime } from '../../src/lib/format';
import {
  buildVisitReportHtml,
  reportFileName,
  type ReportPhoto,
  type ReportRow,
  type VisitReportInput,
} from '../../src/lib/report-html';
import { useEntityRecords, useSync } from '../../src/sync/context';
import { useTheme } from '../../src/theme';
import { useWorkspace } from '../../src/workspace/context';

const VISIT_STATUS_KEYS: Readonly<Record<string, TranslationKey>> = {
  planned: 'visits.status.planned',
  completed: 'visits.status.completed',
  cancelled: 'visits.status.cancelled',
};

const OBSERVATION_STATUS_KEYS: Readonly<Record<string, TranslationKey>> = {
  open: 'observations.status.open',
  in_progress: 'observations.status.in_progress',
  resolved: 'observations.status.resolved',
  closed: 'observations.status.closed',
};

const SNAG_STATUS_KEYS: Readonly<Record<string, TranslationKey>> = {
  open: 'snags.status.open',
  raised: 'snags.status.raised',
  verified: 'snags.status.verified',
  closed: 'snags.status.closed',
};

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function statusLabel(
  t: (key: TranslationKey) => string,
  keys: Readonly<Record<string, TranslationKey>>,
  value: string,
): string {
  const key = keys[value];
  return key ? t(key) : value;
}

function attendeesOf(value: unknown): readonly string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((entry) => {
      if (entry && typeof entry === 'object') {
        const record = entry as Record<string, unknown>;
        return text(record.name) || text(record.fullName) || text(record.email);
      }
      return text(entry);
    })
    .filter((name) => name.length > 0);
}

export default function ReportRoute() {
  const { colors, radii } = useTheme();
  const { t, locale, direction } = useI18n();
  const { can } = usePermissions();
  const { tenantName, project } = useWorkspace();
  const { mediaItems } = useSync();
  const visits = useEntityRecords('site_visit');
  const observations = useEntityRecords('observation');
  const snags = useEntityRecords('snag');
  const [visitId, setVisitId] = useState<string | null>(null);
  const [includePhotos, setIncludePhotos] = useState('yes');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pdfUri, setPdfUri] = useState<string | null>(null);

  const sortedVisits = useMemo(
    () =>
      [...visits.records]
        .filter((record) => record.deletedAt === null)
        .sort((left, right) =>
          text(right.data.visitDate).localeCompare(text(left.data.visitDate)),
        ),
    [visits.records],
  );

  useEffect(() => {
    if (visitId === null && sortedVisits[0]) {
      setVisitId(sortedVisits[0].id);
    }
  }, [sortedVisits, visitId]);

  const visit = sortedVisits.find((record) => record.id === visitId) ?? null;

  const visitOptions = useMemo<readonly SelectOptionView[]>(
    () =>
      sortedVisits.map((record) => ({
        value: record.id,
        label: [
          text(record.data.reference),
          text(record.data.title),
          formatDate(text(record.data.visitDate), locale),
        ]
          .filter((part) => part.length > 0)
          .join(' · '),
      })),
    [locale, sortedVisits],
  );

  const labels = useMemo(
    () => ({
      title: t('report.titleLine'),
      project: t('report.title'),
      company: t('settings.tenant'),
      reference: t('visits.reference'),
      visitDate: t('visits.visitDate'),
      status: t('field.status'),
      purpose: t('visits.purpose'),
      weather: t('report.weather'),
      attendees: t('report.attendees'),
      notes: t('report.notes'),
      observations: t('report.observations'),
      snags: t('report.snags'),
      photos: t('report.photos'),
      generatedAt: t('report.generatedAt'),
      noData: t('report.noData'),
      severity: t('field.severity'),
      priority: t('field.priority'),
      description: t('field.description'),
      page: t('report.page'),
    }),
    [t],
  );

  if (!can('site_visit:read')) {
    return (
      <Screen>
        <AppHeader title={t('report.title')} back />
        <EmptyState icon="lock" title={t('common.permissionDenied')} />
      </Screen>
    );
  }

  const buildInput = async (): Promise<VisitReportInput | null> => {
    if (!visit || !project) {
      return null;
    }
    const generatedAt = new Date();
    const relatedObservationIds = new Set(
      observations.records
        .filter(
          (record) =>
            record.deletedAt === null && text(record.data.visitId) === visit.id,
        )
        .map((record) => record.id),
    );
    const relatedSnagIds = new Set(
      snags.records
        .filter(
          (record) =>
            record.deletedAt === null &&
            (text(record.data.visitId) === visit.id ||
              relatedObservationIds.has(text(record.data.observationId))),
        )
        .map((record) => record.id),
    );

    const observationRows: ReportRow[] = observations.records
      .filter(
        (record) =>
          record.deletedAt === null && text(record.data.visitId) === visit.id,
      )
      .map((record) => {
        const severity = text(record.data.severity);
        const status = text(record.data.status);
        return {
          reference: text(record.data.reference) || record.id.slice(0, 8),
          title: text(record.data.title),
          description: text(record.data.description),
          level: t(`observations.severity.${severity}` as TranslationKey),
          status: statusLabel(t, OBSERVATION_STATUS_KEYS, status),
        };
      });

    const snagRows: ReportRow[] = snags.records
      .filter(
        (record) =>
          record.deletedAt === null &&
          (text(record.data.visitId) === visit.id ||
            relatedObservationIds.has(text(record.data.observationId))),
      )
      .map((record) => {
        const priority = text(record.data.priority);
        const status = text(record.data.status);
        return {
          reference: text(record.data.reference) || record.id.slice(0, 8),
          title: text(record.data.title),
          description: text(record.data.description),
          level: t(`snags.priority.${priority}` as TranslationKey),
          status: statusLabel(t, SNAG_STATUS_KEYS, status),
        };
      });

    const photos: ReportPhoto[] = [];
    if (includePhotos === 'yes') {
      const relatedIds = new Set<string>([
        visit.id,
        ...relatedObservationIds,
        ...relatedSnagIds,
      ]);
      const media = mediaItems
        .filter((item) => item.kind === 'photo' && relatedIds.has(item.parentId))
        .slice(0, 12);
      for (const item of media) {
        const dataUri = await readImageAsDataUri(item.localUri, item.contentType);
        if (dataUri) {
          photos.push({ caption: item.caption, dataUri });
        }
      }
    }

    const status = text(visit.data.status);
    return {
      locale,
      direction,
      labels,
      projectName: project.name,
      projectCode: project.code,
      tenantName: tenantName ?? '',
      generatedAt: formatDateTime(generatedAt, locale),
      visit: {
        reference: text(visit.data.reference),
        title: text(visit.data.title),
        visitDate: formatDate(text(visit.data.visitDate), locale),
        status: statusLabel(t, VISIT_STATUS_KEYS, status),
        purpose: text(visit.data.purpose),
        weather: text(visit.data.weather),
        attendees: attendeesOf(visit.data.attendees),
        notes: text(visit.data.notes),
      },
      observations: observationRows,
      snags: snagRows,
      photos,
    };
  };

  const generate = async (preview: boolean) => {
    setGenerating(true);
    setError(null);
    try {
      const input = await buildInput();
      if (!input) {
        setError(t('report.notReady'));
        return;
      }
      const html = buildVisitReportHtml(input);
      if (preview || Platform.OS === 'web') {
        await Print.printAsync({ html });
        return;
      }
      const result = await Print.printToFileAsync({ html });
      setPdfUri(result.uri);
      await Sharing.shareAsync(result.uri, {
        mimeType: 'application/pdf',
        UTI: 'com.adobe.pdf',
        dialogTitle: reportFileName(input.visit.reference, new Date()),
      });
    } catch {
      setError(t('report.failed'));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <Screen>
      <AppHeader title={t('report.title')} subtitle={t('report.subtitle')} back />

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

      {visits.loading ? null : sortedVisits.length === 0 ? (
        <EmptyState icon="event" title={t('report.noVisit')} body={t('report.offlineNote')} />
      ) : (
        <>
          <SelectField
            label={t('report.selectVisit')}
            value={visitId}
            options={visitOptions}
            allowClear={false}
            onSelect={(value) => {
              setVisitId(value);
              setPdfUri(null);
            }}
          />

          {visit ? (
            <Card style={{ marginBottom: 12 }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <Badge
                  label={statusLabel(t, VISIT_STATUS_KEYS, text(visit.data.status))}
                  tone={text(visit.data.status) === 'completed' ? 'success' : 'info'}
                />
                <Badge
                  label={formatDate(text(visit.data.visitDate), locale)}
                  tone="neutral"
                />
              </View>
              <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600', marginTop: 8 }}>
                {text(visit.data.title)}
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }}>
                {text(visit.data.reference)}
              </Text>
            </Card>
          ) : null}

          <SectionTitle title={t('report.includePhotos')} />
          <Segmented
            options={[
              { value: 'yes', label: t('common.yes') },
              { value: 'no', label: t('common.no') },
            ]}
            value={includePhotos}
            onChange={setIncludePhotos}
          />

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
            <Button
              label={t('report.generate')}
              icon="picture-as-pdf"
              loading={generating}
              onPress={() => void generate(false)}
            />
            <Button
              label={t('report.preview')}
              icon="visibility"
              variant="secondary"
              disabled={generating}
              onPress={() => void generate(true)}
            />
            {pdfUri ? (
              <Button
                label={t('report.share')}
                icon="share"
                variant="secondary"
                onPress={() => {
                  void Sharing.shareAsync(pdfUri, {
                    mimeType: 'application/pdf',
                    UTI: 'com.adobe.pdf',
                  });
                }}
              />
            ) : null}
          </View>

          <Card style={{ marginTop: 12 }}>
            <Text style={{ color: colors.textMuted, fontSize: 12 }}>{t('report.offlineNote')}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }}>
              {t('report.previewHint')}
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }}>
              {t('report.shareHint')}
            </Text>
          </Card>
        </>
      )}

      <View style={{ height: 24 }} />
    </Screen>
  );
}
