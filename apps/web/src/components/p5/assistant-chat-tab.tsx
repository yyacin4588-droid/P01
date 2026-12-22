'use client';

import { Bot, Loader2, MessageSquarePlus, Send, User } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Textarea,
} from '@p01/ui';
import { useErrorMessage } from '@/lib/errors';
import { formatDateTime, formatRelativeTime } from '@/lib/format';
import { useAiConversation, useAiConversations } from '@/lib/queries';
import { useAskAi } from '@/lib/mutations';
import type { AiCitationRecord, AiConversationRecord } from '@/lib/types';

function CitationCard({
  citation,
  index,
}: {
  readonly citation: AiCitationRecord;
  readonly index: number;
}) {
  const t = useTranslations('assistant');
  return (
    <div className="rounded-md border border-border bg-background/60 p-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="flex size-5 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary tabular-nums">
          {index + 1}
        </span>
        <Badge variant="outline">{t(`citationSources.${citation.sourceType}`)}</Badge>
        {citation.page ? (
          <span className="text-xs text-muted-foreground">
            {t('chat.page', { page: citation.page })}
          </span>
        ) : null}
      </div>
      <p dir="auto" className="mt-1.5 text-start text-xs font-medium">
        {citation.label}
      </p>
      <p dir="auto" className="mt-0.5 line-clamp-3 text-start text-xs text-muted-foreground">
        {citation.snippet}
      </p>
    </div>
  );
}

