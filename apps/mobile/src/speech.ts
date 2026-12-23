import { requireOptionalNativeModule } from 'expo';
import { useEffect, useState } from 'react';

interface SpeechSubscription {
  readonly remove: () => void;
}

interface SpeechResultEvent {
  readonly results: readonly { readonly transcript?: string }[];
}

interface SpeechStartOptions {
  readonly lang: string;
  readonly interimResults: boolean;
  readonly continuous: boolean;
  readonly addsPunctuation: boolean;
}

export interface SpeechModuleLike {
  addListener(event: 'result', listener: (event: SpeechResultEvent) => void): SpeechSubscription;
  addListener(event: 'end', listener: () => void): SpeechSubscription;
  addListener(event: 'error', listener: () => void): SpeechSubscription;
  requestPermissionsAsync(): Promise<{ readonly granted: boolean }>;
  start(options: SpeechStartOptions): void;
  stop(): void;
}

interface SpeechEvents {
  readonly onResult?: (text: string) => void;
  readonly onEnd?: () => void;
  readonly onError?: () => void;
}

/**
 * Loads speech recognition lazily. Expo Go does not ship this native module,
 * so `undefined` means "still loading" and `null` means "unavailable".
 */
export function useSpeechModule(): SpeechModuleLike | null | undefined {
  const [module, setModule] = useState<SpeechModuleLike | null>();

  useEffect(() => {
    let active = true;
    // The package evaluates requireNativeModule at import time, which throws in
    // Expo Go because that binary does not ship the speech native module. Check
    // for the module first so the screen stays usable and dictation is hidden.
    if (!requireOptionalNativeModule('ExpoSpeechRecognition')) {
      setModule(null);
      return;
    }
    import('expo-speech-recognition')
      .then((loaded) => {
        if (active) setModule(loaded.ExpoSpeechRecognitionModule);
      })
      .catch(() => {
        if (active) setModule(null);
      });
    return () => {
      active = false;
    };
  }, []);

  return module;
}

export function useSpeechEvents(
  module: SpeechModuleLike | null | undefined,
  events: SpeechEvents,
): void {
  const { onResult, onEnd, onError } = events;

  useEffect(() => {
    if (!module) return;
    const subscriptions: SpeechSubscription[] = [];
    if (onResult) {
      subscriptions.push(
        module.addListener('result', (event) => {
          const transcript = event.results[0]?.transcript?.trim();
          if (transcript) onResult(transcript);
        }),
      );
    }
    if (onEnd) subscriptions.push(module.addListener('end', onEnd));
    if (onError) subscriptions.push(module.addListener('error', onError));
    return () => {
      for (const subscription of subscriptions) subscription.remove();
    };
  }, [module, onResult, onEnd, onError]);
}
