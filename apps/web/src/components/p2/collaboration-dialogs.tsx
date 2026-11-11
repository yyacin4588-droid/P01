'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { createDecisionSchema, createMeetingSchema, createTaskSchema } from '@p01/schemas';
import {
  DECISION_STATUSES,
  MEETING_STATUSES,
  MEETING_TYPES,
  TASK_PRIORITIES,
  TASK_STATUSES,
  type TaskPriority,
} from '@p01/shared';
import { CheckCircle2, ClipboardList, Plus } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
  Textarea,
} from '@p01/ui';
import { useErrorMessage } from '@/lib/errors';
import { formatDate } from '@/lib/format';
import {
  useCompleteTask,
  useCreateDecision,
  useCreateDecisionTask,
  useCreateMeeting,
  useCreateTask,
  useUpdateDecision,
  useUpdateMeeting,
  useUpdateTask,
} from '@/lib/mutations';
import { useDocuments, useMeetings, useProjectMembers, useTasks } from '@/lib/queries';
import type { DecisionRecord, MeetingRecord, TaskRecord } from '@/lib/types';
import { dateInputValue, datetimeInputValue, MemberSelect, nullIfEmpty } from './form-fields';
import { statusTone } from './status';

type MeetingFormInput = z.input<typeof createMeetingSchema>;
type MeetingFormOutput = z.output<typeof createMeetingSchema>;

function meetingDefaults(meeting: MeetingRecord | undefined): MeetingFormInput {
  return {
    reference: meeting?.reference ?? '',
    title: meeting?.title ?? '',
    type: meeting?.type ?? 'coordination',
    status: meeting?.status ?? 'scheduled',
    scheduledAt:
      datetimeInputValue(meeting?.scheduledAt) || datetimeInputValue(new Date().toISOString()),
    location: meeting?.location ?? '',
    agenda: meeting?.agenda ?? '',
    notes: meeting?.notes ?? '',
    minutesDocumentId: meeting?.minutesDocumentId ?? null,
  };
}

