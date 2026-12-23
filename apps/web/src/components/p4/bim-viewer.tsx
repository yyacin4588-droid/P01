'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Button } from '@p01/ui';
import type {
  BimComparisonMode,
  FourDElement,
  FourDTimeline,
  PlannedActualComparison,
  PlannedActualElementResult,
} from '@/lib/types';

type ElementState =
  | 'upcoming'
  | 'in_progress'
  | 'completed'
  | 'delayed'
  | 'unlinked'
  | 'ahead'
  | 'on_track'
  | 'behind';

const STATE_COLORS: Readonly<Record<ElementState, string>> = {
  upcoming: '#cbd5e1',
  in_progress: '#2563eb',
  completed: '#16a34a',
  delayed: '#dc2626',
  unlinked: '#94a3b8',
  ahead: '#16a34a',
  on_track: '#2563eb',
  behind: '#dc2626',
};

const MAX_MESHES = 25_000;
const MAX_FALLBACK_ITEMS = 200;

function elementState(element: FourDElement | undefined, dateMs: number): ElementState {
  if (!element || !element.startDate || !element.endDate) {
    return 'unlinked';
  }
  const start = Date.parse(element.startDate);
  const end = Date.parse(element.endDate);
  if (Number.isNaN(start) || Number.isNaN(end)) {
    return 'unlinked';
  }
  if (dateMs < start) {
    return 'upcoming';
  }
  if (dateMs <= end) {
    return 'in_progress';
  }
  return element.progress >= 99.999 ? 'completed' : 'delayed';
}

function comparisonState(
  element: PlannedActualElementResult | undefined,
  mode: BimComparisonMode,
): ElementState {
  if (!element || element.verdict === 'unlinked') {
    return 'unlinked';
  }
  if (mode === 'planned') {
    if (element.plannedProgress >= 99.999) {
      return 'completed';
    }
    if (element.plannedProgress <= 0) {
      return 'upcoming';
    }
    return 'in_progress';
  }
  if (mode === 'actual') {
    if (element.actualProgress >= 99.999) {
      return 'completed';
    }
    if (element.late || element.verdict === 'behind') {
      return 'delayed';
    }
    return 'in_progress';
  }
  return element.verdict;
}

interface FallbackElement {
  readonly expressId: number;
  readonly name: string | null;
  readonly ifcType: string;
  readonly storeyName: string | null;
  readonly state: ElementState;
}

interface BimViewerProps {
  readonly fileUrl: string | null;
  readonly timeline: FourDTimeline | undefined;
  readonly comparison?: PlannedActualComparison | undefined;
  readonly comparisonMode?: BimComparisonMode;
  readonly modelId?: string | undefined;
  readonly date: string;
  readonly statusFilter?: string;
  readonly storeyFilter?: string;
  readonly selectedExpressId: number | null;
  readonly onSelect: (expressId: number | null) => void;
  readonly onOpenModels?: (() => void) | undefined;
  readonly onLoaded?: (meshCount: number) => void;
}

