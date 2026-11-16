export const EXPORT_RESOURCES = ['documents', 'snags', 'quality-checks', 'tasks'] as const;
export type ExportResource = (typeof EXPORT_RESOURCES)[number];

export const EXPORT_FORMATS = ['xlsx', 'pdf'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export const EXPORT_LOCALES = ['ar', 'fr', 'en'] as const;
export type ExportLocale = (typeof EXPORT_LOCALES)[number];

export interface ExportColumn {
  readonly key: string;
  readonly header: string;
  readonly width: number;
}

export interface ExportResourceDefinition {
  readonly title: string;
  readonly columns: readonly ExportColumn[];
  /**
   * Enum labels keyed by `${columnKey}.${value}`, so a resource can carry
   * several independent enumerations (status, priority, type…) without clashes.
   */
  readonly labels: Readonly<Record<string, string>>;
}

export interface ExportCatalog {
  readonly metadata: {
    readonly project: string;
    readonly generatedAt: string;
    readonly total: string;
    readonly confidential: string;
    readonly page: string;
    readonly empty: string;
  };
  readonly resources: Readonly<Record<ExportResource, ExportResourceDefinition>>;
}

const EN_DOCUMENT_LABELS: Readonly<Record<string, string>> = {
  'type.plan': 'Plan',
  'type.report': 'Report',
  'type.minutes': 'Minutes',
  'type.correspondence': 'Correspondence',
  'type.technical_sheet': 'Technical sheet',
  'type.notice': 'Notice',
  'type.certificate': 'Certificate',
  'type.calculation_note': 'Calculation note',
  'type.administrative': 'Administrative document',
  'type.contractual': 'Contractual document',
  'type.recolement': 'As-built drawing',
  'type.doe': 'Operation and maintenance file',
  'type.other': 'Other',
  'status.draft': 'Draft',
  'status.in_review': 'In review',
  'status.approved': 'Approved',
  'status.rejected': 'Rejected',
  'status.superseded': 'Superseded',
  'status.archived': 'Archived',
  'confidentiality.internal': 'Internal',
  'confidentiality.restricted': 'Restricted',
  'confidentiality.confidential': 'Confidential',
};

const FR_DOCUMENT_LABELS: Readonly<Record<string, string>> = {
  'type.plan': 'Plan',
  'type.report': 'Rapport',
  'type.minutes': 'Procès-verbal',
  'type.correspondence': 'Correspondance',
  'type.technical_sheet': 'Fiche technique',
  'type.notice': 'Notice',
  'type.certificate': 'Certificat',
  'type.calculation_note': 'Note de calcul',
  'type.administrative': 'Document administratif',
  'type.contractual': 'Document contractuel',
  'type.recolement': 'Plan de récolement',
  'type.doe': 'Dossier des ouvrages exécutés',
  'type.other': 'Autre',
  'status.draft': 'Brouillon',
  'status.in_review': 'En revue',
  'status.approved': 'Approuvé',
  'status.rejected': 'Rejeté',
  'status.superseded': 'Remplacé',
  'status.archived': 'Archivé',
  'confidentiality.internal': 'Interne',
  'confidentiality.restricted': 'Restreint',
  'confidentiality.confidential': 'Confidentiel',
};

const AR_DOCUMENT_LABELS: Readonly<Record<string, string>> = {
  'type.plan': 'مخطط',
  'type.report': 'تقرير',
  'type.minutes': 'محضر',
  'type.correspondence': 'مراسلة',
  'type.technical_sheet': 'بطاقة تقنية',
  'type.notice': 'إشعار',
  'type.certificate': 'شهادة',
  'type.calculation_note': 'مذكرة حسابية',
  'type.administrative': 'وثيقة إدارية',
  'type.contractual': 'وثيقة تعاقدية',
  'type.recolement': 'مخطط مطابق للتنفيذ',
  'type.doe': 'ملف الأعمال المنفذة',
  'type.other': 'أخرى',
  'status.draft': 'مسودة',
  'status.in_review': 'قيد المراجعة',
  'status.approved': 'معتمد',
  'status.rejected': 'مرفوض',
  'status.superseded': 'مُستبدل',
  'status.archived': 'مؤرشف',
  'confidentiality.internal': 'داخلي',
  'confidentiality.restricted': 'محدود',
  'confidentiality.confidential': 'سري',
};

const EN_PRIORITY_LABELS: Readonly<Record<string, string>> = {
  'priority.low': 'Low',
  'priority.medium': 'Medium',
  'priority.high': 'High',
  'priority.critical': 'Critical',
};

const FR_PRIORITY_LABELS: Readonly<Record<string, string>> = {
  'priority.low': 'Faible',
  'priority.medium': 'Moyenne',
  'priority.high': 'Élevée',
  'priority.critical': 'Critique',
};

const AR_PRIORITY_LABELS: Readonly<Record<string, string>> = {
  'priority.low': 'منخفضة',
  'priority.medium': 'متوسطة',
  'priority.high': 'عالية',
  'priority.critical': 'حرجة',
};

const EN_SNAG_STATUS_LABELS: Readonly<Record<string, string>> = {
  'status.open': 'Open',
  'status.raised': 'Raised',
  'status.verified': 'Verified',
  'status.closed': 'Closed',
};

const FR_SNAG_STATUS_LABELS: Readonly<Record<string, string>> = {
  'status.open': 'Ouverte',
  'status.raised': 'Levée',
  'status.verified': 'Vérifiée',
  'status.closed': 'Fermée',
};

const AR_SNAG_STATUS_LABELS: Readonly<Record<string, string>> = {
  'status.open': 'مفتوحة',
  'status.raised': 'مرفوعة',
  'status.verified': 'متحقق منها',
  'status.closed': 'مغلقة',
};

const EN_QUALITY_RESULT_LABELS: Readonly<Record<string, string>> = {
  'result.pending': 'Pending',
  'result.pass': 'Pass',
  'result.fail': 'Fail',
  'result.partial': 'Partially compliant',
};

const FR_QUALITY_RESULT_LABELS: Readonly<Record<string, string>> = {
  'result.pending': 'En attente',
  'result.pass': 'Conforme',
  'result.fail': 'Non conforme',
  'result.partial': 'Partiellement conforme',
};

const AR_QUALITY_RESULT_LABELS: Readonly<Record<string, string>> = {
  'result.pending': 'في الانتظار',
  'result.pass': 'مطابق',
  'result.fail': 'غير مطابق',
  'result.partial': 'مطابق جزئيًا',
};

const EN_CHECK_STATUS_LABELS: Readonly<Record<string, string>> = {
  'status.planned': 'Planned',
  'status.completed': 'Completed',
  'status.cancelled': 'Cancelled',
};

const FR_CHECK_STATUS_LABELS: Readonly<Record<string, string>> = {
  'status.planned': 'Planifié',
  'status.completed': 'Réalisé',
  'status.cancelled': 'Annulé',
};

const AR_CHECK_STATUS_LABELS: Readonly<Record<string, string>> = {
  'status.planned': 'مخطط',
  'status.completed': 'منجز',
  'status.cancelled': 'ملغى',
};

const EN_TASK_STATUS_LABELS: Readonly<Record<string, string>> = {
  'status.todo': 'To do',
  'status.in_progress': 'In progress',
  'status.blocked': 'Blocked',
  'status.done': 'Done',
  'status.cancelled': 'Cancelled',
};

const FR_TASK_STATUS_LABELS: Readonly<Record<string, string>> = {
  'status.todo': 'À faire',
  'status.in_progress': 'En cours',
  'status.blocked': 'Bloquée',
  'status.done': 'Terminée',
  'status.cancelled': 'Annulée',
};

const AR_TASK_STATUS_LABELS: Readonly<Record<string, string>> = {
  'status.todo': 'قيد الانتظار',
  'status.in_progress': 'قيد التنفيذ',
  'status.blocked': 'معطلة',
  'status.done': 'منجزة',
  'status.cancelled': 'ملغاة',
};

const EN_TASK_SOURCE_LABELS: Readonly<Record<string, string>> = {
  'source.manual': 'Manual',
  'source.decision': 'Decision',
  'source.snag': 'Réserve',
  'source.observation': 'Observation',
  'source.quality_check': 'Quality check',
  'source.meeting': 'Meeting',
};

const FR_TASK_SOURCE_LABELS: Readonly<Record<string, string>> = {
  'source.manual': 'Manuel',
  'source.decision': 'Décision',
  'source.snag': 'Réserve',
  'source.observation': 'Observation',
  'source.quality_check': 'Contrôle qualité',
  'source.meeting': 'Réunion',
};

const AR_TASK_SOURCE_LABELS: Readonly<Record<string, string>> = {
  'source.manual': 'يدوي',
  'source.decision': 'قرار',
  'source.snag': 'تحفظة',
  'source.observation': 'ملاحظة',
  'source.quality_check': 'ضابط جودة',
  'source.meeting': 'اجتماع',
};

export const EXPORT_CATALOGS: Readonly<Record<ExportLocale, ExportCatalog>> = {
  en: {
    metadata: {
      project: 'Project',
      generatedAt: 'Generated at',
      total: 'Total rows',
      confidential: 'Confidential — internal use only',
      page: 'Page',
      empty: 'No rows for this export.',
    },
    resources: {
      documents: {
        title: 'Documents and GED',
        columns: [
          { key: 'code', header: 'Code', width: 18 },
          { key: 'title', header: 'Title', width: 36 },
          { key: 'type', header: 'Type', width: 20 },
          { key: 'status', header: 'Status', width: 16 },
          { key: 'confidentiality', header: 'Confidentiality', width: 16 },
          { key: 'discipline', header: 'Discipline', width: 18 },
          { key: 'reference', header: 'Reference', width: 20 },
          { key: 'counterparty', header: 'Counterparty', width: 24 },
          { key: 'issuedAt', header: 'Issued at', width: 14 },
          { key: 'updatedAt', header: 'Last update', width: 20 },
        ],
        labels: EN_DOCUMENT_LABELS,
      },
      snags: {
        title: 'Réserves',
        columns: [
          { key: 'reference', header: 'Reference', width: 18 },
          { key: 'title', header: 'Title', width: 36 },
          { key: 'priority', header: 'Priority', width: 14 },
          { key: 'status', header: 'Status', width: 14 },
          { key: 'dueDate', header: 'Due date', width: 14 },
          { key: 'raisedAt', header: 'Raised at', width: 14 },
          { key: 'verifiedAt', header: 'Verified at', width: 14 },
          { key: 'closedAt', header: 'Closed at', width: 14 },
          { key: 'updatedAt', header: 'Last update', width: 20 },
        ],
        labels: { ...EN_PRIORITY_LABELS, ...EN_SNAG_STATUS_LABELS },
      },
      'quality-checks': {
        title: 'Quality checks',
        columns: [
          { key: 'reference', header: 'Reference', width: 18 },
          { key: 'title', header: 'Title', width: 36 },
          { key: 'result', header: 'Result', width: 18 },
          { key: 'status', header: 'Status', width: 14 },
          { key: 'checkedAt', header: 'Checked at', width: 14 },
          { key: 'checklistCount', header: 'Checklist items', width: 14 },
          { key: 'notes', header: 'Notes', width: 36 },
          { key: 'updatedAt', header: 'Last update', width: 20 },
        ],
        labels: { ...EN_QUALITY_RESULT_LABELS, ...EN_CHECK_STATUS_LABELS },
      },
      tasks: {
        title: 'Tasks',
        columns: [
          { key: 'reference', header: 'Reference', width: 18 },
          { key: 'title', header: 'Title', width: 36 },
          { key: 'status', header: 'Status', width: 14 },
          { key: 'priority', header: 'Priority', width: 14 },
          { key: 'source', header: 'Source', width: 16 },
          { key: 'dueDate', header: 'Due date', width: 14 },
          { key: 'completedAt', header: 'Completed at', width: 14 },
          { key: 'updatedAt', header: 'Last update', width: 20 },
        ],
        labels: { ...EN_TASK_STATUS_LABELS, ...EN_PRIORITY_LABELS, ...EN_TASK_SOURCE_LABELS },
      },
    },
  },
  fr: {
    metadata: {
      project: 'Projet',
      generatedAt: 'Généré le',
      total: 'Total lignes',
      confidential: 'Confidentiel — usage interne uniquement',
      page: 'Page',
      empty: 'Aucune ligne pour cet export.',
    },
    resources: {
      documents: {
        title: 'Documents et GED',
        columns: [
          { key: 'code', header: 'Code', width: 18 },
          { key: 'title', header: 'Titre', width: 36 },
          { key: 'type', header: 'Type', width: 20 },
          { key: 'status', header: 'Statut', width: 16 },
          { key: 'confidentiality', header: 'Confidentialité', width: 16 },
          { key: 'discipline', header: 'Discipline', width: 18 },
          { key: 'reference', header: 'Référence', width: 20 },
          { key: 'counterparty', header: 'Contrepartie', width: 24 },
          { key: 'issuedAt', header: 'Émis le', width: 14 },
          { key: 'updatedAt', header: 'Dernière mise à jour', width: 20 },
        ],
        labels: FR_DOCUMENT_LABELS,
      },
      snags: {
        title: 'Réserves',
        columns: [
          { key: 'reference', header: 'Référence', width: 18 },
          { key: 'title', header: 'Titre', width: 36 },
          { key: 'priority', header: 'Priorité', width: 14 },
          { key: 'status', header: 'Statut', width: 14 },
          { key: 'dueDate', header: 'Échéance', width: 14 },
          { key: 'raisedAt', header: 'Levée le', width: 14 },
          { key: 'verifiedAt', header: 'Vérifiée le', width: 14 },
          { key: 'closedAt', header: 'Fermée le', width: 14 },
          { key: 'updatedAt', header: 'Dernière mise à jour', width: 20 },
        ],
        labels: { ...FR_PRIORITY_LABELS, ...FR_SNAG_STATUS_LABELS },
      },
      'quality-checks': {
        title: 'Contrôles qualité',
        columns: [
          { key: 'reference', header: 'Référence', width: 18 },
          { key: 'title', header: 'Titre', width: 36 },
          { key: 'result', header: 'Résultat', width: 18 },
          { key: 'status', header: 'Statut', width: 14 },
          { key: 'checkedAt', header: 'Contrôlé le', width: 14 },
          { key: 'checklistCount', header: 'Points de contrôle', width: 14 },
          { key: 'notes', header: 'Notes', width: 36 },
          { key: 'updatedAt', header: 'Dernière mise à jour', width: 20 },
        ],
        labels: { ...FR_QUALITY_RESULT_LABELS, ...FR_CHECK_STATUS_LABELS },
      },
      tasks: {
        title: 'Tâches',
        columns: [
          { key: 'reference', header: 'Référence', width: 18 },
          { key: 'title', header: 'Titre', width: 36 },
          { key: 'status', header: 'Statut', width: 14 },
          { key: 'priority', header: 'Priorité', width: 14 },
          { key: 'source', header: 'Origine', width: 16 },
          { key: 'dueDate', header: 'Échéance', width: 14 },
          { key: 'completedAt', header: 'Terminée le', width: 14 },
          { key: 'updatedAt', header: 'Dernière mise à jour', width: 20 },
        ],
        labels: { ...FR_TASK_STATUS_LABELS, ...FR_PRIORITY_LABELS, ...FR_TASK_SOURCE_LABELS },
      },
    },
  },
  ar: {
    metadata: {
      project: 'المشروع',
      generatedAt: 'تاريخ التوليد',
      total: 'إجمالي الصفوف',
      confidential: 'سري — للاستخدام الداخلي فقط',
      page: 'صفحة',
      empty: 'لا صفوف لهذا التصدير.',
    },
    resources: {
      documents: {
        title: 'الوثائق والأرشفة',
        columns: [
          { key: 'code', header: 'الرمز', width: 18 },
          { key: 'title', header: 'العنوان', width: 36 },
          { key: 'type', header: 'النوع', width: 20 },
          { key: 'status', header: 'الحالة', width: 16 },
          { key: 'confidentiality', header: 'السرية', width: 16 },
          { key: 'discipline', header: 'التخصص', width: 18 },
          { key: 'reference', header: 'المرجع', width: 20 },
          { key: 'counterparty', header: 'الطرف المقابل', width: 24 },
          { key: 'issuedAt', header: 'تاريخ الإصدار', width: 14 },
          { key: 'updatedAt', header: 'آخر تحديث', width: 20 },
        ],
        labels: AR_DOCUMENT_LABELS,
      },
      snags: {
        title: 'التحفظات',
        columns: [
          { key: 'reference', header: 'الرمز', width: 18 },
          { key: 'title', header: 'العنوان', width: 36 },
          { key: 'priority', header: 'الأولوية', width: 14 },
          { key: 'status', header: 'الحالة', width: 14 },
          { key: 'dueDate', header: 'المهلة', width: 14 },
          { key: 'raisedAt', header: 'تاريخ الرفع', width: 14 },
          { key: 'verifiedAt', header: 'تاريخ التحقق', width: 14 },
          { key: 'closedAt', header: 'تاريخ الإغلاق', width: 14 },
          { key: 'updatedAt', header: 'آخر تحديث', width: 20 },
        ],
        labels: { ...AR_PRIORITY_LABELS, ...AR_SNAG_STATUS_LABELS },
      },
      'quality-checks': {
        title: 'ضوابط الجودة',
        columns: [
          { key: 'reference', header: 'الرمز', width: 18 },
          { key: 'title', header: 'العنوان', width: 36 },
          { key: 'result', header: 'النتيجة', width: 18 },
          { key: 'status', header: 'الحالة', width: 14 },
          { key: 'checkedAt', header: 'تاريخ الضبط', width: 14 },
          { key: 'checklistCount', header: 'بنود قائمة التحقق', width: 14 },
          { key: 'notes', header: 'ملاحظات', width: 36 },
          { key: 'updatedAt', header: 'آخر تحديث', width: 20 },
        ],
        labels: { ...AR_QUALITY_RESULT_LABELS, ...AR_CHECK_STATUS_LABELS },
      },
      tasks: {
        title: 'المهام',
        columns: [
          { key: 'reference', header: 'الرمز', width: 18 },
          { key: 'title', header: 'العنوان', width: 36 },
          { key: 'status', header: 'الحالة', width: 14 },
          { key: 'priority', header: 'الأولوية', width: 14 },
          { key: 'source', header: 'المصدر', width: 16 },
          { key: 'dueDate', header: 'المهلة', width: 14 },
          { key: 'completedAt', header: 'تاريخ الإنجاز', width: 14 },
          { key: 'updatedAt', header: 'آخر تحديث', width: 20 },
        ],
        labels: { ...AR_TASK_STATUS_LABELS, ...AR_PRIORITY_LABELS, ...AR_TASK_SOURCE_LABELS },
      },
    },
  },
};

export function getExportCatalog(locale: ExportLocale): ExportCatalog {
  return EXPORT_CATALOGS[locale];
}

export function exportEnumLabel(
  definition: ExportResourceDefinition,
  columnKey: string,
  value: string,
): string {
  return definition.labels[`${columnKey}.${value}`] ?? value;
}
