import { MaterialIcons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, View } from 'react-native';
import { Text } from '../../src/components/text';
import { usePermissions } from '../../src/auth/permissions';
import {
  AppHeader,
  Badge,
  Button,
  Card,
  EmptyState,
  Screen,
  SectionTitle,
  SelectField,
  TextField,
  confirmAction,
  type SelectOptionView,
} from '../../src/components/ui';
import type { MediaQueueItem } from '../../src/db/sqlite-store';
import { useI18n, type TranslationKey } from '../../src/i18n';
import { ENTITY_CONFIGS, recordTitle } from '../../src/lib/entities';
import { formatDateTime } from '../../src/lib/format';
import { useEntityRecords, useSync } from '../../src/sync/context';
import { useTheme } from '../../src/theme';
import { useWorkspace } from '../../src/workspace/context';

type ParentType = 'visit' | 'observation' | 'snag' | 'quality';
type MediaKind = 'photo' | 'video';

interface SelectedAsset {
  readonly uri: string;
  readonly kind: MediaKind;
  readonly contentType: string;
  readonly originalName: string;
  readonly sizeBytes: number;
}

const PARENT_TYPES: readonly { value: ParentType; label: TranslationKey }[] = [
  { value: 'visit', label: 'capture.parentVisit' },
  { value: 'observation', label: 'capture.parentObservation' },
  { value: 'snag', label: 'capture.parentSnag' },
  { value: 'quality', label: 'capture.parentQuality' },
];

const PARENT_FIELDS: Readonly<
  Record<ParentType, 'visitId' | 'observationId' | 'snagId' | 'qualityCheckId'>
> = {
  visit: 'visitId',
  observation: 'observationId',
  snag: 'snagId',
  quality: 'qualityCheckId',
};

const MEDIA_STATUS_KEYS: Readonly<Record<string, TranslationKey>> = {
  pending: 'capture.queued',
  uploading: 'capture.uploading',
  scanning: 'capture.scanning',
  queued: 'capture.queued',
  attached: 'capture.ready',
  failed: 'capture.failed',
};

const MEDIA_STATUS_TONE: Readonly<
  Record<string, 'neutral' | 'info' | 'warning' | 'success' | 'danger'>
> = {
  pending: 'neutral',
  uploading: 'info',
  scanning: 'info',
  queued: 'warning',
  attached: 'success',
  failed: 'danger',
};

function isParentType(value: string | undefined): value is ParentType {
  return value === 'visit' || value === 'observation' || value === 'snag' || value === 'quality';
}

