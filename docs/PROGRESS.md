# سجل التقدم — P01 Platform

> آخر تحديث: **2026-11-26** — المرحلة النشطة: **P6 مكتملة محليًا + التحصين النهائي (ASVS L2، runbooks، حمل، نشر)**

## الحالة العامة

| البند                    | الحالة                                                                                                                                                   |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| المرحلة                  | P6 — Reception + Operations + Library + API Keys + Archive/DOE + Admin (مكتمل محليًا) + التحصين                                                          |
| اكتمال النطاق            | P0 ✅ / P1 ✅ / P2 ✅ / P3 ✅ / P4 (النواة ✅ + التحسينات ⏳) / P5 (النواة ✅ + إضافات الإنتاج ⏳) / P6 ✅ محليًا                                        |
| الاختبارات               | **آخر تشغيل كامل (`pnpm test`, 2026-11-25): 417 اختبارًا ناجحًا** (15 مهمة، منها 50 محمولًا و12 offline)؛ اختبارات 2026-11-26 أُضيفت وتنتظر أول تشغيل CI |
| Lint / Typecheck / Build | ✅ ناجحة على مستوى المستودع بالكامل، وتصدير Expo Web ناجح                                                                                                |
| Lighthouse a11y          | ✅ **100** لصفحة الدخول و**100** لصفحة المشاريع (الهدف ≥ 90)                                                                                             |
| التغطية                  | تُقاس في CI؛ عتبات 80% للحزم و60% لـAPI مفروضة                                                                                                           |
| Git                      | سلسلة commits صغيرة على `main` برسائل Conventional Commits                                                                                               |

## ما أُنجز في P0

### 1. الأساسات والأدوات

- Monorepo: `pnpm@12.18.0` + Turborepo 2.11.10، Node ≥ 24 (يرفع `unpdf` الحد الأدنى).
- TypeScript 5.9 strict، ESLint 10 (flat config)، Prettier، EditorConfig.
- `turbo.json` بمسار `build → typecheck/lint/test` وتخزين مؤقت محلي.
- `.env.example` و`.env.test.example` بلا أسرار حقيقية، و`.gitignore` يستثني كل `.env.*` عدا الأمثلة.
- `infra/docker/docker-compose.dev.yml`: PostgreSQL 18 + PgBouncer اختياري (profile `pooling`).

### 2. نموذج البيانات والهجرة

- هجرة `packages/db/drizzle/0000_init.sql` تشمل:
  - مخطط `app` ودوال `uuid_v7()`، `current_user_id()`، `current_tenant_id()`، `is_tenant_member()`، `can_view_user()`.
  - 14 جدولًا: `users`, `tenants`, `departments`, `memberships`, `roles`, `permissions`, `role_permissions`, `membership_roles`, `audit_log` + جداول `auth.*` الخمسة.
  - `FORCE ROW LEVEL SECURITY` على الجداول التسعة التشغيلية، وسياسات `USING`/`WITH CHECK`.
  - دور `app_user` غير مالك + دور `app_auth` منفصل + صلاحيات دنيا.
  - دالة `app.create_tenant` (SECURITY DEFINER) تُنشئ الشركة والعضوية و20 قسمًا و12 دورًا وسجل التدقيق ذريًا.
  - دالة `app.append_audit` بسلسلة SHA-256 لكل شركة + تريغر يمنع تعديل/حذف السجل.
- فهارس تبدأ بـ`tenant_id` على كل جدول متعدد المستأجرين.
- UUIDv7 لكل المعرفات، `TIMESTAMPTZ`، ومبالغ `NUMERIC(18,4)` عند إضافتها في P3.
- توضيح بعد الفحص المستقل (2026-11-26): القاعدة تحتوي **73 جدولًا** = **45 كيان مجال** من المواصفة + **28 جدول بنية/مساندة** (memberships/roles/permissions، AI، BIM، مزامنة، ملفات، اتصالات، مصادقة). لا تُعد الجداول المساندة كيانات مجال إضافية.

### 3. الحزم المشتركة

- `@p01/shared`: 20 قسمًا، 57 صلاحية، 12 قالب دور، أخطاء النطاق، slug، تعمية الأسرار، AES-256-GCM، UUIDv7.
- `@p01/schemas`: مخططات zod 4 للشركات والأعضاء والأدوار والترقيم، مع تطبيع البريد.
- `@p01/db`: مخطط Drizzle، `Database.withUser/withTenant`، خدمات tenants/members/roles/departments/audit/context، مزامنة الصلاحيات، seed التطوير، سكربتات bootstrap/migrate/test-prepare.

### 4. API

- NestJS 12 + Express 5، Pino logging، Helmet، CORS بقائمة أصول صريحة.
- المصادقة: Better Auth 1.7.18 + TOTP، Argon2id، جلسات كوكي، حد معدل في قاعدة البيانات.
- الحمايات: `SessionGuard` ثم `TenantAccessGuard` (عضوية + شركة نشطة + MFA + صلاحية معلنة + رفض افتراضي).
- النقاط المنفذة:
  - `GET /health`
  - `/api/auth/*` (تسجيل، دخول، TOTP، جلسة)
  - `GET /api/v1/me`
  - `GET|POST /api/v1/tenants`
  - `GET|PATCH /api/v1/tenants/:tenantId`
  - `GET|POST /api/v1/tenants/:tenantId/members`
  - `PATCH|DELETE /api/v1/tenants/:tenantId/members/:membershipId`
  - `GET|POST /api/v1/tenants/:tenantId/roles`
  - `PATCH|DELETE /api/v1/tenants/:tenantId/roles/:roleId`
  - `GET /api/v1/tenants/:tenantId/departments`
  - `GET /api/v1/tenants/:tenantId/audit`
  - `GET /api/v1/permissions`
- OpenAPI 3.1 يُولد عبر `pnpm --filter @p01/api openapi:export` إلى `docs/api/openapi.json`.
- استجابة أخطاء موحدة: `{ error: { code, message, details? } }`.
- تحقق UUID قبل الاستعلامات، فلا تتحول مدخلات العميل الخاطئة إلى 500.

### 5. الاختبارات والجودة

- `packages/shared`: 16 اختبارًا (UUIDv7، slug، تشفير، تعمية، أدوار/صلاحيات، أخطاء).
- `packages/schemas`: 12 اختبارًا (حدود، تطبيع، رفض المسافات).
- `packages/db`: 35 اختبارًا:
  - 9 عزل RLS (قراءة، كتابة عابرة، فشل مغلق، RLS مفروض، فهارس، سلسلة تدقيق).
  - 21 خدمات (شركات، أعضاء، أدوار، أقسام، تدقيق، سياق).
  - 4 أدوات بيئة.
- `apps/api`: 29 اختبارًا:
  - تدفق مصادقة كامل مع TOTP (2).
  - شركات وحدود وصلاحيات (7).
  - أعضاء وأدوار ونقاط منصة (7).
  - تحويل HTTP وفلتر الأخطاء (13).
- التغطية مفروضة: 80% للحزم، 60% لـAPI.

### 6. التوثيق

- `README.md`، `docs/PROGRESS.md`، `docs/roles-matrix.md` (مولد من المصدر).
- ستة ADRs: monorepo، RLS، المصادقة، سجل التدقيق، PostgreSQL 18، استراتيجية الاختبار.
- `docs/runbooks/local-development.md`.
- `.github/workflows/ci.yml`: Postgres 18 + pnpm + lint/typecheck/test:coverage/build + OpenAPI drift + gitleaks/Semgrep/Trivy/audit + PgBouncer isolation.

## ما أُنجز في P1 (حتى الآن)

### 1. مخطط البيانات والهجرة `0001_cute_electro.sql`

- سبعة جداول جديدة: `projects`, `buildings`, `floors`, `zones`, `rooms`, `lots`, `project_memberships`.
- تعدادان: `project_status` (design/execution/suspended/completed/closed) و`project_role` (manager/engineer/supervisor/viewer).
- مفاتيح أجنبية مركبة `(tenant_id, project_id, parent_id)` تمنع ربط طابق بمبنى من مشروع آخر، أو منطقة بطابق خارج المشروع.
- فهارس تبدأ بـ`tenant_id`، وفهارس فريدة للرموز غير حساسة لحالة الأحرف (`lower(code)`) مع استثناء المحذوف ناعمًا.
- قيود `CHECK` للعملة ISO 4217، والمبالغ غير السالبة، وخط العرض/الطول، وترتيب التواريخ.
- `ENABLE` + `FORCE ROW LEVEL SECURITY` على الجداول السبعة، وسياسات `USING`/`WITH CHECK` تستخدم `app.can_access_project()`.
- دالتان جديدتان: `app.current_user_has_permission(tenant_id, permission)` و`app.can_access_project(tenant_id, project_id)`.
- إصلاح ترتيب الهجرة: الفهارس الفريدة التي تسند المفاتيح المركبة تُنشأ قبل `ALTER TABLE ... ADD CONSTRAINT`، وإلا رفض PostgreSQL القيد.
- توليد المعرفات يتم في التطبيق قبل `INSERT` لتجنب `RETURNING` الخاضع لسياسات `SELECT`.

### 2. خدمات النطاق

- `packages/db/src/services/projects.ts`: إنشاء/قراءة/تحديث/أرشفة المشاريع، قائمة مرقّمة بفلاتر الحالة والبحث، شجرة الهيكل، إدارة عضويات المشروع، سجل تدقيق لكل عملية، وتحويل قيود التكرار إلى أخطاء نطاق.
- `packages/db/src/services/project-structure.ts`: إنشاء وتحديث المبنى/الطابق/المنطقة/المحل/الـlot، التحقق من الأب داخل نفس المشروع، رفض منطقة لا تنتمي للطابق المختار، وتحويل تعارضات الرموز إلى 409.
- التحقق من الوصول إلى المشروع يتم داخل نفس معاملة `withTenant` قبل أي كتابة، إضافة إلى RLS.

### 3. واجهة API

- `GET|POST /api/v1/tenants/:tenantId/projects`
- `GET|PATCH|DELETE /api/v1/tenants/:tenantId/projects/:projectId`
- `GET /api/v1/tenants/:tenantId/projects/:projectId/structure`
- `GET|POST /api/v1/tenants/:tenantId/projects/:projectId/members`
- `PATCH|DELETE /api/v1/tenants/:tenantId/projects/:projectId/members/:projectMembershipId`
- `POST|PATCH` لـ`buildings`, `floors`, `zones`, `rooms`, `lots` ضمن مسار المشروع.
- كل نقطة نهاية تعلن صلاحيتها صراحة؛ الكتابة على الهيكل تتطلب `project:update`، وإدارة العضويات تتطلب `project:manage_members`.
- مخططات zod جديدة في `packages/schemas/src/project.ts` (تحقق التواريخ، العشرية، الإحداثيات، الرموز، والاستعلام المرقّم).

### 4. الصلاحيات والتوثيق

- إضافة `project:read_all` و`project:manage_members` → **59 صلاحية**.
- `general_director` يحصل على `project:read_all`، و`project_manager` على `project:manage_members`.
- إعادة توليد `docs/roles-matrix.md` من المصدر عبر `pnpm docs:roles-matrix`.
- ADR-0007: نطاق الوصول إلى المشاريع و`project_memberships`.
- ADR-0008: تأجيل PostGIS وتخزين الموقع مؤقتًا في أعمدة رقمية + GeoJSON.

### 5. الاختبارات المضافة

- `packages/db/test/projects.test.ts` (5): عزل الشركات، رؤية المشاريع حسب العضوية، منح/سحب الوصول، بناء الشجرة وتحديثها، تكرار الرموز والأب غير الصالح، الأرشفة وسلسلة التدقيق.
- `packages/schemas/test/project.test.ts` (10): التحقق من مخططات المشروع والهيكل والاستعلام.
- `apps/api/test/projects.test.ts` (7): التدفق الكامل عبر HTTP، رفض غير الأعضاء، إدارة العضويات، التحقق من المدخلات، والأرشفة.
- تحديث عدد الصلاحيات في اختبارات P0 من 57 إلى 59.

### 6. الإشعارات وSSE

- جدول `notifications` (`0002_burly_mentor.sql`): مستلم شخصي (`user_id`)، `tenant_id`، `project_id` اختياري، نوع، عنوان/نص، بيانات JSONB، خطورة (`info/warning/critical`)، `read_at`، وفهارس تبدأ بـ`tenant_id`.
- RLS: المستخدم يقرأ ويحدّث إشعاراته فقط؛ الإدراج داخل الشركة يسمح للخدمات بإشعار أعضاء آخرين، والخدمة تحدد المستلم وسجل التدقيق يسجل الفاعل.
- `packages/db/src/services/notifications.ts`: إنشاء، قائمة مرقّمة مع عدّاد غير المقروء، تعليم واحد/الكل كمقروء، وقائمة `since` للبث.
- `GET /api/v1/tenants/:tenantId/notifications`، `PATCH .../read-all`، `PATCH .../:notificationId/read`، و`GET .../stream` (SSE).
- البث يعتمد استعلامًا دوريًا كل 3 ثوانٍ + نبضة كل 15 ثانية، مع إعادة آخر 5 ثوانٍ عند إعادة الاتصال ومنع التكرار بالمعرف — بلا اعتماد على Redis أو `pg_notify` في هذه المرحلة.
- أول مصدر حدث حقيقي: `project.member_added` عند إضافة عضو إلى مشروع.
- `packages/schemas/src/notification.ts` + `packages/shared/src/notifications.ts` (الأنواع والخطورة ورمز `NOTIFICATION_NOT_FOUND`).
- إصلاح إعداد ESLint: استبدال `allowDefaultProject` (المحدود بـ8 ملفات) بإشارة صريحة إلى `tsconfig.test.json` لكل حزمة، بعد تجاوز الحد بإضافة اختبار الإشعارات.
- اختبارات: `packages/db/test/notifications.test.ts` (تسليم للمستلم فقط، عزل الشركات، التعليم كمقروء) و`apps/api/test/notifications.test.ts` (HTTP + بث SSE + حماية الجلسة).

### 7. واجهة الويب P1 (Next.js 16)

- `apps/web`: Next.js 16 App Router + React 19 + Tailwind v4 + next-intl 4 (`localePrefix: 'always'`) بثلاث لغات (ar/fr/en) وRTL/LTR كامل.
- `packages/ui`: توكنز CSS (فاتح/داكن) ومكونات shadcn/ui منسوخة داخل المستودع (Button, Input, Select, Combobox, Dialog, Sheet, Tabs, Table, Badge, Card, Avatar, Skeleton, EmptyState, ErrorState, Progress, DropdownMenu, Toaster…).
- الشريط العلوي: مسار تنقل، مساحة العمل النشطة (شركة/مشروع) مع مُبدّل وبحث، بحث شامل أولي (`⌘K`)، مركز إشعارات SSE، ملف شخصي (لغة/ثيم/أمان/خروج)، إجراءات سريعة.
- مجموعات التنقل A/B/C الخمسة عشر كاملة مع فلترة الصلاحيات؛ وحدات P2–P6 تظهر معطلة بشارة المرحلة.
- الشاشات المنفذة: تسجيل الدخول، التحقق بخطوتين، إنشاء حساب، onboarding لإنشاء الشركة، قائمة المشاريع (بحث/فلترة/تصفح/أرشفة)، لوحة المشروع، الهيكل (مبنى→طابق→منطقة→محل→lot) مع الإنشاء والتعديل، الأعضاء (إضافة/دور/إزالة)، إعدادات المشروع (تعديل/حالة/أرشفة)، والأمان العام `/[locale]/account/security` (تفعيل TOTP/تعطيله/الجلسات).
- حماية MFA: أدوار الإدارة تُحوَّل إلى صفحة الأمان العامة حتى لو رفضت واجهات الشركة بـ`MFA_REQUIRED`.
- TanStack Query بمفاتيح تتضمن `tenantId` و`projectId`، وحالات loading/empty/error في كل شاشة، وTanStack Table للقوائم.
- i18n: مفاتيح منظمة لا تحتوي نقاطًا داخل أسماء المفاتيح (النقطة تعني مسارًا في next-intl)؛ أضيفت كل مفاتيح P1 في ar/fr/en.
- SSE: مركز الإشعارات يتصل بـ`EventSource` ويعيد الاتصال، مع شارة غير المقروء وتحديث فوري عند وصول إشعار.
- إصلاحات من الاختبار اليدوي: وصف حوارات المبنى والـlot، تسمية الارتفاع/العملة، تنسيق العملة بلغة الواجهة، وعرض اسم المشروع في الإعدادات.

### 8. اختبارات E2E والوصول

- `playwright.config.ts` + `e2e/support/auth.ts` (تسجيل دخول + TOTP) + `e2e/p1-journey.spec.ts` (إنشاء مشروع→مبنى→طابق→منطقة→محل→lot→تعديل الميزانية→إعادة التسمية→الأرشفة) + `e2e/a11y-public.spec.ts` (axe على صفحة الدخول).
- Lighthouse a11y: صفحة الدخول **100**، صفحة المشاريع بعد الدخول **100** (الهدف ≥ 90).
- تشغيل E2E يحتاج `E2E_TOTP_SECRET`؛ الحساب `admin.a` مسجل TOTP مسبقًا.

## ما أُنجز في P2

### 1. مخطط البيانات والهجرات `0003` و`0004`

- **12 جدولًا جديدًا** في ثلاثة ملفات مخطط:
  - `documents.ts`: `files` (سجل ملف موحد)، `documents`، `document_versions`، `document_visas`.
  - `field.ts`: `site_visits`، `observations`، `snags`، `quality_checks`، `photos`.
  - `collaboration.ts`: `meetings`، `decisions`، `tasks`.
- `files` هو المصدر الوحيد لحالة الفحص (`scan_status`: `pending_upload | scanning | clean | infected | failed`)، والـchecksum، والحجم، ونوع MIME المكتشف. يشترك فيه `document_versions` و`photos` بدل تكرار منطق الرفع والفحص.
- `document_versions` غير قابلة للتعديل (immutable)، و`document_visas` إدراج فقط (لا UPDATE/DELETE) حفاظًا على سجل الاعتماد. تغيير القرار يتطلب إصدارًا جديدًا.
- `documents.current_version_id` و`site_visits.report_document_id` و`meetings.minutes_document_id` مفاتيح أجنبية مضافة يدويًا في SQL الهجرة لتفادي الاستيراد الدائري بين ملفات Drizzle.
- تعدادات P2: أنواع الوثائق (plan/report/minutes/correspondence/technical_sheet/certificate/administrative/contractual/other)، حالات الوثيقة (draft/in_review/approved/rejected/superseded/archived)، السرية، اتجاه المراسلات، قرار التأشيرة، حالات الزيارة/الملاحظة/التحفظة/الضابط/الاجتماع/القرار/المهمة، الأولويات، ومصادر المهام.
- كل الجداول التشغيلية تحمل `tenant_id` و`project_id` (حيث ينطبق) وحقول تدقيق كاملة، مع `ENABLE` + `FORCE ROW LEVEL SECURITY` وسياسات `USING`/`WITH CHECK` تستخدم `app.can_access_project()`، وفهارس تبدأ بـ`tenant_id`.
- قيود CHECK للتواريخ (بداية ≤ نهاية، مهلة غير سالبة)، وخط العرض/الطول، ومنع تحفظة مغلقة بلا إثبات على مستوى الخدمة.
- سلسلة التدقيق: كل إنشاء/تعديل/اعتماد/تنزيل/تصدير يكتب `audit_log` عبر `app.append_audit`.

### 2. التخزين وفحص الملفات

- طبقة تخزين مجردة `apps/api/src/storage` بمشغّلين:
  - **محلي** للتطوير والاختبار: كتابة تحت `.data/storage` مع روابط موقعة قصيرة العمر.
  - **S3/MinIO** للإنتاج: SigV4، presigned PUT/GET، مسار يفرضه الخادم `tenant/{tenantId}/project/{projectId}/...`.
- دورة الرفع: `POST .../files` (إنشاء سجل + رابط رفع موقّع) → `PUT` مباشر إلى التخزين → `POST .../files/:fileId/complete` مع SHA-256 المحسوب في المتصفح. لا تُنشأ نسخة وثيقة إلا من ملف `clean`.
- فحص ClamAV عبر TCP INSTREAM في مهمة خلفية؛ `CLAMAV_MODE=none` مسموح **خارج الإنتاج فقط**، وفحص بيئة الإنتاج يرفض التشغيل بدونه. الملفات الملوثة لا تُنزَّل ولا تُعرض.
- تنزيل presigned قصير العمر بعد `clean` فقط، مع `Content-Disposition: attachment`، وإزالة EXIF/GPS من الصور عند المعالجة (حسب الإعداد).
- حد الرفع 200MB، والتحقق من النوع بالبايتات السحرية لا بالامتداد.

