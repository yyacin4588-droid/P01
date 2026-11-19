import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type KeyboardTypeOptions,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { Text, TextInput } from './text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useI18n } from '../i18n';
import { useTheme, type ColorScheme } from '../theme';

export type IconName = ComponentProps<typeof MaterialIcons>['name'];

export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

const toneColors: Record<
  Tone,
  { light: { background: string; text: string }; dark: { background: string; text: string } }
> = {
  neutral: {
    light: { background: '#eef2f7', text: '#33465f' },
    dark: { background: '#18253a', text: '#c3d0e0' },
  },
  primary: {
    light: { background: '#d9f0f5', text: '#0e7490' },
    dark: { background: '#0e3540', text: '#67e8f9' },
  },
  success: {
    light: { background: '#dcfce7', text: '#15803d' },
    dark: { background: '#123523', text: '#86efac' },
  },
  warning: {
    light: { background: '#fef3c7', text: '#a16207' },
    dark: { background: '#3a2a08', text: '#fcd34d' },
  },
  danger: {
    light: { background: '#fee2e2', text: '#b91c1c' },
    dark: { background: '#3c1518', text: '#fca5a5' },
  },
  info: {
    light: { background: '#dbeafe', text: '#1d4ed8' },
    dark: { background: '#132743', text: '#93c5fd' },
  },
};

export function toneColor(scheme: ColorScheme, tone: Tone): { background: string; text: string } {
  return toneColors[tone][scheme];
}

export interface ScreenProps {
  readonly children: ReactNode;
  readonly scroll?: boolean;
  readonly padded?: boolean;
  readonly style?: StyleProp<ViewStyle>;
  readonly contentStyle?: StyleProp<ViewStyle>;
}

