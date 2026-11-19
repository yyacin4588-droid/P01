import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../src/components/text';
import { useAuth } from '../../src/auth/context';
import { usePermissions } from '../../src/auth/permissions';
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
  SectionTitle,
  SelectField,
  type SelectOptionView,
} from '../../src/components/ui';
import type { BimElement, BimModel } from '../../src/api/types';
import { useI18n, type TranslationKey } from '../../src/i18n';
import {
  MAX_PREVIEW_ELEMENTS,
  projectScene,
  selectPreviewElements,
} from '../../src/lib/bim-projection';
import { useSync } from '../../src/sync/context';
import { useTheme } from '../../src/theme';
import { useWorkspace } from '../../src/workspace/context';

const MODEL_STATUS_KEYS: Readonly<Record<string, TranslationKey>> = {
  uploaded: 'bim.status.uploaded',
  processing: 'bim.status.processing',
  ready: 'bim.status.ready',
  failed: 'bim.status.failed',
};

const DISCIPLINE_KEYS: Readonly<Record<string, TranslationKey>> = {
  architecture: 'bim.discipline.architecture',
  structure: 'bim.discipline.structure',
  mep: 'bim.discipline.mep',
  vrd: 'bim.discipline.vrd',
  other: 'bim.discipline.other',
};