### 3. خدمات النطاق وواجهة API

- `packages/db/src/services/documents.ts`: مستندات (CRUD + أرشفة)، إصدارات، تأشيرات، وربط بالـGED.
- `packages/db/src/services/field.ts`: زيارات، ملاحظات، تحفظات (مع انتقالات الحالة)، ضوابط جودة (مع إغلاق عدم المطابقة)، صور.
- `packages/db/src/services/collaboration.ts`: اجتماعات، قرارات، مهام، وتوليد مهمة من قرار مع مسؤول ومهلة.
- `packages/db/src/services/dashboard.ts`: تجميعات G05 وG06.
- `packages/db/src/services/exports.ts`: قراءة بيانات التصدير وتسجيل التدقيق.
- المسارات المضافة:
  - `/documents` (CRUD + versions + visas) و`/files` (رفع/إكمال/قراءة/تنزيل).
  - `/visits`, `/observations`, `/snags` (+ `/transition`), `/quality-checks` (+ `/close`), `/photos`.
  - `/meetings`, `/decisions` (+ `/tasks`), `/tasks` (+ `/complete`).
  - `/dashboard/quality`, `/dashboard/documents`.
  - `/exports/{documents,snags,quality-checks,tasks}`.
- كل نقطة نهاية تعلن صلاحيتها صراحة؛ رفض افتراضي عند غياب الإعلان. الصلاحيات الجديدة: `document:read/upload/visa`, `site_visit:read/create/update`, `observation:read/create/update`, `snag:read/create/update/close`, `photo:upload`, `quality_check:read/create/update`, `meeting:read/manage`, `task:read/manage`.
- قواعد قبول مفروضة في الخدمة:
  - إغلاق تحفظة يتطلب صورة بدور `proof` (`SNAG_PROOF_REQUIRED`).
  - التأشيرة إدراج فقط، ولا تُسجل مرتين (`VISA_ALREADY_RECORDED`).
  - إنشاء نسخة وثيقة يتطلب ملفًا `clean` (`FILE_NOT_CLEAN`).
  - انتقالات التحفظة محصورة: `open→raised|closed`, `raised→verified|closed`, `verified→closed`, `closed→open`.

### 4. واجهة الويب

- ست شاشات جديدة ضمن مسار المشروع: `documents`, `visits`, `observations`, `quality`, `meetings`, `reports`.
- مكوّنات P2 مشتركة: `components/p2/status.tsx` (ألوان الحالات)، `kpi.tsx` (بطاقات المؤشرات)، `form-fields.tsx` (اختيار التسلسل الهرمي والعضو والتواريخ)، وحوارات الوثائق/الميدان/التعاون.
- GED: إنشاء وثيقة، رفع إصدار، تأشيرة (اعتماد/رفض)، أرشفة، وتنزيل النسخة النظيفة، مع عرض الإصدارات والتأشيرات.
- الميدان: زيارة، ملاحظة، تحفظة (تعيين مسؤول/مهلة/رفع إثبات/إغلاق)، ضابط جودة (قائمة تحقق، نتيجة، إغلاق عدم مطابقة)، وصور.
- التعاون: اجتماع، قرار (مع توليد مهمة)، مهمة (إكمال)، ومحاضر مرتبطة بالوثائق.
- التقارير: قائمة الوثائق من نوع `report`/`minutes` مع تصدير مباشر.
- حالات loading/empty/error في كل شاشة، وفلترة الصلاحيات، وi18n كامل ar/fr/en مع RTL.
- شريط التنقل: بنود P2 أصبحت مفعّلة (`implemented: true`) وتُفلتر بالصلاحيات، مع شارات أعداد حيث ينطبق.
- التصدير من الواجهة: قائمة منسدلة Excel/PDF، تنزيل blob مع اسم الملف من `Content-Disposition`، وإشعارات نجاح/فشل.

### 5. لوحات القيادة G05 وG06

- `GET .../dashboard/quality`: 41–44 و46–50 منفذة من بيانات حقيقية (تفاصيل المعادلات في `docs/kpi-definitions.md`). المؤشر 45 (حسب الشركة) مؤجل إلى P3 لعدم وجود ربط تعاقدي بعد.
- `GET .../dashboard/documents`: 51–60 منفذة، مع تجميع حسب النوع والحالة.
- شاشتا `quality` و`observations` تعرضان بطاقات KPI حقيقية وتجميعات حسب الـlot والمبنى.

### 6. التصدير Excel/PDF

- أربعة مسارات تصدير مع صلاحية قراءة صريحة لكل مورد، وصيغة `xlsx|pdf`، ولغة `ar|fr|en`، وتصفية نوع الوثيقة.
- Excel عبر **ExcelJS**: رأس مشروع، بيانات وصفية، رؤوس مترجمة، تجميد، مرشح تلقائي، وتنسيق RTL.
- PDF عبر **Playwright Chromium** من HTML مضمّن: `dir="rtl"`، خطوط عربية مع سلسلة احتياطية، رؤوس جدول متكررة، وتقسيم صفحات.
- كل تصدير يكتب `export.generated` في `audit_log` ويحمل عدد الصفوف في `X-Export-Rows`.
- CORS يعرض `Content-Disposition` كي تحتفظ الواجهة باسم الملف.
- ADR-0009 يوثق القرار والبدائل وقيود الخطوط العربية في الإنتاج.

### 7. الاختبارات المضافة

- `packages/schemas/test/p2.test.ts` (13): تطبيع التواريخ الفارغة، افتراضيات الوثائق/التحفظات/الضوابط/الاجتماعات/المهام، اشتراط اتجاه المراسلات، رفض الحقول غير المعروفة، فلاتر التحفظات، ربط الصورة، مهمة القرار، ومخطط التصدير.
- `apps/api/test/ged-field.test.ts` (12): دورة وثيقة كاملة (رفع→فحص→نسخة→تأشيرة→أرشفة) مع التدقيق، رفض النسخة من ملف غير مفحوص، عزل الشركات، إثبات إغلاق التحفظة، ضوابط الجودة وإغلاق عدم المطابقة، اجتماع→قرار→مهمة، لوحة G06، تصدير Excel عربي/إنجليزي، PDF عربي، ورفض التصدير العابر للشركات.
- `e2e/p2-journey.spec.ts`: رحلة كاملة من إنشاء مشروع معزول حتى الوثائق والتحفظات والجودة والاجتماع/القرار/المهمة والتصدير، مع التحقق من أسماء الملفات والتنزيلات.
- تحديث اختبارات P1 المتأثرة بعدد الصلاحيات: الكتالوج بقي **59 صلاحية** إجمالية، وصلاحيات P2 كانت معرفة مسبقًا وفُعّلت في المسارات والأدوار الافتراضية دون تغيير العدد.

## ما أُنجز في P3

### 1. مخطط البيانات والهجرات `0005` و`0006`

- **18 جدولًا جديدًا** في أربعة ملفات مخطط:
  - `parties.ts`: `stakeholders` (نطاق شركة)، `contracts` (نطاق مشروع).
  - `planning.ts`: `schedule_activities`، `schedule_dependencies`.
  - `finance.ts`: `quantities`، `work_certifications`، `work_certification_lines`، `progress_statements`، `progress_statement_lines`، `invoices`، `payments`، `retentions`، `penalties`.
  - `resources.ts`: `materials`، `stock_items`، `stock_movements`، `equipment`، `workforce_assignments`.
- تعدادات P3: حالات الأنشطة (not_started/in_progress/delayed/completed/cancelled)، أنواع التبعيات (FS/SS/FF/SF)، حالات الشهادة (draft/submitted/verified/rejected/certified)، حالات الكشف (draft/submitted/approved/rejected/paid)، حالات الفاتورة/الدفعة/الحجز/الغرامة، أنواع المخزون والحركات، حالات المعدات والعمالة.
- المبالغ كلها `NUMERIC(18,4)` مع عملة ISO 4217 وقيود غير سالبة؛ التواريخ `TIMESTAMPTZ`؛ الكميات `NUMERIC(18,4)`.
- مفاتيح أجنبية مركبة `(tenant_id, project_id, id)` تمنع ربط سجل بمشروع آخر، و`stakeholders` بمفتاح `(tenant_id, id)`.
- `ENABLE` + `FORCE ROW LEVEL SECURITY` على الجداول الثمانية عشر، وسياسات `USING`/`WITH CHECK` تعتمد `app.can_access_project()` (أو `is_tenant_member()` لـ`stakeholders`)، وفهارس تبدأ بـ`tenant_id`.
- الهجرة `0006` تضيف `schedule_activities.room_id` لتغطية مؤشر التقدم حسب المحل (G04.34).

### 2. خدمات النطاق

- `packages/db/src/services/parties.ts`: سجل الشركاء (CRUD، فلترة بالنوع والبحث، رمز فريد لكل شركة) والعقود (CRUD، فلترة بالحالة/النوع/الشريك، تحقق من وجود الشريك).
- `packages/db/src/services/planning.ts`: أنشطة WBS مع التسلسل الهرمي، تبعيات FS/SS/FF/SF، كشف الدورات (`DEPENDENCY_CYCLE`)، وحساب المسار الحرج CPM (تواريخ مبكرة/متأخرة، العوملة الكلية، الأنشطة الحرجة).
- `packages/db/src/services/finance.ts`: دفتر الكميات، شهادات الأشغال وبنودها، الكشوف وربط الشهادات، الفواتير، الدفعات، الحجوزات، والغرامات؛ مع انتقالات حالة صريحة وقيود مالية دقيقة.
- `packages/db/src/services/resources.ts`: المواد، المخزون وحركاته (in/out/waste/adjustment)، المعدات، وتكليفات العمالة.
- `packages/db/src/services/dashboard.ts`: إضافة G01 وG04 وG07 وG08.
- كل الخدمات تكتب `audit_log` عبر `app.append_audit` وتحوّل قيود التكرار إلى أخطاء نطاق برسائل محددة.

### 3. واجهة API

- `/stakeholders` (نطاق الشركة) و`/projects/:projectId/contracts`.
- `/projects/:projectId/schedule/{activities,dependencies,critical-path}`.
- `/projects/:projectId/{quantities,certifications,statements,invoices,payments,retentions,penalties}` مع نقاط الانتقال (`/transition`, `/release`).
- `/projects/:projectId/{materials,stock-items,equipment,workforce}` و`/stock-items/:id/movements`.
- `/projects/:projectId/dashboard/{field,finance,resources}` و`/tenants/:tenantId/dashboard/general`.
- كل نقطة تعلن صلاحيتها صراحة: `schedule:read/manage`, `quantity:read/manage`, `finance:read/manage`, `resource:read/manage`, `project:read/update`. لا صلاحيات جديدة في الكتالوج (بقي 59) لتجنب توسيع المصفوفة دون مراجعة العميل.

### 4. قواعد العمل المالية المفروضة

- الشهادة: `draft → submitted → verified | rejected`، و`verified → certified`، و`rejected → submitted`؛ لا تعديل بعد الاعتماد.
- الكشف يقبل الشهادات `verified` أو `certified` فقط، وكل شهادة في كشف واحد فقط، ويُنشئ حجزًا تلقائيًا عند `retentionRate > 0`.
- الكميات المنفذة تزيد فقط عند `certified`، وتُرفض الشهادة التي تتجاوز الكمية التعاقدية.
- الكشف: `draft → submitted | rejected`، و`submitted → approved | rejected`، و`approved → paid`، و`rejected → submitted`.
- الدفعة لا تتجاوز مبلغ الفاتورة عند الحالة المكتملة؛ الفاتورة المدفوعة بالكامل تصبح `paid` تلقائيًا.
- كل الحسابات المالية داخلية بوحدات `BigInt` بمقياس `10,000` لتفادي أخطاء الفاصلة العائمة، وتُعاد كسلاسل NUMERIC.

### 5. واجهة الويب

- صفحة `/p/[project]/planning`: بطاقات KPI، جدول أنشطة، مخطط Gantt زمني، المسار الحرج، وحوارات إنشاء/تعديل النشاط والتبعية.
- صفحة `/p/[project]/quantities`: محور من 12 تبويبًا (كميات، شهادات، كشوف، فواتير، دفعات، حجوزات، غرامات، عقود، مواد، مخزون، معدات، عمالة) مع فلترة الصلاحيات.
- صفحة `/t/[tenant]/partners`: سجل الشركاء والشركات مع إنشاء/تعديل.
- بطاقات G01 في صفحة مشاريع الشركة (المشاريع النشطة، متوسط التقدم، التحفظات المفتوحة، مؤشر الأداء، الوضعية المالية حسب العملة).
- بطاقات G04 وG07 وG08 في لوحة قيادة المشروع.
- حالات loading/empty/error في كل شاشة، وi18n كامل ar/fr/en مع RTL، وتحديث فوري عبر TanStack Query.
- مخطط Gantt مبني بـApache ECharts (سلسلة custom + تكبير/تحريك + شريط تصغير)؛ القرار موثق في ADR-0018 الذي يلغي ADR-0010.

### 6. الاختبارات المضافة

- `packages/db/test/p3.test.ts` (10): تخطيط وCPM وكشف الدورات، دقة المبالغ العشرية، انتقالات الشهادات والكشوف، الحجوزات، سقف الدفعات، دلالات حركات المخزون، وG01/G04/G07/G08.
- `apps/api/test/p3.test.ts` (8): تدفق HTTP للتخطيط والمالية والموارد، رفض صلاحية القراءة فقط (`FORBIDDEN` لـ`technical_controller` على الفواتير)، عزل الشركات، ودقة الحسابات.
- `e2e/p3-journey.spec.ts`: رحلة كاملة من إنشاء مشروع تنفيذي بميزانية، نشاطين وتبعية ومسار حرج، شريك، كمية→شهادة→كشف→فاتورة→دفعة→مدفوعة، حجز تلقائي، ومؤشرات G04/G07/G01.
- `docs/kpi-definitions.md`: تعريفات G01/G04/G07/G08 المنفذة فعليًا.

## التحقق المنفذ (آخر تشغيل كامل — 2026-11-25)

```text
pnpm lint        ✅ 17/17 مهمة
pnpm typecheck   ✅ 17/17 مهمة
pnpm test        ✅ 417 اختبارًا ناجحًا (4 PgBouncer متخطاة محليًا)
pnpm build       ✅ 10/10 مهام
pnpm dev         ✅ من قاعدة بيانات نظيفة، /health = {"status":"ok","database":"up"}
E2E (Playwright) ✅ 9 رحلات ناجحة (تُشغَّل يدويًا خارج `pnpm test`)
Lighthouse a11y  ✅ 100 (sign-in) / 100 (projects)
pnpm format:check ✅ 95 ملفًا نُسّقت (2026-11-26)، والبوابة أُضيفت إلى CI قبل Lint
```

## أخطاء حقيقية اكتشفتها الاختبارات وأُصلحت

| الخطأ                                                                    | الأثر                                                               | الإصلاح                                                                  |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `emailSchema` يرفض بريدًا فيه مسافات                                     | رفض مدخلات صحيحة                                                    | تطبيع `trim().toLowerCase()` قبل التحقق                                  |
| `mapMemberRow` يفترض كائن `Date` من SQL خام                              | 500 عند قراءة الأعضاء                                               | تحويل القيم النصية إلى `Date`                                            |
| `isUniqueViolation` لا يفحص سلسلة `cause`                                | فشل تحويل 23505 إلى 409                                             | المشي في سلسلة الأسباب                                                   |
| `TenantAccessGuard` يمرر UUID غير صالح إلى القاعدة                       | 500 بدل 400                                                         | تحقق `uuidSchema` قبل الاستعلام                                          |
| `db:migrate` و`db:seed:permissions` يستخدمان قاعدة الصيانة               | هجرات وصلاحيات في `postgres` بدل `p01_dev`                          | اشتقاق هدف الاتصال من `APP_DB_NAME` عبر `targetDatabaseUrl`              |
| هجرة P1 تُنشئ مفاتيح مركبة قبل فهارسها الفريدة                           | فشل الهجرة على قاعدة نظيفة                                          | نقل الفهارس قبل `ALTER TABLE ... ADD CONSTRAINT`                         |
| `INSERT ... RETURNING` على `projects` يخضع لسياسة `SELECT`               | فشل إنشاء مشروع لغير مالك `project:read_all`                        | توليد `id` في التطبيق ثم القراءة داخل نفس المعاملة                       |
| حقول التاريخ الفارغة `''` من `<input type="date">` تُرفض كتاريخ غير صالح | فشل إنشاء الوثائق والتحفظات عند ترك تاريخ اختياري فارغًا            | `optionalDateSchema` يطبع `''`/`null` إلى `null` ويُستخدم في كل المخططات |
| CORS لا يعرض `Content-Disposition`                                       | اسم التنزيل `export.xlsx` بدل اسم الخادم، وتعذر التمييز بين الملفات | `exposedHeaders: ['Content-Disposition']` في `bootstrap.ts`              |
| حوار تفاصيل التحفظة يعرض نسخة قديمة بعد الانتقال                         | حالة التحفظة لا تتحدث فور الإغلاق/الرفع                             | اشتقاق `detailSnag` من القائمة المعاد جلبها بدل حالة محلية               |
| حوار ضابط الجودة يحتوي حقلين بنفس التسمية                                | فشل محدد E2E بسبب غموض `combobox`                                   | تحديد الحقل الأول داخل الحوار؛ يحتاج إعادة تسمية توضيحية لاحقًا          |

## ما تبقى لإغلاق P0–P2

1. ✅ تم تشغيل `pnpm dev` من قاعدة بيانات نظيفة: `{"status":"ok","database":"up"}` + إنشاء شركتي seed.
2. ⏳ تشغيل CI فعليًا على GitHub (Postgres 18 + PgBouncer) بعد إنشاء المستودع البعيد وتوفير بيانات الاعتماد.
3. ✅ تم إعادة توليد `docs/api/openapi.json` بعد مسارات P2 عبر `pnpm --filter @p01/api openapi:export`.
4. ⏳ مراجعة بشرية لمصفوفة الأدوار مع العميل (خاصة الأدوار المالية والـIT).
5. ✅ واجهة الويب (Next.js 16 + next-intl + RTL) لإنشاء الشركة→المشروع→المبنى→الطابق→المنطقة→المحل→الـlot.
6. ✅ الشريط العلوي بعناصره الستة ومجموعات التنقل A/B/C مع فلترة الصلاحيات.
7. ✅ SSE للإشعارات منفذ على الخادم والواجهة؛ ربط Redis وMinIO مؤجل عند الحاجة الفعلية.
8. ✅ اختبارات e2e (Playwright) وLighthouse a11y ≥ 90 (النتيجة 100/100).
9. ✅ تمت إزالة تحذير React الخاص بـ`ThemeScript` عند تبديل اللغة (الحقن عبر `useServerInsertedHTML`).
10. ✅ **تقرير الأشغال اليومي (Rapport journalier)** ضمن Menu 08 — منفذ في هجرة 0012 مع دورة حالة وواجهة وقفل بعد الاعتماد.
11. ⏳ اختبار تكامل حقيقي لـMinIO/ClamAV عبر Testcontainers في CI (محليًا يعمل المشغّل المحلي و`CLAMAV_MODE=none`).
12. ✅ ثُبّتت خطوط Noto العربية في صورة Chromium الإنتاجية (`fonts-noto-core`) لضمان PDF عربي متسق.
13. ✅ وُسّع فحص axe ليشمل الصفحات الداخلية في الوضعين الفاتح والداكن (`e2e/a11y-internal.spec.ts`).

## ما تبقى لإغلاق P3

1. ⏳ تشغيل CI فعليًا (Postgres 18 + PgBouncer + بوابات الأمان) — لا مستودع بعيد بعد.
2. ⏳ مراجعة تعريفات G01/G04/G07/G08 مع العميل، خصوصًا: «أعمال متوقفة» = `delayed`، و«توريدات متوقعة» = مخزون تحت الحد الأدنى، و«مردودية الفرق» = تقدم مرجح لا إنتاجية ساعات.
3. ✅ تقرير الأشغال اليومي (Rapport journalier) منفذ في هجرة 0012 مع دورة حالة كاملة.
4. ✅ حُوّل مخطط Gantt إلى ECharts مع تكبير/تحريك وشريط تصغير — ADR-0018 (يلغي ADR-0010).
5. ✅ رُبطت لوحات G01/G04/G07/G08 بـSSE للتحديث الحقيقي بدل إعادة استعلام TanStack Query.
6. ⏳ إضافة اختبارات تكامل MinIO/ClamAV وPgBouncer في CI.
7. ✅ ثُبّتت خطوط Noto العربية في صورة Chromium الإنتاجية لضمان PDF متسق.

