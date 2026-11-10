'use client';

import { PROJECT_ROLES, type ProjectRole } from '@p01/shared';
import { Search, Trash2, UserPlus, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  ErrorState,
  Field,
  FieldError,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
} from '@p01/ui';
import { useErrorMessage } from '@/lib/errors';
import { formatDate } from '@/lib/format';
import { hasPermission } from '@/lib/permissions';
import { useProjectMembers, useTenantMembers } from '@/lib/queries';
import {
  useAddProjectMember,
  useRemoveProjectMember,
  useUpdateProjectMember,
} from '@/lib/mutations';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { ProjectMember, TenantMember } from '@/lib/types';
import { useProjectContext } from '@/components/projects/project-context';
import { useWorkspace } from '@/components/workspace/workspace-context';
import { useLocale } from 'next-intl';

function MembersSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-80 max-w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export default function ProjectMembersPage() {
  const t = useTranslations('members');
  const common = useTranslations('common');
  const locale = useLocale();
  const { tenant, permissions } = useWorkspace();
  const { project } = useProjectContext();
  const canManage = hasPermission(permissions, 'project:manage_members');
  const members = useProjectMembers(tenant.id, project.id);
  const tenantMembers = useTenantMembers(tenant.id, canManage);
  const addMember = useAddProjectMember(tenant.id, project.id);
  const updateMember = useUpdateProjectMember(tenant.id, project.id);
  const removeMember = useRemoveProjectMember(tenant.id, project.id);
  const errorMessage = useErrorMessage();

  const [addOpen, setAddOpen] = useState(false);
  const [removing, setRemoving] = useState<ProjectMember | null>(null);
  const [selectedMembership, setSelectedMembership] = useState('');
  const [selectedRole, setSelectedRole] = useState<ProjectRole>('engineer');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 200);

  const assignedMembershipIds = useMemo(
    () => new Set((members.data?.items ?? []).map((member) => member.membershipId)),
    [members.data?.items],
  );

  const availableMembers = useMemo(() => {
    const query = debouncedSearch.trim().toLowerCase();
    return (tenantMembers.data?.items ?? []).filter((member) => {
      if (assignedMembershipIds.has(member.id)) {
        return false;
      }
      if (!query) {
        return true;
      }
      return (
        member.name.toLowerCase().includes(query) || member.email.toLowerCase().includes(query)
      );
    });
  }, [assignedMembershipIds, debouncedSearch, tenantMembers.data?.items]);

  const resetAddForm = () => {
    setSelectedMembership('');
    setSelectedRole('engineer');
    setSearch('');
  };

  if (members.isPending) {
    return <MembersSkeleton />;
  }

  if (members.isError) {
    return (
      <ErrorState
        title={common('errorTitle')}
        description={common('errorBody')}
        retryLabel={common('retry')}
        onRetry={() => {
          void members.refetch();
        }}
      />
    );
  }

  const items = members.data.items;

  const submitAdd = () => {
    if (!selectedMembership) {
      return;
    }
    addMember.mutate(
      { membershipId: selectedMembership, projectRole: selectedRole },
      {
        onSuccess: () => {
          toast.success(t('added'));
          setAddOpen(false);
          resetAddForm();
        },
        onError: (error) => {
          toast.error(errorMessage(error));
        },
      },
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
          <p className="max-w-3xl text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>
        {canManage ? (
          <Button
            onClick={() => {
              resetAddForm();
              setAddOpen(true);
            }}
          >
            <UserPlus aria-hidden="true" />
            {t('addMember')}
          </Button>
        ) : null}
      </div>

      {!canManage ? (
        <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          {t('readOnly')}
        </p>
      ) : null}

      {items.length === 0 ? (
        <EmptyState
          icon={<Users className="size-5" aria-hidden="true" />}
          title={t('emptyTitle')}
          description={t('emptyBody')}
          action={
            canManage ? (
              <Button
                size="sm"
                onClick={() => {
                  resetAddForm();
                  setAddOpen(true);
                }}
              >
                <UserPlus aria-hidden="true" />
                {t('addMember')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="divide-y divide-border">
          <ul>
            {items.map((member) => (
              <li key={member.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar name={member.name} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{member.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{member.email}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {t('joinedAt', { date: formatDate(member.createdAt, locale) })}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {canManage ? (
                    <>
                      <Label htmlFor={`role-${member.id}`} className="sr-only">
                        {t('projectRole')}
                      </Label>
                      <Select
                        value={member.projectRole}
                        onValueChange={(value) => {
                          updateMember.mutate(
                            {
                              projectMembershipId: member.id,
                              input: { projectRole: value as ProjectRole },
                            },
                            {
                              onSuccess: () => {
                                toast.success(t('updated'));
                              },
                              onError: (error) => {
                                toast.error(errorMessage(error));
                              },
                            },
                          );
                        }}
                      >
                        <SelectTrigger id={`role-${member.id}`} className="w-40">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {PROJECT_ROLES.map((role) => (
                            <SelectItem key={role} value={role}>
                              {t(`roles.${role}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`${t('remove')} — ${member.name}`}
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => setRemoving(member)}
                      >
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </>
                  ) : (
                    <Badge variant="secondary">{t(`roles.${member.projectRole}`)}</Badge>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Dialog
        open={addOpen}
        onOpenChange={(open) => {
          setAddOpen(open);
          if (!open) {
            resetAddForm();
          }
        }}
      >
        <DialogContent closeLabel={common('close')}>
          <DialogHeader>
            <DialogTitle>{t('addTitle')}</DialogTitle>
            <DialogDescription>{t('addDescription')}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <Field>
              <Label htmlFor="member-search">{t('searchPlaceholder')}</Label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="member-search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={t('searchPlaceholder')}
                  className="ps-9"
                />
              </div>
            </Field>

            <Field>
              <Label htmlFor="member-select">{t('selectMember')}</Label>
              {tenantMembers.isPending ? (
                <Skeleton className="h-9 w-full" />
              ) : tenantMembers.isError ? (
                <p role="alert" className="text-sm text-destructive">
                  {errorMessage(tenantMembers.error)}
                </p>
              ) : availableMembers.length === 0 ? (
                <p className="rounded-md border border-dashed border-border px-3 py-3 text-center text-sm text-muted-foreground">
                  {t('noAvailableMembers')}
                </p>
              ) : (
                <Select value={selectedMembership} onValueChange={setSelectedMembership}>
                  <SelectTrigger id="member-select">
                    <SelectValue placeholder={t('selectMember')} />
                  </SelectTrigger>
                  <SelectContent>
                    {availableMembers.map((member: TenantMember) => (
                      <SelectItem key={member.id} value={member.id}>
                        {member.name} — {member.email}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>

            <Field>
              <Label htmlFor="member-role">{t('selectRole')}</Label>
              <Select
                value={selectedRole}
                onValueChange={(value) => setSelectedRole(value as ProjectRole)}
              >
                <SelectTrigger id="member-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROJECT_ROLES.map((role) => (
                    <SelectItem key={role} value={role}>
                      {t(`roles.${role}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError />
            </Field>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setAddOpen(false)}
              disabled={addMember.isPending}
            >
              {common('cancel')}
            </Button>
            <Button onClick={submitAdd} disabled={!selectedMembership || addMember.isPending}>
              {addMember.isPending ? common('loading') : common('create')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(removing)}
        onOpenChange={(open) => {
          if (!open) {
            setRemoving(null);
          }
        }}
      >
        <DialogContent closeLabel={common('close')}>
          <DialogHeader>
            <DialogTitle>{t('removeTitle')}</DialogTitle>
            <DialogDescription>{t('removeBody', { name: removing?.name ?? '' })}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(null)}>
              {common('cancel')}
            </Button>
            <Button
              variant="destructive"
              disabled={removeMember.isPending}
              onClick={() => {
                if (!removing) {
                  return;
                }
                removeMember.mutate(removing.id, {
                  onSuccess: () => {
                    toast.success(t('removed'));
                    setRemoving(null);
                  },
                  onError: (error) => {
                    toast.error(errorMessage(error));
                  },
                });
              }}
            >
              {t('removeConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
