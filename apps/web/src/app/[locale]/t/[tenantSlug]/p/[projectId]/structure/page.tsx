'use client';

import {
  Building2,
  ChevronDown,
  DoorOpen,
  Layers,
  MapPin,
  Pencil,
  Plus,
  Ruler,
  Wallet,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Skeleton,
} from '@p01/ui';
import { hasPermission } from '@/lib/permissions';
import { formatCurrency, isolateLtr } from '@/lib/format';
import { useStructure } from '@/lib/queries';
import { useProjectContext } from '@/components/projects/project-context';
import { useWorkspace } from '@/components/workspace/workspace-context';
import {
  BuildingDialog,
  FloorDialog,
  LotDialog,
  RoomDialog,
  ZoneDialog,
} from '@/components/structure/structure-dialogs';
import type { Building, Floor, Lot, Room, Zone } from '@/lib/types';

type DialogState =
  | { readonly kind: 'none' }
  | { readonly kind: 'building'; readonly building?: Building }
  | {
      readonly kind: 'floor';
      readonly building: Building;
      readonly floor?: Floor;
    }
  | {
      readonly kind: 'zone';
      readonly floor: Floor;
      readonly floorName: string;
      readonly zone?: Zone;
    }
  | {
      readonly kind: 'room';
      readonly floor: Floor;
      readonly floorName: string;
      readonly zones: readonly Zone[];
      readonly room?: Room;
    }
  | { readonly kind: 'lot'; readonly lot?: Lot };

function StructureSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-4 w-96 max-w-full" />
      <Skeleton className="h-48 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

function formatArea(value: string | null, suffix: string, locale: string): string {
  if (!value) {
    return '—';
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return value;
  }
  return isolateLtr(
    `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(numeric)} ${suffix}`,
  );
}

