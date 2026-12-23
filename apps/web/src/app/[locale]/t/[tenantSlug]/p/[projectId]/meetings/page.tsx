'use client';

import {
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Eye,
  Gavel,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@p01/ui';
import {
  DECISION_STATUSES,
  MEETING_STATUSES,
  MEETING_TYPES,
  TASK_PRIORITIES,
  TASK_STATUSES,
} from '@p01/shared';
import { useRouter } from '@/i18n/navigation';
import { formatDate, formatDateTime } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import { useDecisions, useMeetings, useProjectMembers, useTasks } from '@/lib/queries';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { DecisionRecord, MeetingRecord, TaskRecord } from '@/lib/types';
import { useProjectContext } from '@/components/projects/project-context';
import { useWorkspace } from '@/components/workspace/workspace-context';
import {
  DecisionDetailDialog,
  DecisionFormDialog,
  MeetingFormDialog,
  TaskCompleteButton,
  TaskFormDialog,
} from '@/components/p2/collaboration-dialogs';
import { ExportMenu } from '@/components/p2/export-menu';
import { MobileRecordCard, MobileRecordList } from '@/components/p2/record-list';
import { statusTone } from '@/components/p2/status';

const PAGE_SIZE = 20;

function Pagination({
  page,
  pages,
  total,
  onChange,
}: {
  readonly page: number;
  readonly pages: number;
  readonly total: number;
  readonly onChange: (page: number) => void;
}) {
  const common = useTranslations('common');
  if (total === 0) {
    return null;
  }
  return (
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
          onClick={() => onChange(Math.max(1, page - 1))}
        >
          <ChevronLeft aria-hidden="true" />
          {common('previous')}
        </Button>
        <span className="text-sm text-muted-foreground">{common('page', { page, pages })}</span>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= pages}
          onClick={() => onChange(Math.min(pages, page + 1))}
        >
          {common('next')}
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

function MeetingsTab({
  tenantId,
  projectId,
  initialSearch,
}: {
  readonly tenantId: string;
  readonly projectId: string;
  readonly initialSearch?: string;
}) {
  const t = useTranslations('meetings');
  const common = useTranslations('common');
  const locale = useLocale();
  const { permissions } = useWorkspace();
  const [search, setSearch] = useState(initialSearch ?? '');
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search, 300);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<MeetingRecord | null>(null);
  const [decisionFor, setDecisionFor] = useState<MeetingRecord | null>(null);

  const meetings = useMeetings(tenantId, projectId, {
    search: debouncedSearch || undefined,
    status: status || undefined,
    type: type || undefined,
    page,
  });

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status, type]);

  useEffect(() => {
    if (initialSearch !== undefined) {
      setSearch(initialSearch);
    }
  }, [initialSearch]);

  const canManage = hasPermission(permissions, 'meeting:manage');
  const total = meetings.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const items = meetings.data?.items ?? [];
  const filtersActive = Boolean(debouncedSearch || status || type);

  return (
    <div className="space-y-4">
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
            value={type || 'all'}
            onValueChange={(value) => setType(value === 'all' ? '' : value)}
          >
            <SelectTrigger className="lg:w-44" aria-label={t('filterType')}>
              <SelectValue placeholder={t('allTypes')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allTypes')}</SelectItem>
              {MEETING_TYPES.map((option) => (
                <SelectItem key={option} value={option}>
                  {t(`types.${option}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={status || 'all'}
            onValueChange={(value) => setStatus(value === 'all' ? '' : value)}
          >
            <SelectTrigger className="lg:w-44" aria-label={t('filterStatus')}>
              <SelectValue placeholder={t('allStatuses')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allStatuses')}</SelectItem>
              {MEETING_STATUSES.map((option) => (
                <SelectItem key={option} value={option}>
                  {t(`statuses.${option}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {filtersActive ? (
            <Button
              variant="ghost"
              onClick={() => {
                setSearch('');
                setStatus('');
                setType('');
              }}
            >
              {t('clearFilters')}
            </Button>
          ) : null}
          {canManage ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus aria-hidden="true" />
              {t('newMeeting')}
            </Button>
          ) : null}
        </div>
      </Card>

      {meetings.isPending && !meetings.data ? (
        <Skeleton className="h-72 w-full" />
      ) : meetings.isError ? (
        <ErrorState
          title={common('errorTitle')}
          description={common('errorBody')}
          retryLabel={common('retry')}
          onRetry={() => {
            void meetings.refetch();
          }}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Users className="size-5" aria-hidden="true" />}
          title={filtersActive ? t('noResultsTitle') : t('emptyTitle')}
          description={filtersActive ? t('noResultsBody') : t('emptyBody')}
          action={
            canManage && !filtersActive ? (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus aria-hidden="true" />
                {t('newMeeting')}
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
                  <TableHead>{t('table.scheduledAt')}</TableHead>
                  <TableHead>{t('table.status')}</TableHead>
                  <TableHead className="text-end">{common('actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((meeting) => (
                  <TableRow key={meeting.id}>
                    <TableCell className="font-mono text-xs">{meeting.reference}</TableCell>
                    <TableCell>
                      <p className="font-medium">{meeting.title}</p>
                      {meeting.location ? (
                        <p className="text-xs text-muted-foreground">{meeting.location}</p>
                      ) : null}
                    </TableCell>
                    <TableCell>{t(`types.${meeting.type}`)}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDateTime(meeting.scheduledAt, locale)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusTone(meeting.status)}>
                        {t(`statuses.${meeting.status}`)}
                      </Badge>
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
                            {canManage ? (
                              <DropdownMenuItem onSelect={() => setEditing(meeting)}>
                                <Pencil aria-hidden="true" />
                                {common('edit')}
                              </DropdownMenuItem>
                            ) : null}
                            {canManage ? (
                              <DropdownMenuItem onSelect={() => setDecisionFor(meeting)}>
                                <Gavel aria-hidden="true" />
                                {t('addDecision')}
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
          <MobileRecordList label={t('tabs.meetings')}>
            {items.map((meeting) => (
              <MobileRecordCard
                key={meeting.id}
                reference={meeting.reference}
                status={
                  <Badge variant={statusTone(meeting.status)}>
                    {t(`statuses.${meeting.status}`)}
                  </Badge>
                }
                actions={
                  canManage ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label={common('actions')}>
                          <MoreHorizontal aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setEditing(meeting)}>
                          <Pencil aria-hidden="true" />
                          {common('edit')}
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setDecisionFor(meeting)}>
                          <Gavel aria-hidden="true" />
                          {t('addDecision')}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : undefined
                }
                title={meeting.title}
                subtitle={meeting.location ?? undefined}
                meta={[
                  { label: t('table.type'), value: t(`types.${meeting.type}`) },
                  {
                    label: t('table.scheduledAt'),
                    value: formatDateTime(meeting.scheduledAt, locale),
                  },
                ]}
              />
            ))}
          </MobileRecordList>
        </>
      )}

      <Pagination page={page} pages={pages} total={total} onChange={setPage} />

      <MeetingFormDialog
        open={createOpen || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setEditing(null);
          }
        }}
        tenantId={tenantId}
        projectId={projectId}
        meeting={editing ?? undefined}
      />

      <DecisionFormDialog
        open={decisionFor !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDecisionFor(null);
          }
        }}
        tenantId={tenantId}
        projectId={projectId}
        defaultMeetingId={decisionFor?.id ?? null}
      />
    </div>
  );
}

function DecisionsTab({
  tenantId,
  projectId,
  initialSearch,
}: {
  readonly tenantId: string;
  readonly projectId: string;
  readonly initialSearch?: string;
}) {
  const t = useTranslations('decisions');
  const meetingsT = useTranslations('meetings');
  const common = useTranslations('common');
  const locale = useLocale();
  const { permissions } = useWorkspace();
  const [search, setSearch] = useState(initialSearch ?? '');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search, 300);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<DecisionRecord | null>(null);
  const [detail, setDetail] = useState<DecisionRecord | null>(null);

  const decisions = useDecisions(tenantId, projectId, {
    search: debouncedSearch || undefined,
    status: status || undefined,
    page,
  });
  const members = useProjectMembers(tenantId, projectId);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status]);

  useEffect(() => {
    if (initialSearch !== undefined) {
      setSearch(initialSearch);
    }
  }, [initialSearch]);

  const canManage = hasPermission(permissions, 'meeting:manage');
  const total = decisions.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const items = decisions.data?.items ?? [];
  const filtersActive = Boolean(debouncedSearch || status);
  const memberName = (userId: string | null): string => {
    if (!userId) {
      return '—';
    }
    const member = (members.data?.items ?? []).find((item) => item.userId === userId);
    return member?.name || member?.email || '—';
  };

  return (
    <div className="space-y-4">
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
            value={status || 'all'}
            onValueChange={(value) => setStatus(value === 'all' ? '' : value)}
          >
            <SelectTrigger className="lg:w-44" aria-label={t('filterStatus')}>
              <SelectValue placeholder={t('allStatuses')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allStatuses')}</SelectItem>
              {DECISION_STATUSES.map((option) => (
                <SelectItem key={option} value={option}>
                  {t(`statuses.${option}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {filtersActive ? (
            <Button
              variant="ghost"
              onClick={() => {
                setSearch('');
                setStatus('');
              }}
            >
              {t('clearFilters')}
            </Button>
          ) : null}
          {canManage ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus aria-hidden="true" />
              {t('newDecision')}
            </Button>
          ) : null}
        </div>
      </Card>

      {decisions.isPending && !decisions.data ? (
        <Skeleton className="h-72 w-full" />
      ) : decisions.isError ? (
        <ErrorState
          title={common('errorTitle')}
          description={common('errorBody')}
          retryLabel={common('retry')}
          onRetry={() => {
            void decisions.refetch();
          }}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Gavel className="size-5" aria-hidden="true" />}
          title={filtersActive ? t('noResultsTitle') : t('emptyTitle')}
          description={filtersActive ? t('noResultsBody') : t('emptyBody')}
          action={
            canManage && !filtersActive ? (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus aria-hidden="true" />
                {t('newDecision')}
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
                  <TableHead>{t('table.owner')}</TableHead>
                  <TableHead>{t('table.status')}</TableHead>
                  <TableHead>{t('table.dueDate')}</TableHead>
                  <TableHead className="text-end">{common('actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((decision) => (
                  <TableRow key={decision.id}>
                    <TableCell className="font-mono text-xs">{decision.reference}</TableCell>
                    <TableCell>
                      <button
                        type="button"
                        className="text-start font-medium hover:underline"
                        onClick={() => setDetail(decision)}
                      >
                        {decision.title}
                      </button>
                    </TableCell>
                    <TableCell>{memberName(decision.ownerId)}</TableCell>
                    <TableCell>
                      <Badge variant={statusTone(decision.status)}>
                        {t(`statuses.${decision.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDate(decision.dueDate, locale)}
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
                            <DropdownMenuItem onSelect={() => setDetail(decision)}>
                              <Eye aria-hidden="true" />
                              {t('open')}
                            </DropdownMenuItem>
                            {canManage ? (
                              <DropdownMenuItem onSelect={() => setEditing(decision)}>
                                <Pencil aria-hidden="true" />
                                {common('edit')}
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
          <MobileRecordList label={meetingsT('tabs.decisions')}>
            {items.map((decision) => (
              <MobileRecordCard
                key={decision.id}
                reference={decision.reference}
                status={
                  <Badge variant={statusTone(decision.status)}>
                    {t(`statuses.${decision.status}`)}
                  </Badge>
                }
                actions={
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label={common('actions')}>
                        <MoreHorizontal aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setDetail(decision)}>
                        <Eye aria-hidden="true" />
                        {t('open')}
                      </DropdownMenuItem>
                      {canManage ? (
                        <DropdownMenuItem onSelect={() => setEditing(decision)}>
                          <Pencil aria-hidden="true" />
                          {common('edit')}
                        </DropdownMenuItem>
                      ) : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                }
                title={decision.title}
                onTitleClick={() => setDetail(decision)}
                meta={[
                  { label: t('table.owner'), value: memberName(decision.ownerId) },
                  { label: t('table.dueDate'), value: formatDate(decision.dueDate, locale) },
                ]}
              />
            ))}
          </MobileRecordList>
        </>
      )}

      <Pagination page={page} pages={pages} total={total} onChange={setPage} />

      <DecisionFormDialog
        open={createOpen || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setEditing(null);
          }
        }}
        tenantId={tenantId}
        projectId={projectId}
        decision={editing ?? undefined}
      />

      <DecisionDetailDialog
        open={detail !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDetail(null);
          }
        }}
        tenantId={tenantId}
        projectId={projectId}
        decision={detail}
      />
    </div>
  );
}

function TasksTab({
  tenantId,
  projectId,
  initialSearch,
}: {
  readonly tenantId: string;
  readonly projectId: string;
  readonly initialSearch?: string;
}) {
  const t = useTranslations('tasks');
  const meetingsT = useTranslations('meetings');
  const common = useTranslations('common');
  const locale = useLocale();
  const { permissions } = useWorkspace();
  const [search, setSearch] = useState(initialSearch ?? '');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [overdue, setOverdue] = useState(false);
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search, 300);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<TaskRecord | null>(null);

  const tasks = useTasks(tenantId, projectId, {
    search: debouncedSearch || undefined,
    status: status || undefined,
    priority: priority || undefined,
    overdue: overdue || undefined,
    page,
  });
  const members = useProjectMembers(tenantId, projectId);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status, priority, overdue]);

  useEffect(() => {
    if (initialSearch !== undefined) {
      setSearch(initialSearch);
    }
  }, [initialSearch]);

  const canManage = hasPermission(permissions, 'task:manage');
  const total = tasks.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const items = tasks.data?.items ?? [];
  const filtersActive = Boolean(debouncedSearch || status || priority || overdue);
  const memberName = (userId: string | null): string => {
    if (!userId) {
      return '—';
    }
    const member = (members.data?.items ?? []).find((item) => item.userId === userId);
    return member?.name || member?.email || '—';
  };

  return (
    <div className="space-y-4">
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
            value={priority || 'all'}
            onValueChange={(value) => setPriority(value === 'all' ? '' : value)}
          >
            <SelectTrigger className="lg:w-40" aria-label={t('filterPriority')}>
              <SelectValue placeholder={t('allPriorities')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allPriorities')}</SelectItem>
              {TASK_PRIORITIES.map((option) => (
                <SelectItem key={option} value={option}>
                  {t(`priorities.${option}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={status || 'all'}
            onValueChange={(value) => setStatus(value === 'all' ? '' : value)}
          >
            <SelectTrigger className="lg:w-40" aria-label={t('filterStatus')}>
              <SelectValue placeholder={t('allStatuses')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allStatuses')}</SelectItem>
              {TASK_STATUSES.map((option) => (
                <SelectItem key={option} value={option}>
                  {t(`statuses.${option}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant={overdue ? 'default' : 'outline'}
            aria-pressed={overdue}
            onClick={() => setOverdue((current) => !current)}
          >
            <CalendarClock aria-hidden="true" />
            {t('overdueOnly')}
          </Button>
          {filtersActive ? (
            <Button
              variant="ghost"
              onClick={() => {
                setSearch('');
                setStatus('');
                setPriority('');
                setOverdue(false);
              }}
            >
              {t('clearFilters')}
            </Button>
          ) : null}
          <ExportMenu tenantId={tenantId} projectId={projectId} resource="tasks" />
          {canManage ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus aria-hidden="true" />
              {t('newTask')}
            </Button>
          ) : null}
        </div>
      </Card>

      {tasks.isPending && !tasks.data ? (
        <Skeleton className="h-72 w-full" />
      ) : tasks.isError ? (
        <ErrorState
          title={common('errorTitle')}
          description={common('errorBody')}
          retryLabel={common('retry')}
          onRetry={() => {
            void tasks.refetch();
          }}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="size-5" aria-hidden="true" />}
          title={filtersActive ? t('noResultsTitle') : t('emptyTitle')}
          description={filtersActive ? t('noResultsBody') : t('emptyBody')}
          action={
            canManage && !filtersActive ? (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus aria-hidden="true" />
                {t('newTask')}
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
                  <TableHead>{t('table.assignee')}</TableHead>
                  <TableHead>{t('table.status')}</TableHead>
                  <TableHead>{t('table.priority')}</TableHead>
                  <TableHead>{t('table.dueDate')}</TableHead>
                  <TableHead className="text-end">{common('actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((task) => (
                  <TableRow key={task.id}>
                    <TableCell className="font-mono text-xs">{task.reference}</TableCell>
                    <TableCell>
                      <p className="font-medium">{task.title}</p>
                      {task.status === 'done' ? (
                        <Badge variant="success" className="mt-1">
                          <CheckCircle2 aria-hidden="true" />
                          {t('statuses.done')}
                        </Badge>
                      ) : null}
                    </TableCell>
                    <TableCell>{memberName(task.assigneeId)}</TableCell>
                    <TableCell>
                      <Badge variant={statusTone(task.status)}>
                        {t(`statuses.${task.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusTone(task.priority)}>
                        {t(`priorities.${task.priority}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDate(task.dueDate, locale)}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <TaskCompleteButton tenantId={tenantId} projectId={projectId} task={task} />
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label={common('actions')}>
                              <MoreHorizontal aria-hidden="true" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {canManage ? (
                              <DropdownMenuItem onSelect={() => setEditing(task)}>
                                <Pencil aria-hidden="true" />
                                {common('edit')}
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
          <MobileRecordList label={meetingsT('tabs.tasks')}>
            {items.map((task) => (
              <MobileRecordCard
                key={task.id}
                reference={task.reference}
                status={
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant={statusTone(task.status)}>{t(`statuses.${task.status}`)}</Badge>
                    <Badge variant={statusTone(task.priority)}>
                      {t(`priorities.${task.priority}`)}
                    </Badge>
                  </div>
                }
                actions={
                  <div className="flex items-center gap-1">
                    <TaskCompleteButton tenantId={tenantId} projectId={projectId} task={task} />
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label={common('actions')}>
                          <MoreHorizontal aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {canManage ? (
                          <DropdownMenuItem onSelect={() => setEditing(task)}>
                            <Pencil aria-hidden="true" />
                            {common('edit')}
                          </DropdownMenuItem>
                        ) : null}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                }
                title={task.title}
                meta={[
                  { label: t('table.assignee'), value: memberName(task.assigneeId) },
                  { label: t('table.dueDate'), value: formatDate(task.dueDate, locale) },
                ]}
              />
            ))}
          </MobileRecordList>
        </>
      )}

      <Pagination page={page} pages={pages} total={total} onChange={setPage} />

      <TaskFormDialog
        open={createOpen || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setEditing(null);
          }
        }}
        tenantId={tenantId}
        projectId={projectId}
        task={editing ?? undefined}
      />
    </div>
  );
}

function MeetingsPageContent() {
  const t = useTranslations('meetings');
  const router = useRouter();
  const searchParams = useSearchParams();
  const { tenant } = useWorkspace();
  const { project } = useProjectContext();
  const tabParam = searchParams.get('tab');
  const activeTab = tabParam === 'decisions' || tabParam === 'tasks' ? tabParam : 'meetings';
  const searchParam = searchParams.get('search') ?? undefined;

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          router.replace(
            `/t/${tenant.slug}/p/${project.id}/meetings${value === 'meetings' ? '' : `?tab=${value}`}`,
          );
        }}
      >
        <TabsList>
          <TabsTrigger value="meetings">{t('tabs.meetings')}</TabsTrigger>
          <TabsTrigger value="decisions">{t('tabs.decisions')}</TabsTrigger>
          <TabsTrigger value="tasks">{t('tabs.tasks')}</TabsTrigger>
        </TabsList>
        <TabsContent value="meetings">
          <MeetingsTab tenantId={tenant.id} projectId={project.id} initialSearch={searchParam} />
        </TabsContent>
        <TabsContent value="decisions">
          <DecisionsTab tenantId={tenant.id} projectId={project.id} initialSearch={searchParam} />
        </TabsContent>
        <TabsContent value="tasks">
          <TasksTab tenantId={tenant.id} projectId={project.id} initialSearch={searchParam} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function MeetingsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4" aria-busy="true">
          <div className="space-y-2">
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-4 w-96 max-w-full" />
          </div>
          <Skeleton className="h-10 w-72 max-w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      }
    >
      <MeetingsPageContent />
    </Suspense>
  );
}