## قرارات مؤقتة بانتظار المصادقة

| #   | القرار                                                                                                                    | السبب                                                                                                                                                                  | البديل عند الرفض                                               |
| --- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| 1   | PostgreSQL المحلي 17.11 مؤقتًا، والإنتاج/CI على 18                                                                        | Docker غير متاح محليًا                                                                                                                                                 | تثبيت 18 محليًا أو توفير Docker                                |
| 2   | ✅ حُلّ في P6: تحديد المعدل العام عبر Redis                                                                               | Redis غير موصول في P0؛ أُضيف `@nestjs/throttler` + Redis في P6 مع fallback                                                                                             | —                                                              |
| 3   | اختبار PgBouncer اختياري محليًا وإلزامي في CI                                                                             | لا Docker محليًا                                                                                                                                                       | تشغيله محليًا عند توفر Docker                                  |
| 4   | `owner` يتطلب MFA فورًا بعد الإنشاء                                                                                       | المواصفة تفرض MFA لأدوار الإدارة                                                                                                                                       | السماح بفترة سماح محدودة قبل الإلزام                           |
| 5   | بيانات التطوير بحسابين (`admin.a` و`admin.b`)                                                                             | إثبات العزل بين شركتين                                                                                                                                                 | إضافة شركات تجريبية أكثر                                       |
| 6   | تأجيل PostGIS وتخزين الموقع في أعمدة رقمية + JSONB                                                                        | PostGIS غير متاح محليًا (ADR-0008)                                                                                                                                     | توفير صورة PostGIS والترحيل فورًا                              |
| 7   | كتابة الهيكل تتطلب `project:update` مؤقتًا                                                                                | لا توجد صلاحية `project:structure_manage` في المصفوفة بعد                                                                                                              | إضافة صلاحية مستقلة للهيكل                                     |
| 8   | بث الإشعارات باستعلام دوري (3s) بدل Redis/`pg_notify`                                                                     | تجنب اعتماد تشغيلي جديد قبل الحاجة الفعلية؛ الحمل حاليًا منخفض                                                                                                         | التبديل إلى Redis Pub/Sub عند تعدد الخدمات                     |
| 9   | مفاتيح i18n لا تحتوي نقاطًا داخل الأسماء                                                                                  | next-intl يفسر النقطة كمسار ويفشل في `MISSING_MESSAGE`                                                                                                                 | تسطيح بنية الرسائل أو استخدام مفاتيح مسطحة                     |
| 10  | E2E يعتمد حساب seed مسجل TOTP مسبقًا                                                                                      | لا يوجد مسار أتمتة لتسجيل TOTP في الاختبار                                                                                                                             | إضافة مساعد تسجيل TOTP داخل الاختبار                           |
| 11  | التخزين المحلي في التطوير وS3/MinIO في الإنتاج                                                                            | لا Docker/MinIO محليًا؛ الإنتاج يرفض التشغيل بلا S3 وفق فحص البيئة                                                                                                     | تشغيل MinIO محليًا واختبار التكامل به                          |
| 12  | `CLAMAV_MODE=none` مسموح خارج الإنتاج فقط                                                                                 | لا ClamAV محليًا؛ الإنتاج يرفض `none`                                                                                                                                  | توفير clamd محليًا أو عبر Docker                               |
| 13  | التصدير متزامن داخل الـAPI (ADR-0009)                                                                                     | Redis/عامل غير موصولين، والأحجام الحالية محدودة                                                                                                                        | نقل التوليد إلى BullMQ عند تجاوز الحدود                        |
| 14  | التأشيرات إدراج فقط ولا تُعدل                                                                                             | حماية سجل الاعتماد من العبث؛ تغيير القرار يتطلب إصدارًا جديدًا                                                                                                         | السماح بإلغاء تأشيرة مع سجل تدقيق صريح                         |
| 15  | إغلاق التحفظة يتطلب صورة `proof`                                                                                          | تفسير متطلب «إثبات رفع» في معيار قبول P2                                                                                                                               | السماح بإغلاق بلا صورة مع سبب موثق                             |
| 16  | «وثائق ناقصة» = بلا نسخة مرفوعة                                                                                           | المواصفة غامضة؛ الاعتماد حالة منفصلة                                                                                                                                   | تعريف آخر بعد مراجعة العميل                                    |
| 17  | `qualityIndex` = 50% رفع التحفظات + 50% نجاح الضوابط                                                                      | مؤشر مركب بسيط قابل للتفسير في P2                                                                                                                                      | أوزان أخرى بعد مراجعة العميل                                   |
| 18  | ✅ حُلّ بالكامل في 2026-11-26: اللوحات تُحدَّث عبر SSE من سجل التدقيق                                                     | نُفذ بث `dashboard` وإبطال مفاتيح TanStack Query؛ أُضيفت G05/G06 (وG02) عبر قسمَي `quality`/`documents`، وصفحات الجودة/الملاحظات/الوثائق/التقارير تفتح البث (ADR-0020) | —                                                              |
| 19  | إعادة استخدام صلاحيات P3 الموجودة دون إضافة جديدة                                                                         | تجنب توسيع مصفوفة الـ59 صلاحية قبل مراجعة العميل                                                                                                                       | إضافة `schedule:manage`… منفصلة عند الحاجة                     |
| 20  | `stakeholders` بنطاق الشركة وبقية كيانات P3 بالمشروع                                                                      | الشريك قد يعمل مع عدة مشاريع؛ العقد يخص مشروعًا واحدًا                                                                                                                 | نقل الشريك إلى نطاق المشروع                                    |
| 21  | CPM داخلي مع رفض الدورات (`DEPENDENCY_CYCLE`)                                                                             | لا حاجة لمكتبة جدولة خارجية؛ الشروط FS/SS/FF/SF كافية للمرحلة                                                                                                          | اعتماد مكتبة CPM متخصصة                                        |
| 22  | حساب المال بـ`BigInt` بمقياس 10,000                                                                                       | مطابقة `NUMERIC(18,4)` بدقة تامة دون أخطاء عائمة                                                                                                                       | استخدام `decimal.js`                                           |
| 23  | الكشف يقبل الشهادات `verified`/`certified` فقط                                                                            | منع ترحيل أعمال غير مراقَبة إلى الكشوف                                                                                                                                 | السماح بالمسودات مع تحذير                                      |
| 24  | الدفعة لا تتجاوز مبلغ الفاتورة عند `completed`                                                                            | منع الإفراط في الدفع كقاعدة عمل أساسية                                                                                                                                 | السماح بالتجاوز مع موافقة صريحة                                |
| 25  | ✅ حُلّ في 2026-11-18: Gantt بـApache ECharts (ADR-0018)                                                                  | الحاجة الفعلية للتكبير/التحريك وتوافق 4D؛ الحزمة 175KB مضغوطة على مسار التخطيط فقط                                                                                     | —                                                              |
| 26  | G01 يجمع المالية لكل عملة على حدة                                                                                         | لا تحويل عملات معتمد؛ خلط العملات خطأ مالي                                                                                                                             | إضافة جدول أسعار صرف معتمد                                     |
| 27  | «أعمال متوقفة» في G04 = الحالة `delayed`                                                                                  | تعداد P3 لا يحوي `stopped` منفصلة                                                                                                                                      | إضافة حالة `stopped` وتحديث المؤشر                             |
| 28  | «توريدات متوقعة» في G08 = مخزون تحت الحد الأدنى                                                                           | لا أوامر شراء بعد؛ إشارة إعادة التوريد أقرب دلالة متاحة                                                                                                                | ربطها بأوامر الشراء في P4/P5                                   |
| 29  | مصادقة المحمول برمز جلسة Better Auth (bearer)                                                                             | لا نعيد بناء JWT + refresh؛ الإضافة الرسمية توفر الإبطال والتحقق                                                                                                       | طبقة JWT قصيرة + refresh دوّار مخصصة                           |
| 30  | دمج المزامنة مرجعي من الخادم على مستوى الحقل                                                                              | يلبي «الخادم مرجع» ويحفظ تاريخ التعارضات دون فقدان حقول غير معدّلة                                                                                                     | last-write-wins على مستوى السجل                                |
| 31  | قاعدة SQLite مشفرة لكل مشروع على حدة                                                                                      | منع خلط نطاق المشاريع على الجهاز وتلبية شرط التشفير المحلي                                                                                                             | قاعدة واحدة لكل الأجهزة                                        |
| 32  | تصدير Expo Web كتحقق بناء محلي                                                                                            | لا محاكي Android/iOS متاح؛ يثبت أن الحزم والمسارات تُبنى فعليًا                                                                                                        | توفير جهاز/محاكي وتشغيل نسخة native                            |
| 33  | أرشفة نهاية المشروع ZIP في الذاكرة عبر `fflate`                                                                           | حجم المشروع الحالي محدود؛ يلغي اعتماد عامل خارجي ويبقي العملية ذرية                                                                                                    | نقل التوليد إلى BullMQ عند تجاوز حدود الذاكرة                  |
| 34  | تصدير التدقيق بسقف 100,000 صف ويسجل `audit.exported`                                                                      | يمنع استنزاف الذاكرة ويحفظ أثر التصدير نفسه                                                                                                                            | تصدير غير متزامن مع رابط تنزيل موقّع                           |
| 35  | فحص magic bytes داخلي في `FilesService`                                                                                   | يرفض التنفيذيات وعدم تطابق النوع قبل `markFileScanResult` بلا اعتماد خارجي                                                                                             | ✅ منفذ؛ R-02 مُعالج بالحجر الصحي في المخزن                    |
| 36  | النشر عبر Docker Compose + Caddy + صور GHCR                                                                               | يطابق AGENTS.md (خادم واحد أولًا) ويبقي Kubernetes خيارًا لاحقًا                                                                                                       | نقل إلى Kubernetes عند تعدد العقد                              |
| 37  | اختبار الحمل بسكربت Node بلا اعتماديات                                                                                    | يعمل في CI/staging دون تثبيت k6/artillery؛ يقيس p50/p95/p99 ويفشل على العتبة                                                                                           | اعتماد k6 عند الحاجة لسيناريوهات معقدة                         |
| 38  | throttling عالمي عبر `@nestjs/throttler` + Redis                                                                          | يلبي AGENTS.md 7.3 ويوحد العدادات بين نسخ API؛ fallback داخلي عند عطل Redis                                                                                            | إلزام Redis في الإنتاج عبر مخطط البيئة                         |
| 39  | استثناء `/api/auth` من throttling العام                                                                                   | Better Auth يطبق حدودًا أشد لكل مسار (5/د للدخول وTOTP)؛ تجنب العد المزدوج                                                                                             | توحيد الحدود في طبقة واحدة عند توفر واجهة                      |
| 40  | حجر صحي فعلي: رفع إلى `quarantine/` ثم نقل بعد `clean`                                                                    | يمنع أن يكون الملف المصاب قابلًا للقراءة من مسار التنزيل أو المعالجة                                                                                                   | إبقاء الملفات المصابة معزولة وحذفها بمهمة دورية                |
| 41  | التقرير اليومي يعيد استخدام صلاحيات `site_visit:*`                                                                        | التقرير امتداد لزيارة الموقع، وتجنّب توسيع مصفوفة الصلاحيات قبل مراجعة العميل                                                                                          | إضافة `daily_report:read/create/update` مستقلة                 |
| 42  | تعريفات G02: `plansRejected` على مستوى الوثيقة، و`plansAwaitingRevision` على النسخة الحالية فقط                           | يمنع ازدواج عدّ المخطط نفسه عند تعدد الرفض، ويميّز المنتظر فعليًا عن تاريخ الرفض                                                                                       | إعادة التعريف بعد مراجعة العميل                                |
| 43  | التحفظة مرتبطة بشركة مسؤولة عبر `snags.stakeholder_id`                                                                    | يلبي المؤشر 45 دون افتراض ربط عبر `lots → contracts` غير موجود بعد                                                                                                     | ربط التحفظة بالعقد/الحصة عند توفر النموذج المالي               |
| 44  | Essais يعيد استخدام صلاحيات `quality_check:*` ويمنع حذف غير `pending`                                                     | الاختبار جزء من الجودة، والحذف بعد النتيجة يمحو دليلًا                                                                                                                 | إضافة `lab_test:*` وقفل تعديل النتيجة بعد الاعتماد             |
| 45  | تحسينات P4 المتبقية (prévu/réalisé، MP4، BVH، WebXR، Potree) نطاق تالٍ صريح بعد P6                                        | نواة P4 مكتملة؛ الإعلان يحفظ صدق الترويسة ويدخل البنود في جلسة المصادقة المنظمة بدل تركها نصًا عائمًا                                                                  | إلزامها قبل الاستلام إذا طلب العميل المواصفة الأصلية كاملة     |
| 46  | إضافات P5 الإنتاجية (ساق التوصية في E2E، pgvector/BM25، واتساب Meta، التجربة الميدانية) نطاق تالٍ تعتمد على بيانات العميل | نواة P5 (AI + محمول + مزامنة) مكتملة؛ البنود الأربعة تحتاج مزودًا أو جهازًا أو سيناريو اعتماد لا يتوفر محليًا                                                          | إلزامها قبل الاستلام إذا طلب العميل تغطية المواصفة كاملة فورًا |

## عقبات

- **Docker غير متاح محليًا** → لا يمكن تشغيل PgBouncer أو PostgreSQL 18 أو PostGIS أو MinIO أو ClamAV محليًا؛ CI هو المرجع.
- **بيانات العميل الناقصة**: اسم المنصة التجاري، الشعار، النطاق، مزود LLM، متطلبات إقامة البيانات (القسم 1.3 من `AGENTS.md`). استُخدمت أسماء محايدة (`P01 Platform`, `P01 Platform Test`) قابلة للتغيير عبر متغيرات البيئة.
- **`nestjs-zod` غير متوافق مع NestJS 12** → استُخدم `ZodValidationPipe` مخصص يعيد أخطاء zod 4 بتنسيق موحد.
- **تحميل Playwright يحتاج تعطيل تحقق TLS مؤقتًا** → `NODE_TLS_REJECT_UNAUTHORIZED=0` بسبب شهادة وسيطة موقعة ذاتيًا في بيئة التطوير؛ لا يُستخدم في CI.
- **لا مستودع Git بعيد ولا `gh` CLI** → CI لم يعمل بعد، وكل التحقق محلي.
- **لا محاكي Android/iOS ولا جهاز حقيقي** → التحقق من المحمول يقتصر على الاختبارات وبناء Expo Web.
- **لا Redis محليًا** → طابور IFC غير قابل للتشغيل محليًا (حُدّث 2026-12-22: `ffmpeg` 9.1 متاح محليًا وأُنجز فيديو MP4 — انظر القسم الأخير).
- **بيئة الجلسة الحالية (Linux) تحمل `node_modules` مثبّتة لـWindows** → لا يوجد ربط `@rolldown/binding-linux-x64-gnu` ولا PostgreSQL محلي، لذا تعذّر تشغيل `pnpm test` الكامل؛ أُضيف ربط Linux يدويًا داخل `node_modules` (خارج Git) لتشغيل اختبارات الوحدة، وتبقى اختبارات التكامل/الـSSE على CI.

## ما أُنجز في P4 (BIM و3D/4D)

1. ✅ حزمة `@p01/bim`: محلل IFC (`web-ifc` 0.0.79) يستخرج المخطط، المشروع، المباني، الطوابق، العناصر، الحدود الهندسية، QTO والخصائص؛ كشف تصادمات AABB؛ تلخيص سحابات XYZ/PTS؛ توليد رسوم تقدم GIF (`gifenc`)؛ 10 اختبارات ناجحة.
2. ✅ مخطط قاعدة البيانات: `bim_models`, `bim_elements`, `bim_element_links`, `bim_clashes`, `bim_point_clouds`, `bim_progress_renders` مع RLS وgrants (هجرة 0007).
3. ✅ خدمات النطاق: استيراد النموذج ومعالجة العناصر، كتالوج النماذج، QTO، روابط 4D والخط الزمني، كشف التصادمات وتحديثها، تحويل التصادم إلى تحفظة، سحابات نقطية، رسوم تقدم، وحذف ناعم — 60 اختبار تكامل ناجحًا.
4. ✅ واجهات API: `/bim/models`, `/bim/elements`, `/bim/element-links`, `/bim/4d/timeline`, `/bim/clashes`, `/bim/point-clouds`, `/bim/progress-renders`, `/bim/quantities` مع صلاحيات `bim:read`/`bim:manage` وتنزيلات موقعة — 8 اختبارات HTTP ناجحة.
5. ✅ لوحتا G03 وG10: `GET /dashboard/technical` و`GET /dashboard/bim` مع تعريفات موثقة في `docs/kpi-definitions.md`.
6. ✅ واجهة BIM بسبعة تبويبات: نظرة عامة، النماذج، العارض ثلاثي الأبعاد (three + web-ifc)، تخطيط 4D، التصادمات، السحابات النقطية، الكميات؛ مع حالات loading/empty/error وترجمة ar/fr/en وRTL.
7. ✅ E2E لرحلة P4: استيراد نموذجين IFC، كشف تصادم، إنشاء تحفظة، العارض، QTO، سحابة نقطية، ولقطات حية في `docs/screenshots/`.
8. ✅ قرارات معمارية: ADR-0011 (web-ifc/three دون Fragments، وGIF مؤقت لـ4D)، ADR-0012 (كشف AABB).
9. ✅ التحقق النهائي: `pnpm lint` + `pnpm typecheck` + `pnpm test` + `pnpm build` + `pnpm format:check` خضراء، و5/5 اختبارات E2E (P1–P4 + a11y) ناجحة، وإصلاح تحميل WASM في العارض (`SetWasmPath('/wasm/', true)`).
10. ✅ الـcommits: `e645e56` (حزمة BIM)، `e0d8e2d` (قاعدة البيانات)، `ffd9d0c` (API)، `1516ffd` (الواجهة)، `5f4ee00` (التوثيق وE2E).

## ما تبقى لإغلاق P4

1. ⏳ تشغيل CI فعليًا (Postgres 18 + PgBouncer + بوابات الأمان) — لا مستودع بعيد بعد.
2. ⏳ قياس أداء نموذج IFC أكبر من 100MB، ونقل التحليل إلى BullMQ عند الحاجة (ADR-0011).
3. ✅ استبدال GIF بـMP4 — أُنجز 2026-12-22 (ffmpeg/H.264 مع بديل GIF؛ انظر القسم الأخير).
4. ⏳ ترقية كشف التصادمات إلى تقاطع مثلثات/BVH أو IfcOpenShell خلف نفس العقد (ADR-0012).
5. ✅ مقارنة prévu/réalisé (المستوى الزمني/التخطيطي) — أُنجزت 2026-12-22 (انظر القسم الأخير)؛ يبقى **المقارنة البصرية المعتمدة على مسح Potree/الموقع**، وجولة WebXR، وPotree للمسح النقطي ضمن نطاق تالٍ ينتظر بيانات المسح وقرار العميل (القرار 45).
6. ✅ بث SSE للوحات (مؤجل من P2/P3) — نُفذ في 2026-11-18.

## ما أُنجز في P5 (الذكاء الاصطناعي وWhatsApp)

