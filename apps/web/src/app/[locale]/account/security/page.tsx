'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, KeyRound, Laptop, ShieldCheck, ShieldOff, Smartphone } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { QRCodeSVG } from 'qrcode.react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  Field,
  FieldError,
  Input,
  Label,
  Skeleton,
} from '@p01/ui';
import { formatDate } from '@/lib/format';
import { authClient } from '@/lib/auth-client';
import { useMe } from '@/lib/queries';
import { queryKeys } from '@/lib/query-keys';
import { Link } from '@/i18n/navigation';
import { roleRequiresMfa } from '@p01/shared';

interface SessionRecord {
  readonly id: string;
  readonly token: string;
  readonly createdAt: string | Date;
  readonly updatedAt: string | Date;
  readonly expiresAt: string | Date;
  readonly ipAddress?: string | null;
  readonly userAgent?: string | null;
}

function extractSecret(totpUri: string): string | null {
  try {
    const url = new URL(totpUri);
    return url.searchParams.get('secret');
  } catch {
    return null;
  }
}

function describeAgent(userAgent: string | null | undefined): string {
  if (!userAgent) {
    return '';
  }
  const mobile = /Mobile|Android|iPhone|iPad/i.test(userAgent);
  const browser = /Edg\//.test(userAgent)
    ? 'Edge'
    : /Firefox\//.test(userAgent)
      ? 'Firefox'
      : /Chrome\//.test(userAgent)
        ? 'Chrome'
        : /Safari\//.test(userAgent)
          ? 'Safari'
          : '';
  return [browser, mobile ? 'Mobile' : 'Desktop'].filter(Boolean).join(' · ');
}

