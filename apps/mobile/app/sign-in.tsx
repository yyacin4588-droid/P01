import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../src/components/text';
import { useRouter } from 'expo-router';
import { ApiError } from '../src/api/http';
import { useAuth } from '../src/auth/context';
import { Button, Card, Screen, Segmented, TextField } from '../src/components/ui';
import { LOCALES, useI18n, type Locale } from '../src/i18n';
import { isEmail, isTotpCode } from '../src/lib/validation';
import { useTheme } from '../src/theme';

const LOCALE_LABELS: Record<Locale, string> = {
  ar: 'العربية',
  fr: 'Français',
  en: 'English',
};

export default function SignInRoute() {
  const { colors, spacing } = useTheme();
  const { t, locale, setLocale } = useI18n();
  const { status, pendingEmail, signIn, verifyTotp, cancelTwoFactor } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);

  useEffect(() => {
    if (status === 'signed_in') {
      router.replace('/');
    }
  }, [router, status]);

  const describeError = (caught: unknown): string => {
    if (caught instanceof ApiError) {
      if (caught.status === 0 || caught.code === 'NETWORK') {
        return t('common.networkError');
      }
      if (caught.code === 'INVALID_TWO_FACTOR_CODE') {
        return t('common.invalidTotp');
      }
      if (caught.status === 401 || caught.status === 400) {
        return t('auth.invalidCredentials');
      }
      return caught.message;
    }
    return t('common.errorOccurred');
  };

  const submitPassword = async () => {
    const nextEmailError = isEmail(email) ? null : t('common.invalidEmail');
    const nextPasswordError = password.length > 0 ? null : t('common.requiredField');
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);
    if (nextEmailError || nextPasswordError) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(email.trim().toLowerCase(), password);
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setBusy(false);
    }
  };

  const submitCode = async () => {
    const nextCodeError = isTotpCode(code) ? null : t('common.invalidTotp');
    setCodeError(nextCodeError);
    if (nextCodeError) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await verifyTotp(code.trim());
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setBusy(false);
    }
  };

  const twoFactor = status === 'two_factor';

  return (
    <Screen scroll>
      <View style={{ gap: spacing.md }}>
        <View style={{ alignItems: 'center', marginTop: 32, marginBottom: 8 }}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 18,
              backgroundColor: colors.primary,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ color: colors.onPrimary, fontSize: 24, fontWeight: '800' }}>P01</Text>
          </View>
          <Text style={{ color: colors.text, fontSize: 24, fontWeight: '800', marginTop: 14 }}>
            {t('app.name')}
          </Text>
          <Text
            style={{ color: colors.textMuted, fontSize: 13, marginTop: 4, textAlign: 'center' }}
          >
            {t('app.tagline')}
          </Text>
        </View>

        <Segmented
          value={locale}
          onChange={(value) => setLocale(value as Locale)}
          options={LOCALES.map((item) => ({ value: item, label: LOCALE_LABELS[item] }))}
        />

        <Card style={{ padding: 18 }}>
          <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700' }}>
            {twoFactor ? t('auth.twoFactorTitle') : t('auth.signInTitle')}
          </Text>
          <Text style={{ color: colors.textMuted, fontSize: 13, marginTop: 4, marginBottom: 16 }}>
            {twoFactor ? t('auth.twoFactorSubtitle') : t('auth.signInSubtitle')}
          </Text>

          {twoFactor ? (
            <>
              <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 12 }}>
                {pendingEmail ?? ''}
              </Text>
              <TextField
                label={t('auth.totpCode')}
                value={code}
                onChangeText={setCode}
                keyboardType="number-pad"
                autoCapitalize="none"
                maxLength={6}
                error={codeError}
                placeholder="000000"
                textContentType="oneTimeCode"
              />
              {error ? (
                <Text style={{ color: colors.danger, fontSize: 12, marginBottom: 10 }}>
                  {error}
                </Text>
              ) : null}
              <Button
                label={busy ? t('auth.verifying') : t('auth.verify')}
                onPress={() => {
                  void submitCode();
                }}
                loading={busy}
                fullWidth
              />
              <Pressable
                onPress={() => {
                  setError(null);
                  setCode('');
                  cancelTwoFactor();
                }}
                style={{
                  marginTop: 14,
                  alignItems: 'center',
                  minHeight: 40,
                  justifyContent: 'center',
                }}
              >
                <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '600' }}>
                  {t('auth.backToSignIn')}
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <TextField
                label={t('auth.email')}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                textContentType="emailAddress"
                error={emailError}
                placeholder="name@company.com"
              />
              <TextField
                label={t('auth.password')}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoComplete="password"
                textContentType="password"
                error={passwordError}
              />
              {error ? (
                <Text style={{ color: colors.danger, fontSize: 12, marginBottom: 10 }}>
                  {error}
                </Text>
              ) : null}
              <Button
                label={busy ? t('auth.signingIn') : t('auth.signIn')}
                onPress={() => {
                  void submitPassword();
                }}
                loading={busy}
                fullWidth
              />
            </>
          )}
        </Card>

        <View style={[styles.note, { borderColor: colors.border }]}>
          <Text style={{ color: colors.textMuted, fontSize: 12, textAlign: 'center' }}>
            {t('auth.secureNote')}
          </Text>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  note: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
    marginTop: 8,
  },
});