export function Screen({
  children,
  scroll = true,
  padded = true,
  style,
  contentStyle,
}: ScreenProps) {
  const { colors } = useTheme();
  const padding = padded ? { padding: 16 } : undefined;
  return (
    <SafeAreaView
      style={[{ flex: 1, backgroundColor: colors.background }, style]}
      edges={['top', 'bottom']}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {scroll ? (
          <ScrollView
            contentContainerStyle={[padding, { paddingBottom: 48 }, contentStyle]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[{ flex: 1 }, padding, contentStyle]}>{children}</View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export interface AppHeaderProps {
  readonly title: string;
  readonly subtitle?: string | null;
  readonly back?: boolean;
  readonly right?: ReactNode;
}

export function AppHeader({ title, subtitle, back = false, right }: AppHeaderProps) {
  const { colors, spacing } = useTheme();
  const { t, direction } = useI18n();
  const router = useRouter();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.sm,
        paddingBottom: spacing.md,
        gap: spacing.md,
      }}
    >
      {back ? (
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          style={({ pressed }) => ({
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.border,
          })}
        >
          <MaterialIcons
            name={direction === 'rtl' ? 'arrow-forward' : 'arrow-back'}
            size={22}
            color={colors.text}
          />
        </Pressable>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text
          numberOfLines={1}
          style={{
            color: colors.text,
            fontSize: 20,
            fontWeight: '700',
            writingDirection: direction,
          }}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text numberOfLines={2} style={{ color: colors.textMuted, fontSize: 13, marginTop: 2 }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export interface ButtonProps {
  readonly label: string;
  readonly onPress: () => void;
  readonly variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  readonly size?: 'md' | 'sm';
  readonly icon?: IconName;
  readonly loading?: boolean;
  readonly disabled?: boolean;
  readonly fullWidth?: boolean;
  readonly style?: StyleProp<ViewStyle>;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  disabled = false,
  fullWidth = false,
  style,
}: ButtonProps) {
  const { colors } = useTheme();
  const isDisabled = disabled || loading;
  const palette = {
    primary: { background: colors.primary, border: colors.primary, text: colors.onPrimary },
    secondary: { background: colors.surface, border: colors.borderStrong, text: colors.text },
    ghost: { background: 'transparent', border: 'transparent', text: colors.primary },
    danger: { background: colors.danger, border: colors.danger, text: '#ffffff' },
  }[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        {
          minHeight: size === 'md' ? 48 : 40,
          paddingHorizontal: size === 'md' ? 18 : 14,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: palette.border,
          backgroundColor: pressed ? colors.surfaceMuted : palette.background,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          opacity: isDisabled ? 0.55 : 1,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.text} />
      ) : icon ? (
        <MaterialIcons name={icon} size={size === 'md' ? 20 : 18} color={palette.text} />
      ) : null}
      <Text
        style={{
          color: palette.text,
          fontWeight: '600',
          fontSize: size === 'md' ? 15 : 13,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export interface IconButtonProps {
  readonly icon: IconName;
  readonly onPress: () => void;
  readonly label: string;
  readonly tone?: Tone;
  readonly disabled?: boolean;
}

export function IconButton({
  icon,
  onPress,
  label,
  tone = 'neutral',
  disabled = false,
}: IconButtonProps) {
  const { colors, scheme } = useTheme();
  const palette = toneColor(scheme, tone);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? colors.surfaceMuted : palette.background,
        opacity: disabled ? 0.5 : 1,
      })}
    >
      <MaterialIcons name={icon} size={22} color={palette.text} />
    </Pressable>
  );
}

export function Card({
  children,
  style,
  onPress,
  accessibilityLabel,
}: {
  readonly children: ReactNode;
  readonly style?: StyleProp<ViewStyle>;
  readonly onPress?: () => void;
  readonly accessibilityLabel?: string;
}) {
  const { colors, radii } = useTheme();
  const base: StyleProp<ViewStyle> = {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: 14,
  };
  if (!onPress) {
    return <View style={[base, style]}>{children}</View>;
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [base, pressed && { backgroundColor: colors.surfaceMuted }, style]}
    >
      {children}
    </Pressable>
  );
}

export function Badge({
  label,
  tone = 'neutral',
  style,
}: {
  readonly label: string;
  readonly tone?: Tone;
  readonly style?: StyleProp<ViewStyle>;
}) {
  const { scheme } = useTheme();
  const palette = toneColor(scheme, tone);
  return (
    <View
      style={[
        {
          backgroundColor: palette.background,
          paddingHorizontal: 8,
          paddingVertical: 3,
          borderRadius: 999,
          alignSelf: 'flex-start',
        },
        style,
      ]}
    >
      <Text style={{ color: palette.text, fontSize: 11, fontWeight: '600' }} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export interface TextFieldProps {
  readonly label: string;
  readonly value: string;
  readonly onChangeText: (value: string) => void;
  readonly placeholder?: string;
  readonly error?: string | null;
  readonly hint?: string | null;
  readonly multiline?: boolean;
  readonly numberOfLines?: number;
  readonly keyboardType?: KeyboardTypeOptions;
  readonly autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  readonly secureTextEntry?: boolean;
  readonly maxLength?: number;
  readonly editable?: boolean;
  readonly required?: boolean;
  readonly autoComplete?: 'email' | 'password' | 'off';
  readonly textContentType?: 'emailAddress' | 'password' | 'oneTimeCode' | 'none';
}

export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  hint,
  multiline = false,
  numberOfLines = 4,
  keyboardType,
  autoCapitalize = 'sentences',
  secureTextEntry = false,
  maxLength,
  editable = true,
  required = false,
  autoComplete,
  textContentType,
}: TextFieldProps) {
  const { colors, radii, typography } = useTheme();
  const { direction } = useI18n();
  return (
    <View style={{ marginBottom: 14 }}>
      <View style={{ flexDirection: 'row', gap: 6, marginBottom: 6 }}>
        <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>{label}</Text>
        {required ? <Text style={{ color: colors.danger, fontSize: 13 }}>*</Text> : null}
      </View>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        multiline={multiline}
        numberOfLines={multiline ? numberOfLines : 1}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        secureTextEntry={secureTextEntry}
        maxLength={maxLength}
        editable={editable}
        autoComplete={autoComplete}
        textContentType={textContentType}
        accessibilityLabel={label}
        style={[
          typography.body,
          {
            color: colors.text,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: error ? colors.danger : colors.border,
            borderRadius: radii.md,
            paddingHorizontal: 12,
            paddingVertical: 11,
            minHeight: multiline ? 96 : 46,
            textAlignVertical: multiline ? 'top' : 'center',
            textAlign: direction === 'rtl' ? 'right' : 'left',
            writingDirection: direction,
          },
        ]}
      />
      {error ? (
        <Text style={{ color: colors.danger, fontSize: 12, marginTop: 4 }}>{error}</Text>
      ) : hint ? (
        <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }}>{hint}</Text>
      ) : null}
      {maxLength && value.length > maxLength * 0.9 ? (
        <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 3, textAlign: 'right' }}>
          {value.length}/{maxLength}
        </Text>
      ) : null}
    </View>
  );
}

export interface SelectOptionView {
  readonly value: string;
  readonly label: string;
}

