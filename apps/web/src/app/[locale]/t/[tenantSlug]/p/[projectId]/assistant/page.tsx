'use client';

import { Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Suspense, useState } from 'react';
import { EmptyState, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger } from '@p01/ui';
import { useProjectContext } from '@/components/projects/project-context';
import { useWorkspace } from '@/components/workspace/workspace-context';
import { AssistantChatTab } from '@/components/p5/assistant-chat-tab';
import { AssistantDocumentsTab } from '@/components/p5/assistant-documents-tab';
import { AssistantMcpTab } from '@/components/p5/assistant-mcp-tab';
import { AssistantOverviewTab } from '@/components/p5/assistant-overview-tab';
import { WhatsAppTab } from '@/components/p5/whatsapp-tab';
import { hasPermission } from '@/lib/permissions';

type AssistantTabKey = 'overview' | 'chat' | 'documents' | 'mcp' | 'whatsapp';

function AssistantPageContent() {
  const t = useTranslations('assistant');
  const { tenant, permissions } = useWorkspace();
  const { project } = useProjectContext();
  const [tab, setTab] = useState<AssistantTabKey>('chat');

  const canUseAi = hasPermission(permissions, 'ai:use');
  const canManageWhatsApp = hasPermission(permissions, 'tenant:update');
  const canIngest = hasPermission(permissions, 'document:upload');

  if (!canUseAi) {
    return (
      <div className="space-y-6">
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold">{t('title')}</h1>
          <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
        </header>
        <EmptyState
          title={t('noAccessTitle')}
          description={t('noAccessBody')}
          icon={<Lock className="size-5" aria-hidden />}
        />
      </div>
    );
  }

  const tabs: readonly AssistantTabKey[] = canManageWhatsApp
    ? ['chat', 'overview', 'documents', 'mcp', 'whatsapp']
    : ['chat', 'overview', 'documents', 'mcp'];

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
      </header>

      <Tabs value={tab} onValueChange={(value) => setTab(value as AssistantTabKey)}>
        <div className="overflow-x-auto pb-1">
          <TabsList className="h-auto flex-wrap justify-start">
            {tabs.map((key) => (
              <TabsTrigger key={key} value={key}>
                {t(`tabs.${key}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <TabsContent value="chat" className="mt-4">
          <AssistantChatTab
            key={`${tenant.id}:${project.id}`}
            tenantId={tenant.id}
            projectId={project.id}
          />
        </TabsContent>
        <TabsContent value="overview" className="mt-4">
          <AssistantOverviewTab tenantId={tenant.id} projectId={project.id} canManage={canUseAi} />
        </TabsContent>
        <TabsContent value="documents" className="mt-4">
          <AssistantDocumentsTab
            tenantId={tenant.id}
            projectId={project.id}
            canIngest={canIngest}
          />
        </TabsContent>
        <TabsContent value="mcp" className="mt-4">
          <AssistantMcpTab tenantId={tenant.id} projectId={project.id} />
        </TabsContent>
        {canManageWhatsApp ? (
          <TabsContent value="whatsapp" className="mt-4">
            <WhatsAppTab tenantId={tenant.id} projectId={project.id} />
          </TabsContent>
        ) : null}
      </Tabs>
    </div>
  );
}

function AssistantPageFallback() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <div className="space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton className="h-10 w-full max-w-xl" />
      <Skeleton className="h-[540px] w-full" />
    </div>
  );
}

export default function AssistantPage() {
  return (
    <Suspense fallback={<AssistantPageFallback />}>
      <AssistantPageContent />
    </Suspense>
  );
}
