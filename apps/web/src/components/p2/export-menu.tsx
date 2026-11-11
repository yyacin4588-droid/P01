'use client';

import { Download, FileSpreadsheet, FileText } from 'lucide-react';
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
import type { ExportFormat, ExportResource } from '@p01/shared';
import { apiDownload } from '@/lib/api';
import { useErrorMessage } from '@/lib/errors';

export function ExportMenu({
  tenantId,
  projectId,
  resource,
  filters,
}: {
  readonly tenantId: string;
  readonly projectId: string;
  readonly resource: ExportResource;
  readonly filters?: Readonly<Record<string, string | undefined>>;
}) {
  const t = useTranslations('exports');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const [pending, setPending] = useState<ExportFormat | null>(null);

  const run = async (format: ExportFormat) => {
    setPending(format);
    try {
      const params = new URLSearchParams({ format, locale });
      for (const [key, value] of Object.entries(filters ?? {})) {
        if (value) {
          params.set(key, value);
        }
      }
      const { blob, filename } = await apiDownload(
        `/api/v1/tenants/${tenantId}/projects/${projectId}/exports/${resource}?${params.toString()}`,
      );
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success(t('downloaded'));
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
          <Download aria-hidden="true" />
          {pending ? t('preparing') : t('label')}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => void run('xlsx')}>
          <FileSpreadsheet aria-hidden="true" />
          {t('xlsx')}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void run('pdf')}>
          <FileText aria-hidden="true" />
          {t('pdf')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