export function BimViewer({
  fileUrl,
  timeline,
  comparison,
  comparisonMode = 'variance',
  modelId,
  date,
  statusFilter = 'all',
  storeyFilter = 'all',
  selectedExpressId,
  onSelect,
  onOpenModels,
  onLoaded,
}: BimViewerProps) {
  const t = useTranslations('bim.viewer');
  const bim = useTranslations('bim');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const groupRef = useRef<THREE.Group | null>(null);
  const helperRef = useRef<THREE.BoxHelper | null>(null);
  const meshesRef = useRef<Map<number, THREE.Mesh>>(new Map());
  const materialsRef = useRef<Record<ElementState, THREE.Material> | null>(null);
  const timelineRef = useRef(timeline);
  const dateRef = useRef(date);
  const onSelectRef = useRef(onSelect);
  const onLoadedRef = useRef(onLoaded);
  const statusFilterRef = useRef(statusFilter);
  const storeyFilterRef = useRef(storeyFilter);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [meshCount, setMeshCount] = useState(0);
  const [webglFailed, setWebglFailed] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);

  const timelineByExpressId = useMemo(
    () =>
      new Map(
        (timeline?.elements ?? [])
          .filter((element) => !modelId || element.modelId === modelId)
          .map((element) => [element.expressId, element]),
      ),
    [timeline, modelId],
  );
  const timelineByExpressIdRef = useRef(timelineByExpressId);
  timelineByExpressIdRef.current = timelineByExpressId;

  const comparisonByExpressId = useMemo(
    () =>
      new Map(
        (comparison?.elements ?? [])
          .filter((element) => !modelId || element.modelId === modelId)
          .map((element) => [element.expressId, element]),
      ),
    [comparison, modelId],
  );
  const comparisonByExpressIdRef = useRef(comparisonByExpressId);
  comparisonByExpressIdRef.current = comparisonByExpressId;
  const comparisonRef = useRef(comparison);
  comparisonRef.current = comparison;
  const comparisonModeRef = useRef(comparisonMode);
  comparisonModeRef.current = comparisonMode;

  const fallbackElements = useMemo<readonly FallbackElement[]>(() => {
    if (comparison) {
      return (comparison.elements ?? [])
        .filter((element) => !modelId || element.modelId === modelId)
        .map((element) => ({
          expressId: element.expressId,
          name: element.name,
          ifcType: element.ifcType,
          storeyName: element.storeyName,
          state: comparisonState(element, comparisonMode),
        }))
        .filter(
          (element) =>
            (statusFilter === 'all' || element.state === statusFilter) &&
            (storeyFilter === 'all' || (element.storeyName ?? '') === storeyFilter),
        );
    }
    const dateMs = Date.parse(`${date}T12:00:00Z`);
    return (timeline?.elements ?? [])
      .filter((element) => !modelId || element.modelId === modelId)
      .map((element) => ({
        expressId: element.expressId,
        name: element.name,
        ifcType: element.ifcType,
        storeyName: element.storeyName,
        state: elementState(element, dateMs),
      }))
      .filter(
        (element) =>
          (statusFilter === 'all' || element.state === statusFilter) &&
          (storeyFilter === 'all' || (element.storeyName ?? '') === storeyFilter),
      );
  }, [comparison, comparisonMode, date, modelId, statusFilter, storeyFilter, timeline]);

  useEffect(() => {
    timelineRef.current = timeline;
    dateRef.current = date;
    onSelectRef.current = onSelect;
    onLoadedRef.current = onLoaded;
    statusFilterRef.current = statusFilter;
    storeyFilterRef.current = storeyFilter;
  }, [timeline, date, onSelect, onLoaded, statusFilter, storeyFilter]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !fileUrl) {
      return;
    }

    let disposed = false;
    setLoading(true);
    setError(null);
    setMeshCount(0);
    setWebglFailed(false);

    const supportsWebgl = () => {
      try {
        const probe = document.createElement('canvas');
        return Boolean(probe.getContext('webgl2') ?? probe.getContext('webgl'));
      } catch {
        return false;
      }
    };
    if (!supportsWebgl()) {
      setWebglFailed(true);
      setLoading(false);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      setWebglFailed(true);
      setLoading(false);
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#f1f5f9');
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 50_000);
    camera.position.set(12, 10, 12);
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.replaceChildren(renderer.domElement);
    renderer.domElement.className = 'size-full';
    renderer.domElement.setAttribute('aria-label', t('title'));

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;

    scene.add(new THREE.HemisphereLight(0xffffff, 0x94a3b8, 2.1));
    const sun = new THREE.DirectionalLight(0xffffff, 2.4);
    sun.position.set(20, 40, 25);
    scene.add(sun);

    const group = new THREE.Group();
    group.rotation.x = -Math.PI / 2;
    scene.add(group);

    const materials: Record<ElementState, THREE.Material> = {
      upcoming: new THREE.MeshStandardMaterial({ color: STATE_COLORS.upcoming, roughness: 0.85 }),
      in_progress: new THREE.MeshStandardMaterial({
        color: STATE_COLORS.in_progress,
        roughness: 0.7,
      }),
      completed: new THREE.MeshStandardMaterial({ color: STATE_COLORS.completed, roughness: 0.75 }),
      delayed: new THREE.MeshStandardMaterial({ color: STATE_COLORS.delayed, roughness: 0.75 }),
      unlinked: new THREE.MeshStandardMaterial({
        color: STATE_COLORS.unlinked,
        roughness: 0.9,
        transparent: true,
        opacity: 0.65,
      }),
      ahead: new THREE.MeshStandardMaterial({ color: STATE_COLORS.ahead, roughness: 0.75 }),
      on_track: new THREE.MeshStandardMaterial({ color: STATE_COLORS.on_track, roughness: 0.75 }),
      behind: new THREE.MeshStandardMaterial({ color: STATE_COLORS.behind, roughness: 0.75 }),
    };
    const helper = new THREE.BoxHelper(new THREE.Object3D(), new THREE.Color('#f59e0b'));
    helper.visible = false;
    scene.add(helper);

    rendererRef.current = renderer;
    sceneRef.current = scene;
    cameraRef.current = camera;
    controlsRef.current = controls;
    groupRef.current = group;
    helperRef.current = helper;
    materialsRef.current = materials;
    meshesRef.current = new Map();

    const resize = () => {
      const width = container.clientWidth || 640;
      const height = container.clientHeight || 420;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    let animationFrame = 0;
    let running = false;
    let pageVisible = document.visibilityState === 'visible';
    let intersecting = true;
    let contextLost = false;
    const draw = () => {
      if (disposed || contextLost) {
        return;
      }
      controls.update();
      renderer.render(scene, camera);
    };
    const tick = () => {
      if (disposed || !running) {
        return;
      }
      draw();
      animationFrame = window.requestAnimationFrame(tick);
    };
    const syncLoop = () => {
      const shouldRun = !disposed && !contextLost && pageVisible && intersecting;
      if (shouldRun && !running) {
        running = true;
        animationFrame = window.requestAnimationFrame(tick);
      } else if (!shouldRun && running) {
        running = false;
        window.cancelAnimationFrame(animationFrame);
      }
    };
    const onVisibilityChange = () => {
      pageVisible = document.visibilityState === 'visible';
      syncLoop();
    };
    const onContextLost = (event: Event) => {
      event.preventDefault();
      contextLost = true;
      if (running) {
        running = false;
        window.cancelAnimationFrame(animationFrame);
      }
      setLoading(false);
      setWebglFailed(true);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    let intersectionObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          intersecting = entries[0]?.isIntersecting ?? true;
          syncLoop();
        },
        { threshold: 0.01 },
      );
      intersectionObserver.observe(container);
    }
    syncLoop();

    const raycaster = new THREE.Raycaster();
    let pointerStart: { x: number; y: number } | null = null;
    const onPointerDown = (event: PointerEvent) => {
      pointerStart = { x: event.clientX, y: event.clientY };
    };
    const onPointerUp = (event: PointerEvent) => {
      if (!pointerStart) {
        return;
      }
      const distance = Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y);
      pointerStart = null;
      if (distance > 6) {
        return;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      const pointer = new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(group.children, false);
      const first = hits.find(
        (hit) => typeof hit.object.userData.expressId === 'number' && hit.object.visible,
      );
      onSelectRef.current(first ? (first.object.userData.expressId as number) : null);
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const load = async () => {
      try {
        const { IfcAPI } = await import('web-ifc');
        const ifcApi = new IfcAPI();
        ifcApi.SetWasmPath('/wasm/', true);
        await ifcApi.Init();
        if (disposed) {
          return;
        }
        const response = await fetch(fileUrl);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const buffer = new Uint8Array(await response.arrayBuffer());
        if (disposed) {
          return;
        }
        const modelID = ifcApi.OpenModel(buffer, { COORDINATE_TO_ORIGIN: true });
        const meshes = meshesRef.current;
        const map = timelineByExpressIdRef.current;
        const comparisonMap = comparisonByExpressIdRef.current;
        const hasComparison = comparisonRef.current !== undefined;
        const mode = comparisonModeRef.current;
        const dateMs = Date.parse(`${dateRef.current}T12:00:00Z`);
        let count = 0;
        ifcApi.StreamAllMeshes(modelID, (flatMesh) => {
          if (disposed || count >= MAX_MESHES) {
            return;
          }
          const expressId = flatMesh.expressID;
          if (meshes.has(expressId)) {
            return;
          }
          const state = hasComparison
            ? comparisonState(comparisonMap.get(expressId), mode)
            : elementState(map.get(expressId), dateMs);
          const element = hasComparison
            ? comparisonMap.get(expressId)
            : map.get(expressId);
          const storey = element?.storeyName ?? null;
          const currentStatusFilter = statusFilterRef.current;
          const currentStoreyFilter = storeyFilterRef.current;
          const visible =
            (currentStatusFilter === 'all' || state === currentStatusFilter) &&
            (currentStoreyFilter === 'all' || (storey ?? '') === currentStoreyFilter);
          for (let index = 0; index < flatMesh.geometries.size(); index += 1) {
            const placed = flatMesh.geometries.get(index);
            const ifcGeometry = ifcApi.GetGeometry(modelID, placed.geometryExpressID);
            try {
              const vertexData = ifcApi.GetVertexArray(
                ifcGeometry.GetVertexData(),
                ifcGeometry.GetVertexDataSize(),
              );
              const indexData = ifcApi.GetIndexArray(
                ifcGeometry.GetIndexData(),
                ifcGeometry.GetIndexDataSize(),
              );
              if (vertexData.length < 6 || indexData.length === 0) {
                continue;
              }
              const vertexCount = vertexData.length / 6;
              const positions = new Float32Array(vertexCount * 3);
              const normals = new Float32Array(vertexCount * 3);
              for (let vertex = 0; vertex < vertexCount; vertex += 1) {
                positions[vertex * 3] = vertexData[vertex * 6] ?? 0;
                positions[vertex * 3 + 1] = vertexData[vertex * 6 + 1] ?? 0;
                positions[vertex * 3 + 2] = vertexData[vertex * 6 + 2] ?? 0;
                normals[vertex * 3] = vertexData[vertex * 6 + 3] ?? 0;
                normals[vertex * 3 + 1] = vertexData[vertex * 6 + 4] ?? 0;
                normals[vertex * 3 + 2] = vertexData[vertex * 6 + 5] ?? 0;
              }
              const geometry = new THREE.BufferGeometry();
              geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
              geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
              geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(indexData), 1));
              geometry.applyMatrix4(new THREE.Matrix4().fromArray(placed.flatTransformation));
              const mesh = new THREE.Mesh(geometry, materials[state]);
              mesh.userData.expressId = expressId;
              mesh.visible = visible;
              group.add(mesh);
              meshes.set(expressId, mesh);
              count += 1;
            } finally {
              ifcGeometry.delete();
            }
          }
        });

        if (disposed) {
          return;
        }
        if (count === 0) {
          throw new Error(t('loadError'));
        }
        const box = new THREE.Box3().setFromObject(group);
        const center = box.getCenter(new THREE.Vector3());
        group.position.sub(center);
        const size = box.getSize(new THREE.Vector3());
        const maxDimension = Math.max(size.x, size.y, size.z, 1);
        camera.near = maxDimension / 1_000;
        camera.far = maxDimension * 100;
        camera.position.set(maxDimension * 1.1, maxDimension * 0.9, maxDimension * 1.1);
        camera.updateProjectionMatrix();
        controls.target.set(0, 0, 0);
        controls.update();
        setMeshCount(count);
        onLoadedRef.current?.(count);
      } catch (loadError) {
        if (!disposed) {
          setError(loadError instanceof Error ? loadError.message : t('loadError'));
        }
      } finally {
        if (!disposed) {
          setLoading(false);
        }
      }
    };
    void load();

    return () => {
      disposed = true;
      running = false;
      window.cancelAnimationFrame(animationFrame);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      intersectionObserver?.disconnect();
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      for (const mesh of meshesRef.current.values()) {
        mesh.geometry.dispose();
      }
      meshesRef.current.clear();
      for (const material of Object.values(materials)) {
        material.dispose();
      }
      helper.geometry.dispose();
      helper.material.dispose();
      renderer.dispose();
      container.replaceChildren();
      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      groupRef.current = null;
      helperRef.current = null;
      materialsRef.current = null;
    };
    // The viewer is rebuilt only when the selected model file changes or the user retries.
  }, [fileUrl, retryNonce]);

  useEffect(() => {
    const materials = materialsRef.current;
    if (!materials) {
      return;
    }
    const dateMs = Date.parse(`${date}T12:00:00Z`);
    for (const [expressId, mesh] of meshesRef.current) {
      const element = comparison
        ? comparisonByExpressId.get(expressId)
        : timelineByExpressId.get(expressId);
      const state = comparison
        ? comparisonState(comparisonByExpressId.get(expressId), comparisonMode)
        : elementState(timelineByExpressId.get(expressId), dateMs);
      mesh.material = materials[state];
      const storey = element?.storeyName ?? null;
      const matchesStatus = statusFilter === 'all' || state === statusFilter;
      const matchesStorey = storeyFilter === 'all' || (storey ?? '') === storeyFilter;
      mesh.visible = matchesStatus && matchesStorey;
    }
  }, [
    date,
    timelineByExpressId,
    comparison,
    comparisonByExpressId,
    comparisonMode,
    statusFilter,
    storeyFilter,
    meshCount,
  ]);

  useEffect(() => {
    const helper = helperRef.current;
    if (!helper) {
      return;
    }
    const mesh = selectedExpressId === null ? null : meshesRef.current.get(selectedExpressId);
    if (!mesh) {
      helper.visible = false;
      return;
    }
    helper.setFromObject(mesh);
    helper.visible = true;
  }, [selectedExpressId, meshCount]);

  if (!fileUrl) {
    return null;
  }

  const stateLabel = (state: ElementState) => {
    if (state === 'ahead' || state === 'on_track' || state === 'behind') {
      return bim(`comparison.verdicts.${state}`);
    }
    if (state === 'in_progress') {
      return t('inProgress');
    }
    return t(state);
  };

  const shownFallback = fallbackElements.slice(0, MAX_FALLBACK_ITEMS);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-lg border border-border bg-muted ${
        webglFailed ? '' : 'h-[520px]'
      }`}
    >
      <div ref={containerRef} className={webglFailed ? 'hidden' : 'size-full'} />
      {loading && !webglFailed ? (
        <div className="absolute inset-0 flex items-center justify-center bg-background/70 text-sm font-medium">
          {t('loading')}
        </div>
      ) : null}
      {error && !webglFailed ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/90 p-6 text-center">
          <div>
            <p className="text-sm font-medium text-destructive">{t('loadError')}</p>
            <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">{error}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setError(null);
                setRetryNonce((value) => value + 1);
              }}
            >
              {t('retry')}
            </Button>
            {onOpenModels ? (
              <Button type="button" size="sm" variant="ghost" onClick={onOpenModels}>
                {t('openModels')}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
      {webglFailed ? (
        <div role="region" aria-label={t('webglTitle')} className="flex flex-col bg-background">
          <div className="border-b border-border bg-muted/40 p-3">
            <p className="text-sm font-medium">{t('webglTitle')}</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">{t('webglBody')}</p>
          </div>
          <div className="max-h-[360px] min-h-0 flex-1 overflow-y-auto p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium">{t('fallbackTitle')}</p>
              <p className="text-xs text-muted-foreground">
                {t('filterSummary', {
                  shown: shownFallback.length,
                  total: fallbackElements.length,
                })}
              </p>
            </div>
            {fallbackElements.length === 0 ? (
              <p className="rounded-md border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                {t('fallbackEmpty')}
              </p>
            ) : (
              <>
                <p className="mb-2 text-xs text-muted-foreground">{t('fallbackHint')}</p>
                <ul className="space-y-1.5">
                  {shownFallback.map((element) => {
                    const selected = element.expressId === selectedExpressId;
                    return (
                      <li key={element.expressId}>
                        <button
                          type="button"
                          onClick={() => onSelect(element.expressId)}
                          aria-pressed={selected}
                          className={`flex w-full items-center justify-between gap-3 rounded-md border px-2.5 py-2 text-start text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            selected
                              ? 'border-primary/50 bg-primary/10'
                              : 'border-border bg-card hover:bg-accent'
                          }`}
                        >
                          <span className="min-w-0">
                            <span className="block truncate font-medium">
                              {element.name ?? `#${element.expressId}`}
                            </span>
                            <span className="block truncate text-muted-foreground">
                              {element.ifcType}
                              {element.storeyName ? ` · ${element.storeyName}` : ''} · #
                              {element.expressId}
                            </span>
                          </span>
                          <span
                            className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[11px]"
                            style={{ borderColor: STATE_COLORS[element.state] }}
                          >
                            {stateLabel(element.state)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>
        </div>
      ) : null}
      {meshCount > MAX_MESHES && !webglFailed ? (
        <p className="absolute bottom-2 start-2 rounded bg-background/85 px-2 py-1 text-xs text-muted-foreground">
          {t('meshesLimit', { count: meshCount })}
        </p>
      ) : null}
    </div>
  );
}