export interface SelectFieldProps {
  readonly label: string;
  readonly value: string | null;
  readonly options: readonly SelectOptionView[];
  readonly onSelect: (value: string | null) => void;
  readonly placeholder?: string;
  readonly error?: string | null;
  readonly required?: boolean;
  readonly allowClear?: boolean;
  readonly disabled?: boolean;
  readonly hint?: string | null;
}

export function SelectField({
  label,
  value,
  options,
  onSelect,
  placeholder,
  error,
  required = false,
  allowClear = true,
  disabled = false,
  hint,
}: SelectFieldProps) {
  const { colors, radii } = useTheme();
  const { t, direction } = useI18n();
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);
  return (
    <View style={{ marginBottom: 14 }}>
      <View style={{ flexDirection: 'row', gap: 6, marginBottom: 6 }}>
        <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>{label}</Text>
        {required ? <Text style={{ color: colors.danger, fontSize: 13 }}>*</Text> : null}
      </View>
      <Pressable
        onPress={() => setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={{
          minHeight: 46,
          borderWidth: 1,
          borderColor: error ? colors.danger : colors.border,
          borderRadius: radii.md,
          backgroundColor: disabled ? colors.surfaceMuted : colors.surface,
          paddingHorizontal: 12,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          opacity: disabled ? 0.6 : 1,
        }}
      >
        <Text
          style={{
            flex: 1,
            color: selected ? colors.text : colors.textMuted,
            fontSize: 14,
            writingDirection: direction,
          }}
          numberOfLines={1}
        >
          {selected ? selected.label : (placeholder ?? t('field.choose'))}
        </Text>
        <MaterialIcons name="expand-more" size={20} color={colors.textMuted} />
      </Pressable>
      {error ? (
        <Text style={{ color: colors.danger, fontSize: 12, marginTop: 4 }}>{error}</Text>
      ) : hint ? (
        <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }}>{hint}</Text>
      ) : null}
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable
          style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' }}
          onPress={() => setOpen(false)}
        >
          <Pressable
            style={{
              backgroundColor: colors.surfaceElevated,
              borderTopStartRadius: 20,
              borderTopEndRadius: 20,
              maxHeight: '72%',
              paddingTop: 12,
              paddingBottom: 24,
            }}
            onPress={(event) => event.stopPropagation()}
          >
            <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
              <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>{label}</Text>
            </View>
            <FlatList
              data={allowClear ? [{ value: '', label: t('field.none') }, ...options] : options}
              keyExtractor={(item) => item.value || '__none__'}
              renderItem={({ item }) => {
                const isSelected = item.value === (value ?? '');
                return (
                  <Pressable
                    onPress={() => {
                      setOpen(false);
                      onSelect(item.value.length > 0 ? item.value : null);
                    }}
                    style={({ pressed }) => ({
                      minHeight: 48,
                      paddingHorizontal: 16,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
                    })}
                  >
                    <Text style={{ flex: 1, color: colors.text, fontSize: 15 }} numberOfLines={2}>
                      {item.label}
                    </Text>
                    {isSelected ? (
                      <MaterialIcons name="check" size={20} color={colors.primary} />
                    ) : null}
                  </Pressable>
                );
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

export function SearchBar({
  value,
  onChangeText,
  placeholder,
}: {
  readonly value: string;
  readonly onChangeText: (value: string) => void;
  readonly placeholder: string;
}) {
  const { colors, radii } = useTheme();
  const { direction } = useI18n();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: colors.surface,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
        borderRadius: radii.md,
        paddingHorizontal: 12,
        minHeight: 44,
        marginBottom: 12,
      }}
    >
      <MaterialIcons name="search" size={20} color={colors.textMuted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={placeholder}
        autoCorrect={false}
        style={{ flex: 1, color: colors.text, fontSize: 14, writingDirection: direction }}
      />
      {value.length > 0 ? (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel="clear"
        >
          <MaterialIcons name="close" size={18} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function SectionTitle({
  title,
  action,
}: {
  readonly title: string;
  readonly action?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        marginTop: 18,
        marginBottom: 10,
      }}
    >
      <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700', flex: 1 }}>{title}</Text>
      {action}
    </View>
  );
}

export function KeyValueRow({
  label,
  value,
  tone,
}: {
  readonly label: string;
  readonly value: string;
  readonly tone?: Tone;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        paddingVertical: 8,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.border,
      }}
    >
      <Text style={{ color: colors.textMuted, fontSize: 13, width: 112 }}>{label}</Text>
      <Text
        style={{
          flex: 1,
          color: tone === 'danger' ? colors.danger : colors.text,
          fontSize: 14,
          writingDirection: 'auto',
        }}
      >
        {value}
      </Text>
    </View>
  );
}