1. ✅ حزمة `@p01/ai`: تجريد مزود LLM، تقسيم الوثائق، `HashingEmbedder` الحتمي ومزود تضمين متوافق مع OpenAI، إجابات استخراجية بمصادر، ترتيب هجين (FTS + جيب التمام)، وسجل أدوات MCP للقراءة فقط — 18 اختبار وحدة ناجحًا.
2. ✅ مخطط قاعدة البيانات (هجرة 0008): `ai_conversations`, `ai_messages`, `ai_document_chunks`, `ai_ingestion_jobs`, `ai_recommendations`, `whatsapp_configs`, `whatsapp_messages` مع RLS وFORCE وسياسات tenant، وفهرس GIN للبحث النصي، ودالتا `SECURITY DEFINER` لحل المستأجر والمرسل في webhook واتساب.
3. ✅ خدمات النطاق: محادثات، فهرسة النسخ، استرجاع هجين، توصيات G09، لوحة الذكاء الاصطناعي، إعداد واتساب المشفر، سجل الرسائل، وحل المستأجر/المرسل — 15 اختبار تكامل ناجحًا.
4. ✅ واجهات API: `POST /ai/ask`, `/ai/conversations`, `/ai/ingest`, `GET /ai/ingestion`, `/ai/recommendations`, `/ai/dashboard`, `/ai/mcp`, وإعداد/إرسال/سجل واتساب، وwebhook موقّع — 7 اختبارات HTTP ناجحة (المجموع 75/75).
5. ✅ أمان واتساب: تحقق `X-Hub-Signature-256` بـHMAC، رفض مغلق عند غياب الأسرار، تشفير رمز الوصول، عدم إرجاعه من API، ومعالجة idempotent للرسائل الواردة.
6. ✅ واجهة المساعد بخمسة تبويبات: نظرة عامة G09 والتوصيات، المحادثة مع المصادر واستدعاءات الأدوات، قاعدة المعارف ومهام الفهرسة، كتالوج MCP، وإعداد واتساب (لمشرفي الشركة فقط)؛ مع حالات loading/empty/error وترجمة ar/fr/en وRTL.
7. ✅ E2E لقطات P5: `e2e/p5-screenshots.spec.ts` — 5 لقطات في `docs/screenshots/13..17`.
8. ✅ قرارات معمارية: ADR-0013 (تضمينات jsonb + FTS مؤقتًا بدل pgvector)، ADR-0014 (معالجة webhook متزامنة وحل المستأجر بدالة DEFINER)، ADR-0015 (مزود استخراجي احتياطي عند غياب اعتماد LLM).

## ما أُنجز في P5 — تطبيق المحمول والمزامنة دون اتصال

1. ✅ طبقة المزامنة المشتركة: `packages/shared/src/sync.ts` (كتالوج الكيانات، صلاحيات القراءة/الإنشاء/التعديل، الحقول القابلة للتعديل، `mergeSyncValues`، مقارنة القيم، مراجع العرض) و`packages/schemas/src/sync.ts` (عمليات الدفع والسحب، مخطط حالة التحفظة للمزامنة) — 8 اختبارات وحدة.
2. ✅ هجرة 0010: جدول `videos` (سد فجوة الكيانات الـ45)، وجدول `sync_operations` كسجل idempotency append-only، وتريغر `app.touch_updated_at()` عام، مع RLS وFORCE وgrants وفهارس تبدأ بـ`tenant_id`؛ اختبار ثابت يتحقق أن كل جدول فيه `updated_at` يملك التريغر.
3. ✅ خدمة المزامنة في `@p01/db`: سحب تدريجي بمؤشر `updated_at` وسقف 5000 لكل كيان، دفع idempotent بمعرّفات يولّدها العميل، دمج مرجعي من الخادم على مستوى الحقل مع إرجاع التعارضات، قواعد انتقال التحفظة وإثبات الرفع، والتحقق من أب الوسائط — 6 اختبارات تكامل جديدة (المجموع 108 ناجحًا).
4. ✅ API: `GET /sync/pull` و`POST /sync/push` مع حراسات صلاحيات خشنة وتحقق دقيق داخل الخدمة، وإضافة إضافة `bearer()` إلى Better Auth لدعم رمز الجلسة على المحمول — 6 اختبارات HTTP ناجحة.
5. ✅ حزمة `@p01/offline`: `OfflineSyncClient` (سجلات محلية متفائلة، صندوق صادر، مؤشر سحب، تاريخ تعارضات، إعادة محاولة أسّية، احتفاظ بالعمليات المرفوضة)، `OfflineStore` و`MemoryOfflineStore`، و`HttpSyncTransport` — 12 اختبار وحدة.
6. ✅ تطبيق Expo SDK 58: مصادقة ثنائية ورمز جلسة في SecureStore، مساحة عمل (شركة/مشروع/سياق ميداني)، i18n ثلاثي مع RTL، سمة فاتحة/داكنة، SQLite مشفرة بـSQLCipher لكل مشروع، وطبقة API.
7. ✅ الوظائف الميدانية العشرون: اختيار المشروع/المبنى/الطابق/المحل، المخططات (تنزيل وفتح ومشاركة وحذف)، معاينة BIM ثلاثية الأبعاد (AABB)، التقاط صور/فيديو مع GPS، الملاحظات، الإملاء الصوتي، التحفظات مع تعيين المسؤول والمهلة وإثبات الرفع، التخطيط، الضوابط، البطاقات التقنية، محاضر الاجتماعات، الإبلاغ عن تأخير، المزامنة، وتقرير زيارة PDF.
8. ✅ شاشات مخصصة: المشاريع، واجهة المشروع، الكيانات العامة (قائمة/إنشاء/تفاصيل)، الهيكل، المخططات، التخطيط، التأخير، الالتقاط، BIM، التقرير، المزامنة، والإعدادات — كلها بحالات loading/empty/error وترجمة ar/fr/en.
9. ✅ التحقق: `pnpm lint && pnpm typecheck && pnpm test && pnpm build` خضراء، وتصدير Expo Web ناجح (`expo export --platform web`) بعد ضبط Metro لـpnpm وWASM.
10. ✅ قرار معماري: ADR-0017 (مصادقة المحمول عبر bearer، دمج المزامنة المرجعي، SQLCipher).

## ما تبقى لإغلاق P5

1. ✅ تطبيق Expo/React Native: الوظائف العشرون، العمل دون اتصال، طابور الوسائط، ومعالجة التعارضات — منفذ ومُتحقق منه بالاختبارات وبناء الويب؛ لم يُشغَّل على جهاز Android/iOS لعدم توفر محاكي محلي.
2. ⏳ E2E رحلة P5 الكاملة (سؤال→استشهاد→فهرسة→توصية) خارج لقطات الشاشة — **نطاق تالٍ معلن (القرار 46)**؛ الجزء المُختبر حاليًا يغطي السؤال والاستشهاد والفهرسة، وساق «التوصية» ينتظر سيناريو عميل.
3. ⏳ pgvector وبحث BM25 عبر ParadeDB عند توفرهما في بيئة الإنتاج (ADR-0013) — **إضافة إنتاجية مؤجلة (القرار 46)**؛ المسار الحالي يعمل بـFTS/JSONB.
4. ✅ استخراج نص PDF/Office للفهرسة (unpdf/fflate/exceljs + إصلاح ترتيب العربية + رموز فشل صريحة) — ADR-0019؛ ⏳ OCR للممسوحات الضوئية **إضافة إنتاجية مؤجلة (القرار 46)** بانتظار نصوص/عينات عميل.
5. ⏳ تكامل WhatsApp حقيقي ببيانات Meta (القالب والرقم) — **إضافة إنتاجية مؤجلة (القرار 46)**؛ الاختبارات تستخدم Graph API وهميًا حتى توفر اعتماد Meta.
6. ✅ تضمين خط IBM Plex Sans Arabic محليًا (أربعة أوزان + ترخيص OFL) عبر `expo-font`؛ ⏳ التجربة الميدانية على جهاز Android/iOS حقيقي **إضافة إنتاجية مؤجلة (القرار 46)** لعدم توفر جهاز/محاكي محليًا.

## ما أُنجز في P6 (الاستلام والاستغلال والمكتبة والإدارة)

1. ✅ مخطط قاعدة البيانات (هجرة 0009): `acceptances`, `acceptance_snags`, `warranties`, `maintenance_interventions`, `library_resources` (نطاق مشروع) و`api_keys` (نطاق شركة) مع RLS وFORCE وسياسات tenant وproject، وفهارس تبدأ بـ`tenant_id`، وقيود تفرد مرجعية لكل مشروع.
2. ✅ خدمات النطاق: استلامات مع ربط التحفظات وتاريخ فعلي تلقائي عند الحالة النهائية، ضمانات، صيانة وقائية/تصحيحية مع طوابع الإنجاز، مكتبة تقنية بفلاتر وتصنيفات، جواز مبنى مجمّع، ومفاتيح API بتجزئة SHA-256 وإبطال نهائي مع مصادقة فعلية عبر `Authorization: Bearer` أو `X-API-Key` وتقييد بالنطاقات والشركة — 20 اختبار تكامل.
3. ✅ واجهات API: `/acceptances` (+snags)، `/warranties`، `/maintenance`، `/library`، `/passport`، و`/api-keys` (+revoke) مع حراسات الصلاحيات — 11 اختبار HTTP، وOpenAPI مُحدَّث (148 مسارًا).
4. ✅ صلاحيات جديدة: `reception:read/manage`, `maintenance:read/manage`, `library:read/manage`, `admin:manage` مع منح الأدوار النظامية الافتراضية.
5. ✅ واجهة الويب: صفحة الاستلام بتبويبات (استلامات/ضمانات/جواز المبنى) وبطاقات KPI، صفحة الاستغلال والصيانة (تدخلات/معدات)، صفحة المكتبة التقنية بفلاتر اللغة والفئة والحالة، وبطاقة مفاتيح API داخل إعدادات المشروع — كلها بحالات loading/empty/error وترجمة ar/fr/en وRTL.
6. ✅ تنقل: تفعيل `library` و`reception` وإضافة `operations` مع فلترة بالصلاحيات.
7. ✅ E2E: `e2e/p6-journey.spec.ts` — إنشاء مشروع ثم استلام نهائي ناجح ← ضمان ← جواز مبنى ← صيانة وقائية ← مورد مكتبة ← إنشاء مفتاح API وإبطاله، مع 6 لقطات (`docs/screenshots/18..23`).
8. ✅ التحقق الكامل: `pnpm lint && pnpm typecheck && pnpm test && pnpm build` ناجح على مستوى المستودع.
9. ✅ قرار معماري: ADR-0016 (مصادقة مفاتيح API عبر دالة DEFINER وتقييدها بنطاقات الصلاحيات).

## ما أُنجز في P6 — بقايا الأرشفة والإدارة والتحصين (2026-11-16)

1. ✅ هجرة 0011: قيم `recolement` و`doe` في تعداد نوع الوثيقة، وتحديث كتالوج التصدير وi18n في ar/fr/en.
2. ✅ حزمة أرشفة نهاية المشروع: `GET /archive` يبني ZIP في الذاكرة عبر `fflate` ويحتوي `manifest.json` و`index.html` و`doe.pdf` و`documents/<code>/<revision>-<filename>`، مع قائمة `skipped` للوثائق بلا نسخة حالية أو غير نظيفة؛ و`GET /archive/doe` لملف DOE PDF بلغة `ar|fr|en`. الصلاحيات: `document:read` + `reception:read` للأرشيف، و`reception:read` لـDOE. تسجيل `archive.generated`/`doe.generated` في التدقيق و`Cache-Control: private, no-store`.
3. ✅ واجهة إدارة الشركة `/t/[tenantSlug]/admin`: حالة النظام، عدادات المستأجر، سياسة النسخ الاحتياطي (pgBackRest، RPO 15 د/RTO 4 س)، تكامل WhatsApp، مفاتيح API، وتصدير التدقيق JSONL/CSV. محمية بـ`admin:manage`، وقسم التدقيق بـ`audit:read`، وتكامل WhatsApp بـ`tenant:update`.
4. ✅ أزرار تنزيل الأرشيف وDOE في صفحة الاستلام (`ArchiveActions`).
5. ✅ إصلاح كشف الكلمات المفتاحية العربية في المساعد: lookarounds يونيكود بدل `\b`، مع بادئة «ال» الاختيارية — سؤال «ما هي التحفظات المفتوحة في المشروع؟» يستدعي `list_snags` ويعيد استشهادات بالمرجع.
6. ✅ E2E رحلة P5: `e2e/p5-journey.spec.ts` — إنشاء مشروع، تحفظة، رفع وثيقة نصية وفهرستها، سؤال فرنسي بإجابة موثقة (350 kg/m³)، سؤال عربي عن التحفظات، وكتالوج أدوات MCP — 33 ثانية وناجح.
7. ✅ التحصين النهائي: `docs/security-review.md` (ASVS 4.0.3 Level 2 + 11 خطرًا متبقيًا)، 7 runbooks (استعادة كاملة/جدول، حادث أمني، تدوير أسرار، توسعة تخزين، حمل، نشر)، `scripts/load-test.mjs`، صور Docker للـAPI/Web/Postgres، `docker-compose.prod.yml`، Caddyfile، وإعداد pgBackRest.
8. ✅ CI: وظيفة `images` تبني صور API/Web، تفحصها بـTrivy (HIGH/CRITICAL)، وتدفعها إلى GHCR على `main` فقط.
9. ✅ OpenAPI أُعيد توليده (+80 سطرًا لمسارات الأرشيف/الإدارة).
10. ✅ فحص magic bytes للملفات: `inspectFileSignature` يرفض التنفيذيات (MZ/ELF/Mach-O/shebang) وعدم تطابق العائلة الثنائية (PDF/صور/ZIP/Office/فيديو/صوت/IFC) مع النوع المعلن أو الامتداد، ويسجل `FILE_TYPE_MISMATCH` ويضع الملف في `failed` قبل الفحص. 10 اختبارات وحدة + اختبار تكامل رفع.
11. ✅ R-03 throttling: `ThrottlerGuard` عالمي عبر `APP_GUARD`، تخزين Redis Lua مع fallback داخلي، حدود أشد للمساعد/الملفات/الأرشيف/التصدير/تصدير التدقيق/WhatsApp/المزامنة، استثناء `/api/auth`، إضافة خدمة Redis إلى `docker-compose.prod.yml`، واختبار 429 يثبت `RATE_LIMITED` و`Retry-After`.
12. ✅ R-02 حجر صحي فعلي: الرفع يوقّع مفتاح `tenant/{tenantId}/quarantine/...`، والفحص والتحقق من البصمة يحدثان قبل النقل إلى `tenant/{tenantId}/project/{projectId}/files/...` عبر `StorageService.moveObject`؛ الملفات المصابة أو الفاشلة تبقى معزولة بلا رابط تنزيل، مع اختبار تكامل يثبت غياب الكائن النهائي قبل `clean`.

## ما أُنجز بعد P6 — التقرير اليومي للأشغال (2026-11-17)

1. ✅ مخطط قاعدة البيانات (هجرة 0012): جدول `daily_reports` بنطاق مشروع، حالة `draft|submitted|approved`، تاريخ يومي فريد لكل مشروع (مع الحذف الناعم)، عدّادا العمال والمعدات، حرارة `NUMERIC(5,2)` بين -80 و80، حقول الأشغال والحوادث والتوريدات والملاحظات، `prepared_by`، تدقيق كامل، RLS/FORCE وسياسات tenant+project، وgrants وتريغر `set_updated_at`.
2. ✅ مخططات zod: `createDailyReportSchema` (تاريخ `YYYY-MM-DD` صالح تقويميًا، عدّادات 0..100000، حرارة -80..80)، `updateDailyReportSchema` (يتطلب حقلًا واحدًا على الأقل ويشمل الحالة)، `listDailyReportsQuerySchema` (حالة/من/إلى/بحث)، ومعرّف المسار.
3. ✅ خدمات النطاق في `@p01/db`: إنشاء يبدأ دائمًا `draft` و`preparedBy = المنشئ`، قائمة مفلترة، قراءة، تعديل مع منع تعديل المحتوى بعد الاعتماد (`DAILY_REPORT_LOCKED`)، انتقالات صارمة (`draft→submitted→approved` مع إرجاع `submitted→draft`)، حذف ناعم للمسودات فقط، وتدقيق `daily_report.created/updated/deleted`، وترجمة قيد التاريخ المكرر إلى `DAILY_REPORT_DATE_TAKEN`.
4. ✅ API: `/api/v1/tenants/:tenantId/projects/:projectId/daily-reports` (GET/POST/GET:id/PATCH:id/DELETE:id) بصلاحيات `site_visit:read/create/update`، وتسجيلها في `ApiModule` وتصديرها في OpenAPI.
5. ✅ واجهة الويب: تبويب «التقارير اليومية» داخل صفحة التقارير، مع فلاتر البحث والحالة، جدول بالموارد والحالة، نموذج إنشاء/تعديل، نافذة تفاصيل، أزرار إرسال/اعتماد/إرجاع، وحذف مؤكد للمسودات فقط، وترجمة ar/fr/en وRTL.
6. ✅ i18n: namespace `dailyReports` كامل + `reports.tabs.daily` + رموز أخطاء `DAILY_REPORT_*` في اللغات الثلاث.
7. ✅ الاختبارات: 10 اختبارات تكامل API تغطي الإنشاء، تفرد التاريخ، التحقق من المدخلات، الفلاتر، التعديل، دورة الحالة الكاملة، قفل المعتمد، حذف المسودة وإعادة استخدام التاريخ، المصادقة، وعزل المستأجرين.
8. ✅ إصلاح `openapi:export`: البناء عبر `nest build` ثم تشغيل الملف المترجم، لأن `tsx` لا يصدر `emitDecoratorMetadata` المطلوب لحقن `ThrottlerGuard` العالمي.
9. ✅ التحقق الكامل: `pnpm lint && pnpm typecheck && pnpm test && pnpm build` بعد إضافة التقرير اليومي.

## ما أُنجز بعد P6 — تحديث لوحات القيادة الحيّ عبر SSE (2026-11-18)

1. ✅ مصدر التغيير: سجل التدقيق (`audit_log`) هو قناة التغيير الموحّدة بدل استقصاء كل جدول؛ خدمة `listDashboardChanges` في `@p01/db` تقرأ الإدخالات بعد مؤشر مركّب `(created_at, id)` وتُعيد أنواع الموارد المتغيرة.
2. ✅ خرائط الأقسام: `resolveDashboardSections` تربط نوع المورد بأقسام اللوحات (field: التخطيط/التحفظات/الزيارات/الملاحظات/الجودة/التقرير اليومي/الصور/الفيديو؛ finance: الكميات/الشهادات/الكشوف/الفواتير/الدفعات/العقود/الغرامات/المحتجزات؛ resources: المواد/المخزون/المعدات/العمالة)؛ تغيير المشروع نفسه يحدّث الأقسام الثلاثة، ولوحة G01 تُحدّث عند مواردها السبعة فقط.
3. ✅ بث SSE: `dashboardStream()` يستقصي كل 5 ثوانٍ مع نبضة كل 15 ثانية ونافذة أولية ثانية واحدة ودفعة 200 صف (سقف 500)، ويبث إطارًا واحدًا `{ type: 'dashboard', data: { scope, sections, revision, at } }` عند وجود تغيير، دون تكرار الإطارات عند غياب التغييرات.
4. ✅ نقاط النهاية: `GET /api/v1/tenants/:tenantId/dashboard/stream` (G01) و`GET /api/v1/tenants/:tenantId/projects/:projectId/dashboard/stream` (G04/G07/G08) بصلاحية `project:read`؛ المشروع يُتحقق عبر RLS قبل بدء البث فيُعاد 404 طبيعي بدل اتصال مفتوح يفشل لاحقًا، والبث على مستوى الشركة يستبعد تغييرات المشاريع غير المتاحة للمستخدم عبر `exists` خاضع لـRLS.
5. ✅ الويب: `useDashboardStream()` يفتح `EventSource` بكوكي الجلسة ويُبطل مفاتيح TanStack Query المذكورة فقط (`generalDashboard` أو `fieldDashboard`/`financeDashboard`/`resourcesDashboard`)، فتُحدَّث البطاقات والمخططات دون إعادة تحميل الصفحة، والاستعلامات غير المعروضة لا تُعاد جلبًا.
6. ✅ الاختبارات: 3 اختبارات تكامل API (تحديث قسم field بعد نشاط تخطيط، تحديث G01 بعد تعديل مشروع، عزل مستأجر/مشروع/زائر) + 4 اختبارات وحدة لخريطة الأقسام.
7. ✅ التحقق الكامل: `pnpm lint && pnpm typecheck && pnpm test && pnpm build` بعد إضافة البث.

## ما أُنجز بعد P6 — جاهزية عرض PDF في صورة الإنتاج (2026-11-18)

