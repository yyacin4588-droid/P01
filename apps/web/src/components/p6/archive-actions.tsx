'use client';

import { Archive, FileText, PackageCheck } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@p01/ui';
import { apiDownload } from '@/lib/api';
import { useErrorMessage } from '@/lib/errors';

export function ArchiveActions({
  tenantId,
  projectId,
}: {
  readonly tenantId: string;
  readonly projectId: string;
}) {
  const t = useTranslations('reception');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const [pending, setPending] = useState<'archive' | 'doe' | null>(null);

  const download = async (kind: 'archive' | 'doe') => {
    setPending(kind);
    try {
      const path =
        kind === 'archive'
          ? `/api/v1/tenants/${tenantId}/projects/${projectId}/archive`
          : `/api/v1/tenants/${tenantId}/projects/${projectId}/archive/doe`;
      const { blob, filename } = await apiDownload(`${path}?locale=${locale}`);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success(t('archive.downloaded'));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setPending(null);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" disabled={pending !== null}>
          <Archive aria-hidden="true" />
          {pending ? t('archive.preparing') : t('archive.label')}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => void download('archive')}>
          <PackageCheck aria-hidden="true" />
          {t('archive.zip')}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void download('doe')}>
          <FileText aria-hidden="true" />
          {t('archive.doe')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
