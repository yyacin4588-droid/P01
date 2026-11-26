'use client';

import { useTranslations } from 'next-intl';
import {
  Field,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@p01/ui';
import type { ProjectMember, ProjectStructure, StakeholderRecord } from '@/lib/types';

export function dateInputValue(value: string | null | undefined): string {
  return value ? value.slice(0, 10) : '';
}

export function datetimeInputValue(value: string | null | undefined): string {
  return value ? value.slice(0, 16) : '';
}

export function nullIfEmpty(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export interface HierarchyValue {
  readonly buildingId?: string | null;
  readonly floorId?: string | null;
  readonly zoneId?: string | null;
  readonly roomId?: string | null;
  readonly lotId?: string | null;
}

export function HierarchySelects({
  structure,
  value,
  onChange,
  labels,
}: {
  readonly structure: ProjectStructure | undefined;
  readonly value: HierarchyValue;
  readonly onChange: (next: HierarchyValue) => void;
  readonly labels: {
    readonly building: string;
    readonly floor: string;
    readonly zone: string;
    readonly room: string;
    readonly lot: string;
    readonly none: string;
  };
}) {
  const buildings = structure?.buildings ?? [];
  const lots = structure?.lots ?? [];
  const selectedBuilding = buildings.find((building) => building.id === value.buildingId);
  const floors = selectedBuilding?.floors ?? [];
  const selectedFloor = floors.find((floor) => floor.id === value.floorId);
  const zones = selectedFloor?.zones ?? [];
  const rooms = (selectedFloor?.rooms ?? []).filter(
    (room) => !value.zoneId || room.zoneId === value.zoneId,
  );

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field>
        <Label>{labels.building}</Label>
        <Select
          value={value.buildingId ?? 'none'}
          onValueChange={(next) =>
            onChange({
              ...value,
              buildingId: next === 'none' ? null : next,
              floorId: null,
              zoneId: null,
              roomId: null,
            })
          }
        >
          <SelectTrigger aria-label={labels.building}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">{labels.none}</SelectItem>
            {buildings.map((building) => (
              <SelectItem key={building.id} value={building.id}>
                {building.code} — {building.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <Field>
        <Label>{labels.floor}</Label>
        <Select
          value={value.floorId ?? 'none'}
          disabled={!selectedBuilding}
          onValueChange={(next) =>
            onChange({
              ...value,
              floorId: next === 'none' ? null : next,
              zoneId: null,
              roomId: null,
            })
          }
        >
          <SelectTrigger aria-label={labels.floor}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">{labels.none}</SelectItem>
            {floors.map((floor) => (
              <SelectItem key={floor.id} value={floor.id}>
                {floor.code} — {floor.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <Field>
        <Label>{labels.zone}</Label>
        <Select
          value={value.zoneId ?? 'none'}
          disabled={!selectedFloor}
          onValueChange={(next) =>
            onChange({
              ...value,
              zoneId: next === 'none' ? null : next,
              roomId: null,
            })
          }
        >
          <SelectTrigger aria-label={labels.zone}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">{labels.none}</SelectItem>
            {zones.map((zone) => (
              <SelectItem key={zone.id} value={zone.id}>
                {zone.code} — {zone.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <Field>
        <Label>{labels.room}</Label>
        <Select
          value={value.roomId ?? 'none'}
          disabled={!selectedFloor}
          onValueChange={(next) => onChange({ ...value, roomId: next === 'none' ? null : next })}
        >
          <SelectTrigger aria-label={labels.room}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">{labels.none}</SelectItem>
            {rooms.map((room) => (
              <SelectItem key={room.id} value={room.id}>
                {room.code} — {room.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <Field className="sm:col-span-2">
        <Label>{labels.lot}</Label>
        <Select
          value={value.lotId ?? 'none'}
          onValueChange={(next) => onChange({ ...value, lotId: next === 'none' ? null : next })}
        >
          <SelectTrigger aria-label={labels.lot}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">{labels.none}</SelectItem>
            {lots.map((lot) => (
              <SelectItem key={lot.id} value={lot.id}>
                {lot.code} — {lot.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </div>
  );
}

export function StakeholderSelect({
  label,
  value,
  onChange,
  stakeholders,
  noneLabel,
  disabled = false,
}: {
  readonly label: string;
  readonly value: string | null | undefined;
  readonly onChange: (value: string | null) => void;
  readonly stakeholders: readonly StakeholderRecord[];
  readonly noneLabel: string;
  readonly disabled?: boolean;
}) {
  return (
    <Field>
      <Label>{label}</Label>
      <Select
        value={value ?? 'none'}
        disabled={disabled}
        onValueChange={(next) => onChange(next === 'none' ? null : next)}
      >
        <SelectTrigger aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">{noneLabel}</SelectItem>
          {stakeholders.map((stakeholder) => (
            <SelectItem key={stakeholder.id} value={stakeholder.id}>
              {stakeholder.code} — {stakeholder.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function MemberSelect({
  label,
  value,
  onChange,
  members,
  noneLabel,
  disabled = false,
}: {
  readonly label: string;
  readonly value: string | null | undefined;
  readonly onChange: (value: string | null) => void;
  readonly members: readonly ProjectMember[];
  readonly noneLabel: string;
  readonly disabled?: boolean;
}) {
  const t = useTranslations('common');
  return (
    <Field>
      <Label>{label}</Label>
      <Select
        value={value ?? 'none'}
        disabled={disabled}
        onValueChange={(next) => onChange(next === 'none' ? null : next)}
      >
        <SelectTrigger aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">{noneLabel}</SelectItem>
          {members.map((member) => (
            <SelectItem key={member.userId} value={member.userId}>
              {member.name || member.email}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {members.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t('noProjectMembers')}</p>
      ) : null}
    </Field>
  );
}