1. ✅ صورة API تُثبّت الآن Chromium المطابق لـPlaywright 1.65 عبر `playwright install --with-deps chromium` مع `PLAYWRIGHT_BROWSERS_PATH=/ms-playwright` وصلاحيات قراءة/تنفيذ للمستخدم غير الجذري `node`.
2. ✅ خطوط عربية في الصورة: `fonts-noto-core` (Noto Sans/Naskh Arabic) و`fonts-noto-color-emoji` و`fonts-liberation`، مع إضافة `'Noto Sans Arabic'` إلى احتياطي خطوط قوالب DOE/الأرشيف لتظهر العربية بلا مربعات.
3. ✅ Playwright 1.65 يعطّل صندوق Chromium افتراضيًا ويضيف `--disable-dev-shm-usage`، لذا لا حاجة لخيارات إضافية في `PdfRenderer`؛ يبقى التحقق النهائي معلّقًا على بناء الصورة في CI (لا Docker محليًا).

## ما أُنجز بعد P6 — إزالة تحذير سكربت السمة (2026-11-18)

1. ✅ نُقل `ThemeScript` إلى `<head>` وأصبح يُحقن عبر `useServerInsertedHTML` من مكوّن عميل، فلا يُنشئ React عنصر `<script>` أثناء التنقلات من جهة العميل ولا يظهر تحذير «Encountered a script tag» في التطوير.
2. ✅ التحقق: الصفحة العامة تُصدر السكربت داخل `<head>`، وتفضيل `dark` يُطبَّق قبل الرسم، ووحدة التحكم خالية من التحذيرات (فحص Playwright مباشر).

## ما أُنجز بعد P6 — تغطية إمكانية الوصول للصفحات الداخلية (2026-11-18)

1. ✅ اختبار axe جديد `e2e/a11y-internal.spec.ts` يغطي قائمة المشاريع، لوحة قيادة المشروع، هيكل المشروع، والوثائق — في الوضعين الفاتح والداكن بوسوم WCAG 2.0/2.1/2.2 AA — ويفشل على أي مخالفة serious/critical.
2. ✅ إصلاح `label-content-name-mismatch`: أسماء أزرار مبدّل المشروع ومبدّل الشركة تتضمن اسم العنصر الظاهر، وزر البحث الشامل يعتمد نصه الظاهر بدل `aria-label` منفصل.
3. ✅ إصلاح التباين: توكنات `info`/`success`/`destructive` أصبحت أغمق في الوضع الفاتح (≥ 4.5:1 على خلفيات الشارات)، و`destructive` في الداكن أصبح أفتح مع نص داكن متوافق (4.72 للشارة و6.18 لنص الزر).
4. ✅ النتيجة: الاختباران يمران (فاتح وداكن) على الصفحات الأربع.

## ما أُنجز بعد P6 — ترقية مخطط Gantt إلى Apache ECharts (2026-11-18)

1. ✅ الحزمة: أُضيف `echarts@6.1.0` إلى `apps/web` باستيرادات معيارية (`CustomChart`, `GridComponent`, `TooltipComponent`, `DataZoomComponent`, `CanvasRenderer`)؛ الحزمة الناتجة لمسار التخطيط 529KB خام / 175KB مضغوطة، ولا تدخل الحزمة الأولى للموقع.
2. ✅ المكوّن `apps/web/src/components/p3/gantt.tsx`: سلسلة `custom` للأشرطة (خلفية + تقدم + معيّنات المعالم) وسلسلة ثانية لخط «اليوم»، محور زمني علوي، تكبير بعجلة الفأرة مع Shift، وشريط تصغير عند تجاوز 12 نشاطًا.
3. ✅ التواريخ: كل حسابات اليوم/الشهر محلية لتطابق علامات ECharts المحلية؛ `dayDiff` يطبّع الأجزاء المحلية عبر UTC لتفادي التوقيت الصيفي؛ عند تجاوز 90 يومًا يُثبَّت النطاق على حدود الأشهر وتُخفى العلامات غير الشهرية لمنع تكرار التسميات.
4. ✅ التصميم وRTL: الألوان تُقرأ من توكنات CSS وتُعاد عند تبديل الوضع الداكن/الفاتح أو تفضيل النظام، والحاوية `dir="ltr"` للزمن بينما الصفحة والتسميات RTL؛ الخط يتبع خط الصفحة.
5. ✅ إمكانية الوصول: الحاوية `aria-hidden` وجدول `sr-only` كامل (الاسم/البداية/النهاية/التقدم)، وتعطيل الحركة عند `prefers-reduced-motion`.
6. ✅ التحقق: `pnpm --filter @p01/web typecheck` و`lint` و`build` ناجحة؛ اختبار Playwright مؤقت أثبت رسم الـcanvas، وجود الجدول البديل، غياب مخالفات axe الخطيرة في الوضعين، وعدم وجود أخطاء console — ثم حُذف الاختبار المؤقت وأُزيلت أنشطة العرض التجريبية.
7. ✅ التوثيق: ADR-0018 يسجل القرار والبدائل وقياس الحزمة، ويُلغي ADR-0010.

## ما أُنجز بعد P6 — استخراج نص PDF وOffice لفهرسة الذكاء الاصطناعي (2026-11-19)

1. ✅ وحدة `apps/api/src/ai/document-text.ts` تستبدل الاستخراج النصي القديم: PDF عبر `unpdf@2.2.1` (PDF.js) بصفحات منفصلة، وDOCX/PPTX عبر `fflate` (فك ZIP وقراءة XML مع الجدولة والفقرات وترتيب الشرائح رقميًا)، وXLSX عبر `exceljs` (ورقة لكل وحدة نصية بعنوان الورقة وصفوف Tab).
2. ✅ إصلاح ترتيب العربية في PDF: الأسطر التي تحتوي أشكالًا عرضية (U+FB50–U+FDFF/U+FE70–U+FEFF) تُعاد إلى الترتيب المنطقي مع إعادة مقاطع الكلمات اللاتينية والأرقام والتواريخ، ثم `NFKC` إلى حروف أساسية؛ النص المنطقي مسبقًا لا يُمس. النتيجة: «تحفظات مفتوحة: 3» تُفهرس صحيحة بدل الكلمات المعكوسة.
3. ✅ رموز أخطاء صريحة: `AI_EXTRACTION_UNSUPPORTED` للصيغ غير المدعومة و`AI_EXTRACTION_FAILED` للملفات التالفة (كلاهما 422)، مع تسجيل الفشل في `ai_ingestion_jobs`؛ الصيغ `.doc/.xls/.ppt` تُرفض برسالة تطلب OOXML، وPDF الممسوح بلا نص يُرجع `AI_CONTENT_EMPTY` مع ذكر OCR.
4. ✅ إصلاح `chunkText`: الكتلة الأخيرة القصيرة التي تشبه عنوانًا لم تعد تُسقط، فلا تخرج مستندات PDF قصيرة بصفر مقاطع (اختبار جديد يثبت ذلك).
5. ✅ الاختبارات: 11 اختبار وحدة في `document-text.test.ts` (نصوص/HTML، PDF من صفحتين مولّد بـPlaywright مع فرنسي وعربي وسطر مختلط وتاريخ، DOCX/PPTX مصنّعان، XLSX، الصيغ القديمة، الحزم التالفة، وعدم المساس بالنص المنطقي) + اختبار تكامل في `p5.test.ts` يرفع PDF ويفهرسه حتى حالة `ready`.
6. ✅ التوثيق: ADR-0019 يسجل القرار والبدائل والحدود (OCR مؤجل، الاستخراج متزامن ومقيّد بالحجم، الأسطر المختلطة قد يختلف ترتيب مقاطعها مع سلامة الكلمات).

## ما أُنجز بعد P6 — تضمين خط IBM Plex Sans Arabic في المحمول (2026-11-19)

1. ✅ أُضيفت أربعة أوزان من IBM Plex Sans Arabic (Regular/Medium/SemiBold/Bold) إلى `apps/mobile/assets/fonts` مع ترخيص OFL، وتُحمَّل عبر `useFonts` من `expo-font` قبل عرض أول شاشة، فلا يظهر نص بخط النظام ثم يُستبدل.
2. ✅ مكوّن `Text`/`TextInput` في `apps/mobile/src/components/text.tsx` يختار القطع المطابق للوزن المطلوب (500/600/700+) ويزيل `fontWeight` بعد اختيار الملف، لأن الجمع بينهما يجعل Android يصنع عرضًا عريضًا ثانيًا غير واضح.
3. ✅ استُبدلت استيرادات `Text`/`TextInput` من `react-native` في 20 ملفًا (كل الشاشات والمكوّنات) بالمكوّنين الجديدين، مع `fonts` في سياق السمة؛ لا نص عربي أو لاتيني يخرج بخط المنصة.
4. ✅ اختبارات جديدة: 5 اختبارات وحدة لخريطة الأوزان والقطع البديل (مجموع المحمول 50 اختبارًا)، وبناء Expo Web يصدّر ملفات TTF الأربعة داخل الحزمة.
5. ✅ التحقق الكامل: `pnpm lint` و`pnpm typecheck` و`pnpm test` و`pnpm build` خضراء على مستوى المستودع.
6. ⏳ لم تُجرَّب الشاشات على جهاز Android/iOS فعلي لعدم توفر محاكي محليًا؛ التحقق الحالي يشمل بناء الويب والاختبارات الثابتة.

## ما أُنجز بعد P6 — لوحة G02 والمؤشر 45 وكيان Essais (2026-11-25)

1. ✅ هجرة 0013: جدول `lab_tests` بنطاق مشروع (`test_type`: concrete/steel/soil/other، `result`: pending/pass/fail، قياسات JSONB، عينة وتواريخ، مختبر اختياري كـ`stakeholder`، شهادة اختيارية كوثيقة، وربط اختياري بمبنى/طابق/منطقة/محل)، وعمود `snags.stakeholder_id` (FK مركّب `(tenant_id, id)` إلى `stakeholders`) — مع RLS/FORCE وسياسات tenant+project وفهارس تبدأ بـ`tenant_id` وتريغر `updated_at`.
2. ✅ خدمات النطاق في `@p01/db`: CRUD كامل للاختبارات مع تحقق المختبر/الشهادة داخل نفس الشركة والمشروع، منع الحذف بعد تسجيل النتيجة (`LAB_TEST_LOCKED`)، وتدقيق `lab_test.created/updated/deleted`؛ وتجميع `snagsByCompany` في لوحة الجودة عبر `INNER JOIN stakeholders` (التحفظات بلا شركة مسؤولة لا تظهر).
3. ✅ لوحة G02 (`getArchitectureDashboard`): المؤشرات 11–20 من جداول حقيقية — `projects.status='design'`، حالات المخططات (`draft|in_review|approved`)، المخططات المرفوضة على مستوى الوثيقة، المنتظرة للتعديل على النسخة الحالية فقط، عدد الإصدارات، المساحة المصممة من محلات المباني ذات مخطط معتمد، تقدم التصميم، والإنذارات (انتظار تعديل + مراجعة أقدم من 14 يومًا).
4. ✅ إصلاح خطأ دقيق في استعلامات `exists` المركّبة: أعمدة الجدول الخارجي تُكتب مؤهلة (`documents.id`, `documents.current_version_id`, `rooms.tenant_id`, `bim_elements.id`) لأن Drizzle يُصدرها غير مؤهلة داخل قالب `sql` فتُحلّ خطأً إلى الجدول الداخلي؛ أُضيف اختبار `linked` لفلتر عناصر BIM يثبت السلوك.
5. ✅ API: `GET /dashboard/architecture` بصلاحية `document:read` (مع `loadProjectRow` للتحقق من صلاحية المشروع)، و`/lab-tests` (GET/POST/GET:id/PATCH:id/DELETE:id) بصلاحيات `quality_check:read/create/update`.
6. ✅ واجهة الويب: بطاقات G02 العشر في صفحة الوثائق (بما فيها تلميح المقام)، تبويبا «الضوابط» و«Essais» في صفحة الجودة مع فلاتر النوع/النتيجة/البحث، نموذج Essais بمحرر قياسات متعدد الأسطر، ومحدد الشركة المسؤولة في نموذج/تفاصيل التحفظة.
7. ✅ i18n: namespaces `architecture` و`labTests` + حقول الشركة المسؤولة في `snags`، بثلاث لغات ar/fr/en وRTL كامل.
8. ✅ الاختبارات: 5 اختبارات تكامل في `packages/db/test/p2-quality.test.ts` (G02 على بيانات معروفة، المؤشر 45، Essais وقفل الحذف، عزل المستأجرين، المساحة المصممة) + 4 اختبارات HTTP في `apps/api/test/ged-field.test.ts` (Essais دورة كاملة وعزل، تجميع التحفظات حسب الشركة في مشروع معزول، G02 مع رفض مستأجر آخر، وربط `linked` في P4).
9. ✅ التوثيق: `docs/kpi-definitions.md` يوثق G02 كاملة والمؤشر 45، ويُسجَّل قرار إعادة استخدام الصلاحيات وربط الشركة المسؤولة (القرارات 41–44).

## ما أُنجز بعد P6 — بث SSE للوحات G05/G06 وG02 (2026-11-26)

1. ✅ توسيع خريطة الأقسام في `resolveDashboardSections`: أُضيف قسمان `quality` و`documents` إلى `DashboardSection` و`PROJECT_SECTIONS`.
   - `quality`: يتغذّى من `quality_check`، `snag`، `stakeholder`، `lot`، `building` (الأخيرة تغيّر تجميعات التحفظات حسب الـlot/المبنى/الشركة دون تغيّر صف التحفظة).
   - `documents`: يتغذّى من `document` و`room` (الأخير يغيّر «المساحات المنجزة تصميمًا» في G02).
2. ✅ الواجهة: `useDashboardStream` يعيد إبطال `qualityDashboard` عند قسم `quality`، و`documentDashboard` و`architectureDashboard` عند قسم `documents`؛ TanStack Query يعيد جلب المعروض فقط.
3. ✅ الصفحات التي تعرض هذه اللوحات تفتح بث المشروع نفسه: الجودة، الملاحظات (تعرض G05)، الوثائق (تعرض G06 وG02)، والتقارير (تعرض G06)، فلا يبقى التحديث رهينًا بوجود صفحة لوحة القيادة مفتوحة.
4. ✅ ADR-0020 يوثّق قرار «`audit_log` كقناة تغيير موحّدة للوحات» ويغطي G01/G04/G07/G08 السابقة والتوسعة الجديدة، مع البدائل والحدود.
5. ✅ الاختبارات: تحديث اختبار وحدة خريطة الأقسام (`packages/db/test/dashboard-stream.test.ts` — 5 اختبارات) وإضافة اختبارَي تكامل HTTP في `apps/api/test/dashboard-stream.test.ts` يثبتان بثّ `"sections":["field","quality"]` بعد إنشاء ضابط جودة و`"sections":["documents"]` بعد إنشاء وثيقة.
6. ✅ التحقق المحلي: `tsc` (db/api/web) وESLint على الملفات المعدّلة واختبار وحدة الخريطة خضراء. اختبارا SSE التكامليان يحتاجان PostgreSQL (غير متاح محليًا؛ يُشغَّلان في CI مع بقية اختبارات التكامل).

## ما أُنجز بعد P6 — مزامنة التقارير اليومية دون اتصال (2026-11-26)

1. ✅ كتالوج المزامنة: `daily_report` أُضيف إلى `SYNC_ENTITIES` و`SYNC_PUSHABLE_ENTITIES` وخرائط الصلاحيات (`site_visit:read/create/update`) و`SYNC_EDITABLE_FIELDS`، مع رمز خطأ جديد `DAILY_REPORT_EXISTS` وترجماته في الواجهة والمحمول.
2. ✅ مخططات zod: `syncOperationSchema` يقبل الآن إنشاء/تعديل التقرير اليومي عبر `createDailyReportSchema`/`updateDailyReportSchema` — تاريخ تقويمي `YYYY-MM-DD`، عدّادات صحيحة، حرارة −80..80، والحالة في مسار التعديل فقط.
3. ✅ خدمة المزامنة في `@p01/db`: الجدول `daily_reports` ضمن `PULL_TABLES`، ومعالِج create/update ينفّذان داخل معاملة المستأجر، يحفظان `created_by/updated_by`، يستخدمان `mergeOperation` لحل التعارض «الخادم مرجع»، يطبّقان انتقالات الحالة (`draft→submitted→approved`) عبر `assertDailyReportTransition`، ويسجّلان `daily_report.created/updated` في `audit_log`. تحقّق من تكرار المعرّف/التاريخ دون إفشاء صفوف مستأجر آخر.
4. ✅ تطبيق المحمول: كيان `dailyReports` في `ENTITY_CONFIGS` مع حقول تاريخ تقويمي وأرقام ونص متعدد الأسطر، ونمطا `dateOnly`/`number` في النموذج مع تحقق محلي، ومدخل «التقارير اليومية» في شبكة الوحدات، وتسميته في شاشة المزامنة، وترجمة كاملة عربي/فرنسي/إنجليزي بلا نص مجمد.
5. ✅ الاختبارات: 3 اختبارات مخططات، وتوسيع اختبارات الكتالوج المشترك، و3 اختبارات وحدة للمحمول (تحويل القيم، استبعاد الحالة من الإنشاء، رفض التاريخ غير الصالح)، و8 اختبارات تكامل في `packages/db/test/sync.test.ts` تغطي الإنشاء غير المتصل، السحب، التكرار، تضارب التاريخ، تعارض الحقول، التحديث الحالي، انتقالات الحالة، ورفض الصلاحية.
6. ✅ التحقق المحلي: `tsc` لكل الحزم والتطبيقات، ESLint وPrettier على الملفات المعدّلة، واختبارات الوحدة (shared 9/9، schemas 3/3، mobile 11/11) خضراء. اختبارات التكامل تحتاج PostgreSQL وتُشغَّل في CI.

## ما أُنجز بعد P6 — تنسيق المستودع و بوابة `format:check` (2026-11-26)

1. ✅ نُسّقت 95 ملفًا بـPrettier مرة واحدة (`pnpm format`)، فصار `pnpm format:check` ناجحًا على المستودع كاملًا.
2. ✅ أُضيفت خطوة `Format check` إلى `.github/workflows/ci.yml` قبل `Lint`، فأي ملف غير منسق يفشل البناء في CI.
3. ✅ صُحّحت ترويسة «الحالة العامة» لتطابق كتلة التحقق: 417 اختبارًا في آخر تشغيل كامل (2026-11-25) بدل الأرقام المتخلفة، مع إفصاح أن اختبارات 2026-11-26 لم تُشغَّل محليًا.
4. ✅ التحقق المحلي: `prettier --check .` و`git diff --check` نظيفان؛ التغييرات تنسيقية فقط ولا تُغيّر المنطق.

## ما أُنجز بعد P6 — مصادقة نطاقي P4/P5 في السجل (2026-11-26، المراجعة السادسة)

1. ✅ سُجّل إعلان تحسينات P4 المتبقية كقرار رقم 45 بدل تركه نصًا في «الخطوة التالية»، ودخل قائمة المصادقة المنظمة.
2. ✅ طُبّق النمط نفسه على P5: الترويسة صارت «النواة ✅ + إضافات الإنتاج ⏳»، وسُجّلت البنود الأربعة المعلّقة (ساق التوصية في E2E، pgvector/BM25، واتساب Meta، التجربة الميدانية) كقرار رقم 46.
3. ✅ حدّثت «الخطوة التالية» لتحيل إلى القرارين 45 و46 بدل الأرقام القديمة 41–44.
4. ⏳ مخزون «مكتوب ولم يُشغَّل» (8 اختبارات مزامنة، اختبارا SSE، بوابة التنسيق) يبقى كما هو؛ أول PR بعد إنشاء المستودع يجب أن يكون تشغيل CI على `main` بلا تغييرات إضافية.
5. ✅ حُضّرت أتمتة R-08: `scripts/restore-drill.mjs` + 4 اختبارات خطة (✅ **4/4 خضراء محليًا** عبر `pnpm test:restore-drill`) + runbook `docs/runbooks/restore-drill.md`، مع `--dry-run` يعمل بلا Docker وخطوة CI `test:restore-drill`؛ التنفيذ الفعلي ينتظر staging وبيانات pgBackRest.

## ما أُنجز بعد P6 — إغلاق ملاحظتي المراجعة السابعة والتدقيق المستقل (2026-11-26)