export function MeetingFormDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  meeting,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly meeting?: MeetingRecord;
}) {
  const t = useTranslations('meetings');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createMeeting = useCreateMeeting(tenantId, projectId);
  const updateMeeting = useUpdateMeeting(tenantId, projectId);
  const minutes = useDocuments(tenantId, projectId, { type: 'minutes', page: 1 });
  const isEdit = Boolean(meeting);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<MeetingFormInput, unknown, MeetingFormOutput>({
    resolver: zodResolver(createMeetingSchema),
    defaultValues: meetingDefaults(meeting),
  });

  useEffect(() => {
    if (open) {
      reset(meetingDefaults(meeting));
    }
  }, [open, meeting, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const payload = {
      reference: values.reference,
      title: values.title,
      type: values.type,
      status: values.status,
      scheduledAt: values.scheduledAt,
      location: nullIfEmpty(values.location),
      agenda: nullIfEmpty(values.agenda),
      notes: nullIfEmpty(values.notes),
      minutesDocumentId: values.minutesDocumentId ?? null,
    };
    try {
      if (meeting) {
        await updateMeeting.mutateAsync({ meetingId: meeting.id, input: payload });
        toast.success(t('updated'));
      } else {
        await createMeeting.mutateAsync(payload);
        toast.success(t('created'));
      }
      onOpenChange(false);
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] max-w-3xl overflow-y-auto"
        closeLabel={common('close')}
      >
        <DialogHeader>
          <DialogTitle>{isEdit ? t('editTitle') : t('createTitle')}</DialogTitle>
          <DialogDescription>{t('formDescription')}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            void onSubmit(event);
          }}
          className="space-y-4"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="meeting-reference">{t('fields.reference')}</Label>
              <Input
                id="meeting-reference"
                dir="ltr"
                autoComplete="off"
                {...register('reference')}
              />
              <FieldError>{errors.reference ? t('fields.referenceHint') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="meeting-title">{t('fields.title')}</Label>
              <Input id="meeting-title" {...register('title')} />
              <FieldError>{errors.title ? common('required') : null}</FieldError>
            </Field>
            <Field>
              <Label>{t('fields.type')}</Label>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.type')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MEETING_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {t(`types.${type}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label>{t('fields.status')}</Label>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.status')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MEETING_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>
                          {t(`statuses.${status}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label htmlFor="meeting-scheduled-at">{t('fields.scheduledAt')}</Label>
              <Input id="meeting-scheduled-at" type="datetime-local" {...register('scheduledAt')} />
              <FieldError>{errors.scheduledAt ? common('required') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="meeting-location">{t('fields.location')}</Label>
              <Input id="meeting-location" {...register('location')} />
            </Field>
          </div>

          <Field>
            <Label>{t('fields.minutesDocument')}</Label>
            <Controller
              control={control}
              name="minutesDocumentId"
              render={({ field }) => (
                <Select
                  value={field.value ?? 'none'}
                  onValueChange={(value) => field.onChange(value === 'none' ? null : value)}
                >
                  <SelectTrigger aria-label={t('fields.minutesDocument')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t('fields.none')}</SelectItem>
                    {(minutes.data?.items ?? []).map((document) => (
                      <SelectItem key={document.id} value={document.id}>
                        {document.code} — {document.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>

          <Field>
            <Label htmlFor="meeting-agenda">{t('fields.agenda')}</Label>
            <Textarea id="meeting-agenda" rows={3} {...register('agenda')} />
          </Field>

          <Field>
            <Label htmlFor="meeting-notes">{t('fields.notes')}</Label>
            <Textarea id="meeting-notes" rows={3} {...register('notes')} />
          </Field>

          <FieldError>{errors.root?.message}</FieldError>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {common('cancel')}
            </Button>
            <Button type="submit" disabled={createMeeting.isPending || updateMeeting.isPending}>
              {isEdit ? common('save') : common('create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type DecisionFormInput = z.input<typeof createDecisionSchema>;
type DecisionFormOutput = z.output<typeof createDecisionSchema>;

function decisionDefaults(decision: DecisionRecord | undefined): DecisionFormInput {
  return {
    reference: decision?.reference ?? '',
    title: decision?.title ?? '',
    description: decision?.description ?? '',
    status: decision?.status ?? 'open',
    meetingId: decision?.meetingId ?? null,
    ownerId: decision?.ownerId ?? null,
    dueDate: dateInputValue(decision?.dueDate),
    decidedAt: dateInputValue(decision?.decidedAt),
    task: null,
  };
}

export function DecisionFormDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  decision,
  defaultMeetingId,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly decision?: DecisionRecord;
  readonly defaultMeetingId?: string | null;
}) {
  const t = useTranslations('decisions');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const members = useProjectMembers(tenantId, projectId);
  const meetings = useMeetings(tenantId, projectId, { page: 1 });
  const createDecision = useCreateDecision(tenantId, projectId);
  const updateDecision = useUpdateDecision(tenantId, projectId);
  const isEdit = Boolean(decision);
  const [taskAssigneeId, setTaskAssigneeId] = useState<string | null>(null);
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium');
  const [taskTitle, setTaskTitle] = useState('');

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<DecisionFormInput, unknown, DecisionFormOutput>({
    resolver: zodResolver(createDecisionSchema),
    defaultValues: decisionDefaults(decision),
  });

  useEffect(() => {
    if (open) {
      reset({
        ...decisionDefaults(decision),
        meetingId: decision?.meetingId ?? defaultMeetingId ?? null,
      });
      setTaskAssigneeId(null);
      setTaskDueDate('');
      setTaskPriority('medium');
      setTaskTitle('');
    }
  }, [open, decision, defaultMeetingId, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const wantsTask = !decision && Boolean(taskAssigneeId || taskDueDate);
    if (wantsTask && (!taskAssigneeId || !taskDueDate)) {
      setError('root', { message: t('taskIncomplete') });
      return;
    }
    const payload = {
      reference: values.reference,
      title: values.title,
      description: nullIfEmpty(values.description),
      status: values.status,
      meetingId: values.meetingId ?? null,
      ownerId: values.ownerId ?? null,
      dueDate: values.dueDate || null,
    };
    try {
      if (decision) {
        await updateDecision.mutateAsync({
          decisionId: decision.id,
          input: { ...payload, decidedAt: values.decidedAt || undefined },
        });
        toast.success(t('updated'));
      } else {
        await createDecision.mutateAsync({
          ...payload,
          decidedAt: values.decidedAt || null,
          task:
            wantsTask && taskAssigneeId && taskDueDate
              ? {
                  title: nullIfEmpty(taskTitle) ?? undefined,
                  assigneeId: taskAssigneeId,
                  dueDate: taskDueDate,
                  priority: taskPriority,
                }
              : null,
        });
        toast.success(wantsTask ? t('createdWithTask') : t('created'));
      }
      onOpenChange(false);
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] max-w-3xl overflow-y-auto"
        closeLabel={common('close')}
      >
        <DialogHeader>
          <DialogTitle>{isEdit ? t('editTitle') : t('createTitle')}</DialogTitle>
          <DialogDescription>{t('formDescription')}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            void onSubmit(event);
          }}
          className="space-y-4"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="decision-reference">{t('fields.reference')}</Label>
              <Input
                id="decision-reference"
                dir="ltr"
                autoComplete="off"
                {...register('reference')}
              />
              <FieldError>{errors.reference ? t('fields.referenceHint') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="decision-title">{t('fields.title')}</Label>
              <Input id="decision-title" {...register('title')} />
              <FieldError>{errors.title ? common('required') : null}</FieldError>
            </Field>
            <Field>
              <Label>{t('fields.status')}</Label>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.status')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DECISION_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>
                          {t(`statuses.${status}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label>{t('fields.meeting')}</Label>
              <Controller
                control={control}
                name="meetingId"
                render={({ field }) => (
                  <Select
                    value={field.value ?? 'none'}
                    onValueChange={(value) => field.onChange(value === 'none' ? null : value)}
                  >
                    <SelectTrigger aria-label={t('fields.meeting')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t('fields.none')}</SelectItem>
                      {(meetings.data?.items ?? []).map((meeting) => (
                        <SelectItem key={meeting.id} value={meeting.id}>
                          {meeting.reference} — {meeting.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label htmlFor="decision-decided-at">{t('fields.decidedAt')}</Label>
              <Input id="decision-decided-at" type="date" {...register('decidedAt')} />
            </Field>
            <Field>
              <Label htmlFor="decision-due-date">{t('fields.dueDate')}</Label>
              <Input id="decision-due-date" type="date" {...register('dueDate')} />
            </Field>
          </div>

          <Controller
            control={control}
            name="ownerId"
            render={({ field }) => (
              <MemberSelect
                label={t('fields.owner')}
                value={field.value}
                onChange={field.onChange}
                members={members.data?.items ?? []}
                noneLabel={t('fields.none')}
              />
            )}
          />

          <Field>
            <Label htmlFor="decision-description">{t('fields.description')}</Label>
            <Textarea id="decision-description" rows={3} {...register('description')} />
          </Field>

          {!isEdit ? (
            <section
              aria-labelledby="decision-task-heading"
              className="space-y-3 rounded-md border border-border bg-muted/20 p-3"
            >
              <div className="flex items-center gap-2">
                <ClipboardList className="size-4" aria-hidden="true" />
                <h3 id="decision-task-heading" className="text-sm font-semibold">
                  {t('taskSectionTitle')}
                </h3>
              </div>
              <p className="text-xs text-muted-foreground">{t('taskSectionHint')}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field>
                  <Label htmlFor="decision-task-title">{t('fields.taskTitle')}</Label>
                  <Input
                    id="decision-task-title"
                    value={taskTitle}
                    placeholder={t('fields.taskTitlePlaceholder')}
                    onChange={(event) => setTaskTitle(event.target.value)}
                  />
                </Field>
                <Field>
                  <Label htmlFor="decision-task-due-date">{t('fields.taskDueDate')}</Label>
                  <Input
                    id="decision-task-due-date"
                    type="date"
                    value={taskDueDate}
                    onChange={(event) => setTaskDueDate(event.target.value)}
                  />
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <MemberSelect
                  label={t('fields.taskAssignee')}
                  value={taskAssigneeId}
                  onChange={setTaskAssigneeId}
                  members={members.data?.items ?? []}
                  noneLabel={t('fields.none')}
                />
                <Field>
                  <Label>{t('fields.taskPriority')}</Label>
                  <Select
                    value={taskPriority}
                    onValueChange={(value) => setTaskPriority(value as TaskPriority)}
                  >
                    <SelectTrigger aria-label={t('fields.taskPriority')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TASK_PRIORITIES.map((priority) => (
                        <SelectItem key={priority} value={priority}>
                          {t(`priorities.${priority}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
            </section>
          ) : null}

          <FieldError>{errors.root?.message}</FieldError>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {common('cancel')}
            </Button>
            <Button type="submit" disabled={createDecision.isPending || updateDecision.isPending}>
              {isEdit ? common('save') : common('create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DecisionDetailDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  decision,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly decision: DecisionRecord | null;
}) {
  const t = useTranslations('decisions');
  const common = useTranslations('common');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const members = useProjectMembers(tenantId, projectId);
  const tasks = useTasks(tenantId, projectId, {
    decisionId: open ? (decision?.id ?? undefined) : undefined,
    page: 1,
  });
  const createTask = useCreateDecisionTask(tenantId, projectId);
  const [title, setTitle] = useState('');
  const [assigneeId, setAssigneeId] = useState<string | null>(null);
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTitle('');
      setAssigneeId(null);
      setDueDate('');
      setPriority('medium');
      setError(null);
    }
  }, [open, decision?.id]);

  if (!decision) {
    return null;
  }

  const submitTask = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!assigneeId || !dueDate) {
      setError(t('taskIncomplete'));
      return;
    }
    setError(null);
    try {
      await createTask.mutateAsync({
        decisionId: decision.id,
        input: {
          title: nullIfEmpty(title) ?? undefined,
          assigneeId,
          dueDate,
          priority,
        },
      });
      toast.success(t('taskCreated'));
      setTitle('');
      setAssigneeId(null);
      setDueDate('');
      setPriority('medium');
    } catch (taskError) {
      setError(errorMessage(taskError));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] max-w-3xl overflow-y-auto"
        closeLabel={common('close')}
      >
        <DialogHeader>
          <DialogTitle>{decision.title}</DialogTitle>
          <DialogDescription>
            {decision.reference} — {t(`statuses.${decision.status}`)}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={statusTone(decision.status)}>{t(`statuses.${decision.status}`)}</Badge>
            <Badge variant="outline">
              {t('decidedOn', { date: formatDate(decision.decidedAt, locale) })}
            </Badge>
            {decision.dueDate ? (
              <Badge variant="outline">
                {t('dueOn', { date: formatDate(decision.dueDate, locale) })}
              </Badge>
            ) : null}
          </div>

          {decision.description ? (
            <p className="rounded-md border border-border bg-muted/30 p-3 text-sm">
              {decision.description}
            </p>
          ) : null}

          <section aria-labelledby="decision-tasks-heading" className="space-y-2">
            <h3 id="decision-tasks-heading" className="text-sm font-semibold">
              {t('tasksTitle')}
            </h3>
            {tasks.isPending ? <Skeleton className="h-16 w-full" /> : null}
            {!tasks.isPending && (tasks.data?.items.length ?? 0) === 0 ? (
              <p className="rounded-md border border-dashed border-border px-3 py-4 text-sm text-muted-foreground">
                {t('noTasks')}
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-md border border-border">
                {(tasks.data?.items ?? []).map((task) => (
                  <li key={task.id} className="flex flex-wrap items-center gap-2 p-3">
                    <Badge variant={statusTone(task.status)}>
                      {t(`taskStatuses.${task.status}`)}
                    </Badge>
                    <span className="text-sm font-medium">{task.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {t('taskDue', { date: formatDate(task.dueDate, locale) })}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <form
              onSubmit={(event) => {
                void submitTask(event);
              }}
              className="space-y-3 rounded-md border border-border bg-muted/20 p-3"
            >
              <p className="text-sm font-medium">{t('addTaskTitle')}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field>
                  <Label htmlFor="decision-new-task-title">{t('fields.taskTitle')}</Label>
                  <Input
                    id="decision-new-task-title"
                    value={title}
                    placeholder={t('fields.taskTitlePlaceholder')}
                    onChange={(event) => setTitle(event.target.value)}
                  />
                </Field>
                <Field>
                  <Label htmlFor="decision-new-task-due-date">{t('fields.taskDueDate')}</Label>
                  <Input
                    id="decision-new-task-due-date"
                    type="date"
                    value={dueDate}
                    onChange={(event) => setDueDate(event.target.value)}
                  />
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <MemberSelect
                  label={t('fields.taskAssignee')}
                  value={assigneeId}
                  onChange={setAssigneeId}
                  members={members.data?.items ?? []}
                  noneLabel={t('fields.none')}
                />
                <Field>
                  <Label>{t('fields.taskPriority')}</Label>
                  <Select
                    value={priority}
                    onValueChange={(value) => setPriority(value as TaskPriority)}
                  >
                    <SelectTrigger aria-label={t('fields.taskPriority')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TASK_PRIORITIES.map((option) => (
                        <SelectItem key={option} value={option}>
                          {t(`priorities.${option}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <FieldError>{error}</FieldError>
              <Button type="submit" size="sm" disabled={createTask.isPending}>
                <Plus aria-hidden="true" />
                {t('addTask')}
              </Button>
            </form>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}

type TaskFormInput = z.input<typeof createTaskSchema>;
type TaskFormOutput = z.output<typeof createTaskSchema>;

function taskDefaults(task: TaskRecord | undefined): TaskFormInput {
  return {
    reference: task?.reference ?? '',
    title: task?.title ?? '',
    description: task?.description ?? '',
    status: task?.status ?? 'todo',
    priority: task?.priority ?? 'medium',
    assigneeId: task?.assigneeId ?? null,
    dueDate: dateInputValue(task?.dueDate),
    source: task?.source ?? 'manual',
    sourceId: task?.sourceId ?? null,
    meetingId: task?.meetingId ?? null,
    decisionId: task?.decisionId ?? null,
  };
}

export function TaskFormDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  task,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly task?: TaskRecord;
}) {
  const t = useTranslations('tasks');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const members = useProjectMembers(tenantId, projectId);
  const createTask = useCreateTask(tenantId, projectId);
  const updateTask = useUpdateTask(tenantId, projectId);
  const isEdit = Boolean(task);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<TaskFormInput, unknown, TaskFormOutput>({
    resolver: zodResolver(createTaskSchema),
    defaultValues: taskDefaults(task),
  });

  useEffect(() => {
    if (open) {
      reset(taskDefaults(task));
    }
  }, [open, task, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const payload = {
      reference: values.reference,
      title: values.title,
      description: nullIfEmpty(values.description),
      status: values.status,
      priority: values.priority,
      assigneeId: values.assigneeId ?? null,
      dueDate: values.dueDate || null,
    };
    try {
      if (task) {
        await updateTask.mutateAsync({ taskId: task.id, input: payload });
        toast.success(t('updated'));
      } else {
        await createTask.mutateAsync({
          ...payload,
          source: values.source,
          sourceId: values.sourceId ?? null,
          meetingId: values.meetingId ?? null,
          decisionId: values.decisionId ?? null,
        });
        toast.success(t('created'));
      }
      onOpenChange(false);
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl" closeLabel={common('close')}>
        <DialogHeader>
          <DialogTitle>{isEdit ? t('editTitle') : t('createTitle')}</DialogTitle>
          <DialogDescription>{t('formDescription')}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            void onSubmit(event);
          }}
          className="space-y-4"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="task-reference">{t('fields.reference')}</Label>
              <Input id="task-reference" dir="ltr" autoComplete="off" {...register('reference')} />
              <FieldError>{errors.reference ? t('fields.referenceHint') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="task-title">{t('fields.title')}</Label>
              <Input id="task-title" {...register('title')} />
              <FieldError>{errors.title ? common('required') : null}</FieldError>
            </Field>
            <Field>
              <Label>{t('fields.status')}</Label>
              <Controller
                control={control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.status')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TASK_STATUSES.map((status) => (
                        <SelectItem key={status} value={status}>
                          {t(`statuses.${status}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <Label>{t('fields.priority')}</Label>
              <Controller
                control={control}
                name="priority"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label={t('fields.priority')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TASK_PRIORITIES.map((priority) => (
                        <SelectItem key={priority} value={priority}>
                          {t(`priorities.${priority}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>

          <MemberSelect
            label={t('fields.assignee')}
            value={watch('assigneeId')}
            onChange={(value) => setValue('assigneeId', value)}
            members={members.data?.items ?? []}
            noneLabel={t('fields.unassigned')}
          />

          <Field>
            <Label htmlFor="task-due-date">{t('fields.dueDate')}</Label>
            <Input id="task-due-date" type="date" {...register('dueDate')} />
          </Field>

          <Field>
            <Label htmlFor="task-description">{t('fields.description')}</Label>
            <Textarea id="task-description" rows={3} {...register('description')} />
          </Field>

          <FieldError>{errors.root?.message}</FieldError>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {common('cancel')}
            </Button>
            <Button type="submit" disabled={createTask.isPending || updateTask.isPending}>
              {isEdit ? common('save') : common('create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TaskCompleteButton({
  tenantId,
  projectId,
  task,
}: {
  readonly tenantId: string;
  readonly projectId: string;
  readonly task: TaskRecord;
}) {
  const t = useTranslations('tasks');
  const errorMessage = useErrorMessage();
  const completeTask = useCompleteTask(tenantId, projectId);
  if (task.status === 'done' || task.status === 'cancelled') {
    return null;
  }
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={completeTask.isPending}
      onClick={() => {
        void completeTask
          .mutateAsync(task.id)
          .then(() => toast.success(t('completed')))
          .catch((error: unknown) => toast.error(errorMessage(error)));
      }}
    >
      <CheckCircle2 aria-hidden="true" />
      {t('complete')}
    </Button>
  );
}
