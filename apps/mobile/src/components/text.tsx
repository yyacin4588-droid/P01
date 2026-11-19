import {
  StyleSheet,
  Text as NativeText,
  TextInput as NativeTextInput,
  type TextInputProps,
  type TextProps,
} from 'react-native';
import { fontFamilyForWeight, useTheme, type FontFamilies } from '../theme';

function withAppFont(style: TextProps['style'] | TextInputProps['style'], fonts: FontFamilies) {
  const flattened = StyleSheet.flatten(style) ?? {};
  const family = flattened.fontFamily ?? fontFamilyForWeight(flattened.fontWeight, fonts);
  // The weight is expressed by the selected static family; keeping fontWeight
  // would make Android synthesise a second, blurrier bold on top of it.
  const { fontWeight: _weight, ...rest } = flattened;
  return { ...rest, fontFamily: family };
}

/**
 * Text and TextInput wrappers that apply the bundled IBM Plex Sans Arabic cut
 * matching the requested weight. All screens import these instead of React
 * Native's primitives so no text falls back to a platform font.
 */
export function Text({ style, ...props }: TextProps) {
  const { fonts } = useTheme();
  return <NativeText {...props} style={withAppFont(style, fonts)} />;
}

export function TextInput({ style, ...props }: TextInputProps) {
  const { fonts } = useTheme();
  return <NativeTextInput {...props} style={withAppFont(style, fonts)} />;
}