export function AssistantChatTab({
  tenantId,
  projectId,
}: {
  readonly tenantId: string;
  readonly projectId: string;
}) {
  const t = useTranslations('assistant');
  const common = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [manualSelection, setManualSelection] = useState(false);
  const [question, setQuestion] = useState('');
  const threadEnd = useRef<HTMLDivElement | null>(null);

  const conversations = useAiConversations(tenantId, projectId);
  const conversation = useAiConversation(tenantId, projectId, selectedId ?? undefined);
  const ask = useAskAi(tenantId, projectId);

  const messages = conversation.data?.conversation.messages ?? [];
  const toolCalls = conversation.data?.conversation.toolCalls ?? [];

  useEffect(() => {
    if (manualSelection || selectedId) {
      return;
    }
    const latest = conversations.data?.conversations[0];
    if (latest) {
      setSelectedId(latest.id);
    }
  }, [conversations.data, manualSelection, selectedId]);

  useEffect(() => {
    threadEnd.current?.scrollIntoView({ block: 'end' });
  }, [messages.length, ask.isPending]);

  function selectConversation(id: string | null) {
    setManualSelection(true);
    setSelectedId(id);
  }

  function translateEngine(value: string): string {
    return value === 'extractive' || value === 'deterministic' ? t(`providers.${value}`) : value;
  }

  async function submit() {
    const trimmed = question.trim();
    if (trimmed.length < 2 || ask.isPending) {
      return;
    }
    try {
      const result = await ask.mutateAsync({
        question: trimmed,
        ...(selectedId ? { conversationId: selectedId } : {}),
      });
      setSelectedId(result.conversationId);
      setQuestion('');
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  const conversationItems = conversations.data?.conversations ?? [];

  return (
    <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
      <Card className="hidden lg:block">
        <CardContent className="space-y-2 p-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">{t('chat.conversations')}</h3>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('chat.newConversation')}
              onClick={() => selectConversation(null)}
            >
              <MessageSquarePlus aria-hidden />
            </Button>
          </div>
          {conversations.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : conversations.isError ? (
            <ErrorState
              title={common('errorTitle')}
              description={errorMessage(conversations.error)}
              retryLabel={common('retry')}
              onRetry={() => void conversations.refetch()}
            />
          ) : conversationItems.length === 0 ? (
            <p className="px-1 py-4 text-xs text-muted-foreground">{t('chat.noConversations')}</p>
          ) : (
            <div className="space-y-1">
              {conversationItems.map((item: AiConversationRecord) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectConversation(item.id)}
                  className={`w-full rounded-md px-2 py-2 text-start text-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    selectedId === item.id ? 'bg-muted font-medium' : ''
                  }`}
                >
                  <span dir="auto" className="line-clamp-1 text-start">
                    {item.title}
                  </span>
                  <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                    {formatRelativeTime(item.updatedAt, locale)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex min-h-[540px] flex-col p-0">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-3">
            <div className="min-w-0">
              <h3 dir="auto" className="line-clamp-1 text-start text-sm font-semibold">
                {conversation.data?.conversation.title ?? t('chat.title')}
              </h3>
              <p className="text-xs text-muted-foreground">{t('chat.subtitle')}</p>
            </div>
            <div className="flex items-center gap-2 lg:hidden">
              <Select
                value={selectedId ?? 'new'}
                onValueChange={(value) => selectConversation(value === 'new' ? null : value)}
              >
                <SelectTrigger className="w-44" aria-label={t('chat.conversations')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="new">{t('chat.newConversation')}</SelectItem>
                  {conversationItems.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                size="icon"
                aria-label={t('chat.newConversation')}
                onClick={() => selectConversation(null)}
              >
                <MessageSquarePlus aria-hidden />
              </Button>
            </div>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {!selectedId ? (
              <EmptyState
                title={t('chat.emptyTitle')}
                description={t('chat.emptyBody')}
                icon={<Bot className="size-5" aria-hidden />}
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    {(['suggestSnags', 'suggestDelays', 'suggestDocuments'] as const).map((key) => (
                      <Button
                        key={key}
                        variant="outline"
                        size="sm"
                        onClick={() => setQuestion(t(`chat.${key}`))}
                      >
                        {t(`chat.${key}`)}
                      </Button>
                    ))}
                  </div>
                }
              />
            ) : conversation.isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-16 w-3/4" />
                <Skeleton className="ms-auto h-24 w-4/5" />
              </div>
            ) : conversation.isError ? (
              <ErrorState
                title={common('errorTitle')}
                description={errorMessage(conversation.error)}
                retryLabel={common('retry')}
                onRetry={() => void conversation.refetch()}
              />
            ) : (
              messages.map((message) => {
                const isUser = message.role === 'user';
                return (
                  <div
                    key={message.id}
                    className={`flex gap-2.5 ${isUser ? 'flex-row-reverse' : ''}`}
                  >
                    <span
                      className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full ${
                        isUser
                          ? 'bg-secondary text-secondary-foreground'
                          : 'bg-primary/10 text-primary'
                      }`}
                    >
                      {isUser ? (
                        <User className="size-4" aria-hidden />
                      ) : (
                        <Bot className="size-4" aria-hidden />
                      )}
                    </span>
                    <div className={`min-w-0 max-w-[85%] space-y-2 ${isUser ? 'items-end' : ''}`}>
                      <div
                        className={`rounded-lg px-3 py-2 text-sm ${
                          isUser
                            ? 'bg-primary text-primary-foreground'
                            : 'border border-border bg-muted/40'
                        }`}
                      >
                        <p dir="auto" className="whitespace-pre-wrap text-start">
                          {message.content}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <span>{formatDateTime(message.createdAt, locale)}</span>
                        {!isUser && message.provider ? (
                          <Badge variant="outline" className="bidi-isolate">
                            {translateEngine(message.provider)} /{' '}
                            {message.model ? translateEngine(message.model) : '—'}
                          </Badge>
                        ) : null}
                      </div>
                      {!isUser && message.citations.length > 0 ? (
                        <div className="space-y-1.5">
                          <p className="text-xs font-medium">{t('chat.citations')}</p>
                          {message.citations.map((citation, index) => (
                            <CitationCard key={citation.id} citation={citation} index={index} />
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })
            )}

            {ask.isPending ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden />
                {t('chat.thinking')}
              </div>
            ) : null}
            <div ref={threadEnd} />
          </div>

          {toolCalls.length > 0 ? (
            <details className="border-t border-border px-4 py-2">
              <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
                {t('chat.toolCalls', { count: toolCalls.length })}
              </summary>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {toolCalls.map((tool) => (
                  <Badge
                    key={tool.id}
                    variant={tool.status === 'success' ? 'success' : 'destructive'}
                  >
                    {tool.toolName} · {tool.durationMs} ms
                  </Badge>
                ))}
              </div>
            </details>
          ) : null}

          <form
            className="flex items-end gap-2 border-t border-border p-3"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <Textarea
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  void submit();
                }
              }}
              placeholder={t('chat.placeholder')}
              aria-label={t('chat.placeholder')}
              rows={2}
              maxLength={4_000}
              className="min-h-9 resize-none"
            />
            <Button
              type="submit"
              size="icon"
              disabled={ask.isPending || question.trim().length < 2}
              aria-label={t('actions.ask')}
            >
              {ask.isPending ? (
                <Loader2 className="animate-spin" aria-hidden />
              ) : (
                <Send aria-hidden />
              )}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
