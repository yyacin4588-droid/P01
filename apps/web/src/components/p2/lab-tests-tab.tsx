'use client';

import { FlaskConical, MoreHorizontal, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Badge,
  Button,
  Card,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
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
} from '@p01/ui';
import { LAB_TEST_RESULTS, LAB_TEST_TYPES } from '@p01/shared';
import { useErrorMessage } from '@/lib/errors';
import { formatDate } from '@/lib/format';
import { useDeleteLabTest } from '@/lib/mutations';
import { useLabTests } from '@/lib/queries';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { LabTestRecord } from '@/lib/types';
import { ConfirmDeleteDialog } from '@/components/p6/confirm-delete-dialog';
import { LabTestFormDialog } from './field-dialogs';
import { statusTone } from './status';
import { MobileRecordCard, MobileRecordList } from './record-list';

const PAGE_SIZE = 20;

export function LabTestsTab({
  tenantId,
  projectId,
  canCreate,
  canUpdate,
}: {
  readonly tenantId: string;
  readonly projectId: string;
  readonly canCreate: boolean;
  readonly canUpdate: boolean;
}) {
  const t = useTranslations('labTests');
  const common = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const [search, setSearch] = useState('');
  const [testType, setTestType] = useState('');
  const [result, setResult] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<LabTestRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LabTestRecord | null>(null);
  const debouncedSearch = useDebouncedValue(search, 300);

  const labTests = useLabTests(tenantId, projectId, {
    search: debouncedSearch || undefined,
    testType: testType || undefined,
    result: result || undefined,
    page,
  });
  const deleteLabTest = useDeleteLabTest(tenantId, projectId);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, testType, result]);

  const total = labTests.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const items = labTests.data?.items ?? [];
  const filtersActive = Boolean(debouncedSearch || testType || result);

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (labTest: LabTestRecord) => {
    setEditing(labTest);
    setDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    try {
      await deleteLabTest.mutateAsync(deleteTarget.id);
      toast.success(t('deleted'));
      setDeleteTarget(null);
      if ((labTests.data?.items.length ?? 0) === 1 && page > 1) {
        setPage(page - 1);
      }
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-1">
          <h2 className="text-base font-semibold">{t('title')}</h2>
          <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>
        {canCreate ? (
          <Button size="sm" onClick={openCreate}>
            <Plus aria-hidden="true" />
            {t('new')}
          </Button>
        ) : null}
      </div>

      <Card className="p-3">
        <div className="flex flex-col gap-2 lg:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('searchPlaceholder')}
              aria-label={t('searchPlaceholder')}
              className="ps-9"
            />
          </div>
          <Select
            value={testType || 'all'}
            onValueChange={(value) => setTestType(value === 'all' ? '' : value)}
          >
            <SelectTrigger className="lg:w-48" aria-label={t('fields.testType')}>
              <SelectValue placeholder={t('allTypes')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allTypes')}</SelectItem>
              {LAB_TEST_TYPES.map((option) => (
                <SelectItem key={option} value={option}>
                  {t(`types.${option}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={result || 'all'}
            onValueChange={(value) => setResult(value === 'all' ? '' : value)}
          >
            <SelectTrigger className="lg:w-44" aria-label={t('fields.result')}>
              <SelectValue placeholder={t('allResults')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allResults')}</SelectItem>
              {LAB_TEST_RESULTS.map((option) => (
                <SelectItem key={option} value={option}>
                  {t(`results.${option}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {filtersActive ? (
            <Button
              variant="ghost"
              onClick={() => {
                setSearch('');
                setTestType('');
                setResult('');
              }}
            >
              {t('clearFilters')}
            </Button>
          ) : null}
        </div>
      </Card>

      {labTests.isPending && !labTests.data ? (
        <Skeleton className="h-72 w-full" />
      ) : labTests.isError ? (
        <ErrorState
          title={common('errorTitle')}
          description={common('errorBody')}
          retryLabel={common('retry')}
          onRetry={() => {
            void labTests.refetch();
          }}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<FlaskConical className="size-5" aria-hidden="true" />}
          title={filtersActive ? t('noResultsTitle') : t('emptyTitle')}
          description={filtersActive ? t('noResultsBody') : t('emptyBody')}
          action={
            canCreate && !filtersActive ? (
              <Button size="sm" onClick={openCreate}>
                <Plus aria-hidden="true" />
                {t('new')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <Card className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('table.reference')}</TableHead>
                  <TableHead>{t('table.title')}</TableHead>
                  <TableHead>{t('table.type')}</TableHead>
                  <TableHead>{t('table.result')}</TableHead>
                  <TableHead>{t('table.testedAt')}</TableHead>
                  <TableHead className="text-end">{common('actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((labTest) => (
                  <TableRow key={labTest.id}>
                    <TableCell className="font-mono text-xs">{labTest.reference}</TableCell>
                    <TableCell>
                      <p className="font-medium">{labTest.title}</p>
                      {labTest.sampleReference ? (
                        <p className="text-xs text-muted-foreground">{labTest.sampleReference}</p>
                      ) : null}
                    </TableCell>
                    <TableCell>{t(`types.${labTest.testType}`)}</TableCell>
                    <TableCell>
                      <Badge variant={statusTone(labTest.result)}>
                        {t(`results.${labTest.result}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDate(labTest.testedAt, locale)}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label={common('actions')}>
                              <MoreHorizontal aria-hidden="true" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {canUpdate ? (
                              <DropdownMenuItem onSelect={() => openEdit(labTest)}>
                                <Pencil aria-hidden="true" />
                                {common('edit')}
                              </DropdownMenuItem>
                            ) : null}
                            {canUpdate && labTest.result === 'pending' ? (
                              <DropdownMenuItem onSelect={() => setDeleteTarget(labTest)}>
                                <Trash2 aria-hidden="true" />
                                {common('delete')}
                              </DropdownMenuItem>
                            ) : null}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
          <MobileRecordList label={t('title')}>
            {items.map((labTest) => (
              <MobileRecordCard
                key={labTest.id}
                reference={labTest.reference}
                status={
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant={statusTone(labTest.result)}>
                      {t(`results.${labTest.result}`)}
                    </Badge>
                    <Badge variant="outline">{t(`types.${labTest.testType}`)}</Badge>
                  </div>
                }
                actions={
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label={common('actions')}>
                        <MoreHorizontal aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {canUpdate ? (
                        <DropdownMenuItem onSelect={() => openEdit(labTest)}>
                          <Pencil aria-hidden="true" />
                          {common('edit')}
                        </DropdownMenuItem>
                      ) : null}
                      {canUpdate && labTest.result === 'pending' ? (
                        <DropdownMenuItem onSelect={() => setDeleteTarget(labTest)}>
                          <Trash2 aria-hidden="true" />
                          {common('delete')}
                        </DropdownMenuItem>
                      ) : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                }
                title={labTest.title}
                subtitle={labTest.sampleReference ?? undefined}
                meta={[{ label: t('table.testedAt'), value: formatDate(labTest.testedAt, locale) }]}
              />
            ))}
          </MobileRecordList>
        </>
      )}

      {total > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            {common('pagination', {
              from: (page - 1) * PAGE_SIZE + 1,
              to: Math.min(page * PAGE_SIZE, total),
              total,
            })}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              {common('previous')}
            </Button>
            <span className="text-sm text-muted-foreground">{common('page', { page, pages })}</span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= pages}
              onClick={() => setPage((current) => Math.min(pages, current + 1))}
            >
              {common('next')}
            </Button>
          </div>
        </div>
      ) : null}

      {dialogOpen ? (
        <LabTestFormDialog
          open={dialogOpen}
          onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) {
              setEditing(null);
            }
          }}
          tenantId={tenantId}
          projectId={projectId}
          labTest={editing ?? undefined}
        />
      ) : null}

      <ConfirmDeleteDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title={t('deleteTitle')}
        description={t('deleteBody')}
        confirmLabel={common('delete')}
        pending={deleteLabTest.isPending}
        onConfirm={() => {
          void confirmDelete();
        }}
      />
    </div>
  );
}