export default function AccountSecurityPage() {
  const t = useTranslations('security');
  const common = useTranslations('common');
  const locale = useLocale();
  const queryClient = useQueryClient();
  const me = useMe();

  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [enabling, setEnabling] = useState(false);
  const [totpUri, setTotpUri] = useState<string | null>(null);
  const [backupCodes, setBackupCodes] = useState<readonly string[]>([]);
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [disabling, setDisabling] = useState(false);
  const [disablePassword, setDisablePassword] = useState('');
  const [disableError, setDisableError] = useState<string | null>(null);

  const sessions = useQuery({
    queryKey: queryKeys.sessions,
    queryFn: async (): Promise<SessionRecord[]> => {
      const result = await authClient.listSessions();
      if (result.error) {
        throw new Error(result.error.message ?? 'Unable to list sessions');
      }
      return (result.data ?? []) as SessionRecord[];
    },
    staleTime: 15_000,
  });

  const currentSession = useQuery({
    queryKey: [...queryKeys.sessions, 'current'],
    queryFn: async () => {
      const result = await authClient.getSession();
      if (result.error) {
        return null;
      }
      return result.data?.session.token ?? null;
    },
    staleTime: 15_000,
  });

  const user = me.data?.user;
  const enabled = Boolean(user?.twoFactorEnabled);
  const mfaRequired = (me.data?.memberships ?? []).some((entry) => roleRequiresMfa(entry.roles));
  const secret = useMemo(() => (totpUri ? extractSecret(totpUri) : null), [totpUri]);

  const refreshMe = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.me });
  };

  const startEnable = async () => {
    setPasswordError(null);
    if (!password) {
      setPasswordError(common('required'));
      return;
    }
    setEnabling(true);
    try {
      const result = await authClient.twoFactor.enable({ password });
      if (result.error) {
        setPasswordError(result.error.message ?? t('invalidPassword'));
        return;
      }
      if (result.data.method !== 'totp') {
        setPasswordError(common('errorBody'));
        return;
      }
      setTotpUri(result.data.totpURI);
      setBackupCodes(result.data.backupCodes ?? []);
      setPassword('');
    } finally {
      setEnabling(false);
    }
  };

  const verify = async () => {
    setPasswordError(null);
    if (!code.trim()) {
      setPasswordError(common('required'));
      return;
    }
    setVerifying(true);
    try {
      const result = await authClient.twoFactor.verifyTotp({ code: code.trim() });
      if (result.error) {
        setPasswordError(result.error.message ?? t('mfaInvalid'));
        return;
      }
      toast.success(t('enabled'));
      setTotpUri(null);
      setCode('');
      await refreshMe();
      await sessions.refetch();
    } finally {
      setVerifying(false);
    }
  };

  const disable = async () => {
    setDisableError(null);
    if (!disablePassword) {
      setDisableError(common('required'));
      return;
    }
    setDisabling(true);
    try {
      const result = await authClient.twoFactor.disable({ password: disablePassword });
      if (result.error) {
        setDisableError(result.error.message ?? t('invalidPassword'));
        return;
      }
      toast.success(t('disabled'));
      setDisablePassword('');
      setBackupCodes([]);
      await refreshMe();
    } finally {
      setDisabling(false);
    }
  };

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t('copied'));
    } catch {
      toast.error(common('errorBody'));
    }
  };

  if (me.isPending) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-80 max-w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (me.isError) {
    return (
      <ErrorState
        title={common('errorTitle')}
        description={common('errorBody')}
        retryLabel={common('retry')}
        onRetry={() => {
          void me.refetch();
        }}
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
      <div className="space-y-1">
        <Link
          href="/"
          className="inline-flex text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          {t('back')}
        </Link>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <ShieldCheck className="size-6 text-muted-foreground" aria-hidden="true" />
          {t('title')}
        </h1>
        <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
        <p className="text-sm text-muted-foreground">
          {t('sessionBody', { email: user?.email ?? '' })}
        </p>
      </div>

      {mfaRequired && !enabled ? (
        <div
          role="alert"
          className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm"
        >
          <p className="font-medium">{t('mfaRequiredTitle')}</p>
          <p className="mt-0.5 text-muted-foreground">{t('mfaRequiredBody')}</p>
        </div>
      ) : null}

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="size-5 text-muted-foreground" aria-hidden="true" />
              {t('mfaTitle')}
            </CardTitle>
            <CardDescription>
              {enabled ? t('mfaEnabledBody') : t('mfaDisabledBody')}
            </CardDescription>
          </div>
          <Badge variant={enabled ? 'success' : 'outline'}>
            {enabled ? t('mfaEnabled') : t('mfaDisabled')}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          {enabled ? (
            <>
              <div className="flex flex-wrap items-end gap-3">
                <Field className="min-w-56 flex-1">
                  <Label htmlFor="mfa-disable-password">{t('password')}</Label>
                  <Input
                    id="mfa-disable-password"
                    type="password"
                    autoComplete="current-password"
                    value={disablePassword}
                    onChange={(event) => setDisablePassword(event.target.value)}
                    aria-invalid={disableError ? true : undefined}
                  />
                  <p className="text-xs text-muted-foreground">{t('passwordHint')}</p>
                  <FieldError>{disableError}</FieldError>
                </Field>
                <Button
                  variant="destructive"
                  onClick={() => {
                    void disable();
                  }}
                  disabled={disabling}
                >
                  <ShieldOff aria-hidden="true" />
                  {disabling ? common('loading') : t('disable')}
                </Button>
              </div>
            </>
          ) : totpUri ? (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">{t('scanHint')}</p>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                <div className="rounded-lg border border-border bg-[var(--qr-surface)] p-3 text-[var(--qr-ink)]">
                  <QRCodeSVG
                    value={totpUri}
                    size={176}
                    bgColor="transparent"
                    fgColor="currentColor"
                    aria-label={t('totpUri')}
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-3">
                  {secret ? (
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {t('secret')}
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        <code
                          className="min-w-0 flex-1 break-all rounded-md border border-border bg-muted/40 px-2 py-1.5 font-mono text-xs"
                          dir="ltr"
                        >
                          {secret}
                        </code>
                        <Button
                          variant="outline"
                          size="icon-sm"
                          aria-label={t('copy')}
                          onClick={() => {
                            void copy(secret);
                          }}
                        >
                          <Copy aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  ) : null}
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {t('totpUri')}
                    </p>
                    <div className="mt-1 flex items-center gap-2">
                      <code
                        className="min-w-0 flex-1 truncate rounded-md border border-border bg-muted/40 px-2 py-1.5 font-mono text-xs"
                        dir="ltr"
                        title={totpUri}
                      >
                        {totpUri}
                      </code>
                      <Button
                        variant="outline"
                        size="icon-sm"
                        aria-label={t('copy')}
                        onClick={() => {
                          void copy(totpUri);
                        }}
                      >
                        <Copy aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </div>
              </div>

              {backupCodes.length > 0 ? (
                <div className="rounded-md border border-warning/40 bg-warning/10 p-3">
                  <p className="text-sm font-semibold">{t('backupCodes')}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{t('backupCodesHint')}</p>
                  <ul className="mt-2 grid grid-cols-2 gap-1 font-mono text-xs sm:grid-cols-4">
                    {backupCodes.map((backupCode) => (
                      <li key={backupCode} className="rounded bg-background px-2 py-1" dir="ltr">
                        {backupCode}
                      </li>
                    ))}
                  </ul>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2"
                    onClick={() => {
                      void copy(backupCodes.join('\n'));
                    }}
                  >
                    <Copy aria-hidden="true" />
                    {t('copy')}
                  </Button>
                </div>
              ) : null}

              <div className="flex flex-wrap items-end gap-3">
                <Field className="min-w-48 flex-1">
                  <Label htmlFor="mfa-code">{t('code')}</Label>
                  <Input
                    id="mfa-code"
                    dir="ltr"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    aria-invalid={passwordError ? true : undefined}
                  />
                  <FieldError>{passwordError}</FieldError>
                </Field>
                <Button
                  onClick={() => {
                    void verify();
                  }}
                  disabled={verifying}
                >
                  <Check aria-hidden="true" />
                  {verifying ? common('loading') : t('verify')}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-end gap-3">
              <Field className="min-w-56 flex-1">
                <Label htmlFor="mfa-password">{t('password')}</Label>
                <Input
                  id="mfa-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  aria-invalid={passwordError ? true : undefined}
                />
                <p className="text-xs text-muted-foreground">{t('passwordHint')}</p>
                <FieldError>{passwordError}</FieldError>
              </Field>
              <Button
                onClick={() => {
                  void startEnable();
                }}
                disabled={enabling}
              >
                <ShieldCheck aria-hidden="true" />
                {enabling ? common('loading') : t('enable')}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Laptop className="size-5 text-muted-foreground" aria-hidden="true" />
            {t('sessionsTitle')}
          </CardTitle>
          <CardDescription>{t('sessionBody', { email: user?.email ?? '' })}</CardDescription>
        </CardHeader>
        <CardContent>
          {sessions.isPending ? (
            <div className="space-y-2" aria-busy="true">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : sessions.isError ? (
            <ErrorState
              title={common('errorTitle')}
              description={common('errorBody')}
              retryLabel={common('retry')}
              onRetry={() => {
                void sessions.refetch();
              }}
            />
          ) : (sessions.data?.length ?? 0) === 0 ? (
            <p className="text-sm text-muted-foreground">{t('sessionsEmpty')}</p>
          ) : (
            <ul className="divide-y divide-border">
              {sessions.data?.map((session) => {
                const isCurrent = currentSession.data === session.token;
                return (
                  <li
                    key={session.id}
                    className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                      {/Mobile|Android|iPhone|iPad/i.test(session.userAgent ?? '') ? (
                        <Smartphone className="size-4" aria-hidden="true" />
                      ) : (
                        <Laptop className="size-4" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                        {describeAgent(session.userAgent) || t('session')}
                        {isCurrent ? <Badge variant="secondary">{t('current')}</Badge> : null}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {t('lastUsed', { date: formatDate(session.updatedAt, locale) })}
                        {session.ipAddress ? ` · ${session.ipAddress}` : ''}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isCurrent}
                      onClick={() => {
                        void (async () => {
                          const result = await authClient.revokeSession({
                            token: session.token,
                          });
                          if (result.error) {
                            toast.error(common('errorBody'));
                            return;
                          }
                          toast.success(t('revoked'));
                          await sessions.refetch();
                        })();
                      }}
                    >
                      {t('revoke')}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
