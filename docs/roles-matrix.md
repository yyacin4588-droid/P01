# مصفوفة الأدوار والصلاحيات — P0

> هذا الملف مُولَّد من المصدر المرجعي `packages/shared/src/roles.ts` و`packages/shared/src/permissions.ts`.
> أي تعديل على القوالب يجب أن يبدأ من المصدر ثم يُعاد توليد هذا الملف. الأدوار النظامية غير قابلة للتعديل أو الحذف من الواجهة؛
> يمكن لكل شركة إنشاء أدوار مخصصة إضافية عبر `POST /api/v1/tenants/:tenantId/roles`.

## نموذج التصريح

- **RBAC**: عضويات (`memberships`) تربط المستخدم بالشركة، وتُسند إليها أدوار (`membership_roles`).
- **نطاق المشروع**: طبقة `project_memberships` ستُضاف في P1 لتقييد الوصول إلى مشاريع محددة داخل الشركة.
- **فحص مزدوج إلزامي**: كل نقطة نهاية تعلن `@RequirePermission('resource:action')`، والاستعلام يمر عبر `withTenant`
  الذي يضبط `app.tenant_id` داخل المعاملة، ثم يفرض PostgreSQL RLS العزل على مستوى الصف.
- **الرفض افتراضيًا**: نقطة نهاية بلا صلاحية معلنة تُرفض بـ`FORBIDDEN` حتى لو كان المستخدم مالكًا.
- **MFA إلزامي** لأدوار: `owner`، `general_director`، `accountant`، `it_admin`.

## ملخص الأدوار الافتراضية

| الكود                  | الاسم                  | الوصف                                                 | عدد الصلاحيات | MFA إلزامي |
| ---------------------- | ---------------------- | ----------------------------------------------------- | ------------- | ---------- |
| `owner`                | Propriétaire           | Full control over the tenant                          | 57            | نعم        |
| `general_director`     | Direction générale     | Company-wide oversight and governance                 | 28            | نعم        |
| `project_manager`      | Chef de projet         | Day-to-day management of projects and coordination    | 43            | لا         |
| `design_engineer`      | Ingénieur études       | Design studies, plans and technical documentation     | 17            | لا         |
| `site_engineer`        | Ingénieur chantier     | Site execution follow-up and field records            | 32            | لا         |
| `technical_controller` | Contrôleur technique   | Technical control, visas and conformity checks        | 18            | لا         |
| `quality_manager`      | Responsable qualité    | Quality assurance, non-conformities and reserves      | 26            | لا         |
| `accountant`           | Comptable              | Budgets, certifications, statements and payments      | 10            | نعم        |
| `procurement_manager`  | Responsable achats     | Procurement, suppliers and materials                  | 11            | لا         |
| `resource_manager`     | Responsable ressources | Workforce, equipment and stock management             | 10            | لا         |
| `worker`               | Équipe travaux         | Field data capture for the works team                 | 13            | لا         |
| `it_admin`             | Administrateur IT      | Accounts, roles, security and platform administration | 14            | نعم        |

## المصفوفة الكاملة (57 صلاحية × 12 دورًا)

