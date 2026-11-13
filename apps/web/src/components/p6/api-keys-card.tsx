'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { createApiKeySchema } from '@p01/schemas';
import { Check, Copy, KeyRound, Plus, ShieldOff } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldError,
  Input,
  Label,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@p01/ui';
import { useErrorMessage } from '@/lib/errors';
import { formatDate, formatDateTime } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import { useCreateApiKey, useRevokeApiKey } from '@/lib/mutations';
import { useApiKeys } from '@/lib/queries';
import type { ApiKeyRecord } from '@/lib/types';
import { useWorkspace } from '@/components/workspace/workspace-context';
import { ConfirmDeleteDialog } from '@/components/p6/confirm-delete-dialog';

type ApiKeyFormInput = z.input<typeof createApiKeySchema>;
type ApiKeyFormOutput = z.output<typeof createApiKeySchema>;

function apiKeyStatus(record: ApiKeyRecord): 'active' | 'revoked' | 'expired' {
  if (record.revokedAt) {
    return 'revoked';
  }
  if (record.expiresAt && new Date(record.expiresAt).getTime() <= Date.now()) {
    return 'expired';
  }
  return 'active';
}

export function ApiKeysCard() {
  const t = useTranslations('apiKeys');
  const common = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const { tenant, permissions } = useWorkspace();
  const canManage = hasPermission(permissions, 'admin:manage');
  const [includeRevoked, setIncludeRevoked] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<ApiKeyRecord | null>(null);
  const keys = useApiKeys(tenant.id, { includeRevoked }, canManage);
  const createApiKey = useCreateApiKey(tenant.id);
  const revokeApiKey = useRevokeApiKey(tenant.id);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<ApiKeyFormInput, unknown, ApiKeyFormOutput>({
    resolver: zodResolver(createApiKeySchema),
    defaultValues: { name: '', scopes: [], expiresAt: '' },
  });

  useEffect(() => {
    if (createOpen) {
      reset({ name: '', scopes: [], expiresAt: '' });
    }
  }, [createOpen, reset]);

  if (!canManage) {
    return null;
  }

  const onSubmit = handleSubmit(async (values) => {
    try {
      const result = await createApiKey.mutateAsync({
        name: values.name,
        scopes: values.scopes,
        expiresAt: values.expiresAt ?? null,
      });
      setCreateOpen(false);
      setToken(result.token);
      setCopied(false);
      toast.success(t('created'));
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  const copyToken = async () => {
    if (!token) {
      return;
    }
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
    } catch {
      toast.error(t('copyFailed'));
    }
  };

  const confirmRevoke = async () => {
    if (!revokeTarget) {
      return;
    }
    try {
      await revokeApiKey.mutateAsync(revokeTarget.id);
      toast.success(t('revoked'));
      setRevokeTarget(null);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="size-5 text-muted-foreground" aria-hidden="true" />
            {t('title')}
          </CardTitle>
          <CardDescription>{t('description')}</CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIncludeRevoked((value) => !value)}
            aria-pressed={includeRevoked}
          >
            {t('includeRevoked')}
          </Button>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus aria-hidden="true" />
            {t('create')}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {keys.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : keys.isError ? (
          <div className="space-y-2">
            <p className="text-sm text-destructive">{errorMessage(keys.error)}</p>
            <Button variant="outline" size="sm" onClick={() => void keys.refetch()}>
              {common('retry')}
            </Button>
          </div>
        ) : (keys.data?.items.length ?? 0) === 0 ? (
          <p className="text-sm text-muted-foreground">{t('emptyBody')}</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('fields.name')}</TableHead>
                  <TableHead>{t('fields.prefix')}</TableHead>
                  <TableHead>{t('fields.scopes')}</TableHead>
                  <TableHead>{t('fields.lastUsed')}</TableHead>
                  <TableHead>{t('fields.expires')}</TableHead>
                  <TableHead>{t('fields.status')}</TableHead>
                  <TableHead className="text-end">{common('actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(keys.data?.items ?? []).map((record) => {
                  const status = apiKeyStatus(record);
                  return (
                    <TableRow key={record.id}>
                      <TableCell className="font-medium">{record.name}</TableCell>
                      <TableCell className="font-mono text-xs" dir="ltr">
                        {record.prefix}…
                      </TableCell>
                      <TableCell className="max-w-48">
                        {record.scopes.length === 0 ? (
                          <span className="text-xs text-muted-foreground">{t('fields.noScopes')}</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {record.scopes.map((scope) => (
                              <Badge key={scope} variant="outline">
                                {scope}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        {record.lastUsedAt
                          ? formatDateTime(record.lastUsedAt, locale)
                          : t('fields.never')}
                      </TableCell>
                      <TableCell>
                        {record.expiresAt ? formatDate(record.expiresAt, locale) : t('fields.never')}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            status === 'active'
                              ? 'success'
                              : status === 'expired'
                                ? 'warning'
                                : 'outline'
                          }
                        >
                          {t(`status.${status}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-end">
                        {status === 'active' ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setRevokeTarget(record)}
                          >
                            <ShieldOff aria-hidden="true" />
                            {t('revoke')}
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg" closeLabel={common('close')}>
          <DialogHeader>
            <DialogTitle>{t('createTitle')}</DialogTitle>
            <DialogDescription>{t('createDescription')}</DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
            <Field>
              <Label htmlFor="api-key-name">{t('fields.name')}</Label>
              <Input id="api-key-name" {...register('name')} />
              <FieldError>{errors.name ? t('fields.nameHint') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="api-key-scopes">{t('fields.scopes')}</Label>
              <Controller
                control={control}
                name="scopes"
                render={({ field }) => (
                  <Input
                    id="api-key-scopes"
                    value={(field.value ?? []).join(', ')}
                    onChange={(event) =>
                      field.onChange(
                        event.target.value
                          .split(',')
                          .map((scope) => scope.trim())
                          .filter(Boolean),
                      )
                    }
                    placeholder={t('fields.scopesHint')}
                    aria-describedby="api-key-scopes-hint"
                  />
                )}
              />
              <p id="api-key-scopes-hint" className="text-xs text-muted-foreground">
                {t('fields.scopesHint')}
              </p>
            </Field>
            <Field>
              <Label htmlFor="api-key-expires">{t('fields.expires')}</Label>
              <Input id="api-key-expires" type="date" {...register('expiresAt')} />
            </Field>
            <FieldError>{errors.root?.message}</FieldError>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                {common('cancel')}
              </Button>
              <Button type="submit" disabled={createApiKey.isPending}>
                {common('create')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(token)}
        onOpenChange={(open) => {
          if (!open) {
            setToken(null);
          }
        }}
      >
        <DialogContent className="max-w-lg" closeLabel={common('close')}>
          <DialogHeader>
            <DialogTitle>{t('tokenTitle')}</DialogTitle>
            <DialogDescription>{t('tokenDescription')}</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 p-2">
            <code className="min-w-0 flex-1 break-all font-mono text-xs" dir="ltr">
              {token}
            </code>
            <Button variant="outline" size="sm" onClick={() => void copyToken()}>
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              {copied ? t('copied') : t('copy')}
            </Button>
          </div>
          <DialogFooter>
            <Button onClick={() => setToken(null)}>{common('close')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setRevokeTarget(null);
          }
        }}
        title={t('revokeTitle')}
        description={t('revokeBody', { name: revokeTarget?.name ?? '' })}
        confirmLabel={t('revoke')}
        pending={revokeApiKey.isPending}
        onConfirm={() => void confirmRevoke()}
      />
    </Card>
  );
}
