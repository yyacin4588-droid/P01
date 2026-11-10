export const LOCALES = ['ar', 'fr', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'ar';

export const DEFAULT_CURRENCY = 'MAD';
export const DEFAULT_TIMEZONE = 'Africa/Casablanca';

export const TENANT_STATUSES = ['active', 'suspended', 'archived'] as const;
export type TenantStatus = (typeof TENANT_STATUSES)[number];

export const MEMBERSHIP_STATUSES = ['invited', 'active', 'suspended'] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export const ROLE_CODE_PATTERN = /^[a-z][a-z0-9_]{2,39}$/;
export const TENANT_SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])?$/;

export interface DefaultDepartment {
  readonly code: string;
  readonly name: string;
  readonly sortOrder: number;
}

/**
 * The twenty organisational departments defined by the platform specification.
 * Codes are stable canonical keys; tenant-specific display names are resolved through i18n.
 */
export const DEFAULT_DEPARTMENTS: readonly DefaultDepartment[] = [
  { code: 'direction_generale', name: 'Direction générale', sortOrder: 1 },
  { code: 'architecture', name: 'Architecture et conception', sortOrder: 2 },
  { code: 'genie_civil', name: 'Génie civil et structures', sortOrder: 3 },
  { code: 'lots_techniques', name: 'Ingénierie des lots techniques', sortOrder: 4 },
  { code: 'vrd', name: 'VRD et infrastructures', sortOrder: 5 },
  { code: 'bim', name: 'BIM et modélisation numérique', sortOrder: 6 },
  { code: 'etudes_documentation', name: 'Études et documentation technique', sortOrder: 7 },
  { code: 'suivi_chantier', name: 'Suivi et contrôle de chantier', sortOrder: 8 },
  { code: 'qualite', name: 'Qualité et conformité', sortOrder: 9 },
  { code: 'planning', name: 'Planning et coordination', sortOrder: 10 },
  { code: 'finances', name: 'Finances et gestion des coûts', sortOrder: 11 },
  { code: 'achats', name: 'Achats et approvisionnement', sortOrder: 12 },
  { code: 'ressources_humaines', name: 'Ressources humaines', sortOrder: 13 },
  { code: 'securite', name: 'Sécurité et prévention', sortOrder: 14 },
  { code: 'laboratoire', name: 'Laboratoire et essais', sortOrder: 15 },
  { code: 'ged', name: 'Gestion documentaire et archives', sortOrder: 16 },
  { code: 'reunions', name: 'Réunions et communication', sortOrder: 17 },
  { code: 'ai_innovation', name: 'Intelligence artificielle et innovation', sortOrder: 18 },
  { code: 'exploitation', name: 'Exploitation et maintenance', sortOrder: 19 },
  {
    code: 'administration_it',
    name: 'Administration informatique et cybersécurité',
    sortOrder: 20,
  },
];
