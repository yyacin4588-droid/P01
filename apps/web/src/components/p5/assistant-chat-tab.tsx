'use client';

import { Bot, ChevronDown, History, Loader2, MessageSquarePlus, Send, User } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  Skeleton,
  Textarea,
} from '@p01/ui';
import { usePathname, useRouter } from '@/i18n/navigation';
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
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [manualSelection, setManualSelection] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [askError, setAskError] = useState<string | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const threadEnd = useRef<HTMLDivElement | null>(null);
  const createdConversationRef = useRef<string | null>(null);

  const conversationParam = searchParams.get('conversation');
  const conversations = useAiConversations(tenantId, projectId);
  const conversation = useAiConversation(tenantId, projectId, selectedId ?? undefined);
  const ask = useAskAi(tenantId, projectId);

  const messages = conversation.data?.conversation.messages ?? [];
  const toolCalls = conversation.data?.conversation.toolCalls ?? [];
  const conversationItems = conversations.data?.conversations ?? [];

  const updateConversationParam = useCallback(
    (id: string | null) => {
      const params = new URLSearchParams(searchParams.toString());
      if (id) {
        params.set('conversation', id);
      } else {
        params.delete('conversation');
      }
      const query = params.toString();
      router.replace(`${pathname}${query ? `?${query}` : ''}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  // Open the conversation named in the URL only when it belongs to this project.
  useEffect(() => {
    if (!conversations.data || !conversationParam) {
      return;
    }
    const exists = conversationItems.some((item) => item.id === conversationParam);
    if (exists) {
      createdConversationRef.current = null;
      setManualSelection(true);
      setSelectedId(conversationParam);
      return;
    }
    if (createdConversationRef.current === conversationParam) {
      return;
    }
    setManualSelection(true);
    setSelectedId(null);
    updateConversationParam(null);
  }, [conversationItems, conversationParam, conversations.data, updateConversationParam]);

  useEffect(() => {
    if (manualSelection || selectedId || conversationParam) {
      return;
    }
    const latest = conversations.data?.conversations[0];
    if (latest) {
      setSelectedId(latest.id);
    }
  }, [conversationParam, conversations.data, manualSelection, selectedId]);

  useEffect(() => {
    threadEnd.current?.scrollIntoView({ block: 'nearest' });
  }, [messages.length, ask.isPending]);

  function selectConversation(id: string | null) {
    setManualSelection(true);
    setSelectedId(id);
    setAskError(null);
    createdConversationRef.current = null;
    updateConversationParam(id);
    if (id === null) {
      requestAnimationFrame(() => composerRef.current?.focus());
    }
  }

  function translateEngine(value: string): string {
    return value === 'extractive' || value === 'deterministic' ? t(`providers.${value}`) : value;
  }

  async function submit() {
    const trimmed = question.trim();
    if (trimmed.length < 2 || ask.isPending) {
      return;
    }
    setAskError(null);
    try {
      const result = await ask.mutateAsync({
        question: trimmed,
        ...(selectedId ? { conversationId: selectedId } : {}),
      });
      createdConversationRef.current = result.conversationId;
      setManualSelection(true);
      setSelectedId(result.conversationId);
      updateConversationParam(result.conversationId);
      setQuestion('');
    } catch (error) {
      setAskError(errorMessage(error));
    }
  }

  function editQuestion() {
    composerRef.current?.focus();
  }

  return (
    <Card>
      <CardContent className="flex min-h-[540px] flex-col p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-3">
          <div className="min-w-0">
            <h3 dir="auto" className="line-clamp-1 text-start text-sm font-semibold">
              {conversation.data?.conversation.title ?? t('chat.title')}
            </h3>
            <p className="text-xs text-muted-foreground">{t('chat.subtitle')}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-expanded={historyOpen}
              aria-controls="assistant-history"
              onClick={() => setHistoryOpen((open) => !open)}
            >
              <History aria-hidden />
              <span>{t('chat.history')}</span>
              <ChevronDown
                className={`transition-transform duration-150 ${historyOpen ? 'rotate-180' : ''}`}
                aria-hidden
              />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={t('chat.newConversation')}
              onClick={() => selectConversation(null)}
            >
              <MessageSquarePlus aria-hidden />
              <span className="hidden sm:inline">{t('chat.newConversation')}</span>
            </Button>
          </div>
        </div>

        {historyOpen ? (
          <div id="assistant-history" className="space-y-2 border-b border-border bg-muted/20 p-3">
            <p className="text-xs text-muted-foreground">{t('chat.historyHint')}</p>
            {conversations.isLoading ? (
              <Skeleton className="h-24 w-full" />
            ) : conversations.isError ? (
              <ErrorState
                title={common('errorTitle')}
                description={errorMessage(conversations.error)}
                retryLabel={common('retry')}
                onRetry={() => void conversations.refetch()}
              />
            ) : conversationItems.length === 0 ? (
              <p className="px-1 py-2 text-xs text-muted-foreground">{t('chat.noConversations')}</p>
            ) : (
              <div className="grid gap-1 sm:grid-cols-2">
                {conversationItems.map((item: AiConversationRecord) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectConversation(item.id)}
                    aria-current={selectedId === item.id ? 'true' : undefined}
                    className={`w-full rounded-md border border-transparent px-2 py-2 text-start text-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      selectedId === item.id ? 'border-border bg-muted font-medium' : ''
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
          </div>
        ) : null}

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
            <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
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

        {askError ? (
          <div
            role="alert"
            className="mx-3 mb-3 flex flex-wrap items-start justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/10 p-3"
          >
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-medium text-destructive">{t('chat.sendFailedTitle')}</p>
              <p className="text-xs text-muted-foreground">{askError}</p>
              <p className="text-xs text-muted-foreground">{t('chat.sendFailedHint')}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={ask.isPending || question.trim().length < 2}
                onClick={() => void submit()}
              >
                {t('actions.retry')}
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={editQuestion}>
                {t('chat.editQuestion')}
              </Button>
            </div>
          </div>
        ) : null}

        <form
          className="sticky bottom-0 z-10 flex items-end gap-2 border-t border-border bg-card/95 p-3 backdrop-blur supports-[backdrop-filter]:bg-card/85"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <Textarea
            ref={composerRef}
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
            className="min-h-11 resize-none"
          />
          <Button
            type="submit"
            size="icon"
            className="size-11 shrink-0"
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
  );
}
