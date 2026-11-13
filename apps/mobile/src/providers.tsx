import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { API_URL } from './config';
import { AuthProvider } from './auth/context';
import { I18nProvider } from './i18n';
import {
  DEFAULT_PREFERENCES,
  loadPreferences,
  savePreferences,
  type StoredPreferences,
} from './preferences/storage';
import { ThemeProvider } from './theme';
import { WorkspaceProvider } from './workspace/context';

/**
 * Composes the application providers after the device preferences have been
 * restored, so the first paint already uses the saved language and theme.
 */
export function Providers({ children }: { readonly children: ReactNode }) {
  const [preferences, setPreferences] = useState<StoredPreferences | null>(null);
  const preferencesRef = useRef<StoredPreferences>(DEFAULT_PREFERENCES);

  useEffect(() => {
    let active = true;
    void loadPreferences().then((stored) => {
      if (!active) {
        return;
      }
      preferencesRef.current = stored;
      setPreferences(stored);
    });
    return () => {
      active = false;
    };
  }, []);

  const updatePreferences = useCallback((patch: Partial<StoredPreferences>) => {
    const next: StoredPreferences = { ...preferencesRef.current, ...patch };
    preferencesRef.current = next;
    setPreferences(next);
    void savePreferences(next);
  }, []);

  if (!preferences) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <I18nProvider
      initialLocale={preferences.locale}
      onLocaleChange={(locale) => updatePreferences({ locale })}
    >
      <ThemeProvider
        initialMode={preferences.themeMode}
        onModeChange={(themeMode) => updatePreferences({ themeMode })}
      >
        <AuthProvider baseUrl={API_URL}>
          <WorkspaceProvider>{children}</WorkspaceProvider>
        </AuthProvider>
      </ThemeProvider>
    </I18nProvider>
  );
}
