'use client';

import { Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import { EmptyState, Tabs, TabsContent, TabsList, TabsTrigger } from '@p01/ui';
import { useProjectContext } from '@/components/projects/project-context';
import { useWorkspace } from '@/components/workspace/workspace-context';
import { BimClashesTab } from '@/components/p4/bim-clashes-tab';
import { BimComparisonTab } from '@/components/p4/bim-comparison-tab';
import { BimFourDTab } from '@/components/p4/bim-fourd-tab';
import { BimModelsTab } from '@/components/p4/bim-models-tab';
import { BimOverviewTab, type BimTabKey } from '@/components/p4/bim-overview-tab';
import { BimPointCloudsTab } from '@/components/p4/bim-point-clouds-tab';
import { BimQuantitiesTab } from '@/components/p4/bim-quantities-tab';
import {
  BimViewerTab,
  createBimViewerState,
  type BimViewerTabState,
} from '@/components/p4/bim-viewer-tab';
import { hasPermission } from '@/lib/permissions';

const TABS: readonly BimTabKey[] = [
  'viewer',
  'models',
  'overview',
  'fourD',
  'comparison',
  'clashes',
  'pointClouds',
  'quantities',
];

export default function BimPage() {
  const t = useTranslations('bim');
  const { tenant, permissions } = useWorkspace();
  const { project } = useProjectContext();
  const [tab, setTab] = useState<BimTabKey>('viewer');
  const [viewerState, setViewerState] = useState<BimViewerTabState>(() =>
    createBimViewerState(),
  );
  const patchViewerState = useCallback((patch: Partial<BimViewerTabState>) => {
    setViewerState((previous) => ({ ...previous, ...patch }));
  }, []);

  if (!hasPermission(permissions, 'bim:read')) {
    return (
      <div className="space-y-6">
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold">{t('title')}</h1>
          <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
        </header>
        <EmptyState
          title={t('noAccessTitle')}
          description={t('noAccessBody')}
          icon={<Lock className="size-5" aria-hidden="true" />}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
      </header>

      <Tabs value={tab} onValueChange={(value) => setTab(value as BimTabKey)}>
        <div className="overflow-x-auto pb-1">
          <TabsList className="h-auto flex-wrap justify-start">
            {TABS.map((key) => (
              <TabsTrigger key={key} value={key}>
                {t(`tabs.${key}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <TabsContent value="viewer" className="mt-4">
          <BimViewerTab
            tenantId={tenant.id}
            projectId={project.id}
            state={viewerState}
            onPatch={patchViewerState}
            onNavigate={(next) => setTab(next)}
          />
        </TabsContent>
        <TabsContent value="overview" className="mt-4">
          <BimOverviewTab tenantId={tenant.id} projectId={project.id} onNavigate={setTab} />
        </TabsContent>
        <TabsContent value="models" className="mt-4">
          <BimModelsTab tenantId={tenant.id} projectId={project.id} />
        </TabsContent>
        <TabsContent value="fourD" className="mt-4">
          <BimFourDTab tenantId={tenant.id} projectId={project.id} />
        </TabsContent>
        <TabsContent value="comparison" className="mt-4">
          <BimComparisonTab tenantId={tenant.id} projectId={project.id} />
        </TabsContent>
        <TabsContent value="clashes" className="mt-4">
          <BimClashesTab tenantId={tenant.id} projectId={project.id} />
        </TabsContent>
        <TabsContent value="pointClouds" className="mt-4">
          <BimPointCloudsTab tenantId={tenant.id} projectId={project.id} />
        </TabsContent>
        <TabsContent value="quantities" className="mt-4">
          <BimQuantitiesTab tenantId={tenant.id} projectId={project.id} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