export default function CaptureRoute() {
  const { colors, radii } = useTheme();
  const { t, locale } = useI18n();
  const { can } = usePermissions();
  const { store, mediaItems, online, refresh, syncNow } = useSync();
  const { fieldContext } = useWorkspace();
  const params = useLocalSearchParams<{
    parentType?: string;
    parentId?: string;
    role?: string;
  }>();
  const initialParent = isParentType(params.parentType) ? params.parentType : 'visit';
  const [parentType, setParentType] = useState<ParentType>(initialParent);
  const [parentId, setParentId] = useState<string | null>(params.parentId ?? null);
  const [role, setRole] = useState<'evidence' | 'proof'>(
    params.role === 'proof' && initialParent === 'snag' ? 'proof' : 'evidence',
  );
  const [asset, setAsset] = useState<SelectedAsset | null>(null);
  const [caption, setCaption] = useState('');
  const [gpsNote, setGpsNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const visits = useEntityRecords('site_visit');
  const observations = useEntityRecords('observation');
  const snags = useEntityRecords('snag');
  const checks = useEntityRecords('quality_check');

  const parentOptions = useMemo<readonly SelectOptionView[]>(() => {
    const source = {
      visit: { records: visits.records, config: ENTITY_CONFIGS.visits },
      observation: { records: observations.records, config: ENTITY_CONFIGS.observations },
      snag: { records: snags.records, config: ENTITY_CONFIGS.snags },
      quality: { records: checks.records, config: ENTITY_CONFIGS.quality },
    }[parentType];
    return source.records
      .filter((record) => record.deletedAt === null)
      .map((record) => ({
        value: record.id,
        label: recordTitle(source.config, record.data) || t(source.config.singular),
      }))
      .sort((left, right) => left.label.localeCompare(right.label, locale));
  }, [checks.records, locale, observations.records, parentType, snags.records, t, visits.records]);

  const parentTypeOptions = useMemo<readonly SelectOptionView[]>(
    () => PARENT_TYPES.map((option) => ({ value: option.value, label: t(option.label) })),
    [t],
  );

  if (!can('photo:upload')) {
    return (
      <Screen>
        <AppHeader title={t('capture.title')} back />
        <EmptyState icon="lock" title={t('common.permissionDenied')} />
      </Screen>
    );
  }

  const pick = async (kind: MediaKind, source: 'camera' | 'library') => {
    setError(null);
    setSaved(false);
    try {
      const permission =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError(t('capture.cameraPermission'));
        return;
      }
      const mediaTypes: ImagePicker.MediaType[] = [kind === 'photo' ? 'images' : 'videos'];
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes,
        quality: 0.7,
        videoMaxDuration: 120,
        allowsMultipleSelection: false,
      };
      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync(options)
          : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled) {
        return;
      }
      const picked = result.assets[0];
      if (!picked) {
        return;
      }
      const info = await FileSystem.getInfoAsync(picked.uri);
      const infoSize =
        info.exists && info.isDirectory === false && typeof info.size === 'number' ? info.size : 0;
      setAsset({
        uri: picked.uri,
        kind,
        contentType: picked.mimeType ?? (kind === 'photo' ? 'image/jpeg' : 'video/mp4'),
        originalName:
          picked.fileName ?? `${kind}-${Date.now()}.${kind === 'photo' ? 'jpg' : 'mp4'}`,
        sizeBytes: Math.max(1, picked.fileSize ?? infoSize),
      });
      setGpsNote(null);
    } catch {
      setError(t('common.errorOccurred'));
    }
  };

  const locate = async (): Promise<{ latitude: string | null; longitude: string | null }> => {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setGpsNote(t('capture.locationDenied'));
        return { latitude: null, longitude: null };
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      return {
        latitude: String(position.coords.latitude),
        longitude: String(position.coords.longitude),
      };
    } catch {
      setGpsNote(t('capture.gpsUnavailable'));
      return { latitude: null, longitude: null };
    }
  };

  const save = async () => {
    if (!store) {
      return;
    }
    if (!asset) {
      setError(t('capture.noParent'));
      return;
    }
    if (!parentId) {
      setError(t('capture.parentRequired'));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const gps = await locate();
      await store.enqueueMedia({
        kind: asset.kind,
        localUri: asset.uri,
        contentType: asset.contentType,
        originalName: asset.originalName,
        sizeBytes: asset.sizeBytes,
        caption: caption.trim().length > 0 ? caption.trim() : null,
        role: parentType === 'snag' ? role : 'evidence',
        parentField: PARENT_FIELDS[parentType],
        parentId,
        gpsLatitude: gps.latitude,
        gpsLongitude: gps.longitude,
        takenAt: new Date().toISOString(),
      });
      await refresh();
      setAsset(null);
      setCaption('');
      setSaved(true);
      if (online) {
        void syncNow();
      }
    } catch {
      setError(t('common.errorOccurred'));
    } finally {
      setSaving(false);
    }
  };

  const remove = (item: MediaQueueItem) => {
    if (!store) {
      return;
    }
    confirmAction(
      t('capture.remove'),
      t('capture.noMedia'),
      t('common.remove'),
      () => {
        void (async () => {
          await store.removeMedia(item.id);
          await refresh();
        })();
      },
      t('common.cancel'),
    );
  };

  const contextParts = [
    fieldContext.buildingName,
    fieldContext.floorName,
    fieldContext.zoneName,
    fieldContext.roomName,
    fieldContext.lotName,
  ].filter((part): part is string => Boolean(part));

  return (
    <Screen>
      <AppHeader title={t('capture.title')} subtitle={t('capture.subtitle')} back />

      {saved ? (
        <Badge label={t('capture.saved')} tone="success" style={{ marginBottom: 10 }} />
      ) : null}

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
        <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '600' }}>
          {t('home.fieldContext')}
        </Text>
        <Text style={{ color: colors.text, fontSize: 13, marginTop: 3 }}>
          {contextParts.length > 0 ? contextParts.join(' · ') : t('home.noFieldContext')}
        </Text>
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        <Button
          label={t('capture.takePhoto')}
          icon="photo-camera"
          onPress={() => void pick('photo', 'camera')}
        />
        <Button
          label={t('capture.recordVideo')}
          icon="videocam"
          variant="secondary"
          onPress={() => void pick('video', 'camera')}
        />
        <Button
          label={t('capture.chooseLibrary')}
          icon="photo-library"
          variant="secondary"
          onPress={() => void pick('photo', 'library')}
        />
      </View>

      {asset ? (
        <Card style={{ marginBottom: 12 }}>
          {asset.kind === 'photo' ? (
            <Image
              source={{ uri: asset.uri }}
              style={{ width: '100%', height: 200, borderRadius: 10, marginBottom: 8 }}
              resizeMode="cover"
              accessibilityLabel={t('capture.photo')}
            />
          ) : (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                marginBottom: 8,
              }}
            >
              <MaterialIcons name="videocam" size={22} color={colors.primary} />
              <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>
                {asset.originalName}
              </Text>
            </View>
          )}
          <Text style={{ color: colors.textMuted, fontSize: 11 }}>
            {asset.contentType} · {Math.round(asset.sizeBytes / 1024)} KB
          </Text>
        </Card>
      ) : (
        <EmptyState icon="photo-camera" title={t('capture.title')} body={t('capture.subtitle')} />
      )}

      <SelectField
        label={t('capture.parentType')}
        value={parentType}
        options={parentTypeOptions}
        allowClear={false}
        onSelect={(value) => {
          if (!isParentType(value ?? undefined)) {
            return;
          }
          setParentType(value as ParentType);
          setParentId(null);
          if (value !== 'snag') {
            setRole('evidence');
          }
        }}
      />

      <SelectField
        label={t('capture.parent')}
        value={parentId}
        options={parentOptions}
        placeholder={t('capture.selectParent')}
        required
        onSelect={(value) => setParentId(value)}
        hint={parentOptions.length === 0 ? t('capture.noParent') : null}
      />

      {parentType === 'snag' ? (
        <SelectField
          label={t('capture.role')}
          value={role}
          options={[
            { value: 'evidence', label: t('capture.role.evidence') },
            { value: 'proof', label: t('capture.role.proof') },
          ]}
          allowClear={false}
          onSelect={(value) => setRole(value === 'proof' ? 'proof' : 'evidence')}
        />
      ) : null}

      <TextField
        label={t('capture.caption')}
        value={caption}
        onChangeText={setCaption}
        placeholder={t('field.optional')}
        maxLength={300}
      />

      <Button
        label={t('capture.save')}
        icon="cloud-upload"
        fullWidth
        loading={saving}
        disabled={!asset || !parentId}
        onPress={() => void save()}
      />

      {gpsNote ? (
        <Text style={{ color: colors.warning, fontSize: 12, marginTop: 8 }}>{gpsNote}</Text>
      ) : null}

      <Card style={{ marginTop: 12 }}>
        <Text style={{ color: colors.textMuted, fontSize: 12 }}>{t('capture.subtitle')}</Text>
      </Card>

      <SectionTitle
        title={t('capture.pendingUploads')}
        action={<Badge label={String(mediaItems.length)} />}
      />
      {mediaItems.length === 0 ? (
        <EmptyState icon="cloud-queue" title={t('capture.noMedia')} />
      ) : (
        <>
          {mediaItems.map((item) => {
            const statusKey = MEDIA_STATUS_KEYS[item.status];
            const tone = MEDIA_STATUS_TONE[item.status] ?? 'neutral';
            return (
              <Card key={item.id} style={{ marginBottom: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <MaterialIcons
                    name={item.kind === 'photo' ? 'photo' : 'videocam'}
                    size={20}
                    color={colors.primary}
                  />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}
                      numberOfLines={1}
                    >
                      {item.caption ?? item.originalName}
                    </Text>
                    <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 2 }}>
                      {formatDateTime(item.takenAt ?? item.createdAt, locale)} · {item.attempts}{' '}
                      {t('sync.attempts')}
                    </Text>
                  </View>
                  {statusKey ? <Badge label={t(statusKey)} tone={tone} /> : null}
                </View>
                {item.lastError ? (
                  <Text style={{ color: colors.danger, fontSize: 11, marginTop: 6 }}>
                    {item.lastError}
                  </Text>
                ) : null}
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  <Button
                    label={t('capture.retry')}
                    size="sm"
                    variant="secondary"
                    disabled={!online}
                    onPress={() => void syncNow()}
                  />
                  <Button
                    label={t('capture.remove')}
                    size="sm"
                    variant="ghost"
                    onPress={() => remove(item)}
                  />
                </View>
              </Card>
            );
          })}
          <Button
            label={t('capture.retryAll')}
            icon="sync"
            variant="secondary"
            fullWidth
            disabled={!online}
            onPress={() => void syncNow()}
          />
        </>
      )}

      <View style={{ height: 24 }} />
    </Screen>
  );
}