export default function StructurePage() {
  const t = useTranslations('structure');
  const common = useTranslations('common');
  const locale = useLocale();
  const { tenant, permissions } = useWorkspace();
  const { project } = useProjectContext();
  const structure = useStructure(tenant.id, project.id);
  const canManage = hasPermission(permissions, 'project:update');
  const [dialog, setDialog] = useState<DialogState>({ kind: 'none' });
  const [collapsed, setCollapsed] = useState<readonly string[]>([]);

  const closeDialog = () => setDialog({ kind: 'none' });
  const toggleBuilding = (buildingId: string) => {
    setCollapsed((current) =>
      current.includes(buildingId)
        ? current.filter((id) => id !== buildingId)
        : [...current, buildingId],
    );
  };

  if (structure.isPending) {
    return <StructureSkeleton />;
  }

  if (structure.isError) {
    return (
      <ErrorState
        title={common('errorTitle')}
        description={common('errorBody')}
        retryLabel={common('retry')}
        onRetry={() => {
          void structure.refetch();
        }}
      />
    );
  }

  const data = structure.data.structure;
  const buildings = data.buildings;
  const lots = data.lots;
  const totalFloors = buildings.reduce((sum, building) => sum + building.floors.length, 0);
  const totalRooms = buildings.reduce(
    (sum, building) =>
      sum + building.floors.reduce((floorSum, floor) => floorSum + floor.rooms.length, 0),
    0,
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
          <p className="max-w-3xl text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>
        {canManage ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setDialog({ kind: 'lot' })}>
              <Plus aria-hidden="true" />
              {t('addLot')}
            </Button>
            <Button onClick={() => setDialog({ kind: 'building' })}>
              <Plus aria-hidden="true" />
              {t('addBuilding')}
            </Button>
          </div>
        ) : null}
      </div>

      {!canManage ? (
        <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          {t('readOnly')}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: t('buildings'), value: buildings.length, icon: Building2 },
          { label: t('floors'), value: totalFloors, icon: Layers },
          { label: t('rooms'), value: totalRooms, icon: DoorOpen },
        ].map((item) => (
          <Card key={item.label}>
            <CardContent className="flex items-center gap-3 p-4">
              <span className="flex size-10 items-center justify-center rounded-md bg-primary/10 text-primary">
                <item.icon className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs text-muted-foreground">{item.label}</p>
                <p className="text-xl font-semibold tabular-nums">{item.value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <section aria-labelledby="buildings-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="buildings-heading" className="text-lg font-semibold">
            {t('buildings')}
          </h2>
        </div>

        {buildings.length === 0 ? (
          <EmptyState
            icon={<Building2 className="size-5" aria-hidden="true" />}
            title={t('emptyBuildingsTitle')}
            description={t('emptyBuildingsBody')}
            action={
              canManage ? (
                <Button size="sm" onClick={() => setDialog({ kind: 'building' })}>
                  <Plus aria-hidden="true" />
                  {t('addBuilding')}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ul className="space-y-3">
            {buildings.map((building) => {
              const isCollapsed = collapsed.includes(building.id);
              const buildingRooms = building.floors.reduce(
                (sum, floor) => sum + floor.rooms.length,
                0,
              );
              return (
                <li key={building.id}>
                  <Card>
                    <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                          <Building2 className="size-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <CardTitle className="flex flex-wrap items-center gap-2">
                            <span className="truncate">{building.name}</span>
                            <Badge variant="outline" className="font-mono text-[10px]">
                              {building.code}
                            </Badge>
                          </CardTitle>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {t('floorCount', { count: building.floors.length })} · {buildingRooms}{' '}
                            {t('rooms')}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {canManage ? (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setDialog({ kind: 'floor', building })}
                            >
                              <Plus aria-hidden="true" />
                              {t('addFloor')}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`${t('editBuilding')} — ${building.name}`}
                              onClick={() => setDialog({ kind: 'building', building })}
                            >
                              <Pencil aria-hidden="true" />
                            </Button>
                          </>
                        ) : null}
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-expanded={!isCollapsed}
                          aria-label={`${isCollapsed ? common('expand') : common('collapse')} — ${building.name}`}
                          onClick={() => toggleBuilding(building.id)}
                        >
                          <ChevronDown
                            className={
                              isCollapsed
                                ? 'transition-transform rtl:-scale-x-100'
                                : 'rotate-180 transition-transform rtl:-scale-x-100'
                            }
                            aria-hidden="true"
                          />
                        </Button>
                      </div>
                    </CardHeader>

                    {isCollapsed ? null : (
                      <CardContent className="space-y-2 border-t border-border pt-3">
                        {building.description ? (
                          <p className="text-sm text-muted-foreground">{building.description}</p>
                        ) : null}

                        {building.floors.length === 0 ? (
                          <p className="rounded-md border border-dashed border-border px-3 py-4 text-center text-sm text-muted-foreground">
                            {t('noFloors')}
                          </p>
                        ) : (
                          <ul className="space-y-2">
                            {building.floors.map((floor) => (
                              <li
                                key={floor.id}
                                className="rounded-md border border-border bg-muted/20 p-3"
                              >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                                      <Layers
                                        className="size-4 text-muted-foreground"
                                        aria-hidden="true"
                                      />
                                      <span className="truncate">{floor.name}</span>
                                      <Badge variant="outline" className="font-mono text-[10px]">
                                        {floor.code}
                                      </Badge>
                                      <span className="text-xs text-muted-foreground">
                                        {t('level', { level: floor.level })}
                                      </span>
                                    </p>
                                    <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                                      <span className="inline-flex items-center gap-1">
                                        <Ruler className="size-3.5" aria-hidden="true" />
                                        {formatArea(floor.area, 'm²', locale)}
                                      </span>
                                      <span className="inline-flex items-center gap-1">
                                        <MapPin className="size-3.5" aria-hidden="true" />
                                        {floor.zones.length} {t('zone')}
                                      </span>
                                      <span className="inline-flex items-center gap-1">
                                        <DoorOpen className="size-3.5" aria-hidden="true" />
                                        {floor.rooms.length} {t('room')}
                                      </span>
                                    </p>
                                  </div>
                                  {canManage ? (
                                    <div className="flex flex-wrap gap-1">
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() =>
                                          setDialog({
                                            kind: 'zone',
                                            floor,
                                            floorName: floor.name,
                                          })
                                        }
                                      >
                                        <Plus aria-hidden="true" />
                                        {t('addZone')}
                                      </Button>
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() =>
                                          setDialog({
                                            kind: 'room',
                                            floor,
                                            floorName: floor.name,
                                            zones: floor.zones,
                                          })
                                        }
                                      >
                                        <Plus aria-hidden="true" />
                                        {t('addRoom')}
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="icon-sm"
                                        aria-label={`${t('editFloor')} — ${floor.name}`}
                                        onClick={() =>
                                          setDialog({
                                            kind: 'floor',
                                            building,
                                            floor,
                                          })
                                        }
                                      >
                                        <Pencil aria-hidden="true" />
                                      </Button>
                                    </div>
                                  ) : null}
                                </div>

                                <div className="mt-3 grid gap-3 md:grid-cols-2">
                                  <div>
                                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                      {t('zone')}
                                    </p>
                                    {floor.zones.length === 0 ? (
                                      <p className="text-xs text-muted-foreground">
                                        {t('noZones')}
                                      </p>
                                    ) : (
                                      <ul className="flex flex-wrap gap-1.5">
                                        {floor.zones.map((zone) => (
                                          <li key={zone.id}>
                                            <Badge variant="secondary" className="gap-1.5">
                                              <MapPin className="size-3" aria-hidden="true" />
                                              {zone.code} · {zone.name}
                                              {canManage ? (
                                                <button
                                                  type="button"
                                                  className="rounded p-0.5 hover:bg-background/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                                  aria-label={`${t('editZone')} — ${zone.name}`}
                                                  onClick={() =>
                                                    setDialog({
                                                      kind: 'zone',
                                                      floor,
                                                      floorName: floor.name,
                                                      zone,
                                                    })
                                                  }
                                                >
                                                  <Pencil className="size-3" aria-hidden="true" />
                                                </button>
                                              ) : null}
                                            </Badge>
                                          </li>
                                        ))}
                                      </ul>
                                    )}
                                  </div>
                                  <div>
                                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                      {t('rooms')}
                                    </p>
                                    {floor.rooms.length === 0 ? (
                                      <p className="text-xs text-muted-foreground">
                                        {t('noRooms')}
                                      </p>
                                    ) : (
                                      <ul className="space-y-1">
                                        {floor.rooms.map((room) => {
                                          const zone = floor.zones.find(
                                            (entry) => entry.id === room.zoneId,
                                          );
                                          return (
                                            <li
                                              key={room.id}
                                              className="flex items-center gap-2 rounded-md bg-background px-2 py-1.5 text-xs"
                                            >
                                              <DoorOpen
                                                className="size-3.5 shrink-0 text-muted-foreground"
                                                aria-hidden="true"
                                              />
                                              <span className="min-w-0 flex-1 truncate">
                                                <span className="font-medium">{room.name}</span>{' '}
                                                <span className="font-mono text-muted-foreground">
                                                  {room.code}
                                                </span>
                                                {zone ? (
                                                  <span className="text-muted-foreground">
                                                    {' '}
                                                    · {zone.name}
                                                  </span>
                                                ) : null}
                                              </span>
                                              {canManage ? (
                                                <button
                                                  type="button"
                                                  className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                                  aria-label={`${t('editRoom')} — ${room.name}`}
                                                  onClick={() =>
                                                    setDialog({
                                                      kind: 'room',
                                                      floor,
                                                      floorName: floor.name,
                                                      zones: floor.zones,
                                                      room,
                                                    })
                                                  }
                                                >
                                                  <Pencil className="size-3" aria-hidden="true" />
                                                </button>
                                              ) : null}
                                            </li>
                                          );
                                        })}
                                      </ul>
                                    )}
                                  </div>
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </CardContent>
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="lots-heading" className="space-y-3">
        <h2 id="lots-heading" className="text-lg font-semibold">
          {t('lots')}
        </h2>

        {lots.length === 0 ? (
          <EmptyState
            icon={<Wallet className="size-5" aria-hidden="true" />}
            title={t('emptyLotsTitle')}
            description={t('emptyLotsBody')}
            action={
              canManage ? (
                <Button size="sm" onClick={() => setDialog({ kind: 'lot' })}>
                  <Plus aria-hidden="true" />
                  {t('addLot')}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {lots.map((lot) => (
              <li key={lot.id}>
                <Card className="h-full">
                  <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
                    <div className="min-w-0">
                      <CardTitle className="truncate text-base">{lot.name}</CardTitle>
                      <p className="mt-1 font-mono text-xs text-muted-foreground">{lot.code}</p>
                    </div>
                    {canManage ? (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`${t('editLot')} — ${lot.name}`}
                        onClick={() => setDialog({ kind: 'lot', lot })}
                      >
                        <Pencil aria-hidden="true" />
                      </Button>
                    ) : null}
                  </CardHeader>
                  <CardContent className="space-y-1.5 text-sm">
                    {lot.category ? <p className="text-muted-foreground">{lot.category}</p> : null}
                    {lot.description ? (
                      <p className="line-clamp-2 text-muted-foreground">{lot.description}</p>
                    ) : null}
                    {lot.budget ? (
                      <p className="font-medium tabular-nums" dir="ltr">
                        {formatCurrency(
                          lot.budget,
                          lot.currency && lot.currency.length === 3
                            ? lot.currency
                            : project.currency,
                          locale,
                        )}
                      </p>
                    ) : null}
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <BuildingDialog
        open={dialog.kind === 'building'}
        onOpenChange={(open) => {
          if (!open) {
            closeDialog();
          }
        }}
        tenantId={tenant.id}
        projectId={project.id}
        building={dialog.kind === 'building' ? dialog.building : undefined}
      />

      {dialog.kind === 'floor' ? (
        <FloorDialog
          open
          onOpenChange={(open) => {
            if (!open) {
              closeDialog();
            }
          }}
          tenantId={tenant.id}
          projectId={project.id}
          buildingId={dialog.building.id}
          buildingName={dialog.building.name}
          floor={dialog.floor}
        />
      ) : null}

      {dialog.kind === 'zone' ? (
        <ZoneDialog
          open
          onOpenChange={(open) => {
            if (!open) {
              closeDialog();
            }
          }}
          tenantId={tenant.id}
          projectId={project.id}
          floorId={dialog.floor.id}
          floorName={dialog.floorName}
          zone={dialog.zone}
        />
      ) : null}

      {dialog.kind === 'room' ? (
        <RoomDialog
          open
          onOpenChange={(open) => {
            if (!open) {
              closeDialog();
            }
          }}
          tenantId={tenant.id}
          projectId={project.id}
          floorId={dialog.floor.id}
          floorName={dialog.floorName}
          zones={dialog.zones}
          room={dialog.room}
        />
      ) : null}

      <LotDialog
        open={dialog.kind === 'lot'}
        onOpenChange={(open) => {
          if (!open) {
            closeDialog();
          }
        }}
        tenantId={tenant.id}
        projectId={project.id}
        lot={dialog.kind === 'lot' ? dialog.lot : undefined}
      />
    </div>
  );
}
