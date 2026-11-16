'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { sendWhatsAppSchema, upsertWhatsAppConfigSchema } from '@p01/schemas';
import {
  BadgeCheck,
  Loader2,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  Field,
  FieldError,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from '@p01/ui';
import { statusTone } from '@/components/p2/status';
import { useErrorMessage } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { useWhatsAppConfig, useWhatsAppMessages } from '@/lib/queries';
import { useSendWhatsApp, useUpsertWhatsAppConfig } from '@/lib/mutations';

type ConfigFormInput = z.input<typeof upsertWhatsAppConfigSchema>;
type ConfigFormOutput = z.output<typeof upsertWhatsAppConfigSchema>;
type SendFormInput = z.input<typeof sendWhatsAppSchema>;
type SendFormOutput = z.output<typeof sendWhatsAppSchema>;

export function ConfigForm({ tenantId }: { readonly tenantId: string }) {
  const t = useTranslations('assistant');
  const errorMessage = useErrorMessage();
  const config = useWhatsAppConfig(tenantId);
  const upsert = useUpsertWhatsAppConfig(tenantId);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<ConfigFormInput, unknown, ConfigFormOutput>({
    resolver: zodResolver(upsertWhatsAppConfigSchema),
    defaultValues: {
      phoneNumberId: '',
      businessAccountId: '',
      displayPhone: '',
      accessToken: '',
      templateNamespace: '',
      isActive: true,
    },
  });

  useEffect(() => {
    const current = config.data?.config;
    if (current) {
      reset({
        phoneNumberId: current.phoneNumberId,
        businessAccountId: current.businessAccountId,
        displayPhone: current.displayPhone,
        accessToken: '',
        templateNamespace: current.templateNamespace ?? '',
        isActive: current.isActive,
      });
    }
  }, [config.data, reset]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      const accessToken = values.accessToken?.trim();
      await upsert.mutateAsync({
        phoneNumberId: values.phoneNumberId,
        businessAccountId: values.businessAccountId,
        displayPhone: values.displayPhone,
        ...(accessToken ? { accessToken } : {}),
        templateNamespace: values.templateNamespace?.trim()
          ? values.templateNamespace.trim()
          : null,
        isActive: values.isActive ?? true,
      });
      toast.success(t('whatsapp.configSaved'));
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  const existing = config.data?.config;

  return (
    <Card>
      <CardContent className="space-y-4 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-success/12 text-success">
              <Smartphone className="size-5" aria-hidden />
            </span>
            <div>
              <h2 className="text-base font-semibold">{t('whatsapp.configTitle')}</h2>
              <p className="text-sm text-muted-foreground">{t('whatsapp.configDescription')}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {existing?.hasAccessToken ? (
              <Badge variant="success">
                <BadgeCheck className="size-3" aria-hidden />
                {t('whatsapp.tokenStored')}
              </Badge>
            ) : null}
            <Badge variant={existing?.isActive ? 'success' : 'outline'}>
              {existing?.isActive ? t('whatsapp.active') : t('whatsapp.inactive')}
            </Badge>
          </div>
        </div>

        {config.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : config.isError ? (
          <ErrorState
            title={t('whatsapp.configErrorTitle')}
            description={errorMessage(config.error)}
            retryLabel={t('actions.retry')}
            onRetry={() => void config.refetch()}
          />
        ) : (
          <form className="space-y-3" onSubmit={(event) => void onSubmit(event)} noValidate>
            <div className="grid gap-3 md:grid-cols-2">
              <Field>
                <Label htmlFor="wa-phone-number-id">{t('whatsapp.phoneNumberId')}</Label>
                <Input
                  id="wa-phone-number-id"
                  dir="ltr"
                  autoComplete="off"
                  aria-invalid={Boolean(errors.phoneNumberId)}
                  {...register('phoneNumberId')}
                />
                <FieldError>{errors.phoneNumberId?.message}</FieldError>
              </Field>
              <Field>
                <Label htmlFor="wa-business-account-id">{t('whatsapp.businessAccountId')}</Label>
                <Input
                  id="wa-business-account-id"
                  dir="ltr"
                  autoComplete="off"
                  aria-invalid={Boolean(errors.businessAccountId)}
                  {...register('businessAccountId')}
                />
                <FieldError>{errors.businessAccountId?.message}</FieldError>
              </Field>
              <Field>
                <Label htmlFor="wa-display-phone">{t('whatsapp.displayPhone')}</Label>
                <Input
                  id="wa-display-phone"
                  dir="ltr"
                  inputMode="tel"
                  placeholder="+212600000000"
                  aria-invalid={Boolean(errors.displayPhone)}
                  {...register('displayPhone')}
                />
                <FieldError>{errors.displayPhone?.message}</FieldError>
              </Field>
              <Field>
                <Label htmlFor="wa-template-namespace">{t('whatsapp.templateNamespace')}</Label>
                <Input
                  id="wa-template-namespace"
                  dir="ltr"
                  autoComplete="off"
                  aria-invalid={Boolean(errors.templateNamespace)}
                  {...register('templateNamespace')}
                />
                <FieldError>{errors.templateNamespace?.message}</FieldError>
              </Field>
              <Field className="md:col-span-2">
                <Label htmlFor="wa-access-token">{t('whatsapp.accessToken')}</Label>
                <Input
                  id="wa-access-token"
                  type="password"
                  dir="ltr"
                  autoComplete="new-password"
                  placeholder={
                    existing?.hasAccessToken ? t('whatsapp.accessTokenKeep') : t('whatsapp.accessTokenPlaceholder')
                  }
                  aria-invalid={Boolean(errors.accessToken)}
                  {...register('accessToken', {
                    setValueAs: (value: string) => (value.trim() === '' ? undefined : value),
                  })}
                />
                <p className="text-xs text-muted-foreground">{t('whatsapp.accessTokenHint')}</p>
                <FieldError>{errors.accessToken?.message}</FieldError>
              </Field>
            </div>

            <div className="flex items-center gap-2">
              <Controller
                control={control}
                name="isActive"
                render={({ field }) => (
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-4 rounded border-input accent-primary"
                      checked={field.value ?? true}
                      onChange={(event) => field.onChange(event.target.checked)}
                    />
                    {t('whatsapp.isActive')}
                  </label>
                )}
              />
            </div>

            <FieldError>{errors.root?.message}</FieldError>

            <div className="flex justify-end">
              <Button type="submit" disabled={upsert.isPending}>
                {upsert.isPending ? (
                  <Loader2 className="animate-spin" aria-hidden />
                ) : (
                  <BadgeCheck aria-hidden />
                )}
                {upsert.isPending ? t('whatsapp.saving') : t('whatsapp.saveConfig')}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

function SendForm({
  tenantId,
  projectId,
  enabled,
}: {
  readonly tenantId: string;
  readonly projectId: string;
  readonly enabled: boolean;
}) {
  const t = useTranslations('assistant');
  const errorMessage = useErrorMessage();
  const send = useSendWhatsApp(tenantId);
  const [parameter, setParameter] = useState('');

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors },
  } = useForm<SendFormInput, unknown, SendFormOutput>({
    resolver: zodResolver(sendWhatsAppSchema),
    defaultValues: {
      toPhone: '',
      projectId,
      messageType: 'text',
      body: '',
      templateName: '',
      languageCode: 'ar',
    },
  });

  const messageType = watch('messageType');

  const onSubmit = handleSubmit(async (values) => {
    try {
      const trimmedParameter = parameter.trim();
      await send.mutateAsync({
        toPhone: values.toPhone,
        projectId,
        messageType: values.messageType,
        ...(values.messageType === 'text'
          ? { body: values.body }
          : {
              templateName: values.templateName,
              languageCode: values.languageCode,
              parameters: trimmedParameter
                ? [{ type: 'text' as const, text: trimmedParameter }]
                : [],
            }),
      });
      toast.success(t('whatsapp.sentToast'));
      reset({
        toPhone: '',
        projectId,
        messageType: values.messageType,
        body: '',
        templateName: '',
        languageCode: values.languageCode,
      });
      setParameter('');
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <Card>
      <CardContent className="space-y-4 p-4">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
            <Send className="size-5" aria-hidden />
          </span>
          <div>
            <h2 className="text-base font-semibold">{t('whatsapp.sendTitle')}</h2>
            <p className="text-sm text-muted-foreground">{t('whatsapp.sendDescription')}</p>
          </div>
        </div>

        {!enabled ? (
          <p className="rounded-md border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
            {t('whatsapp.configureFirst')}
          </p>
        ) : (
          <form className="space-y-3" onSubmit={(event) => void onSubmit(event)} noValidate>
            <div className="grid gap-3 md:grid-cols-3">
              <Field>
                <Label htmlFor="wa-to-phone">{t('whatsapp.toPhone')}</Label>
                <Input
                  id="wa-to-phone"
                  dir="ltr"
                  inputMode="tel"
                  placeholder="+212611111111"
                  aria-invalid={Boolean(errors.toPhone)}
                  {...register('toPhone')}
                />
                <FieldError>{errors.toPhone?.message}</FieldError>
              </Field>
              <Field>
                <Label>{t('whatsapp.messageType')}</Label>
                <Controller
                  control={control}
                  name="messageType"
                  render={({ field }) => (
                    <Select
                      value={field.value ?? 'text'}
                      onValueChange={(value) => field.onChange(value)}
                    >
                      <SelectTrigger aria-label={t('whatsapp.messageType')}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="text">{t('whatsapp.textMessage')}</SelectItem>
                        <SelectItem value="template">{t('whatsapp.templateMessage')}</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
              {messageType === 'template' ? (
                <Field>
                  <Label htmlFor="wa-template-name">{t('whatsapp.templateName')}</Label>
                  <Input
                    id="wa-template-name"
                    dir="ltr"
                    autoComplete="off"
                    aria-invalid={Boolean(errors.templateName)}
                    {...register('templateName', {
                      setValueAs: (value: string) => (value.trim() === '' ? undefined : value),
                    })}
                  />
                  <FieldError>{errors.templateName?.message}</FieldError>
                </Field>
              ) : (
                <Field>
                  <Label htmlFor="wa-language">{t('whatsapp.languageCode')}</Label>
                  <Input
                    id="wa-language"
                    dir="ltr"
                    maxLength={16}
                    aria-invalid={Boolean(errors.languageCode)}
                    {...register('languageCode')}
                  />
                  <FieldError>{errors.languageCode?.message}</FieldError>
                </Field>
              )}
            </div>

            {messageType === 'text' ? (
              <Field>
                <Label htmlFor="wa-body">{t('whatsapp.body')}</Label>
                <Textarea
                  id="wa-body"
                  rows={3}
                  maxLength={4_096}
                  aria-invalid={Boolean(errors.body)}
                  {...register('body', {
                    setValueAs: (value: string) => (value.trim() === '' ? undefined : value),
                  })}
                />
                <FieldError>{errors.body?.message}</FieldError>
              </Field>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                <Field>
                  <Label htmlFor="wa-template-language">{t('whatsapp.languageCode')}</Label>
                  <Input
                    id="wa-template-language"
                    dir="ltr"
                    maxLength={16}
                    aria-invalid={Boolean(errors.languageCode)}
                    {...register('languageCode')}
                  />
                  <FieldError>{errors.languageCode?.message}</FieldError>
                </Field>
                <Field>
                  <Label htmlFor="wa-parameter">{t('whatsapp.parameter')}</Label>
                  <Input
                    id="wa-parameter"
                    value={parameter}
                    onChange={(event) => setParameter(event.target.value)}
                    maxLength={1_024}
                    placeholder={t('whatsapp.parameterPlaceholder')}
                  />
                </Field>
              </div>
            )}

            <FieldError>{errors.root?.message}</FieldError>

            <div className="flex justify-end">
              <Button type="submit" disabled={send.isPending}>
                {send.isPending ? (
                  <Loader2 className="animate-spin" aria-hidden />
                ) : (
                  <Send aria-hidden />
                )}
                {send.isPending ? t('whatsapp.sending') : t('whatsapp.send')}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

function MessageLog({ tenantId }: { readonly tenantId: string }) {
  const t = useTranslations('assistant');
  const common = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const [direction, setDirection] = useState<'all' | 'inbound' | 'outbound'>('all');
  const messages = useWhatsAppMessages(
    tenantId,
    direction === 'all' ? undefined : direction,
  );

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">{t('whatsapp.messagesTitle')}</h3>
            <p className="text-xs text-muted-foreground">{t('whatsapp.messagesHint')}</p>
          </div>
          <div className="flex items-center gap-2">
            <Select
              value={direction}
              onValueChange={(value) => setDirection(value as typeof direction)}
            >
              <SelectTrigger className="w-40" aria-label={t('whatsapp.direction')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('whatsapp.allDirections')}</SelectItem>
                <SelectItem value="inbound">{t('whatsapp.inbound')}</SelectItem>
                <SelectItem value="outbound">{t('whatsapp.outbound')}</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="icon"
              aria-label={t('actions.refresh')}
              onClick={() => void messages.refetch()}
              disabled={messages.isFetching}
            >
              <RefreshCw
                aria-hidden
                className={messages.isFetching ? 'animate-spin' : undefined}
              />
            </Button>
          </div>
        </div>

        {messages.isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-10 w-full" />
            ))}
          </div>
        ) : messages.isError ? (
          <ErrorState
            title={common('errorTitle')}
            description={errorMessage(messages.error)}
            retryLabel={common('retry')}
            onRetry={() => void messages.refetch()}
          />
        ) : (messages.data?.messages.length ?? 0) === 0 ? (
          <EmptyState
            title={t('whatsapp.emptyTitle')}
            description={t('whatsapp.emptyBody')}
            icon={<MessageCircle className="size-5" aria-hidden />}
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('whatsapp.table.direction')}</TableHead>
                  <TableHead>{t('whatsapp.table.phone')}</TableHead>
                  <TableHead>{t('whatsapp.table.type')}</TableHead>
                  <TableHead>{t('whatsapp.table.status')}</TableHead>
                  <TableHead>{t('whatsapp.table.body')}</TableHead>
                  <TableHead>{t('whatsapp.table.date')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {messages.data?.messages.map((message) => (
                  <TableRow key={message.id}>
                    <TableCell>
                      <Badge variant={message.direction === 'inbound' ? 'info' : 'outline'}>
                        {message.direction === 'inbound'
                          ? t('whatsapp.inbound')
                          : t('whatsapp.outbound')}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums" dir="ltr">
                      {message.direction === 'inbound' ? message.fromPhone : message.toPhone}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {message.messageType === 'template'
                        ? t('whatsapp.templateMessage')
                        : t('whatsapp.textMessage')}
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusTone(message.status)}>
                        {t(`statuses.whatsapp.${message.status}`)}
                      </Badge>
                      {message.errorMessage ? (
                        <span className="mt-0.5 block max-w-48 truncate text-xs text-destructive">
                          {message.errorMessage}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="max-w-72">
                      <span className="line-clamp-2 text-sm">
                        {message.body ?? message.templateName ?? '—'}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {formatDateTime(message.createdAt, locale)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {t('whatsapp.officialApiHint')}
        </p>
      </CardContent>
    </Card>
  );
}

export function WhatsAppTab({
  tenantId,
  projectId,
}: {
  readonly tenantId: string;
  readonly projectId: string;
}) {
  const t = useTranslations('assistant');
  const config = useWhatsAppConfig(tenantId);
  const configured = Boolean(config.data?.config?.isActive);

  return (
    <div className="space-y-5">
      <p className="rounded-md border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
        {t('whatsapp.tenantScopeHint')}
      </p>
      <ConfigForm tenantId={tenantId} />
      <SendForm tenantId={tenantId} projectId={projectId} enabled={configured} />
      <MessageLog tenantId={tenantId} />
    </div>
  );
}
