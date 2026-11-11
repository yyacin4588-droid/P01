'use client';

import { Building2, Pencil, Plus, Search, UsersRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  Input,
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
  buttonVariants,
} from '@p01/ui';
import { STAKEHOLDER_TYPES } from '@p01/shared';
import { Link } from '@/i18n/navigation';
import { useErrorMessage } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import { useStakeholders } from '@/lib/queries';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { StakeholderRecord } from '@/lib/types';
import { useWorkspace } from '@/components/workspace/workspace-context';
import { StakeholderFormDialog } from '@/components/p3/parties-dialogs';

export default function PartnersPage() {
  const t = useTranslations('parties');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const { tenant, permissions } = useWorkspace();
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<StakeholderRecord | null>(null);
  const debouncedSearch = useDebouncedValue(search, 300);
  const canManage = hasPermission(permissions, 'project:update');
  const stakeholders = useStakeholders(tenant.id, {
    search: debouncedSearch || undefined,
    type: type || undefined,
    active: activeOnly || undefined,
    page,
  });
  const totalPages = Math.max(1, Math.ceil((stakeholders.data?.total ?? 0) / 20));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Link href="/projects" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              {t('backToProjects')}
            </Link>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{t('title')}</h1>
          <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>
        {canManage ? (
          <Button
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="size-4" aria-hidden />
            {t('new')}
          </Button>
        ) : null}
      </div>

      <Card>
        <CardContent className="space-y-4 p-4">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground"
                aria-hidden
              />
              <Input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder={t('searchPlaceholder')}
                className="ps-9"
                aria-label={t('searchPlaceholder')}
              />
            </div>
            <Select
              value={type || 'all'}
              onValueChange={(next) => {
                setType(next === 'all' ? '' : next);
                setPage(1);
              }}
            >
              <SelectTrigger className="lg:w-52" aria-label={t('fields.type')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('allTypes')}</SelectItem>
                {STAKEHOLDER_TYPES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {t(`types.${value}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <label className="flex items-center gap-2 text-sm whitespace-nowrap">
              <input
                type="checkbox"
                className="size-4 rounded border-input accent-primary"
                checked={activeOnly}
                onChange={(event) => {
                  setActiveOnly(event.target.checked);
                  setPage(1);
                }}
              />
              {t('activeOnly')}
            </label>
          </div>

          {stakeholders.isLoading ? (
            <Skeleton className="h-64 w-full" />
          ) : stakeholders.isError ? (
            <ErrorState
              title={common('errorTitle')}
              description={errorMessage(stakeholders.error)}
              retryLabel={common('retry')}
              onRetry={() => void stakeholders.refetch()}
            />
          ) : (stakeholders.data?.items.length ?? 0) === 0 ? (
            <EmptyState
              icon={<UsersRound className="size-5" aria-hidden />}
              title={search || type || activeOnly ? t('noResultsTitle') : t('emptyTitle')}
              description={search || type || activeOnly ? t('noResultsBody') : t('emptyBody')}
              action={
                canManage && !search && !type && !activeOnly ? (
                  <Button
                    onClick={() => {
                      setEditing(null);
                      setDialogOpen(true);
                    }}
                  >
                    <Plus className="size-4" aria-hidden />
                    {t('new')}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('fields.code')}</TableHead>
                      <TableHead>{t('fields.name')}</TableHead>
                      <TableHead>{t('fields.type')}</TableHead>
                      <TableHead>{t('fields.contactName')}</TableHead>
                      <TableHead>{t('fields.email')}</TableHead>
                      <TableHead>{t('fields.phone')}</TableHead>
                      <TableHead>{t('fields.active')}</TableHead>
                      {canManage ? (
                        <TableHead className="w-16">{common('actions')}</TableHead>
                      ) : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(stakeholders.data?.items ?? []).map((stakeholder) => (
                      <TableRow key={stakeholder.id}>
                        <TableCell className="font-mono text-xs" dir="ltr">
                          {stakeholder.code}
                        </TableCell>
                        <TableCell className="font-medium">
                          <span className="flex items-center gap-2">
                            <Building2 className="size-4 text-muted-foreground" aria-hidden />
                            {stakeholder.name}
                          </span>
                        </TableCell>
                        <TableCell>{t(`types.${stakeholder.type}`)}</TableCell>
                        <TableCell>{stakeholder.contactName ?? '—'}</TableCell>
                        <TableCell dir="ltr">{stakeholder.email ?? '—'}</TableCell>
                        <TableCell dir="ltr">{stakeholder.phone ?? '—'}</TableCell>
                        <TableCell>
                          <Badge variant={stakeholder.isActive ? 'success' : 'outline'}>
                            {stakeholder.isActive ? t('active') : t('inactive')}
                          </Badge>
                        </TableCell>
                        {canManage ? (
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={common('edit')}
                              onClick={() => {
                                setEditing(stakeholder);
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
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  {common('totalItems', { count: stakeholders.data?.total ?? 0 })}
                </p>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                  >
                    {common('previous')}
                  </Button>
                  <span className="px-2 text-xs tabular-nums" dir="ltr">
                    {page} / {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                  >
                    {common('next')}
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <StakeholderFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        tenantId={tenant.id}
        stakeholder={editing ?? undefined}
      />
    </div>
  );
}