export default function BimRoute() {
  const { colors, radii } = useTheme();
  const { t } = useI18n();
  const { can } = usePermissions();
  const { client: api } = useAuth();
  const { tenantId, project } = useWorkspace();
  const { online } = useSync();
  const [models, setModels] = useState<readonly BimModel[]>([]);
  const [modelId, setModelId] = useState<string | null>(null);
  const [elements, setElements] = useState<readonly BimElement[]>([]);
  const [modelsLoading, setModelsLoading] = useState(true);
  const [elementsLoading, setElementsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [yawDeg, setYawDeg] = useState(35);
  const [pitchDeg, setPitchDeg] = useState(32);
  const [zoom, setZoom] = useState(1);
  const [viewport, setViewport] = useState({ width: 0, height: 340 });

  const loadModels = useCallback(async () => {
    if (!tenantId || !project) {
      return;
    }
    setModelsLoading(true);
    setError(null);
    try {
      const result = await api.listBimModels(tenantId, project.id);
      setModels(result.items);
      setModelId((current) => {
        if (current && result.items.some((model) => model.id === current)) {
          return current;
        }
        const ready = result.items.find((model) => model.status === 'ready');
        return ready?.id ?? result.items[0]?.id ?? null;
      });
    } catch {
      setError(t('common.errorOccurred'));
    } finally {
      setModelsLoading(false);
    }
  }, [api, project, t, tenantId]);

  useEffect(() => {
    if (!online) {
      setModelsLoading(false);
      return;
    }
    void loadModels();
  }, [loadModels, online]);

  const loadElements = useCallback(
    async (selectedModelId: string) => {
      if (!tenantId || !project) {
        return;
      }
      setElementsLoading(true);
      setError(null);
      try {
        const all: BimElement[] = [];
        let page = 1;
        for (;;) {
          const result = await api.listBimElements(tenantId, project.id, selectedModelId, page);
          all.push(...result.items);
          if (all.length >= result.total || result.items.length === 0 || page >= 200) {
            break;
          }
          page += 1;
        }
        setElements(all);
      } catch {
        setElements([]);
        setError(t('common.errorOccurred'));
      } finally {
        setElementsLoading(false);
      }
    },
    [api, project, t, tenantId],
  );

  useEffect(() => {
    if (!modelId || !online) {
      setElements([]);
      return;
    }
    let active = true;
    void (async () => {
      if (active) {
        await loadElements(modelId);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadElements, modelId, online]);

  const selectedModel = models.find((model) => model.id === modelId) ?? null;

  const preview = useMemo(() => {
    if (elements.length === 0 || viewport.width <= 0) {
      return [];
    }
    const selected = selectPreviewElements(
      elements.map((element) => ({
        id: element.id,
        ifcType: element.ifcType,
        bounds: element.bounds,
      })),
      MAX_PREVIEW_ELEMENTS,
    );
    return projectScene(selected, {
      width: viewport.width,
      height: viewport.height,
      padding: 14,
      yawDeg,
      pitchDeg,
      zoom,
    });
  }, [elements, pitchDeg, viewport.height, viewport.width, yawDeg, zoom]);

  const modelOptions = useMemo<readonly SelectOptionView[]>(
    () =>
      models.map((model) => ({
        value: model.id,
        label: `${model.name} · ${t(MODEL_STATUS_KEYS[model.status] ?? 'bim.modelStatus')}`,
      })),
    [models, t],
  );

  if (!can('bim:read')) {
    return (
      <Screen>
        <AppHeader title={t('bim.title')} back />
        <EmptyState icon="lock" title={t('common.permissionDenied')} />
      </Screen>
    );
  }

  if (!online) {
    return (
      <Screen>
        <AppHeader title={t('bim.title')} subtitle={t('bim.subtitle')} back />
        <EmptyState
          icon="cloud-off"
          title={t('bim.offlineUnavailable')}
          body={t('bim.onlineOnly')}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <AppHeader
        title={t('bim.title')}
        subtitle={t('bim.subtitle')}
        back
        right={
          <IconButton
            icon="refresh"
            label={t('common.refresh')}
            onPress={() => void loadModels()}
          />
        }
      />

      {error ? <ErrorState message={error} onRetry={() => void loadModels()} /> : null}

      {modelsLoading ? (
        <LoadingState />
      ) : models.length === 0 ? (
        <EmptyState icon="view-in-ar" title={t('bim.noModels')} body={t('bim.onlineOnly')} />
      ) : (
        <>
          <SelectField
            label={t('bim.models')}
            value={modelId}
            options={modelOptions}
            allowClear={false}
            onSelect={(value) => setModelId(value)}
          />

          {selectedModel ? (
            <Card style={{ marginBottom: 12 }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <Badge
                  label={t(MODEL_STATUS_KEYS[selectedModel.status] ?? 'bim.modelStatus')}
                  tone={
                    selectedModel.status === 'ready'
                      ? 'success'
                      : selectedModel.status === 'failed'
                        ? 'danger'
                        : 'info'
                  }
                />
                <Badge
                  label={t(DISCIPLINE_KEYS[selectedModel.discipline] ?? 'bim.discipline')}
                  tone="neutral"
                />
                <Badge
                  label={t('bim.elementCount', { count: selectedModel.elementCount })}
                  tone="neutral"
                />
              </View>
              <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 8 }}>
                {t('bim.storey')}: {selectedModel.storeyCount}
              </Text>
              {selectedModel.processingError ? (
                <Text style={{ color: colors.danger, fontSize: 12, marginTop: 6 }}>
                  {selectedModel.processingError}
                </Text>
              ) : null}
            </Card>
          ) : null}

          <SectionTitle title={t('bim.preview')} />
          <View
            onLayout={(event) => {
              const { width, height } = event.nativeEvent.layout;
              setViewport({ width, height });
            }}
            style={{
              height: 340,
              borderRadius: radii.lg,
              backgroundColor: colors.surfaceMuted,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: colors.border,
              overflow: 'hidden',
              marginBottom: 10,
            }}
          >
            {elementsLoading ? (
              <View style={styles.centered}>
                <LoadingState label={t('bim.loadingElements')} />
              </View>
            ) : preview.length === 0 ? (
              <View style={styles.centered}>
                <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center' }}>
                  {t('bim.noBounds')}
                </Text>
              </View>
            ) : (
              preview.map((box) => (
                <View
                  key={box.id}
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: box.left,
                    top: box.top,
                    width: box.width,
                    height: box.height,
                    backgroundColor: box.color,
                    opacity: box.opacity,
                    borderWidth: StyleSheet.hairlineWidth,
                    borderColor: colors.surface,
                  }}
                />
              ))
            )}
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
            <IconButton
              icon="rotate-left"
              label={t('bim.yawLeft')}
              onPress={() => setYawDeg((value) => value - 15)}
            />
            <IconButton
              icon="rotate-right"
              label={t('bim.yawRight')}
              onPress={() => setYawDeg((value) => value + 15)}
            />
            <IconButton
              icon="keyboard-arrow-up"
              label={t('bim.tiltUp')}
              onPress={() => setPitchDeg((value) => Math.min(82, value + 8))}
            />
            <IconButton
              icon="keyboard-arrow-down"
              label={t('bim.tiltDown')}
              onPress={() => setPitchDeg((value) => Math.max(8, value - 8))}
            />
            <IconButton
              icon="zoom-in"
              label={t('bim.zoomIn')}
              onPress={() => setZoom((value) => Math.min(4, Number((value + 0.2).toFixed(2))))}
            />
            <IconButton
              icon="zoom-out"
              label={t('bim.zoomOut')}
              onPress={() => setZoom((value) => Math.max(0.4, Number((value - 0.2).toFixed(2))))}
            />
            <IconButton
              icon="restart-alt"
              label={t('bim.resetView')}
              onPress={() => {
                setYawDeg(35);
                setPitchDeg(32);
                setZoom(1);
              }}
            />
          </View>
          <Text style={{ color: colors.textMuted, fontSize: 11, marginBottom: 12 }}>
            {t('bim.previewHint')} ·{' '}
            {t('bim.previewCount', {
              shown: Math.min(elements.length, MAX_PREVIEW_ELEMENTS),
              total: elements.length,
            })}
          </Text>

          <SectionTitle
            title={t('bim.elements')}
            action={<Badge label={String(elements.length)} />}
          />
          {elementsLoading ? (
            <LoadingState label={t('bim.loadingElements')} />
          ) : elements.length === 0 ? (
            <EmptyState icon="view-in-ar" title={t('bim.noElements')} />
          ) : (
            elements
              .slice(0, 40)
              .map((element) => (
                <ListRow
                  key={element.id}
                  icon="view-in-ar"
                  title={element.name ?? element.ifcType}
                  subtitle={[
                    element.ifcType,
                    element.storeyName,
                    `${Object.keys(element.quantities).length} ${t('bim.quantities')}`,
                  ]
                    .filter((part): part is string => Boolean(part))
                    .join(' · ')}
                />
              ))
          )}

          <Card style={{ marginTop: 8 }}>
            <Text style={{ color: colors.textMuted, fontSize: 12 }}>{t('bim.onlineOnly')}</Text>
          </Card>
        </>
      )}

      <View style={{ height: 24 }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
