import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { fontFamilies, type FontFamilies } from './fonts';

export type ThemeMode = 'light' | 'dark' | 'system';
export type ColorScheme = 'light' | 'dark';

export interface ThemeColors {
  readonly background: string;
  readonly surface: string;
  readonly surfaceMuted: string;
  readonly surfaceElevated: string;
  readonly border: string;
  readonly borderStrong: string;
  readonly text: string;
  readonly textMuted: string;
  readonly textInverse: string;
  readonly primary: string;
  readonly primaryPressed: string;
  readonly onPrimary: string;
  readonly primaryMuted: string;
  readonly success: string;
  readonly successMuted: string;
  readonly warning: string;
  readonly warningMuted: string;
  readonly danger: string;
  readonly dangerMuted: string;
  readonly info: string;
  readonly infoMuted: string;
  readonly overlay: string;
  readonly focus: string;
}

const lightColors: ThemeColors = {
  background: '#f5f7fa',
  surface: '#ffffff',
  surfaceMuted: '#eef2f7',
  surfaceElevated: '#ffffff',
  border: '#d9e0ea',
  borderStrong: '#b9c4d4',
  text: '#0f1b2d',
  textMuted: '#5a677c',
  textInverse: '#ffffff',
  primary: '#0e7490',
  primaryPressed: '#155e75',
  onPrimary: '#ffffff',
  primaryMuted: '#d9f0f5',
  success: '#15803d',
  successMuted: '#dcfce7',
  warning: '#a16207',
  warningMuted: '#fef3c7',
  danger: '#b91c1c',
  dangerMuted: '#fee2e2',
  info: '#1d4ed8',
  infoMuted: '#dbeafe',
  overlay: 'rgba(15, 27, 45, 0.45)',
  focus: '#2563eb',
};

const darkColors: ThemeColors = {
  background: '#0a1120',
  surface: '#111b2c',
  surfaceMuted: '#18253a',
  surfaceElevated: '#162236',
  border: '#243349',
  borderStrong: '#33465f',
  text: '#e7eef8',
  textMuted: '#9bacbf',
  textInverse: '#08111f',
  primary: '#22d3ee',
  primaryPressed: '#06b6d4',
  onPrimary: '#04262e',
  primaryMuted: '#0e3540',
  success: '#4ade80',
  successMuted: '#123523',
  warning: '#fbbf24',
  warningMuted: '#3a2a08',
  danger: '#f87171',
  dangerMuted: '#3c1518',
  info: '#60a5fa',
  infoMuted: '#132743',
  overlay: 'rgba(2, 6, 14, 0.62)',
  focus: '#60a5fa',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radii = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 20,
  pill: 999,
} as const;

export const typography = {
  caption: { fontSize: 12, lineHeight: 16 },
  body: { fontSize: 14, lineHeight: 20 },
  bodyLarge: { fontSize: 16, lineHeight: 24 },
  title: { fontSize: 18, lineHeight: 26 },
  heading: { fontSize: 24, lineHeight: 32 },
  display: { fontSize: 32, lineHeight: 40 },
} as const;

export const minTouchTarget = 44;

export interface Theme {
  readonly scheme: ColorScheme;
  readonly mode: ThemeMode;
  readonly colors: ThemeColors;
  readonly fonts: FontFamilies;
  readonly spacing: typeof spacing;
  readonly radii: typeof radii;
  readonly typography: typeof typography;
  readonly setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<Theme | null>(null);

export interface ThemeProviderProps {
  readonly initialMode?: ThemeMode;
  readonly onModeChange?: (mode: ThemeMode) => void;
  readonly children: ReactNode;
}

export function ThemeProvider({
  initialMode = 'system',
  onModeChange,
  children,
}: ThemeProviderProps) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>(initialMode);

  const setMode = useCallback(
    (next: ThemeMode) => {
      setModeState(next);
      onModeChange?.(next);
    },
    [onModeChange],
  );

  const scheme: ColorScheme =
    mode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : mode;

  const value = useMemo<Theme>(
    () => ({
      scheme,
      mode,
      colors: scheme === 'dark' ? darkColors : lightColors,
      fonts: fontFamilies,
      spacing,
      radii,
      typography,
      setMode,
    }),
    [scheme, mode, setMode],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return context;
}

export { darkColors, lightColors };
export { fontFamilies, fontFamilyForWeight, type FontFamilies } from './fonts';