1. ✅ صُرّح بأن اختبارات خطة الاستعادة الأربعة **خضراء محليًا** (`pnpm test:restore-drill`) وليست مؤجلة إلى CI؛ التنفيذ الفعلي على staging وحده المؤجل.
2. ✅ أُضيف جدول المؤشرات **81–90 (G09)** كاملًا إلى `docs/kpi-definitions.md` من تنفيذ `getAiDashboard` الفعلي، مع المسار `.../ai/dashboard` والصلاحية `ai:use` ومعادلات الدرجات الأربع للمؤشر 90 وملاحظات الدقة. كتالوج التعريفات صار **100/100 مؤشرًا مرقمًا**.
3. ✅ أُنشئت `docs/client-approval-session.md`: جدول اعتماد للقرارات الـ46 مع بديل كل قرار، جدول تعريفات المؤشرات التي تحتاج مصادقة، قائمة البيانات المطلوبة من العميل، ومحضر نتيجة جاهز للتوقيع.
4. ✅ وُثّق الفرق بين «45 كيان مجال» و«73 جدولًا فعليًا» في قسم نموذج البيانات، بناءً على الفحص المستقل للكود.
5. ✅ الفحص المستقل (`CODE_AUDIT_2026-11-26.md`) أكد صحة الادعاءات الجوهرية: لا TODO، لا أسرار مكشوفة، 59 صلاحية، 20 ADR، 14 هجرة، 9 runbooks، و452 استدعاء اختبار موزعة على الخط الزمني المعلن.

## ما أُنجز بعد P6 — تجربة جهاز حقيقي عبر USB (2026-11-26)

1. ✅ ثُبّتت أدوات Android Platform Tools محليًا في `~/Android/platform-tools` مع روابط في `~/.local/bin`، وظهر الجهاز `SM_J400F` (Android 10 / SDK 29) بحالة `device` عبر `adb devices`.
2. ✅ شغّل Metro فعليًا على المنفذ 8081 مع `adb reverse` للمنفذين 8081 و4000، وثُبّت Expo Go من المتجر الرسمي، وافتُح التطبيق عبر `exp://localhost:8081`؛ سجّل logcat `Running "main"` دون أخطاء JS بعد الإصلاحات.
3. ✅ اكتُشف عائق حقيقي أثناء الحزم: `@p01/shared` كان يصدّر `encryption` من الواجهة الجذرية، فيسحب `node:crypto` إلى React Native. فُصل التشفير إلى المسار `@p01/shared/encryption` مع `typesVersions`، وحدّثت وحدة WhatsApp و`encryptedText` والاختبارات؛ الحزمة الآن تُحزم للمحمول بنجاح (25 اختبار shared ✅، typecheck API/DB ✅).
4. ✅ اكتُشف عائق ثانٍ وقت التشغيل: `expo-speech-recognition` ليس مضمّنًا في Expo Go. حُوّل الاستيراد إلى تحميل كسول في `apps/mobile/src/speech.ts` مع رسالة «الإملاء غير متاح» بدل انهيار التطبيق؛ اختبارات المحمول 52/52 ✅ وtypecheck/lint ✅.
5. ⏳ تجربة بصرية كاملة (الخط العربي، التباين تحت الشمس، أهداف اللمس ≥44px) والإملاء الصوتي تحتاجان **development build** لا Expo Go؛ تسجيل الدخول اختُبر لاحقًا على الويب (انظر القسم التالي)، لكن التحقق البصري على الهاتف لم يكتمل لأن الجهاز انقطع عن USB.

## تشغيل المجموعة المحلية الكاملة وحساب ويب جاهز (2026-11-26)

1. ✅ ثُبّت PostgreSQL 18.7 محليًا تحت `/home/haito/pg-local` (تنزيل متوازٍ بـ12 نطاق HTTP لأن مدير الحزم غير متاح)، وفُكّت مكتبات `libpq`، ومُهّئ عنقود المستخدم `/home/haito/pg-data` يعمل على `127.0.0.1:5432`. نجحت `bootstrap` و`migrate` و`seed-permissions` (59 صلاحية) و`seed/dev` (مستأجرا Alpha وBeta).
2. ✅ عُالجت أخطار الحزم الأصلية الناتجة عن نقل `node_modules` من Windows: ثُبّتت نسخ Linux من `@node-rs/argon2` و`@next/swc-linux-x64-gnu` وغيرها داخل `node_modules` فقط (لا تغيير في الكود المصدري). API يعمل على المنفذ 4000 و`/health` يعيد `{"status":"ok","database":"up"}`.
3. ✅ الويب يعمل على المنفذ 3000 ويعرض صفحة `/ar/sign-in` و`/ar/two-factor`؛ عند فتحه بالمتصفح يجب استخدام `localhost` لا `127.0.0.1` لأن Next.js يحظر موارد التطوير من المضيف الآخر في هذه البيئة.
4. ✅ الحساب الجاهز `admin.a@p01.test` مع كلمة المرور من `DEV_SEED_PASSWORD` في `.env`؛ سُجّل TOTP له ومفتاحه محفوظ في `/home/haito/.local/share/p01-dev-totp.txt` بصلاحية 600. تحققت دورة الدخول كاملة بمتصفح فعلي: تسجيل كلمة المرور → تحقق TOTP → مساحة `Alpha Construction`، مع 200 لكل استدعاءات `/api/v1/me` و`tenants` و`projects` و`notifications` و`dashboard/general` وبثَّي SSE، وصفر أخطاء JS.
5. ✅ مترو Expo يعمل على 8081 مع `adb reverse`. أُعيد حزم Android من الصفر بعد إصلاح الاستيراد الكسول: **1562 وحدة بلا تحذيرات routes ولا خطأ `ExpoSpeechRecognition`**؛ التحذيرات والخطأ الذي ظهر في سجل الجلسة القديمة كانا من الحزمة السابقة قبل الإصلاح. الجهاز `SM_J400F` انقطع عن USB قبل الالتقاط البصري النهائي؛ يلزم إعادة توصيله لإكمال هذه الخطوة.
6. ✅ لا توجد تغييرات في الكود المصدري لهذه الجلسة؛ التحديث الوحيد هو هذا القسم في سجل التقدم.

## نموذج BIM كامل لاختبار العارض ثلاثي الأبعاد (2026-11-26)

1. ✅ أُضيفت عينة اختبار حقيقية `packages/bim/test/fixtures/full-building.ifc` (IFC4، 1128 كيانًا، ~56KB): مبنى واحد، ثلاثة طوابق، 48 عنصرًا (18 جدارًا، 12 عمودًا، 3 بلاطات، 3 جسور، 6 أبواب، 6 نوافذ) مع كميات QTO وخصائص مواد وإحداثيات هندسية. العينة للاختبار والتطوير فقط، وليست بيانات إنتاج.
2. ✅ أُضيف اختبار `parses a multi-storey building with meshes, quantities and properties` في `packages/bim/test/ifc.test.ts` يتحقق من المخطط والتسلسل الهرمي وعدد العناصر والكميات والخصائص: 11/11 اختبار حزمة BIM ناجحة.
3. ✅ رُفع النموذج فعليًا إلى مستأجر التطوير `alpha-construction` والمشروع `0045-0045` عبر مسار الرفع العادي (presigned PUT → فحص → `clean` → إنشاء نموذج)، فأصبح `status=ready` بـ48 عنصرًا و3 طوابق، ويمكن فتحه من تبويب «العارض ثلاثي الأبعاد» على `http://localhost:3000/ar/t/alpha-construction/p/01a219c8-0d7c-7410-9a85-06ca87242b9a/bim`.
4. ✅ تحققت من العرض في متصفح فعلي بعد تسجيل الدخول: العنصر `canvas` موجود بأبعاد 1294×518، النموذج المختار «Full Building — 3 storeys» و48 عنصرًا، صفر أخطاء JS، ولقطة شاشة محفوظة في `/tmp/opencode/full-building-viewer.png`.

## التحقق الكامل بعد إضافة النموذج BIM وتجهيز المتصفح والجهاز (2026-11-27)

1. ✅ سلسلة التحقق الكاملة بعد الالتزام `3ee0edb` خضراء محليًا: `pnpm lint` (17/17 مهمة)، `pnpm typecheck` (17/17)، `pnpm test` (15/15 مهمة؛ 20 ملفًا؛ 152/152 اختبارًا)، و`pnpm build` (10/10؛ Next compiles 20 صفحة وتصدير Expo web إلى `dist`).
2. ✅ ثُبّت Chromium الخاص بـPlaywright محليًا عبر `pnpm exec playwright install chromium` (Chrome for Testing 158.0.8127.18)؛ بدونه كانت خمسة اختبارات PDF/DOE تعيد 503 من `PdfRenderer` لغياب المتصفح، لا لخلل في الكود.
3. ✅ أُنشئ رابط محلي `~/.local/bin/pnpm` إلى pnpm 12.18.0 (عبر npx) لأن أمر `pnpm` لم يكن على PATH؛ لا تغيير في الكود.
4. ✅ خطأ Turbopack `Cannot find module '@vercel/turbopack/postcss'` بعد إعادة ربط `node_modules` كان سببه `.next/dev` القديم؛ أُصلح بحذف `apps/web/.next` وإعادة تشغيل `next dev`، ثم صار `/ar/sign-in` يعيد 200. لا تبعية ولا تعديل مصدر جديد.
5. ✅ عند تشغيل Metro، يعيد Expo CLI كتابة `apps/mobile/tsconfig.json` تلقائيًا؛ يُشغَّل دائمًا مع `EXPO_NO_TYPESCRIPT_SETUP=1`، وقد أُعيد الملفان `tsconfig.json` و`expo-env.d.ts` إلى حالة Git النظيفة بعد المحاولة الأولى.
6. ✅ أُعيد حزم Android عبر USB: **1525 وحدة** بلا تحذيرات routes ولا خطأ `ExpoSpeechRecognition`، وُجّه المنفذان 8081 و4000 عبر `adb reverse`، وأُرسل intent فتح `exp://localhost:8081` إلى Expo Go (`host.exp.exponent`).
7. ⏳ اكتمال التحقق البصري على الجهاز ما زال متوقفًا: الجهاز `SM_J400F` ظهر بشاشة قفل بنمط (Pattern) عند التقاط الشاشة `/tmp/opencode/device-expo.png`، ثم انقطع عن USB (`adb devices` فارغ). لا محاولة لتجاوز القفل؛ يلزم توصيله وفتحه من المستخدم، ثم تُلتقط لقطات الواجهة وتُسجَّل النتائج. الإملاء الصوتي يحتاج development build لأن Expo Go لا يوفّر `ExpoSpeechRecognition` (مذكور سابقًا).

## ما تبقى لإغلاق P6

1. ✅ ريكولمان وDOE وحزمة أرشفة نهاية المشروع (ZIP بفهرس) — منفذة ومختبرة (8 اختبارات).
2. ✅ سجل النظام والتكاملات وإدارة النسخ الاحتياطية من الواجهة (بقية Menu 20) — صفحة إدارة الشركة.
3. ✅ تحصين ASVS L2، توثيق runbooks، واختبار حمل أساسي (نطاق P6 الختامي) — التوثيق والسكربت جاهزان؛ تشغيل الحمل على staging متبقٍ.
4. ⏳ تشغيل CI الفعلي على GitHub (لا remote/توكن محليًا) واختبارات عزل PgBouncer.
5. ⏳ تمرين استعادة staging فعلي (R-08) وقياس RTO مقابل 4 ساعات.
6. ✅ R-03 (throttling عام + Redis) مُعالج ومختبر؛ R-01 وR-02 مُعالجان.
7. ✅ R-09 (استخراج نص PDF/Office) مُعالج ومختبر؛ يبقى OCR للممسوح في مرحلة لاحقة.

## الخطوة التالية

1. تشغيل CI فعليًا على GitHub عند توفر remote وتوكن (يشمل PgBouncer وTrivy وصور GHCR).
2. تنفيذ تمرين استعادة staging كامل عبر `node scripts/restore-drill.mjs` (الخطة جاهزة ومُختبرة بـ`--dry-run`) وتوثيق الزمن الفعلي مقابل RTO ≤ 4 ساعات.
3. ضبط حدود المعدل على staging قبل اختبار الحمل ثم إعادتها، وتشغيل `scripts/load-test.mjs` ببيانات ≥ 100 ألف صف وتوثيق p95.
4. ⏳ إكمال التجربة الميدانية: يلزم إعادة توصيل `SM_J400F` وفتح قفل النمط من المستخدم (ظهر مقفلًا ثم انقطع عن USB في 2026-11-27)؛ الحزمة جُمعت فعلًا بـ1525 وحدة عبر USB. التحقق البصري الكامل والإملاء الصوتي يحتاجان development build لا Expo Go.
5. ✅ أُضيفت G05/G06 (وG02) إلى بث SSE نفسه، وسُجّل ADR-0020 لقرار «`audit_log` كقناة تغيير للوحات» (2026-11-26).
6. ✅ مزامنة `daily_reports` في تطبيق المحمول (الكتالوج/القواعد/شاشة التقرير اليومي) — الويب مكتمل والهجرة 0012 جاهزة؛ أُضيف السحب/الدفع مع تدقيق واختبارات (2026-11-26).
7. مراجعة العميل لتعريفات G02 والمؤشر 45 وقرارات 41–46 قبل تثبيتها نهائيًا في مصفوفة الأدوار.
8. تحديد أولوية تحسينات P4 المتبقية (prévu/réalisé، MP4، BVH، WebXR، Potree) وإضافات P5 الإنتاجية في جلسة المصادقة نفسها؛ أُعلنت رسميًا نطاقًا تاليًا لا نواةً غير مكتملة (القراران 45 و46).
9. استخدام `docs/client-approval-session.md` كوثيقة عمل واحدة للجلسة: تعبئة حالات القرارات الـ46، مصادقة تعريفات المؤشرات، وتسليم البيانات الناقصة قبل أي نشر.

## خطة التنفيذ الرئيسية — التحقق الشامل (2026-12-15)

نُفّذت خطة المراحل 0–4 و12–13 كاملة على الفرع `main` (HEAD `2c5951f` + تغييرات غير مُلتزمة بعد). الحكم: **READY WITH EXTERNAL BLOCKERS** (`docs/FINAL_PRODUCTION_READINESS_REPORT.md`).

1. ✅ **المرحلة 1**: BUG-001 (CSP ‏`'wasm-unsafe-eval'`) وBUG-002 (جلسة E2E محفوظة دون إضعاف الإنتاج) وBUG-003 (تبويب دقيق) وBUG-004 (لقطات P5 ديناميكية) — كلها FIXED.
2. ✅ **BUG-005**: اقتطاع `date_trunc('milliseconds', …)` في خاتم `dashboard-stream.ts` يمنع إعادة صفوف بين الصفحات.
3. ✅ **BUG-006**: هجرة `0014_schedule-dependencies-delete.sql` — كان `deleteScheduleDependency` يفشل بـ42501 لغياب GRANT/سياسة DELETE.
4. ✅ **المرحلة 2**: `overrides` في `pnpm-workspace.yaml`؛ `pnpm audit --audit-level=high` → `No known vulnerabilities found`.
5. ✅ **المرحلة 3**: اختبارات فروع حقيقية في الحزم السبع؛ التغطية 8/8 PASS دون تغيير أي threshold (db فروع 87.44%، api ‏64.31% عند عتبة التطبيقات 60%).
6. ✅ **المرحلة 4**: السلسلة الكاملة `lint && typecheck && test && build` خضراء (17/17، 17/17، 15/15، 10/10؛ 936 ناجحًا + 4 متخطاة PgBouncer)؛ E2E ‏11/11 على بناء الإنتاج؛ عقد OpenAPI دون diff؛ `format:check` PASS.
7. ✅ **استعادة جزئية حقيقية**: pg_dump/pg_restore استعاد 220/220 مستأجرًا و293/293 مشروعًا و72 جدولًا (دليل مسار، لا بديل عن pgBackRest).
8. ⛔ **BLOCKED خارجيًا**: PgBouncer/Docker/MinIO/ClamAV/Redis فعليًا، CI على GitHub (لا remote)، pgBackRest على staging، حمل ≥100K صف، مفاتيح LLM/Meta، جهاز Android (`SM_J400F` مقفل/منقطع)، و46 قرار عميل `PENDING` في `docs/acceptance/CLIENT_DECISION_REGISTER.md`.

## إصلاحات CI بعد أول دفع إلى GitHub (2026-12-15)

1. ✅ **Semgrep/GCM**: `createDecipheriv` في `@p01/shared` يمرّر الآن `authTagLength: 16` صراحةً (ومثله `createCipheriv`)، وتُرفض الحمولات ذات IV/tag مقطوع الطول قبل فكّ التشفير؛ أُضيفت تأكيدات اختبار للحالتين.
2. ✅ **P6 في CI**: أظهر سجل GitHub أنّ `PdfRenderer` كان يفشل لأنّ متصفح Playwright غير مثبّت في وظيفة الجودة (503 في الأرشيف/DOE ثم فشل متسلسل في تأكيدات التدقيق). أُضيفت خطوة `playwright install --with-deps chromium` قبل `test:coverage` في `.github/workflows/ci.yml`.
3. ✅ **Trivy لصورة الويب**: نقاط HIGH كانت حزم Debian قديمة قابلة للترقية + حزمة `tar` الضعيفة المدمجة مع npm المرفق بـNode. صور runtime الآن تُجري `apt-get upgrade` وتزيل npm/corepack غير المستخدمَين وقت التشغيل.
4. ✅ **Trivy لصورة API**: فشل المسح كان نفاد مساحة runner أثناء تنزيل Java DB. أُضيفت خطوة `docker builder prune -af` قبل مسح الصورة لتحرير ذاكرة البناء مع إبقاء الصورة المُبنية.
5. ✅ **Trivy للإعدادات (infra)**: تنبيه DS-0002 (HIGH) في `infra/docker/postgres/Dockerfile` — أُضيف `USER postgres` مع إنشاء مجلدات pgBackRest (`/var/spool/pgbackrest`، `/var/log/pgbackrest`) بملكية `postgres`؛ فحص `trivy config infra --severity HIGH,CRITICAL` نظيف محليًا.
6. ✅ **التحقق المحلي بعد الإصلاحات**: `format:check` + `lint` ‏17/17 + `typecheck` ‏17/17 + `test` ‏936 ناجحًا (+4 متخطاة PgBouncer) + `build` ‏10/10. يبقى إعادة تشغيل CI على GitHub بعد الالتزام والدفع بموافقة صريحة.
7. ✅ **الجولة الثانية — WhatsApp في CI**: فشل `p5.test.ts` ‏(webhook: 403) سببه غياب `WHATSAPP_VERIFY_TOKEN`/`WHATSAPP_APP_SECRET` من `.env.test` المولّد في GitHub؛ أُضيف المتغيران بنفس قيم ثوابت الاختبار. محليًا: `p5` ناجح 9/9.
8. ✅ **الجولة الثانية — esbuild**: نتائج Trivy الـ26 كلها في ثنائية `esbuild@0.25.12` ‏(Go 1.23.12) عبر `drizzle-kit ← better-auth`. وُسّع الـoverride إلى `'esbuild@>=0.18.0 <0.28.2': 0.28.2` وأُعيد توليد `pnpm-lock.yaml`؛ لا يبقى أي مرجع لـ0.25.12، و`pnpm audit --audit-level=high` نظيف.
9. ✅ **الجولة الثانية — GHCR**: رُفض manifest صورة الويب لأنّ الاسم كان `ghcr.io/<owner>/<repo>/p01-web`؛ بُسّط إلى `ghcr.io/${GITHUB_ACTOR,,}/p01-<name>`.
10. ✅ **الجولة الثالثة — PgBouncer**: رفض PgBouncer معامل `statement_timeout` كمعامل بدء تشغيل غير مدعوم في وضع transaction. أُضيف `IGNORE_STARTUP_PARAMETERS=extra_float_digits,statement_timeout` إلى حاوية PgBouncer في CI وخدمة `pooling` في `docker-compose.dev.yml` (اتصالات مباشرة تبقى مع ‎statement_timeout).
11. ✅ **الجولة الثالثة — GHCR manifest**: رُفض الـmanifest رغم نجاح الطبقات لأنّ الصور بلا ملصق الربط؛ أُضيف `--label org.opencontainers.image.source=https://github.com/<repo>` في خطوة بناء CI لربط الحزمة بالمستودع ومنح `GITHUB_TOKEN` صلاحية النشر (وفق وثائق GitHub Container registry). تحقق: نجح دفع صورتي API وWeb إلى GHCR.
12. ✅ **الجولة الرابعة — PgBouncer auth**: بعد تجاوز معامل البدء، فشل دخول الخادم (`wrong password type`) لأنّ PostgreSQL 18 يخزّن أسرار SCRAM؛ حُوّل وضع PgBouncer من `trust` إلى `scram-sha-256` في CI و`docker-compose.dev.yml`.
13. ✅ **CI أخضر بالكامل**: تشغيل GitHub Actions ‏`49600251447` على `a226145` ناجح في كل الوظائف — الجودة (format/lint/typecheck/`test:coverage` ‏936+4 متخطاة/build/OpenAPI/PgBouncer isolation)، بوابات الأمان (gitleaks/audit/Semgrep/Trivy config)، ومسح صورتي API وWeb ثم دفعهما إلى GHCR.
14. ✅ **Production Readiness Assessment** ‏(`docs/PRODUCTION_READINESS_ASSESSMENT.md`): سؤالا التشغيل البارد والاستعادة بأدلة فعلية — صور GHCR موثقة بـdigest، وتمرين pg_dump/pg_restore محلي مطابق تمامًا (أعداد، هاش تدقيق، RLS ‏209 سياسة/72 جدولًا)، وفحص ملفات 40/40 بـSHA-256. أُصلح: عنوان API في صورة web عبر متغير مستودع `P01_PUBLIC_URL`، ووسوم `image:` لصورتي api/web في compose الإنتاجي. يبقى `BLOCKED` خارجيًا: تشغيل بارد فعلي وتمرين pgBackRest/PITR على staging (لا Docker على جهاز التطوير).
15. ✅ **Web Image Configuration Verification** ‏(`docs/WEB_IMAGE_CONFIG_VERIFICATION.md`): أُثبت تجريبيًا تضمين `NEXT_PUBLIC_API_URL` وقت البناء (sentinel في الحزم، وغياب اسم المتغير من standalone). أُغلق السقوط الصامت: حارس CI يفشل في مسار نشر web إن غاب `P01_PUBLIC_URL` (غير مضبوط حاليًا: `total_count=0`) أو كان placeholder/محليًا/غير https، وحارس Dockerfile ضد القيمة الفارغة. أي دفع قادم إلى `main` سيفشل عمدًا في وظيفة web حتى يُضبط المتغير.

