'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  createBuildingSchema,
  createFloorSchema,
  createLotSchema,
  createRoomSchema,
  createZoneSchema,
} from '@p01/schemas';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import {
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
  Textarea,
} from '@p01/ui';
import { useErrorMessage } from '@/lib/errors';
import {
  useCreateBuilding,
  useCreateFloor,
  useCreateLot,
  useCreateRoom,
  useCreateZone,
  useUpdateBuilding,
  useUpdateFloor,
  useUpdateLot,
  useUpdateRoom,
  useUpdateZone,
} from '@/lib/mutations';
import type { Building, Floor, Lot, Room, Zone } from '@/lib/types';

const emptyToUndefined = (value: string) => (value.trim() === '' ? undefined : value.trim());
const emptyToNumber = (value: string) => (value === '' ? undefined : Number(value));

type BuildingInput = z.input<typeof createBuildingSchema>;
type BuildingOutput = z.output<typeof createBuildingSchema>;

function buildBuildingDefaults(building?: Building): BuildingInput {
  return building
    ? {
        code: building.code,
        name: building.name,
        description: building.description ?? '',
        floorCount: building.floorCount,
      }
    : { code: '', name: '', description: '', floorCount: 0 };
}

export function BuildingDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  building,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly building?: Building;
}) {
  const t = useTranslations('structure');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createBuilding = useCreateBuilding(tenantId, projectId);
  const updateBuilding = useUpdateBuilding(tenantId, projectId);
  const isEdit = Boolean(building);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<BuildingInput, unknown, BuildingOutput>({
    resolver: zodResolver(createBuildingSchema),
    defaultValues: buildBuildingDefaults(building),
  });

  useEffect(() => {
    if (open) {
      reset(buildBuildingDefaults(building));
    }
  }, [open, building, reset]);

  const pending = createBuilding.isPending || updateBuilding.isPending;

  const onSubmit = handleSubmit(async (values) => {
    try {
      if (building) {
        await updateBuilding.mutateAsync({ buildingId: building.id, input: values });
        toast.success(t('updated'));
      } else {
        await createBuilding.mutateAsync(values);
        toast.success(t('created'));
      }
      onOpenChange(false);
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={common('close')}>
        <DialogHeader>
          <DialogTitle>{isEdit ? t('editBuilding') : t('createBuildingTitle')}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? t('editDescription', { entity: t('entities.building') })
              : t('createBuildingDescription')}
          </DialogDescription>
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
              <Label htmlFor="building-code">{t('code')}</Label>
              <Input id="building-code" dir="ltr" {...register('code')} />
              <FieldError>{errors.code ? common('required') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="building-name">{t('name')}</Label>
              <Input id="building-name" {...register('name')} />
              <FieldError>{errors.name ? common('required') : null}</FieldError>
            </Field>
          </div>
          <Field>
            <Label htmlFor="building-description">{t('description')}</Label>
            <Textarea id="building-description" rows={2} {...register('description')} />
          </Field>
          <Field>
            <Label htmlFor="building-floor-count">{t('floorCountHint')}</Label>
            <Input
              id="building-floor-count"
              type="number"
              min={0}
              max={500}
              dir="ltr"
              {...register('floorCount', { setValueAs: emptyToNumber })}
            />
            <FieldError>{errors.floorCount ? t('floorCountHint') : null}</FieldError>
          </Field>
          {errors.root?.message ? (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {errors.root.message}
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              {common('cancel')}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? common('loading') : common('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type FloorInput = z.input<typeof createFloorSchema>;
type FloorOutput = z.output<typeof createFloorSchema>;

function buildFloorDefaults(buildingId: string, floor?: Floor): FloorInput {
  return floor
    ? {
        buildingId: floor.buildingId,
        code: floor.code,
        name: floor.name,
        level: floor.level,
        elevation: floor.elevation ?? undefined,
        area: floor.area ?? undefined,
      }
    : { buildingId, code: '', name: '', level: 0, elevation: undefined, area: undefined };
}

export function FloorDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  buildingId,
  buildingName,
  floor,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly buildingId: string;
  readonly buildingName: string;
  readonly floor?: Floor;
}) {
  const t = useTranslations('structure');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createFloor = useCreateFloor(tenantId, projectId);
  const updateFloor = useUpdateFloor(tenantId, projectId);
  const isEdit = Boolean(floor);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<FloorInput, unknown, FloorOutput>({
    resolver: zodResolver(createFloorSchema),
    defaultValues: buildFloorDefaults(buildingId, floor),
  });

  useEffect(() => {
    if (open) {
      reset(buildFloorDefaults(buildingId, floor));
    }
  }, [open, floor, buildingId, reset]);

  const pending = createFloor.isPending || updateFloor.isPending;

  const onSubmit = handleSubmit(async (values) => {
    try {
      if (floor) {
        const { buildingId: _buildingId, ...input } = values;
        void _buildingId;
        await updateFloor.mutateAsync({ floorId: floor.id, input });
        toast.success(t('updated'));
      } else {
        await createFloor.mutateAsync(values);
        toast.success(t('created'));
      }
      onOpenChange(false);
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={common('close')}>
        <DialogHeader>
          <DialogTitle>{isEdit ? t('editFloor') : t('createFloorTitle')}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? t('editDescription', { entity: t('entities.floor') })
              : t('createFloorDescription', { building: buildingName })}
          </DialogDescription>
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
              <Label htmlFor="floor-code">{t('code')}</Label>
              <Input id="floor-code" dir="ltr" {...register('code')} />
              <FieldError>{errors.code ? common('required') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="floor-name">{t('name')}</Label>
              <Input id="floor-name" {...register('name')} />
              <FieldError>{errors.name ? common('required') : null}</FieldError>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field>
              <Label htmlFor="floor-level">{t('level', { level: '' })}</Label>
              <Input
                id="floor-level"
                type="number"
                dir="ltr"
                {...register('level', { setValueAs: emptyToNumber })}
              />
              <FieldError>{errors.level ? common('required') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="floor-elevation">{t('elevation')} (m)</Label>
              <Input
                id="floor-elevation"
                dir="ltr"
                inputMode="decimal"
                {...register('elevation', { setValueAs: emptyToUndefined })}
              />
              <FieldError>{errors.elevation ? t('elevation') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="floor-area">{t('area')} (m²)</Label>
              <Input
                id="floor-area"
                dir="ltr"
                inputMode="decimal"
                {...register('area', { setValueAs: emptyToUndefined })}
              />
              <FieldError>{errors.area ? t('area') : null}</FieldError>
            </Field>
          </div>
          {errors.root?.message ? (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {errors.root.message}
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              {common('cancel')}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? common('loading') : common('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type ZoneInput = z.input<typeof createZoneSchema>;
type ZoneOutput = z.output<typeof createZoneSchema>;

function buildZoneDefaults(floorId: string, zone?: Zone): ZoneInput {
  return zone
    ? {
        floorId: zone.floorId,
        code: zone.code,
        name: zone.name,
        usage: zone.usage ?? '',
        area: zone.area ?? undefined,
      }
    : { floorId, code: '', name: '', usage: '', area: undefined };
}

export function ZoneDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  floorId,
  floorName,
  zone,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly floorId: string;
  readonly floorName: string;
  readonly zone?: Zone;
}) {
  const t = useTranslations('structure');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createZone = useCreateZone(tenantId, projectId);
  const updateZone = useUpdateZone(tenantId, projectId);
  const isEdit = Boolean(zone);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<ZoneInput, unknown, ZoneOutput>({
    resolver: zodResolver(createZoneSchema),
    defaultValues: buildZoneDefaults(floorId, zone),
  });

  useEffect(() => {
    if (open) {
      reset(buildZoneDefaults(floorId, zone));
    }
  }, [open, zone, floorId, reset]);

  const pending = createZone.isPending || updateZone.isPending;

  const onSubmit = handleSubmit(async (values) => {
    try {
      if (zone) {
        const { floorId: _floorId, ...input } = values;
        void _floorId;
        await updateZone.mutateAsync({ zoneId: zone.id, input });
        toast.success(t('updated'));
      } else {
        await createZone.mutateAsync(values);
        toast.success(t('created'));
      }
      onOpenChange(false);
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={common('close')}>
        <DialogHeader>
          <DialogTitle>{isEdit ? t('editZone') : t('createZoneTitle')}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? t('editDescription', { entity: t('entities.zone') })
              : t('createZoneDescription', { floor: floorName })}
          </DialogDescription>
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
              <Label htmlFor="zone-code">{t('code')}</Label>
              <Input id="zone-code" dir="ltr" {...register('code')} />
              <FieldError>{errors.code ? common('required') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="zone-name">{t('name')}</Label>
              <Input id="zone-name" {...register('name')} />
              <FieldError>{errors.name ? common('required') : null}</FieldError>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="zone-usage">{t('usage')}</Label>
              <Input id="zone-usage" {...register('usage')} />
            </Field>
            <Field>
              <Label htmlFor="zone-area">{t('area')} (m²)</Label>
              <Input
                id="zone-area"
                dir="ltr"
                inputMode="decimal"
                {...register('area', { setValueAs: emptyToUndefined })}
              />
              <FieldError>{errors.area ? t('area') : null}</FieldError>
            </Field>
          </div>
          {errors.root?.message ? (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {errors.root.message}
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              {common('cancel')}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? common('loading') : common('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type RoomInput = z.input<typeof createRoomSchema>;
type RoomOutput = z.output<typeof createRoomSchema>;

function buildRoomDefaults(floorId: string, room?: Room): RoomInput {
  return room
    ? {
        floorId: room.floorId,
        zoneId: room.zoneId,
        code: room.code,
        name: room.name,
        usage: room.usage ?? '',
        area: room.area ?? undefined,
      }
    : { floorId, zoneId: null, code: '', name: '', usage: '', area: undefined };
}

export function RoomDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  floorId,
  floorName,
  zones,
  room,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly floorId: string;
  readonly floorName: string;
  readonly zones: readonly Zone[];
  readonly room?: Room;
}) {
  const t = useTranslations('structure');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createRoom = useCreateRoom(tenantId, projectId);
  const updateRoom = useUpdateRoom(tenantId, projectId);
  const isEdit = Boolean(room);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<RoomInput, unknown, RoomOutput>({
    resolver: zodResolver(createRoomSchema),
    defaultValues: buildRoomDefaults(floorId, room),
  });

  useEffect(() => {
    if (open) {
      reset(buildRoomDefaults(floorId, room));
    }
  }, [open, room, floorId, reset]);

  const pending = createRoom.isPending || updateRoom.isPending;

  const onSubmit = handleSubmit(async (values) => {
    try {
      if (room) {
        const { floorId: _floorId, ...input } = values;
        void _floorId;
        await updateRoom.mutateAsync({ roomId: room.id, input });
        toast.success(t('updated'));
      } else {
        await createRoom.mutateAsync(values);
        toast.success(t('created'));
      }
      onOpenChange(false);
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={common('close')}>
        <DialogHeader>
          <DialogTitle>{isEdit ? t('editRoom') : t('createRoomTitle')}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? t('editDescription', { entity: t('entities.room') })
              : t('createRoomDescription', { floor: floorName })}
          </DialogDescription>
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
              <Label htmlFor="room-code">{t('code')}</Label>
              <Input id="room-code" dir="ltr" {...register('code')} />
              <FieldError>{errors.code ? common('required') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="room-name">{t('name')}</Label>
              <Input id="room-name" {...register('name')} />
              <FieldError>{errors.name ? common('required') : null}</FieldError>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="room-zone">{t('zone')}</Label>
              <Controller
                control={control}
                name="zoneId"
                render={({ field }) => (
                  <Select
                    value={field.value ?? 'none'}
                    onValueChange={(value) => field.onChange(value === 'none' ? null : value)}
                  >
                    <SelectTrigger id="room-zone" onBlur={field.onBlur}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t('zoneOptional')}</SelectItem>
                      {zones.map((zone) => (
                        <SelectItem key={zone.id} value={zone.id}>
                          {zone.code} · {zone.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {zones.length === 0 ? (
                <p className="text-xs text-muted-foreground">{t('noZonesAvailable')}</p>
              ) : null}
            </Field>
            <Field>
              <Label htmlFor="room-usage">{t('usage')}</Label>
              <Input id="room-usage" {...register('usage')} />
            </Field>
          </div>
          <Field>
            <Label htmlFor="room-area">{t('area')} (m²)</Label>
            <Input
              id="room-area"
              dir="ltr"
              inputMode="decimal"
              {...register('area', { setValueAs: emptyToUndefined })}
            />
            <FieldError>{errors.area ? t('area') : null}</FieldError>
          </Field>
          {errors.root?.message ? (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {errors.root.message}
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              {common('cancel')}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? common('loading') : common('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type LotInput = z.input<typeof createLotSchema>;
type LotOutput = z.output<typeof createLotSchema>;

function buildLotDefaults(lot?: Lot): LotInput {
  return lot
    ? {
        code: lot.code,
        name: lot.name,
        category: lot.category ?? '',
        description: lot.description ?? '',
        budget: lot.budget ?? undefined,
        currency: lot.currency ?? undefined,
      }
    : {
        code: '',
        name: '',
        category: '',
        description: '',
        budget: undefined,
        currency: undefined,
      };
}

export function LotDialog({
  open,
  onOpenChange,
  tenantId,
  projectId,
  lot,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly tenantId: string;
  readonly projectId: string;
  readonly lot?: Lot;
}) {
  const t = useTranslations('structure');
  const common = useTranslations('common');
  const errorMessage = useErrorMessage();
  const createLot = useCreateLot(tenantId, projectId);
  const updateLot = useUpdateLot(tenantId, projectId);
  const isEdit = Boolean(lot);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<LotInput, unknown, LotOutput>({
    resolver: zodResolver(createLotSchema),
    defaultValues: buildLotDefaults(lot),
  });

  useEffect(() => {
    if (open) {
      reset(buildLotDefaults(lot));
    }
  }, [open, lot, reset]);

  const pending = createLot.isPending || updateLot.isPending;

  const onSubmit = handleSubmit(async (values) => {
    try {
      if (lot) {
        await updateLot.mutateAsync({ lotId: lot.id, input: values });
        toast.success(t('updated'));
      } else {
        await createLot.mutateAsync(values);
        toast.success(t('created'));
      }
      onOpenChange(false);
    } catch (error) {
      setError('root', { message: errorMessage(error) });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={common('close')}>
        <DialogHeader>
          <DialogTitle>{isEdit ? t('editLot') : t('createLotTitle')}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? t('editDescription', { entity: t('entities.lot') })
              : t('createLotDescription')}
          </DialogDescription>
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
              <Label htmlFor="lot-code">{t('code')}</Label>
              <Input id="lot-code" dir="ltr" {...register('code')} />
              <FieldError>{errors.code ? common('required') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="lot-name">{t('name')}</Label>
              <Input id="lot-name" {...register('name')} />
              <FieldError>{errors.name ? common('required') : null}</FieldError>
            </Field>
          </div>
          <Field>
            <Label htmlFor="lot-category">{t('category')}</Label>
            <Input id="lot-category" {...register('category')} />
          </Field>
          <Field>
            <Label htmlFor="lot-description">{t('description')}</Label>
            <Textarea id="lot-description" rows={2} {...register('description')} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field className="sm:col-span-2">
              <Label htmlFor="lot-budget">{t('budget')}</Label>
              <Input
                id="lot-budget"
                dir="ltr"
                inputMode="decimal"
                {...register('budget', { setValueAs: emptyToUndefined })}
              />
              <FieldError>{errors.budget ? t('budget') : null}</FieldError>
            </Field>
            <Field>
              <Label htmlFor="lot-currency">{t('currency')}</Label>
              <Input
                id="lot-currency"
                dir="ltr"
                maxLength={3}
                className="uppercase"
                {...register('currency', {
                  setValueAs: (value: string) =>
                    value.trim() === '' ? undefined : value.trim().toUpperCase(),
                })}
              />
              <FieldError>{errors.currency ? t('currency') : null}</FieldError>
            </Field>
          </div>
          {errors.root?.message ? (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {errors.root.message}
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              {common('cancel')}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? common('loading') : common('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
