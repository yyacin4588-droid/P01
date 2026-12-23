'use client';

import { CONTRACT_STATUSES, CONTRACT_TYPES } from '@p01/shared';
import { FileSignature, Pencil, Plus } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import {
  Badge,
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@p01/ui';
import { formatCurrency, formatDate } from '@/lib/format';
import { useContracts, useStakeholderDirectory } from '@/lib/queries';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { ContractRecord } from '@/lib/types';
import { statusTone } from '@/components/p2/status';
import { ContractFormDialog } from './parties-dialogs';
import {
  Pagination,
  QueryState,
  SearchField,
  StatusFilter,
  type FinanceTabProps,
} from './finance-tabs';

export function ContractsTab({ tenantId, projectId, canManage }: FinanceTabProps) {
  const t = useTranslations('parties');
  const common = useTranslations('common');
  const locale = useLocale();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ContractRecord | null>(null);
  const debouncedSearch = useDebouncedValue(search, 300);
  const contracts = useContracts(tenantId, projectId, {
    search: debouncedSearch || undefined,
    status: status || undefined,
    type: type || undefined,
    page,
  });
  const stakeholders = useStakeholderDirectory(tenantId);
  const stakeholderById = useMemo(
    () => new Map((stakeholders.data?.items ?? []).map((item) => [item.id, item])),
    [stakeholders.data],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t('contractsTitle')}</h2>
        {canManage ? (
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="size-4" aria-hidden />
            {t('newContract')}
          </Button>
        ) : null}
      </div>
      <div className="flex flex-col gap-2 lg:flex-row">
        <SearchField
          value={search}
          onChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
          placeholder={t('searchPlaceholder')}
        />
        <StatusFilter
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          statuses={CONTRACT_STATUSES}
          allLabel={t('allStatuses')}
          ariaLabel={t('fields.status')}
          labels={(value) => t(`contractStatuses.${value}`)}
        />
        <StatusFilter
          value={type}
          onChange={(value) => {
            setType(value);
            setPage(1);
          }}
          statuses={CONTRACT_TYPES}
          allLabel={t('allTypes')}
          ariaLabel={t('fields.contractType')}
          labels={(value) => t(`contractTypes.${value}`)}
        />
      </div>
      <QueryState
        isLoading={contracts.isLoading}
        isError={contracts.isError}
        error={contracts.error}
        isEmpty={(contracts.data?.items.length ?? 0) === 0}
        emptyTitle={t('contractsEmptyTitle')}
        emptyBody={t('contractsEmptyBody')}
        onRetry={() => void contracts.refetch()}
        emptyAction={
          canManage ? (
            <Button
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <FileSignature className="size-4" aria-hidden />
              {t('newContract')}
            </Button>
          ) : undefined
        }
      >
        <div className="overflow-x-auto">
          <Table label={t('contractsTitle')}>
            <TableHeader>
              <TableRow>
                <TableHead>{t('fields.reference')}</TableHead>
                <TableHead>{t('fields.title')}</TableHead>
                <TableHead>{t('fields.stakeholder')}</TableHead>
                <TableHead>{t('fields.contractType')}</TableHead>
                <TableHead>{t('fields.period')}</TableHead>
                <TableHead className="text-end">{t('fields.amount')}</TableHead>
                <TableHead>{t('fields.status')}</TableHead>
                {canManage ? <TableHead className="w-16">{common('actions')}</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {(contracts.data?.items ?? []).map((contract) => (
                <TableRow key={contract.id}>
                  <TableCell className="font-mono text-xs" dir="ltr">
                    {contract.reference}
                  </TableCell>
                  <TableCell className="font-medium">{contract.title}</TableCell>
                  <TableCell>{stakeholderById.get(contract.stakeholderId)?.name ?? '—'}</TableCell>
                  <TableCell>{t(`contractTypes.${contract.type}`)}</TableCell>
                  <TableCell className="text-xs" dir="ltr">
                    {formatDate(contract.startDate, locale)} →{' '}
                    {formatDate(contract.endDate, locale)}
                  </TableCell>
                  <TableCell className="text-end tabular-nums" dir="ltr">
                    {formatCurrency(contract.amount, contract.currency, locale)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusTone(contract.status)}>
                      {t(`contractStatuses.${contract.status}`)}
                    </Badge>
                  </TableCell>
                  {canManage ? (
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={common('edit')}
                        onClick={() => {
                          setEditing(contract);
                          setDialogOpen(true);
                        }}
                      >
                        <Pencil className="size-4" aria-hidden />
                      </Button>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <Pagination page={page} total={contracts.data?.total ?? 0} onPage={setPage} />
      </QueryState>
      <ContractFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tenantId={tenantId}
        projectId={projectId}
        contract={editing ?? undefined}
        stakeholders={stakeholders.data?.items ?? []}
      />
    </div>
  );
}