## إنجاز فيديو 4D ‏MP4 عبر ffmpeg مع بديل GIF (2026-12-22)

1. ✅ `packages/bim/src/progress-render.ts`: فُصلت خطة الإطارات (`createProgressFramePlan`) ورسم الإطار (`drawProgressFrame`) عن الترميز؛ `renderProgressGif` يعيد استخدامهما حرفيًا فلا يختلف GIF عن MP4 بصريًا.
2. ✅ `packages/bim/src/progress-video.ts`: `renderProgressMp4` يدفع إطارات RGBA الخام إلى `ffmpeg` (`libx264`، `yuv420p`، `+faststart`، 10fps، padding للأبعاد الفردية) عبر ملف مؤقت يُنظّف دائمًا؛ `ProgressVideoUnavailableError` تُرفع فقط عند `ENOENT` (غياب ffmpeg).
3. ✅ `apps/api/src/bim/bim.service.ts`: `createAndRenderProgress` يحاول MP4 أولًا ويحفظ `video/mp4` بامتداد `.mp4`، ولا يرجع إلى GIF إلا عند `ProgressVideoUnavailableError`؛ متغير `FFMPEG_PATH` اختياري في `env.ts` موثق في `.env.example`.
4. ✅ الواجهة والترجمات ar/fr/en حُدّثت من «رسوم GIF» إلى فيديوهات MP4؛ Dockerfile ‏API يثبت `ffmpeg` (مع Chromium والخطوط)، وCI يثبت `ffmpeg` قبل الاختبارات.
5. ✅ الاختبارات: 43 اختبار حزمة BIM (منها MP4 حقيقي، أبعاد فردية، ffmpeg مفقود، فشل المرمّز، خرج فارغ) واختبار P4 التكاملي يتحقق من `ftyp` لـMP4 (و`GIF89a` عند غياب ffmpeg)؛ تم التحقق من الملف بـ`ffprobe`: h264 ‏320×180 ‏yuv420p بمدة 0.4s.
6. ✅ تحديث ADR-0011 والوثائق (`REMAINING_WORK` ومصفوفة الجاهزية والتقرير النهائي)؛ المرحلة 8 تبقى محجوبة للبنود غير المكتملة (BVH/IfcOpenShell، WebXR، Potree، >100MB، والمقارنة البصرية بالسحابة النقطية).
7. ✅ التحقق الكامل (2026-12-22): `pnpm lint` 17/17، `pnpm typecheck` 17/17، `pnpm test` 15/15 (BIM 43)، `pnpm test:coverage` 15/15 (بوابات التغطية الثماني PASS)، `pnpm build` 10/10، E2E ‏11/11 على بناء الإنتاج؛ `format:check` نظيف لكل ملفات المشروع (يبقى ملف جلسة غير متتبع خارج نطاق المستودع).
8. ✅ اختبار على بيانات حقيقية في `p01_dev` (مشروع `P4-MXYXXE7L`، 2 نموذج IFC و2 عنصر): أُنشئت نشاطان جدوليان (`A1-REAL-MXYY5CDZ` مكتمل 100% و`A2-REAL-MXYY5CDZ` قيد التنفيذ 60%) ورُبط العنصران بهما عبر API؛ ثم توليد `Rendu réel MP4 REAL-MXYY5CDZ` (`01a29eaf-88f4-7542-84c9-55b3b2b7271c`): الحالة `ready`، ملف `video/mp4` ‏7028 بايت، `ffprobe`: ‏h264 ‏640×360 ‏yuv420p ‏30 إطارًا/3.0s، 30 بصمة إطار مختلفة، checksum يطابق `files.checksum_sha256`، وسلسلة التدقيق تحتوي `bim_progress_render.created/completed` و`file.upload_initialized/scanned`. الواجهة على بناء الإنتاج أظهرت الصف والأنشطة وزر التنزيل أعاد الملف دون أخطاء console. اختبار البديل على نسخة API ثانية بـ`FFMPEG_PATH=/nonexistent/p01-ffmpeg` أنتج `image/gif` ‏(GIF89a، 12 إطارًا، 640×360، 1.2s) بحالة `ready` وسجل `Generated by the P01 4D progress renderer (gif)`.

## إنجاز مقارنة prévu/réalisé الزمنية (2026-12-22)

1. ✅ `packages/bim/src/comparison.ts`: منطق مقارنة نقي (بلا قاعدة بيانات) يحسب التقدم المخطط لكل نشاط بدقة اليوم بتوقيت UTC (0 قبل البداية، خطي حتى 100 عند النهاية، 100 بعده)، ويقرأ التقدم الفعلي مقصوصًا ضمن 0..100، ويزن تقدم العنصر والملخص بمدة الأنشطة؛ التسامح افتراضي 5% ويُقصّ ضمن 0..50، والحكم `ahead`/`behind`/`on_track`/`unlinked`، و`late` عندما يكون الفعلي < 100 والتاريخ بعد نهاية النشاط المخططة. 10 اختبارات وحدة جديدة (إجمالي حزمة BIM 53).
2. ✅ `packages/schemas/src/bim.ts`: مخطط استعلام `bimPlannedActualQuerySchema` (`date?`، `tolerance?` 0..50 افتراضي 5، `modelId?`) مع اختبارات المخطط (إجمالي schemas 66).
3. ✅ `apps/api/src/bim/bim.service.ts` + `bim.controller.ts`: نقطة `GET /api/v1/tenants/:tenantId/projects/:projectId/bim/4d/planned-actual` بصلاحية `bim:read`، تُرجع الملخص والعناصر مع الأنشطة المخططة/المنفذة؛ اختبار تكامل HTTP جديد في `apps/api/test/p4.test.ts` (إجمالي API 217) وتحقق حقيقي على `p01_dev` للمشروع `P4-MXYXXE7L` عبر تواريخ وتَسامح وتصفية نموذج (قيم متقدمة/متأخرة/في المسار صحيحة).
4. ✅ الواجهة: تبويب جديد «المقارنة» في صفحة BIM (`apps/web/src/components/p4/bim-comparison-tab.tsx`) يعرض 8 بطاقات KPI، منتقي نموذج/تاريخ/تسامح/نمط تلوين/حكم، عارض three مع تلوين planned/actual/variance، مفتاح ألوان، تفاصيل العنصر وأنشطته، وجدول العناصر المصفّى مع حالات loading/empty/error؛ `BimViewer` يدعم أوضاع المقارنة وتصفية `modelId` لمنع تصادم `expressId` بين النماذج؛ ترجمات ar/fr/en كاملة.
5. ✅ E2E: أُضيف تبويب المقارنة إلى `e2e/p4-journey.spec.ts` مع لقطة `docs/screenshots/13-bim-comparison.png`؛ تشغيل `p4-journey.spec.ts` نجح 2/2 (setup + الرحلة) على بناء الإنتاج، وفحص متصفح حي على بيانات `P4-MXYXXE7L` أكد تغيير التاريخ/التسامح/نمط التلوين/النموذج/الحكم وتفاصيل العنصر دون أخطاء console.
6. ✅ عُدّل عقد `docs/api/openapi.json` بالنقطة الجديدة، وحُدّثت ADR-0011 والوثائق (`REMAINING_WORK`، مصفوفة الجاهزية، التقرير النهائي، سجل قرارات العميل 45).
7. ✅ التحقق الكامل (2026-12-22): `pnpm lint` 17/17، `pnpm typecheck` 17/17، `pnpm test` 15/15 (BIM 53، API 217)، `pnpm build` 10/10.
8. ⏳ يبقى خارج نطاق هذه الدفعة: المقارنة البصرية «مخطط/منفذ» عبر مسح Potree/صور الموقع (تحتاج بيانات مسح حقيقية)، وBVH/IfcOpenShell، وWebXR، وPotree، وقياس >100MB — محجوبة خارجيًا أو بانتظار قرار النطاق 45.

## جولة اللقطات البصرية الشاملة والدليل المفصّل (2026-12-22)

1. ✅ أُخذت 125 لقطة شاشة جديدة بعد إصلاحات الواجهة وإضافة صفحة الهبوط ومقارنة BIM في `docs/screenshots/project-tour-2026-12-22/` (01–117 بسكربت الجولة الرئيسي و118–125 بسكربت الإضافات؛ أُعيد التقاط الهبوط الفرنسي/الإنجليزي في سياقين فاتحين مستقلين). اللقطات قبل الإصلاح في `ux-review-2026-12-22/` و`-after/` بقيت دون تغيير.
2. ✅ التغطية: المصادقة/TOTP/الأمان (01–06)، قشرة الشريط العلوي والقوائم والبحث والشركاء والإدارة (07–17)، P2 كاملًا (18–43)، P3 بتبويباته الـ12 وحواراته (44–63)، P4 بتبويباته الثمانية بما فيها المقارنة (64–75)، P5 والمساعد والمعارف وMCP وWhatsApp والمحادثات (76–84)، P6 استلام/ضمان/جواز/صيانة/مكتبة/إعدادات (85–97)، الوضع الداكن (98–100)، اللغات ar/fr/en (101–107)، المحمول 390px والحاسوب 1280×720 (108–113)، عزل حساب Beta (114–117)، صفحة الهبوط والجوال والإضافات (118–125).
3. ✅ ضبط الجودة أثناء الجولة: `overflowX=0` في جميع الصفحات الـ117 المقيسة، 0 صور مكسورة، 24 فحص axe بلا أي مخالفة، ولا أخطاء console/طلبات فاشلة عدا 401 المتوقع لبيانات الدخول الخاطئة و404 المتوقع لفحص العزل.
4. ✅ الدليل التفصيلي `docs/PROJECT_VISUAL_GUIDE.md` (125 مدخلًا: صورة مضمّنة + المسار + شرح المحتوى وما يثبته + ملاحظات الأزواج المكررة) وفهرس ملفات اللقطات `docs/screenshots/project-tour-2026-12-22/README.md`؛ تم التحقق آليًا من أن الروابط 125/125 صحيحة وأن كل ملف صورة مُشار إليه مرة واحدة.
5. ⏳ ملفات اللقطات والدليل غير مُدرجة في commits `31db44d` و`dac3307` (عمل توثيقي لاحق، يُترك للمستخدم قرار إدراجه/دفعه مع بقاء دفع GitHub محجوبًا مؤقتًا بسبب صلاحيات PAT/غياب المستودع البعيد).

## إعادة تصميم الواجهة — P0 و P1 (2026-12-23)

1. ✅ **P0 — خط الأساس والتوكنز والحركة:** أُخذت 12 لقطة baseline ووثّق `docs/UX_REDESIGN_BASELINE.md` (المواضع والبطاقات وأهداف اللمس)؛ طُبّعت توكنز OKLCH فاتح/داكن بتباين AA ومدد حركة 150/200/250ms في `packages/ui/src/styles.css` مع `prefers-reduced-motion`، وفُعّلت utilities الحركة عبر `@theme inline` وربطت بالحوارات/القوائم/الدرج (`animation` في `DialogContent`).
2. ✅ **P1.1 الوثائق (GED):** أُعيد ترتيب صفحة الوثائق (رأس وسياق + إجراءات + شريط ملخص/اختصارات فلترة `aria-pressed` + بحث وفلاتر + سجل)، ونُقل G02 إلى عرض تحليلي قابل للطي، وعُرض جدول على المكتب وبطاقات على الهاتف بنفس المصدر، وفُصلت حالة «لا وثائق» عن «لا نتائج»، ووُضّح نطاق التصدير. أُضيف فلتر `missingVersion` من الخادم عبر schemas/db/api/web وأُعيد توليد `docs/api/openapi.json` (تغيير إضافي). تحقق: 50/50 فحصًا مؤقتًا + اختبار إخفاء زر الإنشاء عند غياب `document:upload`.
3. ✅ **P1.2 الكميات والمالية:** جُمّعت الوجهات الـ12 في ثلاث مجموعات (الكميات والعقود 2، المالية 6، الموارد 4) مع URL ‏`?section=&view=` يُطبَّع افتراضيًا بـ`replace` ويتقدم بـ`push` ويستعيد التحديث والرجوع/التقدم والروابط المباشرة؛ الوجهة المجهولة/غير المصرح بها/المتعارضة تعرض «هذه الوجهة غير متاحة» بلا بيانات أو ملخص. ملخص المالية داخل مجموعة المالية فقط، وكل جدول في منطقة معلنة قابلة للتركيز مع تمرير داخلي فقط و44px على الهاتف.
4. ✅ **P1.3 القشرة والنماذج:** شريط سياق على الهاتف باسم الشركة والمشروع + حوار مسار تنقل كامل مع إعادة التركيز؛ درج `قائمة التنقل` بروابط 44px و`aria-current`؛ الشريط الجانبي المصغّر يسمّي الأيقونات ويميّز الحالة بشريط/خط لا باللون. نماذج المشروع/الوثيقة: خطأ تحت الحقل، أول خطأ، حفظ المدخلات عند الفشل، منع الإرسال المكرر، مسودات `p01-draft:` في `sessionStorage`، واستعادة المسودة وعدّها تغييرًا، وتأكيد الخروج عند التغييرات. حوارات مناسبة للهاتف بشريط حفظ لاصق وأهداف 44px. تحقق: 30/30 + 44/44 فحصًا مؤقتًا (320/390/768/1280، fr/en، داكن/فاتح، حركة مخففة، لوحة مفاتيح، axe).
5. ✅ **E2E الموسّع:** `e2e/p2-journey.spec.ts` **2/2**، `e2e/p3-journey.spec.ts` **2/2**، `e2e/a11y-internal.spec.ts` **3/3** (مع setup)؛ أُضيفت تغطية P1.1/P1.2/P1.3 وحالات axe الداكنة والهاتفية. ملاحظة: فحص منطقة جدول الكميات نُقل إلى ما بعد إنشاء أول بند (الحالة الفارغة قبله).
6. ✅ **القياس ومقارنة P0/P1:** أُعيد تشغيل نسخة HEAD في worktree مؤقت على 3001 لقياس قبل/بعد بنفس السكربت والبيانات؛ النسخة القديمة طابقت أرقام P0.1 حرفيًا. على الهاتف: البحث 2109px←457px، أول سجل 2307px←658px، قيم المؤشرات فوق البحث 18←3، أهداف اللمس <44px 27←0 في الوثائق و26←0 في الكميات؛ الكميات: 12 تبويبًا←2/6/4 حسب المجموعة و8 بطاقات مالية←0 خارج المالية. الرحلات: خطوة إضافية واحدة لفتح الفواتير (تجميع المجموعات)، وأزمنة dev الآلية متقاربة/أبطأ طفيفًا (Playwright يمرّر تلقائيًا)، بينما انخفض تمرير البحث في الوثائق من 1294px إلى 0. التفاصيل في `docs/UX_REDESIGN_P1_REPORT.md`.
7. ✅ **البوابات:** `pnpm lint` 17/17، `pnpm typecheck` 17/17، `pnpm test` 15/15 (API 217، DB 387+4، Schemas 66، BIM 53)، `pnpm build` 10/10، وتحديث OpenAPI.
8. ⏳ **قرارات مؤقتة/حدود:** قياسات الزمن على بيئة تطوير ولا تشمل قراءة بشرية أو LCP إنتاجي؛ أداة المتصفح المدمجة للمضيف غير متاحة (engine mismatch) فاستُخدم Playwright Chromium ولقطات after؛ لم تُقس بوابات الأداء/الدخول لبيئة staging ولا جهاز Android فعلي؛ `P01_PUBLIC_URL` ما زال غير مضبوط في CI. لم يُجرَ أي commit/push لعمل إعادة التصميم.

## إعادة تصميم الواجهة — P2 (2026-12-23)

1. ✅ **P2.1 السجلات أولًا:** نُقلت التحليلات الكثيفة إلى `AnalyticsPanel` قابل للطي في الوثائق (G02)، الملاحظات/التحفظات والجودة (G05)، التقارير/المحاضر (G06)، الاستلام، الاستغلال، المكتبة، التخطيط والكميات؛ أُضيفت بطاقات جوال `MobileRecordList`/`MobileRecordCard` مشتركة المصدر مع جداول المكتب (الفواتير، المخزون/المواد، الاستلام/الضمانات/الجواز، المكتبة، التحاليل)، مع حالات تحميل/خطأ/فراغ مميزة وفلاتر URL واضحة وزر مسح التصفية.
2. ✅ **P2.2 البحث الشامل:** نقطة `GET /api/v1/tenants/:tenantId/search` مع RLS و`withTenant` وترخيص لكل مجموعة وفق الدور والمشروع و`LIMIT=5` مع الإجمالي الدقيق وتنقية LIKE؛ لوحة البحث تعرض نتائج مجمّعة بالمرجع والمشروع، تدعم الأسهم/Enter/Esc مع إعادة التركيز، تلغي الطلبات القديمة، تُبطل عند تغيير الشركة/المشروع، وتُظهر خطأ الخادم مع إعادة المحاولة دون تعطيل النتائج المحلية؛ إجراءات سريعة سياقية (رفع وثيقة، تسجيل تحفظ، فتح الزيارات) وفق الصفحة والصلاحية.
3. ✅ **P2.3 لوحة القيادة:** بطاقات أولوية حسب دور العضوية (3–5)، استثناءات تتطلب إجراءً بروابط للسجلات المفلترة، مخطط `ProgressBars` accessible، إبقاء مجموعات المؤشرات العشر/100 مؤشر في `#all-indicators` المطوية مع التعريفات، تمييز صفر/لا بيانات/فشل تحديث، واحترام الروابط المفلترة (`observations?tab=snags&overdue=1`، `planning?status=stopped`→`delayed`، `certifications&status=pending` عبر الفلتر التركيبي `draft`+`submitted`، `stock&belowMinimum=1`، `quality?result=fail`)؛ التحقق من بقاء طلبات اللوحة ضمن الحد.
4. ✅ **بوابة P2:** `e2e/p2-redesign.spec.ts` **3/3** (مع setup) — العثور على وثيقة، تسجيل تحفظ، إنشاء/فتح فاتورة على المكتب والهاتف، مجموعات المؤشرات العشر، رابط الشهادات المعلقة، عدم تسرب بيانات شركة/مشروع آخر، وميزانية الاستعلامات. `packages/db/test/search.test.ts` يغطي Alpha/Beta والصلاحيات والعناوين/المقتطفات/العدادات.
5. ✅ **الرحلات والجودة:** `p1`–`p6` journeys **2/2 لكل منها**، و`a11y-internal`+`a11y-public` **4/4** بلا مخالفات خطيرة/حرجة؛ حُدّثت محددات E2E القديمة لتتوافق مع بطاقات الجوال وطيّ التحليلات دون إضعاف التغطية.
6. ✅ **البوابات:** `pnpm lint` 17/17، `pnpm typecheck` 17/17، `pnpm test` 15/15 (API 217)، `pnpm build` 10/10؛ `docs/api/openapi.json` محدّث بنقطة البحث وفلتر `pending`.
7. ✅ **التوثيق واللقطات:** `docs/UX_REDESIGN_P2_REPORT.md` و6 لقطات في `docs/screenshots/ux-redesign-2026-12-23/p2/`.
8. ⏳ **حدود:** لم تُقس LCP/JS/p95 ولا اختبار 100 ألف صف (بيئة تطوير بلا خدمات staging/Docker/Redis/PgBouncer/MinIO/ClamAV)؛ لا جهاز Android فعلي؛ المراجعة البشرية لقارئ الشاشة تبقى بندًا بشريًا. لم يُجرَ أي commit/push.

