export const MATERIAL_UNITS = [
  'unit',
  'kg',
  't',
  'm',
  'm2',
  'm3',
  'l',
  'bag',
  'roll',
  'hour',
  'day',
] as const;
export type MaterialUnit = (typeof MATERIAL_UNITS)[number];

export const STOCK_MOVEMENT_TYPES = ['in', 'out', 'adjustment', 'waste'] as const;
export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];

export const EQUIPMENT_STATUSES = ['available', 'in_use', 'maintenance', 'out_of_service'] as const;
export type EquipmentStatus = (typeof EQUIPMENT_STATUSES)[number];

export const EQUIPMENT_OWNERSHIPS = ['owned', 'rented'] as const;
export type EquipmentOwnership = (typeof EQUIPMENT_OWNERSHIPS)[number];

export const WORKFORCE_STATUSES = ['planned', 'active', 'demobilized'] as const;
export type WorkforceStatus = (typeof WORKFORCE_STATUSES)[number];
