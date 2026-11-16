import { getExportCatalog } from '@p01/shared';

export type ArchiveLocale = 'ar' | 'fr' | 'en';

interface ValueDictionaries {
  readonly acceptanceType: Readonly<Record<string, string>>;
  readonly acceptanceStatus: Readonly<Record<string, string>>;
  readonly warrantyType: Readonly<Record<string, string>>;
  readonly warrantyStatus: Readonly<Record<string, string>>;
  readonly maintenanceType: Readonly<Record<string, string>>;
  readonly maintenanceStatus: Readonly<Record<string, string>>;
}

export interface ArchiveLabels {
  readonly doeTitle: string;
  readonly archiveTitle: string;
  readonly generatedAt: string;
  readonly project: string;
  readonly code: string;
  readonly status: string;
  readonly client: string;
  readonly address: string;
  readonly plannedStart: string;
  readonly plannedEnd: string;
  readonly currency: string;
  readonly structure: string;
  readonly buildings: string;
  readonly floors: string;
  readonly zones: string;
  readonly rooms: string;
  readonly lots: string;
  readonly documents: string;
  readonly documentIndex: string;
  readonly type: string;
  readonly revision: string;
  readonly fileName: string;
  readonly checksum: string;
  readonly included: string;
  readonly skipped: string;
  readonly noDocuments: string;
  readonly reception: string;
  readonly reference: string;
  readonly title: string;
  readonly plannedDate: string;
  readonly actualDate: string;
  readonly issuedAt: string;
  readonly warranties: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly maintenance: string;
  readonly scheduledDate: string;
  readonly completedDate: string;
  readonly equipment: string;
  readonly category: string;
  readonly location: string;
  readonly confidentiality: string;
  readonly page: string;
  readonly archiveSummary: string;
  readonly totalDocuments: string;
  readonly includedFiles: string;
  readonly skippedFiles: string;
  readonly manifestFile: string;
  readonly doeFile: string;
  readonly openArchive: string;
  readonly open: string;
  readonly reason: string;
  readonly labels: ValueDictionaries & {
    readonly documentType: Readonly<Record<string, string>>;
    readonly documentStatus: Readonly<Record<string, string>>;
    readonly documentConfidentiality: Readonly<Record<string, string>>;
  };
}

const SHARED_EN: ValueDictionaries = {
  acceptanceType: { partial: 'Partial', provisional: 'Provisional', final: 'Final' },
  acceptanceStatus: {
    planned: 'Planned',
    in_progress: 'In progress',
    passed: 'Passed',
    with_reservations: 'With reservations',
    rejected: 'Rejected',
  },
  warrantyType: {
    perfect_completion: 'Perfect completion',
    good_operation: 'Good operation',
    decennial: 'Decennial',
    maintenance: 'Maintenance',
  },
  warrantyStatus: { active: 'Active', expired: 'Expired', claimed: 'Claimed' },
  maintenanceType: { preventive: 'Preventive', corrective: 'Corrective' },
  maintenanceStatus: {
    planned: 'Planned',
    in_progress: 'In progress',
    completed: 'Completed',
    cancelled: 'Cancelled',
  },
};

const SHARED_FR: ValueDictionaries = {
  acceptanceType: { partial: 'Partielle', provisional: 'Provisoire', final: 'Définitive' },
  acceptanceStatus: {
    planned: 'Planifiée',
    in_progress: 'En cours',
    passed: 'Réussie',
    with_reservations: 'Avec réserves',
    rejected: 'Rejetée',
  },
  warrantyType: {
    perfect_completion: 'Parfait achèvement',
    good_operation: 'Bon fonctionnement',
    decennial: 'Décennale',
    maintenance: 'Maintenance',
  },
  warrantyStatus: { active: 'Active', expired: 'Expirée', claimed: 'Réclamée' },
  maintenanceType: { preventive: 'Préventive', corrective: 'Corrective' },
  maintenanceStatus: {
    planned: 'Planifiée',
    in_progress: 'En cours',
    completed: 'Terminée',
    cancelled: 'Annulée',
  },
};

