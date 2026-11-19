import type { TextStyle } from 'react-native';

/**
 * Font families bundled with the application. The Arabic UI uses IBM Plex
 * Sans Arabic for all three locales so Arabic, French and English text share
 * one typographic scale and the same line metrics.
 */
export interface FontFamilies {
  readonly regular: string;
  readonly medium: string;
  readonly semibold: string;
  readonly bold: string;
}

export const fontFamilies: FontFamilies = {
  regular: 'IBMPlexSansArabic-Regular',
  medium: 'IBMPlexSansArabic-Medium',
  semibold: 'IBMPlexSansArabic-SemiBold',
  bold: 'IBMPlexSansArabic-Bold',
};

/**
 * Maps a React Native font weight to the bundled static font file. The family
 * is loaded per weight because Android does not synthesise weights for custom
 * fonts reliably; 800/900 fall back to the bold cut, which is the heaviest
 * Arabic weight shipped by IBM Plex.
 */
export function fontFamilyForWeight(
  weight: TextStyle['fontWeight'] | undefined,
  families: FontFamilies = fontFamilies,
): string {
  if (weight === 'bold' || weight === '700' || weight === '800' || weight === '900') {
    return families.bold;
  }
  if (weight === '600') {
    return families.semibold;
  }
  if (weight === '500') {
    return families.medium;
  }
  return families.regular;
}
