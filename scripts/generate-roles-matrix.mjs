import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_PERMISSION_KEYS, DEFAULT_ROLES, PERMISSIONS } from '../packages/shared/dist/index.js';

const currentDirectory = dirname(fileURLToPath(import.meta.url));
const target = resolve(currentDirectory, '../docs/roles-matrix.md');

const departments = [
  ['01 Direction générale', '`owner`, `general_director`'],
  ['02 Architecture et conception', '`design_engineer`, `project_manager`'],
  ['03 Génie civil et structures', '`design_engineer`, `technical_controller`'],
  ['04 Ingénierie des lots techniques', '`design_engineer`, `technical_controller`'],
  ['05 VRD et infrastructures', '`design_engineer`, `site_engineer`'],
  ['06 BIM et modélisation numérique', '`design_engineer`'],
  ['07 Études et documentation technique', '`design_engineer`, `technical_controller`'],
  ['08 Suivi et contrôle de chantier', '`site_engineer`, `technical_controller`'],
  ['09 Qualité et conformité', '`quality_manager`'],
  ['10 Planning et coordination', '`project_manager`'],
  ['11 Finances et gestion des coûts', '`accountant`'],
  ['12 Achats et approvisionnement', '`procurement_manager`'],
  ['13 Ressources humaines', '`resource_manager`'],
  ['14 Sécurité et prévention', '`site_engineer`, `quality_manager`'],
  ['15 Laboratoire et essais', '`quality_manager`, `technical_controller`'],
  ['16 Gestion documentaire et archives', '`technical_controller`, `project_manager`'],
  ['17 Réunions et communication', '`project_manager`'],
  ['18 Intelligence artificielle et innovation', '`design_engineer`, `project_manager`'],
  ['19 Exploitation et maintenance', '`project_manager`'],
  ['20 Administration informatique et cybersécurité', '`it_admin`'],
];

const roles = DEFAULT_ROLES.map((role) => ({
  ...role,
  granted: new Set(role.permissions === 'all' ? ALL_PERMISSION_KEYS : role.permissions),
}));

const lines = [];
lines.push('# مصفوفة الأدوار والصلاحيات — P1');
lines.push('');
lines.push(
  '> هذا الملف مُولَّد من المصدر المرجعي `packages/shared/src/roles.ts` و`packages/shared/src/permissions.ts`.',
);
lines.push(
  '> أعِد توليده بالأمر `pnpm docs:roles-matrix` بعد أي تعديل على القوالب. الأدوار النظامية غير قابلة للتعديل أو الحذف من الواجهة؛',
);
lines.push('> يمكن لكل شركة إنشاء أدوار مخصصة إضافية عبر `POST /api/v1/tenants/:tenantId/roles`.');
lines.push('');
lines.push('## نموذج التصريح');
lines.push('');
lines.push(
  '- **RBAC**: عضويات (`memberships`) تربط المستخدم بالشركة، وتُسند إليها أدوار (`membership_roles`).',
);
lines.push(
  '- **نطاق المشروع**: `project_memberships` تقيّد وصول عضو الشركة إلى مشاريع محددة. صلاحية `project:read_all`',
);
lines.push(
  '  تمنح رؤية كل مشاريع الشركة دون عضوية مشروع، وهي محصورة في `owner` و`general_director`.',
);
lines.push(
  "- **فحص مزدوج إلزامي**: كل نقطة نهاية تعلن `@RequirePermission('resource:action')`، والاستعلام يمر عبر `withTenant`",
);
lines.push(
  '  الذي يضبط `app.tenant_id` داخل المعاملة، ثم يفرض PostgreSQL RLS العزل على مستوى الصف — بما فيه `app.can_access_project()`.',
);
lines.push(
  '- **الرفض افتراضيًا**: نقطة نهاية بلا صلاحية معلنة تُرفض بـ`FORBIDDEN` حتى لو كان المستخدم مالكًا.',
);
lines.push('- **MFA إلزامي** لأدوار: `owner`، `general_director`، `accountant`، `it_admin`.');
lines.push('');
lines.push('## ملخص الأدوار الافتراضية');
lines.push('');
lines.push('| الكود | الاسم | الوصف | عدد الصلاحيات | MFA إلزامي |');
lines.push('| --- | --- | --- | --- | --- |');
for (const role of roles) {
  lines.push(
    `| \`${role.code}\` | ${role.name} | ${role.description} | ${role.granted.size} | ${role.requiresMfa ? 'نعم' : 'لا'} |`,
  );
}
lines.push('');
lines.push(`## المصفوفة الكاملة (${PERMISSIONS.length} صلاحية × ${roles.length} دورًا)`);
lines.push('');
lines.push(
  `| الصلاحية | المجال | ${roles.map((role) => `${role.name} (\`${role.code}\`)`).join(' | ')} |`,
);
lines.push(`| --- | --- | ${roles.map(() => '---').join(' | ')} |`);
for (const permission of PERMISSIONS) {
  const cells = roles.map((role) => (role.granted.has(permission.key) ? '✓' : ''));
  lines.push(`| \`${permission.key}\` | ${permission.domain} | ${cells.join(' | ')} |`);
}
lines.push('');
lines.push('## ربط الأقسام التنظيمية العشرين بالأدوار');
lines.push('');
lines.push('| القسم | الأدوار الأساسية المقترحة |');
lines.push('| --- | --- |');
for (const [department, mappedRoles] of departments) {
  lines.push(`| ${department} | ${mappedRoles} |`);
}
lines.push('');
lines.push('## ملاحظات');
lines.push('');
lines.push(
  `- \`owner\` يملك كل الصلاحيات الـ${PERMISSIONS.length}، وهو الدور الوحيد الذي لا يمكن أن يبقى بدون عضو نشط واحد على الأقل`,
);
lines.push('  (حماية `LAST_OWNER_REQUIRED`).');
lines.push(
  '- الأدوار النظامية الاثنا عشر تُنشأ تلقائيًا عند إنشاء الشركة داخل نفس المعاملة، مع الأقسام العشرين.',
);
lines.push(
  '- الأدوار المخصصة يمكنها تجميع أي مجموعة من الصلاحيات المعروفة، وتُحذف حذفًا ناعمًا فقط بعد تحريرها من كل الأعضاء.',
);
lines.push(
  '- صلاحيات الكتابة الحساسة (`finance:manage`, `member:manage`, `role:manage`, `admin:manage`) محصورة افتراضيًا في',
);
lines.push(
  '  `owner`, `general_director`, `accountant`, `it_admin` حسب الدور، وأي توسيع لها يُسجل في سجل التدقيق.',
);
lines.push('');

mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, `${lines.join('\n')}\n`, 'utf8');
console.log(`Roles matrix written to ${target}`);