const SHARED_AR: ValueDictionaries = {
  acceptanceType: { partial: 'جزئي', provisional: 'مبدئي', final: 'نهائي' },
  acceptanceStatus: {
    planned: 'مخطط',
    in_progress: 'قيد التنفيذ',
    passed: 'ناجح',
    with_reservations: 'مع تحفظات',
    rejected: 'مرفوض',
  },
  warrantyType: {
    perfect_completion: 'حسن الإنجاز',
    good_operation: 'حسن التشغيل',
    decennial: 'عشري',
    maintenance: 'صيانة',
  },
  warrantyStatus: { active: 'ساري', expired: 'منتهٍ', claimed: 'مطالب به' },
  maintenanceType: { preventive: 'وقائي', corrective: 'تصحيحي' },
  maintenanceStatus: {
    planned: 'مخطط',
    in_progress: 'قيد التنفيذ',
    completed: 'منجز',
    cancelled: 'ملغى',
  },
};

const TEXT: Record<ArchiveLocale, Omit<ArchiveLabels, 'labels'>> = {
  en: {
    doeTitle: 'Operation and maintenance file',
    archiveTitle: 'End-of-project archive',
    generatedAt: 'Generated at',
    project: 'Project',
    code: 'Code',
    status: 'Status',
    client: 'Client',
    address: 'Site address',
    plannedStart: 'Planned start',
    plannedEnd: 'Planned end',
    currency: 'Currency',
    structure: 'Structure',
    buildings: 'Buildings',
    floors: 'Floors',
    zones: 'Zones',
    rooms: 'Rooms',
    lots: 'Lots',
    documents: 'Documents',
    documentIndex: 'Document index',
    type: 'Type',
    revision: 'Revision',
    fileName: 'File name',
    checksum: 'SHA-256',
    included: 'Included',
    skipped: 'Skipped',
    noDocuments: 'No documents registered for this project.',
    reception: 'Reception',
    reference: 'Reference',
    title: 'Title',
    plannedDate: 'Planned date',
    actualDate: 'Actual date',
    issuedAt: 'Issued at',
    warranties: 'Warranties',
    startDate: 'Start date',
    endDate: 'End date',
    maintenance: 'Maintenance',
    scheduledDate: 'Scheduled date',
    completedDate: 'Completed date',
    equipment: 'Equipment',
    category: 'Category',
    location: 'Location',
    confidentiality: 'Confidential — internal use only',
    page: 'Page',
    archiveSummary: 'Archive contents',
    totalDocuments: 'Documents',
    includedFiles: 'Files included',
    skippedFiles: 'Files skipped',
    manifestFile: 'manifest.json — machine-readable archive index',
    doeFile: 'doe.pdf — operation and maintenance file',
    openArchive: 'Open archive',
    open: 'Open',
    reason: 'Reason',
  },
  fr: {
    doeTitle: 'Dossier des ouvrages exécutés',
    archiveTitle: 'Archive de fin de projet',
    generatedAt: 'Généré le',
    project: 'Projet',
    code: 'Code',
    status: 'Statut',
    client: 'Client',
    address: 'Adresse du site',
    plannedStart: 'Début prévu',
    plannedEnd: 'Fin prévue',
    currency: 'Devise',
    structure: 'Structure',
    buildings: 'Bâtiments',
    floors: 'Niveaux',
    zones: 'Zones',
    rooms: 'Locaux',
    lots: 'Lots',
    documents: 'Documents',
    documentIndex: 'Index des documents',
    type: 'Type',
    revision: 'Indice',
    fileName: 'Nom du fichier',
    checksum: 'SHA-256',
    included: 'Inclus',
    skipped: 'Ignoré',
    noDocuments: 'Aucun document enregistré pour ce projet.',
    reception: 'Réception',
    reference: 'Référence',
    title: 'Intitulé',
    plannedDate: 'Date prévue',
    actualDate: 'Date réelle',
    issuedAt: 'Date d’émission',
    warranties: 'Garanties',
    startDate: 'Date de début',
    endDate: 'Date de fin',
    maintenance: 'Maintenance',
    scheduledDate: 'Date planifiée',
    completedDate: 'Date de réalisation',
    equipment: 'Équipements',
    category: 'Catégorie',
    location: 'Emplacement',
    confidentiality: 'Confidentiel — usage interne',
    page: 'Page',
    archiveSummary: 'Contenu de l’archive',
    totalDocuments: 'Documents',
    includedFiles: 'Fichiers inclus',
    skippedFiles: 'Fichiers ignorés',
    manifestFile: 'manifest.json — index de l’archive lisible par machine',
    doeFile: 'doe.pdf — dossier des ouvrages exécutés',
    openArchive: 'Ouvrir l’archive',
    open: 'Ouvrir',
    reason: 'Motif',
  },
  ar: {
    doeTitle: 'ملف الأعمال المنفذة',
    archiveTitle: 'أرشيف نهاية المشروع',
    generatedAt: 'أُنشئ في',
    project: 'المشروع',
    code: 'الرمز',
    status: 'الحالة',
    client: 'العميل',
    address: 'موقع الأشغال',
    plannedStart: 'البداية المخططة',
    plannedEnd: 'النهاية المخططة',
    currency: 'العملة',
    structure: 'الهيكل',
    buildings: 'المباني',
    floors: 'الطوابق',
    zones: 'المناطق',
    rooms: 'المحلات',
    lots: 'الأقسام',
    documents: 'الوثائق',
    documentIndex: 'فهرس الوثائق',
    type: 'النوع',
    revision: 'الإصدار',
    fileName: 'اسم الملف',
    checksum: 'SHA-256',
    included: 'مُضمَّن',
    skipped: 'مُستثنى',
    noDocuments: 'لا توجد وثائق مسجلة لهذا المشروع.',
    reception: 'الاستلام',
    reference: 'المرجع',
    title: 'العنوان',
    plannedDate: 'التاريخ المخطط',
    actualDate: 'التاريخ الفعلي',
    issuedAt: 'تاريخ الإصدار',
    warranties: 'الضمانات',
    startDate: 'تاريخ البداية',
    endDate: 'تاريخ النهاية',
    maintenance: 'الصيانة',
    scheduledDate: 'التاريخ المخطط',
    completedDate: 'تاريخ الإنجاز',
    equipment: 'المعدات',
    category: 'الفئة',
    location: 'الموقع',
    confidentiality: 'سري — للاستعمال الداخلي',
    page: 'صفحة',
    archiveSummary: 'محتوى الأرشيف',
    totalDocuments: 'الوثائق',
    includedFiles: 'الملفات المضمنة',
    skippedFiles: 'الملفات المستثناة',
    manifestFile: 'manifest.json — فهرس الأرشيف القابل للقراءة آليًا',
    doeFile: 'doe.pdf — ملف الأعمال المنفذة',
    openArchive: 'فتح الأرشيف',
    open: 'فتح',
    reason: 'السبب',
  },
};

function humanize(value: string): string {
  return value.replaceAll('_', ' ').replace(/^\w/, (letter) => letter.toUpperCase());
}

export function archiveLabels(locale: ArchiveLocale): ArchiveLabels {
  const dictionaries = locale === 'ar' ? SHARED_AR : locale === 'fr' ? SHARED_FR : SHARED_EN;
  const exportCatalog = getExportCatalog(locale);
  const documentLabels = exportCatalog.resources.documents.labels;
  return {
    ...TEXT[locale],
    labels: {
      ...dictionaries,
      documentType: documentLabels,
      documentStatus: documentLabels,
      documentConfidentiality: documentLabels,
    },
  };
}

export function archiveValueLabel(
  map: Readonly<Record<string, string>>,
  prefix: string,
  value: string,
): string {
  const key = prefix.length > 0 ? `${prefix}.${value}` : value;
  return map[key] ?? humanize(value);
}
