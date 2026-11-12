'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const MAX_POINTS = 200_000;

interface ParsedCloud {
  readonly positions: Float32Array;
  readonly colors: Float32Array;
  readonly total: number;
  readonly shown: number;
  readonly size: number;
}

function parseCloud(text: string, fileName: string): ParsedCloud {
  const lines = text.split(/\r?\n/);
  const isPts = fileName.toLowerCase().endsWith('.pts');
  let start = 0;
  if (isPts) {
    const firstIndex = lines.findIndex((line) => line.trim().length > 0);
    if (firstIndex >= 0) {
      start = firstIndex + 1;
    }
  }
  const coordinates: number[] = [];
  let total = 0;
  for (let index = start; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line || line.trim().length === 0) {
      continue;
    }
    const parts = line.trim().split(/\s+/);
    if (parts.length < 3) {
      continue;
    }
    const x = Number(parts[0]);
    const y = Number(parts[1]);
    const z = Number(parts[2]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      continue;
    }
    total += 1;
    coordinates.push(x, y, z);
  }
  if (coordinates.length === 0) {
    throw new Error('EMPTY_CLOUD');
  }
  const step = Math.max(1, Math.ceil(total / MAX_POINTS));
  const shown = Math.ceil(total / step);
  const positions = new Float32Array(shown * 3);
  let minZ = Number.POSITIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let target = 0;
  for (let source = 0; source < total; source += step) {
    const x = coordinates[source * 3] ?? 0;
    const y = coordinates[source * 3 + 1] ?? 0;
    const z = coordinates[source * 3 + 2] ?? 0;
    positions[target * 3] = x;
    positions[target * 3 + 1] = y;
    positions[target * 3 + 2] = z;
    target += 1;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  const spanZ = Math.max(1e-6, maxZ - minZ);
  const colors = new Float32Array(shown * 3);
  const low = new THREE.Color('#1d4ed8');
  const high = new THREE.Color('#f59e0b');
  const color = new THREE.Color();
  for (let index = 0; index < shown; index += 1) {
    const z = positions[index * 3 + 2] ?? 0;
    color.copy(low).lerp(high, Math.min(1, Math.max(0, (z - minZ) / spanZ)));
    colors[index * 3] = color.r;
    colors[index * 3 + 1] = color.g;
    colors[index * 3 + 2] = color.b;
  }
  return {
    positions,
    colors,
    total,
    shown,
    size: Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1),
  };
}

export function PointCloudViewer({ fileUrl }: { readonly fileUrl: string }) {
  const t = useTranslations('bim.pointClouds');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [cloud, setCloud] = useState<ParsedCloud | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setCloud(null);
    const load = async () => {
      try {
        const response = await fetch(fileUrl);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const text = await response.text();
        const parsed = parseCloud(text, fileUrl.split('?')[0] ?? fileUrl);
        if (!cancelled) {
          setCloud(parsed);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : t('viewerTitle'));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [fileUrl, t]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !cloud) {
      return;
    }
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0f172a');
    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, cloud.size * 100);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    container.replaceChildren(renderer.domElement);
    renderer.domElement.className = 'size-full';
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(cloud.positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(cloud.colors, 3));
    geometry.computeBoundingSphere();
    const material = new THREE.PointsMaterial({
      size: Math.max(cloud.size / 400, 0.01),
      vertexColors: true,
      sizeAttenuation: true,
    });
    const points = new THREE.Points(geometry, material);
    scene.add(points);

    const sphere = geometry.boundingSphere;
    const center = sphere ? sphere.center.clone() : new THREE.Vector3();
    const radius = sphere ? Math.max(sphere.radius, 1) : cloud.size;
    camera.position.set(center.x + radius, center.y + radius, center.z + radius);
    camera.lookAt(center);
    controls.target.copy(center);
    controls.update();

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

    let frame = 0;
    let disposed = false;
    const animate = () => {
      if (disposed) {
        return;
      }
      controls.update();
      renderer.render(scene, camera);
      frame = window.requestAnimationFrame(animate);
    };
    animate();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      container.replaceChildren();
    };
  }, [cloud]);

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">{t('previewHint')}</p>
      <div className="relative h-[420px] w-full overflow-hidden rounded-lg border border-border bg-slate-900">
        <div ref={containerRef} className="size-full" />
        {loading ? (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/80 text-sm font-medium text-slate-100">
            {t('loadingPoints')}
          </div>
        ) : null}
        {error ? (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/85 p-6 text-center text-sm text-red-300">
            {error}
          </div>
        ) : null}
      </div>
      {cloud ? (
        <p className="text-xs text-muted-foreground">
          {t('tooManyPoints', { shown: cloud.shown, total: cloud.total })}
        </p>
      ) : null}
    </div>
  );
}
