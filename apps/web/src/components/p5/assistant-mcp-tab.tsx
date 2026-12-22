'use client';

import { Braces, CheckCircle2, Plug, RefreshCw, ShieldCheck, Wrench } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge, Button, Card, CardContent, EmptyState, ErrorState, Skeleton } from '@p01/ui';
import { useErrorMessage } from '@/lib/errors';
import { useAiMcpTools } from '@/lib/queries';

function schemaProperties(schema: Record<string, unknown>): readonly string[] {
  const properties = schema.properties;
  if (!properties || typeof properties !== 'object' || Array.isArray(properties)) {
    return [];
  }
  return Object.keys(properties as Record<string, unknown>);
}

export function AssistantMcpTab({
  tenantId,
  projectId,
}: {
  readonly tenantId: string;
  readonly projectId: string;
}) {
  const t = useTranslations('assistant');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const tools = useAiMcpTools(tenantId, projectId);
  const endpoint = `/api/v1/tenants/${tenantId}/projects/${projectId}/ai/mcp`;

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                <Plug className="size-5" aria-hidden />
              </span>
              <div>
                <h2 className="text-base font-semibold">{t('mcp.title')}</h2>
                <p className="text-sm text-muted-foreground">{t('mcp.description')}</p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void tools.refetch()}
              disabled={tools.isFetching}
            >
              <RefreshCw aria-hidden className={tools.isFetching ? 'animate-spin' : undefined} />
              {t('actions.refresh')}
            </Button>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-md border border-border bg-muted/30 p-3">
              <p className="text-xs font-medium text-muted-foreground">{t('mcp.endpoint')}</p>
              <code className="mt-1 block break-all text-xs" dir="ltr">
                POST {endpoint}
              </code>
            </div>
            <div className="rounded-md border border-border bg-muted/30 p-3">
              <p className="text-xs font-medium text-muted-foreground">{t('mcp.protocol')}</p>
              <p className="mt-1 text-xs" dir="ltr">
                JSON-RPC 2.0 · MCP 2025-06-18
              </p>
            </div>
          </div>

          <div className="rounded-md border border-border p-3">
            <div className="flex items-center gap-1.5 text-xs font-medium">
              <Braces className="size-4 text-muted-foreground" aria-hidden />
              {t('mcp.exampleTitle')}
            </div>
            <pre
              className="mt-2 overflow-x-auto rounded-md bg-muted/50 p-2.5 text-xs leading-relaxed"
              dir="ltr"
            >
              {`{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "get_kpis",
    "arguments": {}
  }
}`}
            </pre>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">{t('mcp.toolsTitle')}</h3>
              <p className="text-xs text-muted-foreground">{t('mcp.toolsHint')}</p>
            </div>
            {tools.data ? (
              <Badge variant="outline">
                {t('mcp.toolCount', { count: tools.data.result.tools.length })}
              </Badge>
            ) : null}
          </div>

          {tools.isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-16 w-full" />
              ))}
            </div>
          ) : tools.isError ? (
            <ErrorState
              title={common('errorTitle')}
              description={errorMessage(tools.error)}
              retryLabel={common('retry')}
              onRetry={() => void tools.refetch()}
            />
          ) : (tools.data?.result.tools.length ?? 0) === 0 ? (
            <EmptyState
              title={t('mcp.emptyTitle')}
              description={t('mcp.emptyBody')}
              icon={<Wrench className="size-5" aria-hidden />}
            />
          ) : (
            <div className="grid gap-2 md:grid-cols-2">
              {tools.data?.result.tools.map((tool) => {
                const properties = schemaProperties(tool.inputSchema);
                return (
                  <div key={tool.name} className="rounded-lg border border-border p-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <code className="text-sm font-semibold" dir="ltr">
                        {tool.name}
                      </code>
                      {tool.readOnly ? (
                        <Badge variant="success">
                          <ShieldCheck className="size-3" aria-hidden />
                          {t('mcp.readOnly')}
                        </Badge>
                      ) : (
                        <Badge variant="warning">{t('mcp.write')}</Badge>
                      )}
                    </div>
                    <p dir="auto" className="mt-1.5 text-start text-sm text-muted-foreground">
                      {tool.description}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1">
                      <span className="text-xs text-muted-foreground">{t('mcp.parameters')}:</span>
                      {properties.length === 0 ? (
                        <span className="text-xs text-muted-foreground">
                          {t('mcp.noParameters')}
                        </span>
                      ) : (
                        properties.map((property) => (
                          <Badge key={property} variant="outline">
                            {property}
                          </Badge>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {t('mcp.scopeHint')}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