| الصلاحية | المجال | Propriétaire (`owner`) | Direction générale (`general_director`) | Chef de projet (`project_manager`) | Ingénieur études (`design_engineer`) | Ingénieur chantier (`site_engineer`) | Contrôleur technique (`technical_controller`) | Responsable qualité (`quality_manager`) | Comptable (`accountant`) | Responsable achats (`procurement_manager`) | Responsable ressources (`resource_manager`) | Équipe travaux (`worker`) | Administrateur IT (`it_admin`) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `tenant:read` | tenant | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `tenant:update` | tenant | ✓ | ✓ | | | | | | | | | | ✓ |
| `member:read` | member | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | | | | | ✓ |
| `member:invite` | member | ✓ | | | | | | | | | | | ✓ |
| `member:manage` | member | ✓ | | | | | | | | | | | ✓ |
| `role:read` | role | ✓ | ✓ | ✓ | | | | | | | | | ✓ |
| `role:manage` | role | ✓ | | | | | | | | | | | ✓ |
| `department:read` | department | ✓ | ✓ | ✓ | | | | | | | | | ✓ |
| `department:manage` | department | ✓ | | | | | | | | | | | ✓ |
| `audit:read` | audit | ✓ | ✓ | | | | | | | | | | ✓ |
| `project:read` | project | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `project:create` | project | ✓ | ✓ | | | | | | | | | | |
| `project:update` | project | ✓ | ✓ | ✓ | | | | | | | | | |
| `project:delete` | project | ✓ | | | | | | | | | | | |
| `document:read` | document | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `document:upload` | document | ✓ | | ✓ | ✓ | ✓ | | | | | | | |
| `document:visa` | document | ✓ | | ✓ | | | ✓ | | | | | | |
| `site_visit:read` | site_visit | ✓ | ✓ | ✓ | | ✓ | ✓ | ✓ | | | | ✓ | |
| `site_visit:create` | site_visit | ✓ | | ✓ | | ✓ | | | | | | ✓ | |
| `site_visit:update` | site_visit | ✓ | | ✓ | | ✓ | | | | | | | |
| `observation:read` | observation | ✓ | ✓ | ✓ | | ✓ | ✓ | ✓ | | | | ✓ | |
| `observation:create` | observation | ✓ | | ✓ | | ✓ | | ✓ | | | | ✓ | |
| `observation:update` | observation | ✓ | | ✓ | | ✓ | | ✓ | | | | | |
| `snag:read` | snag | ✓ | ✓ | ✓ | | ✓ | ✓ | ✓ | | | | ✓ | |
| `snag:create` | snag | ✓ | | ✓ | | ✓ | | ✓ | | | | ✓ | |
| `snag:update` | snag | ✓ | | ✓ | | ✓ | | ✓ | | | | | |
| `snag:close` | snag | ✓ | | ✓ | | | | ✓ | | | | | |
| `photo:upload` | photo | ✓ | | ✓ | | ✓ | | ✓ | | | | ✓ | |
| `quality_check:read` | quality_check | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | | | | | |
| `quality_check:create` | quality_check | ✓ | | ✓ | | ✓ | | ✓ | | | | | |
| `quality_check:update` | quality_check | ✓ | | ✓ | | ✓ | | ✓ | | | | | |
| `lab_test:read` | lab_test | ✓ | ✓ | ✓ | | ✓ | ✓ | ✓ | | | | | |
| `lab_test:create` | lab_test | ✓ | | | | ✓ | | ✓ | | | | | |
| `meeting:read` | meeting | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | | |
| `meeting:manage` | meeting | ✓ | | ✓ | | | | | | | | | |
| `task:read` | task | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | |
| `task:manage` | task | ✓ | | ✓ | ✓ | ✓ | | ✓ | | ✓ | ✓ | | |
| `schedule:read` | schedule | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | | | | ✓ | ✓ | |
| `schedule:manage` | schedule | ✓ | | ✓ | | | | | | | | | |
| `quantity:read` | quantity | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | | ✓ | ✓ | | | |
| `quantity:manage` | quantity | ✓ | | ✓ | | | | | | | | | |
| `finance:read` | finance | ✓ | ✓ | ✓ | | | | | ✓ | ✓ | | | |
| `finance:manage` | finance | ✓ | | | | | | | ✓ | | | | |
| `resource:read` | resource | ✓ | ✓ | ✓ | | ✓ | | | | ✓ | ✓ | | |
| `resource:manage` | resource | ✓ | | ✓ | | | | | | ✓ | ✓ | | |
| `bim:read` | bim | ✓ | ✓ | ✓ | ✓ | ✓ | | | | | | | |
| `bim:manage` | bim | ✓ | | | ✓ | | | | | | | | |
| `ai:use` | ai | ✓ | ✓ | ✓ | ✓ | ✓ | | | | | | | |
| `report:read` | report | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `report:generate` | report | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | | | | |
| `reception:read` | reception | ✓ | ✓ | ✓ | | ✓ | ✓ | ✓ | | | | | |
| `reception:manage` | reception | ✓ | | ✓ | | | | ✓ | | | | | |
| `maintenance:read` | maintenance | ✓ | ✓ | ✓ | | | | | | | | | |
| `maintenance:manage` | maintenance | ✓ | | | | | | | | | | | |
| `library:read` | library | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | | | | | |
| `library:manage` | library | ✓ | | | | | | | | | | | |
| `admin:manage` | admin | ✓ | | | | | | | | | | | ✓ |

## ربط الأقسام التنظيمية العشرين بالأدوار

| القسم                                           | الأدوار الأساسية المقترحة                 |
| ----------------------------------------------- | ----------------------------------------- |
| 01 Direction générale                           | `owner`, `general_director`               |
| 02 Architecture et conception                   | `design_engineer`, `project_manager`      |
| 03 Génie civil et structures                    | `design_engineer`, `technical_controller` |
| 04 Ingénierie des lots techniques               | `design_engineer`, `technical_controller` |
| 05 VRD et infrastructures                       | `design_engineer`, `site_engineer`        |
| 06 BIM et modélisation numérique                | `design_engineer`                         |
| 07 Études et documentation technique            | `design_engineer`, `technical_controller` |
| 08 Suivi et contrôle de chantier                | `site_engineer`, `technical_controller`   |
| 09 Qualité et conformité                        | `quality_manager`                         |
| 10 Planning et coordination                     | `project_manager`                         |
| 11 Finances et gestion des coûts                | `accountant`                              |
| 12 Achats et approvisionnement                  | `procurement_manager`                     |
| 13 Ressources humaines                          | `resource_manager`                        |
| 14 Sécurité et prévention                       | `site_engineer`, `quality_manager`        |
| 15 Laboratoire et essais                        | `quality_manager`, `technical_controller` |
| 16 Gestion documentaire et archives             | `technical_controller`, `project_manager` |
| 17 Réunions et communication                    | `project_manager`                         |
| 18 Intelligence artificielle et innovation      | `design_engineer`, `project_manager`      |
| 19 Exploitation et maintenance                  | `project_manager`                         |
| 20 Administration informatique et cybersécurité | `it_admin`                                |

## ملاحظات

- `owner` يملك كل الصلاحيات الـ57، وهو الدور الوحيد الذي لا يمكن أن يبقى بدون عضو نشط واحد على الأقل
  (حماية `LAST_OWNER_REQUIRED`).
- الأدوار النظامية الاثنا عشر تُنشأ تلقائيًا عند إنشاء الشركة داخل نفس المعاملة، مع الأقسام العشرين.
- الأدوار المخصصة يمكنها تجميع أي مجموعة من الصلاحيات المعروفة، وتُحذف حذفًا ناعمًا فقط بعد تحريرها من كل الأعضاء.
- صلاحيات الكتابة الحساسة (`finance:manage`, `member:manage`, `role:manage`, `admin:manage`) محصورة افتراضيًا في
  `owner`, `general_director`, `accountant`, `it_admin` حسب الدور، وأي توسيع لها يُسجل في سجل التدقيق.