## إعادة تصميم الواجهة — P3 (2026-12-23)

1. ✅ **P3.1 صفحة الترحيب:** رأس بشعار P01 وروابط `#features/#lifecycle/#preview/#roles/#security` ومبدّلي اللغة/الثيم؛ قائمة هاتف بـ`Escape` واستعادة تركيز؛ افتتاحية بتعريف قطاعي وعنوان «من أول مخطط إلى تسليم المشروع» ورسم SVG على شبكة قياس `E-01 / R3`؛ أربع مراحل تفاعلية (`design/execution/control/handover`) تدعم لوحة المفاتيح وRTL وتغيّر المعاينة فورًا (`aria-controls="preview"`)؛ معاينة منتج مترجمة/مناسبة للثيم وموسومة ببيانات تجريبية؛ أقسام الأدوار والأمان والدعوة الختامية. حُفظت مسارات ar/fr/en وSEO والتحويل.
2. ✅ **P3.2 المصادقة والتهيئة:** حفظ اللغة من الهبوط إلى التسجيل/الدخول؛ شرح الخطوة التالية في التسجيل؛ تركيز أول حقل خاطئ وحفظ القيم عند فشل الخادم وحالات انتظار/خطأ وإرشاد دون تغيير قواعد المصادقة؛ MFA كما هو مع توضيح الحالات؛ onboarding يوضح الوجهة الفعلية (`/t/:slug/projects`) ويعرض العضويات الحالية كروابط انضمام.
3. ✅ **P3.3 BIM و4D:** العارض افتراضيًا في `/bim` مع حالات عدم الاستيراد/المعالجة/الفشل والإجراء التالي؛ لوحتا فلاتر النموذج والخصائص قابلتان للطي مع حفظ الاختيار عبر التبويبات؛ تحميل عند الفتح وإيقاف الرسم عند إخفاء الصفحة؛ بديل WebGL بقائمة عناصر متاحة والتنقل إلى الكميات؛ الصلاحيات وعقود API دون تغيير.
4. ✅ **P3.4 المساعد:** المحادثة افتراضيًا وترتيب التبويبات `chat, overview, documents, mcp, whatsapp`؛ سجل سابق مطوي عبر `aria-expanded`/`aria-controls`؛ مزامنة `?conversation=` والتحقق من انتماء المحادثة للمشروع وإعادة فتحها؛ حقل كتابة لاصق وزر 44px؛ حالات الإرسال/الانتظار/الخطأ مع إعادة المحاولة وتعديل السؤال والاحتفاظ به؛ بقاء WhatsApp والتكاملات في وجهاتها؛ مفاتيح i18n الجديدة في ar/fr/en.
5. ✅ **الاختبارات:** `e2e/p3-redesign.spec.ts` **7/7**؛ `a11y-public`+`a11y-internal` **8/8** (مع setup) مع تغطية landing/sign-up وBIM/المساعد فاتحًا وداكنًا؛ `p4-journey`+`p5-journey` **3/3**؛ رحلات p1–p6 وp2-redesign وp3-redesign وa11y ناجحة بعد إصلاح مساعد `p2-redesign` للبحث عن `P01-DEMO` بعد تجاوز قائمة المشاريع 20 عنصرًا (3/3).
6. ✅ **البوابات:** `pnpm lint` 17/17، `pnpm typecheck` 17/17 (+ e2e)، `pnpm test` 15/15 (API 217 اختبارًا)، `pnpm build` 10/10.
7. ✅ **المرور النهائي:** الثيمات (فاتح/داكن)، اللغات ar/fr/en، العروض 1440/390/320، والمسارات الحرجة عبر Playwright وaxe دون مخالفات خطيرة/حرجة؛ لم يظهر انحدار H1/H2 (p5-journey أعاد التحقق من المصادر والأدوات).
8. ✅ **التوثيق واللقطات:** `docs/UX_REDESIGN_P3_REPORT.md` و14 لقطة في `docs/screenshots/ux-redesign-2026-12-23/p3/`.
9. ⏳ **حدود وتكاملات خارجية (منفصلة):** مزود LLM غير مهيأ (المساعد بالمسار الاستخراجي الحتمي مع الاستشهادات)؛ لم يُختبر WhatsApp/Meta فعليًا؛ لا Docker/MinIO/ClamAV/Redis/خدمات OCR/STT/PowerSync محليًا (PgBouncer ثُبّت لاحقًا 2026-12-23)؛ لا جهاز Android فعلي؛ CI web-image محجوب بغياب `P01_PUBLIC_URL`؛ لم تُقس LCP/JS/p95 ولا 100 ألف صف ولا استعادة pgBackRest. لم يُجرَ أي commit/push.
10. ✅ **التحقق البصري الكامل (2026-12-23):** أُعيد التقاط 65 صورة في مسار منفصل `docs/screenshots/ux-redesign-2026-12-23/p3-visual-review/` وفُحصت كلها يدويًا. أُصلح: يتيم `?` في عنوان التسجيل الفرنسي (NBSP + `text-balance`)، كسر رمز الوثيقة في الجدول (`whitespace-nowrap`)، بديل WebGL في BIM (فحص دعم مسبق يزيل أخطاء الكونسول + ارتفاع مدمج وقائمة بحد أقصى 360px بدل فراغ 520px)، وتسميات مرئية لفلاتري التصادمات. عولجت سباقات الالتقاط (قائمة الهاتف، الثيم الداكن، المحادثة الجديدة، رسم النموذج خارج الشاشة) دون تغيير سلوك الإنتاج. أُعيد التحقق: lint/typecheck/test/build خضراء، وE2E `p3-redesign`+`a11y-public`+`a11y-internal`+`p4-journey` 13/13 و`p2-redesign` 3/3؛ حُذفت الاختبارات المؤقتة. لم يُجرَ أي commit/push.

## إغلاق GATE-PGB-01 — PgBouncer transaction-mode (2026-12-23)

1. ✅ **التثبيت:** ثُبّت `pgbouncer 1.26.2` عبر `pacman` (بعد أن كان Docker وpgbouncer مفقودين)، وشُغّل محليًا على `127.0.0.1:6433` مقابل PostgreSQL 18 (قاعدة `p01_test`) بإعداد `pool_mode=transaction`، `auth_type=scram-sha-256`، `max_client_conn=50`، `default_pool_size=10`، `ignore_startup_parameters=extra_float_digits,statement_timeout`.
2. ✅ **تهيئة قاعدة الاختبار:** `pnpm db:test:prepare` → «Test database prepared. Synchronized 59 permissions.».
3. ✅ **الاختبارات المستهدفة:** `PGBOUNCER_DATABASE_URL=… pnpm --filter @p01/db test:pgbouncer` → **4 passed (4)** (فشل مغلق بلا سياق، عزل المستأجر النشط، رفض الكتابة عبر المستأجرين، والتحقق مع التزامن).
4. ✅ **الحزمة كاملة:** `PGBOUNCER_DATABASE_URL=… pnpm --filter @p01/db test` → **28 ملفًا / 396 اختبارًا ناجحًا** دون أي تخطٍ (سابقًا 387 + 4 متخطاة).
5. ✅ **التوثيق:** حُدّث `BUGS.md` (`GATE-PGB-01` → FIXED)، `docs/REMAINING_WORK.md` (المرحلة 5 → DONE)، `docs/security/RLS_PGBOUNCER_VERIFICATION.md` (§3 و§6)، `docs/PRODUCTION_READINESS_MATRIX.md` (البوابة 12 → PASS)، `docs/FINAL_PRODUCTION_READINESS_REPORT.md`، وهذا السجل.
6. ⏳ **ملاحظة:** CI على GitHub ما زال يحتاج مستودعًا بعيدًا/توكنًا لتشغيل خطوة PgBouncer نفسها في Actions؛ أُغلقت البوابة محليًا بدليل فعلي، وDocker ما زال غير مثبت (لم يعد مطلوبًا لهذا البند). لم يُجرَ أي commit/push.

## التحقق على جهاز Android حقيقي وإصلاحات الجوال وإغلاق مسار PgBouncer (2026-12-23)

1. ✅ **البيئة:** ثُبّت `github-cli 2.108.0` و`android-tools 37.0.1` و`android-udev` عبر `pacman`؛ الجهاز `4200516fe4e96597` (`SM_J400F`، Android 10، `armeabi-v7a`، 720x1280) ظهر `device` عبر USB، وثُبّت `Expo-Go-58.0.7.apk` الرسمي.
2. ✅ **إصلاح مصادقة الجوال الأصلية (BUG-007):** أُضيف `X-P01-Client: mobile` في `apps/mobile/src/api/http.ts`، ويحقن `apps/api/src/auth/auth.controller.ts` قيمة `Origin` الموثوقة للطلبات الأصلية المعلّمة فقط عند غياب `Origin`/`Referer`، مع تثبيت `advanced.disableOriginCheck: false` في `auth.ts`؛ `createAgent` في اختبارات API يضبط `Origin` افتراضيًا. النتائج: اختبارات HTTP للجوال 10/10 و`auth-flow` 3/3، وتحقّق تسجيل دخول فعلي مع TOTP على الجهاز عبر API محدث.
3. ✅ **إصلاح انهيار الإملاء في Expo Go (BUG-008):** `apps/mobile/src/speech.ts` يفحص `requireOptionalNativeModule('ExpoSpeechRecognition')` قبل الاستيراد؛ فُتح نموذج التحفظة على الجهاز دون انهيار وظهرت رسالة الإملاء غير متاح. اختبارات المحمول: **13 ملفًا / 101 اختبار ناجح** بعد إضافة اختبار غياب الوحدة.
4. ✅ **إصلاح تعريب الجوال (BUG-009):** `formatRoles` ومفاتيح أدوار ar/fr/en وتمرير `count`؛ الجهاز يعرض «عضو في 1 شركات · المالك» بدل `{count}` و`owner`، و`typecheck`/`lint` للمحمول ناجحان.
5. ✅ **اختبار عدم الاتصال والمزامنة فعليًا:** مع إزالة `adb reverse tcp:4000` أُنشئت تحفظة `DEVICE-OFFLINE-195732` على الجهاز فظهرت «قيد الانتظار» و«1 تغييرات قيد الانتظار» و«بانتظار المزامنة: 1»؛ بعد إعادة المنفذ والمزامنة أصبحت «كل شيء متزامن» والمعلّق 0، وأكّد PostgreSQL وجود الصف `DEVICE-OFFLINE-195732|open`.
6. ✅ **استمرارية الجلسة:** بعد `am force-stop host.exp.exponent` وإعادة فتح `exp://localhost:8081` استعاد التطبيق جلسة المستخدم والمشروع `P01-DEMO` دون إعادة تسجيل دخول، وبدأت المزامنة تلقائيًا.
7. ✅ **إغلاق GATE-PGB-01:** انظر القسم السابق: PgBouncer 1.26.2 بوضع transaction-mode، 4/4 اختبارات PgBouncer، و396/396 اختبارات `@p01/db` دون تخطٍ.
8. ⏳ **حدود:** GitHub ما زال محجوبًا بمصادقة `gh` (HTTP 401)؛ الإملاء الصوتي والتحقق الميداني الكامل يحتاجان development build لا Expo Go؛ Docker/MinIO/ClamAV/Redis/pgBackRest وخدمات LLM/Meta/OCR غير متاحة محليًا؛ لم يُجرَ أي commit/push (ينتظر تفويضًا صريحًا).

## إصلاح أول تشغيل لـ GitHub Actions (2026-12-23)

1. ✅ **الدفع:** أُلتزم `a85f0d9` (247 ملفًا، دون الملفات المستبعدة) ودُفع إلى `origin/main`؛ المستودع الخاص `yyacin4588-droid/P01` يستقبل الـpush.
2. ✅ **أول تشغيل CI (51414692229):** كشف ثلاثة إخفاقات: فحص تنسيق Prettier (34 ملفًا)، ثغرة Vite الحرجة GHSA-p4f5-76q4-ffq7 في 8.3.6، وغياب متغير المستودع `P01_PUBLIC_URL` لصورة الويب (مقصود: البناء يرفض قيمة وهمية).
3. ✅ **الإصلاح:** تنسيق الملفات بـPrettier، إضافة override `vite@>=8.3.0 <8.3.7: 8.3.7` و`plist@<5.0.1: 5.0.1` في `pnpm-workspace.yaml` وتحديث القفل؛ `pnpm audit --audit-level=high` نظيف. في تشغيل CI الثاني (51417441208) نجحت Security gates وLint/typecheck/tests/build وPgBouncer، وبقي فشل صورة API بسبب `plist` (CVE-2026-124078) وفشل صورة الويب بسبب غياب `P01_PUBLIC_URL`.
4. ⏳ **متبقٍ خارجيًا:** يجب ضبط متغير المستودع `P01_PUBLIC_URL` (نطاق الإنتاج الفعلي) من إعدادات GitHub Actions ليُبنى ويُنشر image الويب؛ لم يُخترع نطاق وهمي.

## M0 — تدقيق نظام المصادقة والأمان (2026-12-23)

1. ✅ **إنجاز M0 (تدقيق فقط دون تعديل كود/قاعدة بيانات):** أُنتج التقرير الهندسي `docs/security/M0_AUTH_AUDIT.md` ويغطي:
   - المكوّنات الحالية: Better Auth 1.7.18 + Drizzle + PostgreSQL، argon2id، جلسات 7 أيام، TOTP اختياري مع backup codes، rate limiting، bearer للمحمول.
   - قاعدة البيانات: `users` + جداول `auth.*` الخمسة، فصل `app_user`/`app_auth`، RLS على جداول `public` وغياب RLS عن `auth.*` مع عدم منح `app_user` صلاحية عليها.
   - الصلاحيات: 12 دورًا داخل المستأجر؛ الأدوار متطلبّة MFA حاليًا: `owner`, `general_director`, `accountant`, `it_admin`؛ لا يوجد `Moderator/Admin/Super Admin` عابر للشركات؛ الفرض الحالي عبر `TenantAccessGuard` فقط.
   - API/الواجهة: `/api/auth/*` عبر Better Auth، `/api/v1/me`، صفحات sign-in/up/two-factor/account-security (TOTP + قائمة الجلسات + إلغاء جلسة واحدة).
   - الاختبارات القائمة: `auth-flow`, `tenants`, `sync`, `members-roles`, `rls*`.
2. ❌ **فجوات مؤكدة:** لا مزود بريد إلكتروني ولا إعداد بريد؛ `emailVerified` غير مفروض؛ لا reset password/change email/change password؛ لا OTP للأجهزة الجديدة؛ لا أجهزة موثوقة؛ لا logout-all في الواجهة؛ لا security_events أو إشعارات أمنية؛ لا Passkeys؛ إمكانية تعطيل TOTP الإداري عبر `two-factor/disable`؛ مخاطر `cookieCache` وتخزين رمز الجلسة الخام وعرضه في `listSessions`.
3. ⏳ **مطلوب قبل M1 (قرارات):** مزود البريد وإعداداته؛ حل تعارض سياسة MFA الحالية (ADR-0003) مع الخارطة؛ خريطة الأدوار owner/it_admin مقابل Admin/Super Admin؛ سياسة تأكيد البريد والجهاز الجديد؛ إعدادات OTP والجلسات.
4. ✅ **لا تغييرات على الكود أو قاعدة البيانات في M0**؛ لم تُشغّل اختبارات لأن التدقيق لم يعدّل سلوكًا.

## M1 — تأكيد البريد الإلكتروني واستعادة كلمة المرور (2026-12-23)

1. ✅ **قرار افتراضي (بانتظار مصادقة العميل):** اعتماد Gmail SMTP (`smtp.gmail.com:465`) عبر `nodemailer`، والمرسل `zmiralda <kamelabderrahmane352@gmail.com>`. أُضيفت متغيرات `MAIL_*` إلى مخطط بيئة API و`.env.example`/`.env.test.example`/`.env.test` وCI (`MAIL_DRIVER=memory`)، والإنتاج يشترط `smtp` مع مضيف وبيانات اعتماد. تفاصيل القرار في `docs/adr/0021-email-verification-and-password-reset.md`.
2. ✅ **طبقة البريد:** `apps/api/src/mail/mailer.service.ts` (ناقل SMTP + outbox للاختبار/التطوير فقط) و`mail-templates.ts` بقوالب ar/fr/en للتأكيد وإعادة التعيين (HTML + نص).
3. ✅ **تأكيد إلزامي:** إرسال رابط التحقق عند التسجيل (24 ساعة)، منع واجهات مساحة العمل عبر `SessionGuard` برمز `EMAIL_VERIFICATION_REQUIRED` مع استثناء `/api/v1/me` و`/api/v1/permissions`، قراءة الحالة من قاعدة البيانات دون cookie cache، `/me` يعيد `emailVerified`، وإعادة إرسال التحقق بحد معدل 3/5د وبسلوك غير تعديدي.
4. ✅ **استعادة كلمة المرور:** طلب الاستعادة بسلوك موحّد للعناوين المعروفة/المجهولة، رمز لمرة واحدة لمدة ساعة، تغيير كلمة المرور مع إلغاء جميع الجلسات، ومنع إعادة استخدام الرمز؛ حدود معدل 3/5د للطلب و5/5د للتأكيد.
5. ✅ **الواجهة:** إضافة `forgot-password` و`reset-password` و`verify-email` ضمن ar/fr/en وRTL، ربط «نسيت كلمة المرور؟» في صفحة الدخول، إعادة توجيه غير المؤكد من الدخول/onboarding/مساحة العمل/إعادة التوجيه التلقائي، وتحديث مفاتيح i18n ورسائل الأخطاء.
6. ✅ **الاختبارات والتحقق:** `auth-email.test.ts` (8/8 مع `auth-flow`) يغطي التدفقات أعلاه؛ الحزمة الكاملة `pnpm test` **15 مهمة ناجحة (API: 24 ملفًا / 223 اختبارًا)**، و`pnpm lint` و`pnpm typecheck` و`pnpm build` ناجحة.
7. ⏳ **ملاحظات/متبقٍ:** App Password المستخدم محليًا يجب تدويره لاحقًا ولم يُسجَّل في المستودع؛ قرارات M0 الأخرى (خريطة الأدوار، أجهزة موثوقة/OTP، change-email/password) لم تُنفذ بعد. لم يُجرَ commit/push.

## نشر الويب على Render عبر GitHub (2026-12-23)

1. ✅ **الدفع:** أُلتزمت تغييرات M1 (`972c13d`) وتوثيقها (`eeb1283`) وتنسيق تقرير M0 (`659abea`) ودُفعت إلى `origin/main`.
2. ✅ **Render:** أعاد Render بناء الويب تلقائيًا من `main`؛ صفحات `/ar/forgot-password` و`/ar/verify-email` و`/ar/reset-password` أصبحت تعيد `200` بدل إعادة التوجيه إلى الدخول.
3. ⏳ **غير منشور:** لا توجد خدمة API أو PostgreSQL أو Redis أو S3/MinIO أو ClamAV منشورة؛ المتغير `NEXT_PUBLIC_API_URL` المبني في حزمة Render ما زال `http://localhost:4000` (CSP: `connect-src 'self' http://localhost:4000`)، لذا نماذج المصادقة على Render لا تعمل دون نشر API وضبط عنوانه العام. لا توجد بيانات اعتماد Render محليًا ولا نطاق API حقيقي، ومتغير GitHub `P01_PUBLIC_URL` ما زال غير مضبوط (بوابة صورة web في CI تفشل عمدًا).
4. ⚠️ **أدوات محلية:** لا Docker/Caddy/cloudflared على الجهاز؛ PostgreSQL 18 محلي يعمل على `127.0.0.1:5432`، والتطوير المحلي عبر `pnpm dev` (web `:3000`، API `:4000`).