export function EmptyState({
  icon = 'inbox',
  title,
  body,
  action,
}: {
  readonly icon?: IconName;
  readonly title: string;
  readonly body?: string | null;
  readonly action?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 40, paddingHorizontal: 16, gap: 10 }}>
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: 32,
          backgroundColor: colors.surfaceMuted,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <MaterialIcons name={icon} size={30} color={colors.textMuted} />
      </View>
      <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600', textAlign: 'center' }}>
        {title}
      </Text>
      {body ? (
        <Text style={{ color: colors.textMuted, fontSize: 13, textAlign: 'center', maxWidth: 320 }}>
          {body}
        </Text>
      ) : null}
      {action ? <View style={{ marginTop: 8 }}>{action}</View> : null}
    </View>
  );
}

export function LoadingState({ label }: { readonly label?: string }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 48, gap: 10 }}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={{ color: colors.textMuted, fontSize: 13 }}>{label ?? t('common.loading')}</Text>
    </View>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  readonly message: string;
  readonly onRetry?: () => void;
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 40, gap: 10, paddingHorizontal: 16 }}>
      <MaterialIcons name="error-outline" size={34} color={colors.danger} />
      <Text style={{ color: colors.text, fontSize: 14, textAlign: 'center' }}>{message}</Text>
      {onRetry ? (
        <Button label={t('common.retry')} onPress={onRetry} variant="secondary" size="sm" />
      ) : null}
    </View>
  );
}

export function ListRow({
  title,
  subtitle,
  icon,
  badge,
  onPress,
  trailing,
  leadingColor,
  accessibilityLabel,
}: {
  readonly title: string;
  readonly subtitle?: string | null;
  readonly icon?: IconName;
  readonly badge?: ReactNode;
  readonly onPress?: () => void;
  readonly trailing?: ReactNode;
  readonly leadingColor?: string;
  readonly accessibilityLabel?: string;
}) {
  const { colors, radii } = useTheme();
  const content = (
    <>
      {icon ? (
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: radii.md,
            backgroundColor: leadingColor ?? colors.surfaceMuted,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <MaterialIcons name={icon} size={20} color={colors.primary} />
        </View>
      ) : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={{ color: colors.textMuted, fontSize: 12 }} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
        {badge ? <View style={{ flexDirection: 'row', marginTop: 4 }}>{badge}</View> : null}
      </View>
      {trailing ??
        (onPress ? (
          <MaterialIcons name="chevron-right" size={22} color={colors.textMuted} />
        ) : null)}
    </>
  );
  if (!onPress) {
    return (
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingVertical: 12,
          paddingHorizontal: 12,
          backgroundColor: colors.surface,
          borderRadius: radii.md,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.border,
          marginBottom: 8,
        }}
      >
        {content}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 12,
        paddingHorizontal: 12,
        backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
        borderRadius: radii.md,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
        marginBottom: 8,
      })}
    >
      {content}
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
}: {
  readonly label: string;
  readonly selected: boolean;
  readonly onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={{
        minHeight: 36,
        paddingHorizontal: 14,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: selected ? colors.primary : colors.border,
        backgroundColor: selected ? colors.primaryMuted : colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        style={{
          color: selected ? colors.primary : colors.textMuted,
          fontSize: 13,
          fontWeight: '600',
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function Segmented({
  options,
  value,
  onChange,
}: {
  readonly options: readonly { readonly value: string; readonly label: string }[];
  readonly value: string;
  readonly onChange: (value: string) => void;
}) {
  const { colors, radii } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        backgroundColor: colors.surfaceMuted,
        borderRadius: radii.md,
        padding: 3,
        gap: 3,
      }}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={{
              flex: 1,
              minHeight: 38,
              borderRadius: radii.sm,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: selected ? colors.surface : 'transparent',
            }}
          >
            <Text
              numberOfLines={1}
              style={{
                color: selected ? colors.text : colors.textMuted,
                fontSize: 12,
                fontWeight: selected ? '700' : '500',
              }}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function confirmAction(
  title: string,
  message: string,
  confirmLabel: string,
  onConfirm: () => void,
  cancelLabel = 'Cancel',
): void {
  Alert.alert(title, message, [
    { text: cancelLabel, style: 'cancel' },
    { text: confirmLabel, style: 'destructive', onPress: onConfirm },
  ]);
}

export function textStyle(
  color: string,
  size = 14,
  weight: TextStyle['fontWeight'] = '400',
): TextStyle {
  return { color, fontSize: size, fontWeight: weight };
}

export const layoutStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grow: { flex: 1 },
});
