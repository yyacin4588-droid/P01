'use client';

import { Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@p01/ui';
import { BIM_DISCIPLINES, SNAG_PRIORITIES } from '@p01/shared';
import { useErrorMessage } from '@/lib/errors';
import {
  useCreateBimModel,
  useCreateBimPointCloud,
  useCreateBimProgressRender,
  useCreateSnagFromClash,
  useDetectBimClashes,
} from '@/lib/mutations';
import { uploadProjectFile } from '@/lib/upload';
import type { BimModelRecord, Building, ProjectMember } from '@/lib/types';
import { MemberSelect } from '@/components/p2/form-fields';

function DialogError({ message }: { readonly message: string | null }) {
  if (!message) {
    return null;
  }
  return <p className="text-sm text-destructive">{message}</p>;
}

export function BimModelDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  buildings,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly buildings: readonly Building[];
}) {
  const t = useTranslations('bim');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createModel = useCreateBimModel(tenantId, projectId);
  const [name, setName] = useState('');
  const [discipline, setDiscipline] = useState<string>('architecture');
  const [buildingId, setBuildingId] = useState<string>('none');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName('');
      setDiscipline('architecture');
      setBuildingId('none');
      setFile(null);
      setSubmitting(false);
      setError(null);
    }
  }, [open]);

  const submit = async () => {
    if (!file) {
      setError(t('errors.notIfc'));
      return;
    }
    if (!file.name.toLowerCase().endsWith('.ifc')) {
      setError(t('errors.notIfc'));
      return;
    }
    if (!name.trim()) {
      setError(common('required'));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const uploaded = await uploadProjectFile(tenantId, projectId, file);
      const result = await createModel.mutateAsync({
        fileId: uploaded.id,
        name: name.trim(),
        discipline: discipline as (typeof BIM_DISCIPLINES)[number],
        buildingId: buildingId === 'none' ? null : buildingId,
      });
      if (result.model.status === 'failed') {
        toast.error(
          t('models.failedMessage', {
            message: result.model.processingError ?? t('errors.processingFailed'),
          }),
        );
      } else {
        toast.success(t('toasts.modelImported'));
      }
      onOpenChange(false);
    } catch (submitError) {
      setError(errorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={common('close')}>
        <DialogHeader>
          <DialogTitle>{t('dialogs.modelTitle')}</DialogTitle>
          <DialogDescription>{t('dialogs.modelDescription')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field>
            <Label htmlFor="bim-model-name">{t('fields.name')}</Label>
            <Input
              id="bim-model-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="off"
            />
          </Field>
          <Field>
            <Label htmlFor="bim-model-file">{t('fields.file')}</Label>
            <Input
              id="bim-model-file"
              type="file"
              accept=".ifc,application/octet-stream"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field>
              <Label>{t('fields.discipline')}</Label>
              <Select value={discipline} onValueChange={setDiscipline}>
                <SelectTrigger aria-label={t('fields.discipline')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BIM_DISCIPLINES.map((value) => (
                    <SelectItem key={value} value={value}>
                      {t(`models.disciplines.${value}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <Label>{t('fields.building')}</Label>
              <Select value={buildingId} onValueChange={setBuildingId}>
                <SelectTrigger aria-label={t('fields.building')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t('fields.none')}</SelectItem>
                  {buildings.map((building) => (
                    <SelectItem key={building.id} value={building.id}>
                      {building.code} — {building.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <DialogError message={error} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            {common('cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={submitting}>
            {submitting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
            {submitting ? t('actions.processing') : t('actions.uploadModel')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function BimPointCloudDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
}) {
  const t = useTranslations('bim');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createPointCloud = useCreateBimPointCloud(tenantId, projectId);
  const [name, setName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName('');
      setFile(null);
      setSubmitting(false);
      setError(null);
    }
  }, [open]);

  const submit = async () => {
    if (!file) {
      setError(t('errors.notPointCloud'));
      return;
    }
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.xyz') && !lower.endsWith('.pts')) {
      setError(t('errors.notPointCloud'));
      return;
    }
    if (!name.trim()) {
      setError(common('required'));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const uploaded = await uploadProjectFile(tenantId, projectId, file);
      const result = await createPointCloud.mutateAsync({
        fileId: uploaded.id,
        name: name.trim(),
      });
      if (result.pointCloud.status === 'failed') {
        toast.error(result.pointCloud.errorMessage ?? t('errors.pointCloudUploadFailed'));
      } else {
        toast.success(t('toasts.pointCloudImported'));
      }
      onOpenChange(false);
    } catch (submitError) {
      setError(errorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={common('close')}>
        <DialogHeader>
          <DialogTitle>{t('dialogs.pointCloudTitle')}</DialogTitle>
          <DialogDescription>{t('dialogs.pointCloudDescription')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field>
            <Label htmlFor="bim-cloud-name">{t('fields.name')}</Label>
            <Input
              id="bim-cloud-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="off"
            />
          </Field>
          <Field>
            <Label htmlFor="bim-cloud-file">{t('fields.file')}</Label>
            <Input
              id="bim-cloud-file"
              type="file"
              accept=".xyz,.pts"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
          </Field>
          <DialogError message={error} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            {common('cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={submitting}>
            {submitting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
            {submitting ? t('actions.processing') : t('actions.uploadPointCloud')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function BimClashDetectDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  models,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly models: readonly BimModelRecord[];
}) {
  const t = useTranslations('bim');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const detectClashes = useDetectBimClashes(tenantId, projectId);
  const readyModels = models.filter((model) => model.status === 'ready');
  const [modelAId, setModelAId] = useState('');
  const [modelBId, setModelBId] = useState('');
  const [tolerance, setTolerance] = useState('0.01');
  const [maxClashes, setMaxClashes] = useState('1000');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setModelAId(readyModels[0]?.id ?? '');
      setModelBId(readyModels[1]?.id ?? '');
      setTolerance('0.01');
      setMaxClashes('1000');
      setSubmitting(false);
      setError(null);
    }
  }, [open]);

  const submit = async () => {
    if (!modelAId || !modelBId || modelAId === modelBId) {
      setError(t('dialogs.clashDescription'));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await detectClashes.mutateAsync({
        modelAId,
        modelBId,
        tolerance: Number(tolerance) || 0.01,
        maxClashes: Number(maxClashes) || 1000,
      });
      if (result.result.detected === 0) {
        toast.info(t('toasts.clashDetectionEmpty'));
      } else {
        toast.success(
          t('clashes.detectSuccess', {
            count: result.result.detected,
            inserted: result.result.inserted,
          }),
        );
      }
      onOpenChange(false);
    } catch (submitError) {
      setError(errorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={common('close')}>
        <DialogHeader>
          <DialogTitle>{t('dialogs.clashTitle')}</DialogTitle>
          <DialogDescription>{t('dialogs.clashDescription')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field>
            <Label>{t('fields.modelA')}</Label>
            <Select value={modelAId} onValueChange={setModelAId}>
              <SelectTrigger aria-label={t('fields.modelA')}>
                <SelectValue placeholder={t('viewer.selectModel')} />
              </SelectTrigger>
              <SelectContent>
                {readyModels.map((model) => (
                  <SelectItem key={model.id} value={model.id}>
                    {model.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <Label>{t('fields.modelB')}</Label>
            <Select value={modelBId} onValueChange={setModelBId}>
              <SelectTrigger aria-label={t('fields.modelB')}>
                <SelectValue placeholder={t('viewer.selectModel')} />
              </SelectTrigger>
              <SelectContent>
                {readyModels.map((model) => (
                  <SelectItem key={model.id} value={model.id}>
                    {model.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field>
              <Label htmlFor="bim-clash-tolerance">{t('fields.tolerance')}</Label>
              <Input
                id="bim-clash-tolerance"
                type="number"
                min="0"
                max="10"
                step="0.01"
                value={tolerance}
                onChange={(event) => setTolerance(event.target.value)}
              />
            </Field>
            <Field>
              <Label htmlFor="bim-clash-max">{t('fields.maxClashes')}</Label>
              <Input
                id="bim-clash-max"
                type="number"
                min="1"
                max="5000"
                step="1"
                value={maxClashes}
                onChange={(event) => setMaxClashes(event.target.value)}
              />
            </Field>
          </div>
          <DialogError message={error} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            {common('cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={submitting || readyModels.length < 2}>
            {submitting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
            {t('actions.detectClashes')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function BimSnagDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  clashId,
  members,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly clashId: string | null;
  readonly members: readonly ProjectMember[];
}) {
  const t = useTranslations('bim');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createSnag = useCreateSnagFromClash(tenantId, projectId);
  const [reference, setReference] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<string>('medium');
  const [assignedTo, setAssignedTo] = useState<string | null>(null);
  const [dueDate, setDueDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReference('');
      setTitle('');
      setDescription('');
      setPriority('medium');
      setAssignedTo(null);
      setDueDate('');
      setSubmitting(false);
      setError(null);
    }
  }, [open]);

  const submit = async () => {
    if (!clashId) {
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await createSnag.mutateAsync({
        clashId,
        input: {
          reference: reference.trim() || undefined,
          title: title.trim() || undefined,
          description: description.trim() || null,
          priority: priority as (typeof SNAG_PRIORITIES)[number],
          assignedTo,
          dueDate: dueDate || null,
        },
      });
      toast.success(t('toasts.snagCreated'));
      onOpenChange(false);
    } catch (submitError) {
      setError(errorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={common('close')}>
        <DialogHeader>
          <DialogTitle>{t('dialogs.snagTitle')}</DialogTitle>
          <DialogDescription>{t('dialogs.snagDescription')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field>
              <Label htmlFor="bim-snag-reference">{t('fields.reference')}</Label>
              <Input
                id="bim-snag-reference"
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                autoComplete="off"
                dir="ltr"
              />
            </Field>
            <Field>
              <Label>{t('fields.priority')}</Label>
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger aria-label={t('fields.priority')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SNAG_PRIORITIES.map((value) => (
                    <SelectItem key={value} value={value}>
                      {value}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field>
            <Label htmlFor="bim-snag-title">{t('fields.title')}</Label>
            <Input
              id="bim-snag-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </Field>
          <Field>
            <Label htmlFor="bim-snag-description">{t('fields.description')}</Label>
            <Textarea
              id="bim-snag-description"
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <MemberSelect
              label={t('fields.assignee')}
              value={assignedTo}
              onChange={setAssignedTo}
              members={members}
              noneLabel={t('fields.none')}
            />
            <Field>
              <Label htmlFor="bim-snag-due">{t('fields.dueDate')}</Label>
              <Input
                id="bim-snag-due"
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
            </Field>
          </div>
          <DialogError message={error} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            {common('cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={submitting || !clashId}>
            {submitting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
            {t('actions.createSnag')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function BimRenderDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  defaultStartDate,
  defaultEndDate,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly defaultStartDate: string;
  readonly defaultEndDate: string;
}) {
  const t = useTranslations('bim');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createRender = useCreateBimProgressRender(tenantId, projectId);
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState(defaultStartDate);
  const [endDate, setEndDate] = useState(defaultEndDate);
  const [frameCount, setFrameCount] = useState('24');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName('');
      setStartDate(defaultStartDate);
      setEndDate(defaultEndDate);
      setFrameCount('24');
      setSubmitting(false);
      setError(null);
    }
  }, [open, defaultStartDate, defaultEndDate]);

  const submit = async () => {
    if (!name.trim() || !startDate || !endDate) {
      setError(common('required'));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await createRender.mutateAsync({
        name: name.trim(),
        startDate,
        endDate,
        frameCount: Number(frameCount) || 24,
      });
      if (result.render.status === 'failed') {
        toast.error(result.render.errorMessage ?? t('errors.renderFailed'));
      } else {
        toast.success(t('toasts.renderGenerated'));
      }
      onOpenChange(false);
    } catch (submitError) {
      setError(errorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={common('close')}>
        <DialogHeader>
          <DialogTitle>{t('dialogs.renderTitle')}</DialogTitle>
          <DialogDescription>{t('dialogs.renderDescription')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Field>
            <Label htmlFor="bim-render-name">{t('fields.name')}</Label>
            <Input
              id="bim-render-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="off"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field>
              <Label htmlFor="bim-render-start">{t('fields.startDate')}</Label>
              <Input
                id="bim-render-start"
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
              />
            </Field>
            <Field>
              <Label htmlFor="bim-render-end">{t('fields.endDate')}</Label>
              <Input
                id="bim-render-end"
                type="date"
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
              />
            </Field>
          </div>
          <Field>
            <Label htmlFor="bim-render-frames">{t('fields.frameCount')}</Label>
            <Input
              id="bim-render-frames"
              type="number"
              min="2"
              max="120"
              value={frameCount}
              onChange={(event) => setFrameCount(event.target.value)}
            />
          </Field>
          <DialogError message={error} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            {common('cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={submitting}>
            {submitting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
            {submitting ? t('actions.processing') : t('actions.generateRender')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
