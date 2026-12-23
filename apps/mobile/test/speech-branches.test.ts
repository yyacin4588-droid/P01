import { beforeEach, describe, expect, it, vi } from 'vitest';

type Listener = (event: never) => void;

const h = vi.hoisted(() => ({
  effects: [] as Array<() => unknown>,
  setters: [] as unknown[],
  failImport: false,
  nativeModuleAvailable: true,
  subscriptions: [] as Array<{ removed: boolean; remove: () => void }>,
  listeners: new Map<string, Listener[]>(),
}));

h.listeners = new Map<string, Listener[]>();

vi.mock('expo', () => ({
  requireOptionalNativeModule: (name: string) =>
    name === 'ExpoSpeechRecognition' && h.nativeModuleAvailable ? {} : null,
}));

vi.mock('react', () => ({
  useState: (initial: unknown) => [
    initial,
    (value: unknown) => {
      h.setters.push(value);
    },
  ],
  useEffect: (effect: () => unknown) => {
    h.effects.push(effect);
  },
}));

vi.mock('expo-speech-recognition', () => {
  if (h.failImport) {
    throw new Error('native module missing');
  }
  return {
    ExpoSpeechRecognitionModule: {
      addListener: (event: string, listener: Listener) => {
        const existing = h.listeners.get(event) ?? [];
        existing.push(listener);
        h.listeners.set(event, existing);
        const subscription = {
          removed: false,
          remove: () => {
            subscription.removed = true;
          },
        };
        h.subscriptions.push(subscription);
        return subscription;
      },
      requestPermissionsAsync: async () => ({ granted: true }),
      start: () => undefined,
      stop: () => undefined,
    },
  };
});

import { useSpeechEvents, useSpeechModule, type SpeechModuleLike } from '../src/speech';

const flush = async (): Promise<void> => {
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
};

beforeEach(() => {
  vi.resetModules();
  h.effects.length = 0;
  h.setters.length = 0;
  h.failImport = false;
  h.nativeModuleAvailable = true;
  h.subscriptions.length = 0;
  h.listeners.clear();
});

describe('useSpeechModule branches', () => {
  it('resolves to the native module when it loads', async () => {
    const initial = useSpeechModule();
    expect(initial).toBeUndefined();
    const cleanup = h.effects[0]?.() as (() => void) | undefined;
    await flush();
    expect(h.setters).toHaveLength(1);
    expect(h.setters[0]).toBeTypeOf('object');
    cleanup?.();
  });

  it('resolves to null when the native module cannot load', async () => {
    vi.resetModules();
    vi.doMock('expo-speech-recognition', () => {
      throw new Error('native module missing');
    });
    const fresh = await import('../src/speech');
    fresh.useSpeechModule();
    h.effects[0]?.();
    await flush();
    expect(h.setters).toEqual([null]);
    vi.doUnmock('expo-speech-recognition');
  });

  it('resolves to null without importing when the binary lacks the native module', async () => {
    h.nativeModuleAvailable = false;
    useSpeechModule();
    h.effects[0]?.();
    await flush();
    expect(h.setters).toEqual([null]);
  });

  it('does not publish the module after unmount (cleanup ran first)', async () => {
    useSpeechModule();
    const cleanup = h.effects[0]?.() as (() => void) | undefined;
    cleanup?.();
    await flush();
    expect(h.setters).toEqual([]);
  });
});

describe('useSpeechEvents branches', () => {
  function fakeModule(): SpeechModuleLike {
    return {
      addListener: (event: 'result' | 'end' | 'error', listener: never) => {
        const name = event as string;
        const existing = h.listeners.get(name) ?? [];
        existing.push(listener as Listener);
        h.listeners.set(name, existing);
        const subscription = {
          removed: false,
          remove: () => {
            subscription.removed = true;
          },
        };
        h.subscriptions.push(subscription);
        return subscription;
      },
      requestPermissionsAsync: async () => ({ granted: true }),
      start: () => undefined,
      stop: () => undefined,
    };
  }

  it('does nothing while the module is still loading or unavailable', () => {
    useSpeechEvents(undefined, { onResult: () => undefined });
    expect(h.effects[0]?.()).toBeUndefined();
    useSpeechEvents(null, { onResult: () => undefined });
    expect(h.effects[1]?.()).toBeUndefined();
    expect(h.subscriptions).toHaveLength(0);
  });

  it('forwards trimmed non-empty transcripts and end/error events, then unsubscribes', () => {
    const results: string[] = [];
    let ended = 0;
    let errored = 0;
    useSpeechEvents(fakeModule(), {
      onResult: (text) => {
        results.push(text);
      },
      onEnd: () => {
        ended += 1;
      },
      onError: () => {
        errored += 1;
      },
    });
    const cleanup = h.effects[0]?.() as (() => void) | undefined;

    const resultListener = h.listeners.get('result')?.[0] as
      ((event: { results: Array<{ transcript?: string }> }) => void) | undefined;
    resultListener?.({ results: [{ transcript: '  fissure au mur  ' }] });
    resultListener?.({ results: [{ transcript: '   ' }] });
    resultListener?.({ results: [{}] });
    resultListener?.({ results: [] });
    expect(results).toEqual(['fissure au mur']);

    (h.listeners.get('end')?.[0] as (() => void) | undefined)?.();
    (h.listeners.get('error')?.[0] as (() => void) | undefined)?.();
    expect(ended).toBe(1);
    expect(errored).toBe(1);
    expect(h.subscriptions).toHaveLength(3);

    cleanup?.();
    expect(h.subscriptions.every((s) => s.removed)).toBe(true);
  });

  it('subscribes only to the events that were provided', () => {
    useSpeechEvents(fakeModule(), { onEnd: () => undefined });
    const cleanup = h.effects[0]?.() as (() => void) | undefined;
    expect(h.listeners.has('result')).toBe(false);
    expect(h.listeners.has('end')).toBe(true);
    expect(h.listeners.has('error')).toBe(false);
    cleanup?.();
    expect(h.subscriptions[0]?.removed).toBe(true);
  });
});
