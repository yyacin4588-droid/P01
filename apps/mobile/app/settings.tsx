import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { Text } from '../src/components/text';
import { useAuth } from '../src/auth/context';
import {
  AppHeader,
  Button,
  Card,
  KeyValueRow,
  Screen,
  SectionTitle,
  Segmented,
  confirmAction,
} from '../src/components/ui';
import { API_URL } from '../src/config';
import { LOCALES, useI18n, type Locale } from '../src/i18n';
import { formatRoles } from '../src/lib/display';
import { useTheme, type ThemeMode } from '../src/theme';
import { useWorkspace } from '../src/workspace/context';

const LOCALE_LABELS: Record<Locale, string> = {
  ar: 'العربية',
  fr: 'Français',
  en: 'English',
};

export default function GlobalSettingsRoute() {
  const { colors } = useTheme();
  const { t, locale, setLocale } = useI18n();
  const { mode, setMode } = useTheme();
  const { user, memberships, signOut } = useAuth();
  const { tenantId, project, leaveProject } = useWorkspace();
  const router = useRouter();
  const membership =
    memberships.find((item) => item.tenantId === tenantId) ?? memberships[0] ?? null;

  const confirmSignOut = () => {
    confirmAction(
      t('common.signOut'),
      t('settings.signOutConfirm'),
      t('common.signOut'),
      () => {
        void (async () => {
          await leaveProject();
          await signOut();
          router.replace('/sign-in');
        })();
      },
      t('common.cancel'),
    );
  };

  return (
    <Screen>
      <AppHeader title={t('settings.title')} back />

      <SectionTitle title={t('settings.appLanguage')} />
      <Card>
        <Segmented
          value={locale}
          onChange={(value) => setLocale(value as Locale)}
          options={LOCALES.map((item) => ({ value: item, label: LOCALE_LABELS[item] }))}
        />
      </Card>

      <SectionTitle title={t('settings.theme')} />
      <Card>
        <Segmented
          value={mode}
          onChange={(value) => setMode(value as ThemeMode)}
          options={[
            { value: 'light', label: t('settings.themeLight') },
            { value: 'dark', label: t('settings.themeDark') },
            { value: 'system', label: t('settings.themeSystem') },
          ]}
        />
      </Card>

      <SectionTitle title={t('settings.account')} />
      <Card>
        <KeyValueRow label={t('auth.email')} value={user?.email ?? t('common.unknown')} />
        <KeyValueRow label={t('common.account')} value={user?.name ?? t('common.unknown')} />
        <KeyValueRow
          label={t('settings.tenant')}
          value={membership?.tenantName ?? t('common.none')}
        />
        <KeyValueRow
          label={t('settings.role')}
          value={formatRoles(membership?.roles ?? [], t)}
        />
        <KeyValueRow
          label={t('common.project')}
          value={project ? `${project.name} (${project.code})` : t('common.none')}
        />
      </Card>

      <SectionTitle title={t('settings.security')} />
      <Card>
        <KeyValueRow
          label={t('auth.twoFactorTitle')}
          value={user?.twoFactorEnabled ? t('common.yes') : t('common.no')}
        />
        <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 10 }}>
          {t('settings.secureStorage')}
        </Text>
      </Card>

      <SectionTitle title={t('settings.about')} />
      <Card>
        <KeyValueRow label={t('settings.server')} value={API_URL} />
        <KeyValueRow
          label={t('settings.version')}
          value={Constants.expoConfig?.version ?? '0.1.0'}
        />
        <KeyValueRow label={t('settings.device')} value={t('settings.offlineMode')} />
        <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 10 }}>
          {t('settings.aboutText')}
        </Text>
      </Card>

      <View style={{ marginTop: 24, gap: 8 }}>
        <Button
          label={t('common.signOut')}
          onPress={confirmSignOut}
          variant="danger"
          fullWidth
          icon="logout"
        />
        <Text style={{ color: colors.textMuted, fontSize: 12, textAlign: 'center' }}>
          {t('settings.signOutHint')}
        </Text>
      </View>
    </Screen>
  );
}
