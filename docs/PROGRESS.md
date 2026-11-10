# سجل التقدم — P01 Platform

> آخر تحديث: **2026-11-10** — المرحلة النشطة: **P1 — هيكل المشاريع والتنقل (مكتمل محليًا)**

## الحالة العامة

| البند                    | الحالة                                                                                          |
| ------------------------ | ----------------------------------------------------------------------------------------------- |
| المرحلة                  | P1 — Shell & Projects (مكتمل محليًا، بانتظار CI)                                                |
| اكتمال النطاق            | P0 ✅ / P1 ✅ محليًا: الخادم + البيانات + واجهة الويب + E2E                                     |
| الاختبارات               | **120 ناجحًا** (16 shared + 22 schemas + 42 db + 40 api) + **2 E2E** + 4 PgBouncer تتخطى محليًا |
| Lint / Typecheck / Build | ✅ ناجحة                                                                                        |
| Lighthouse a11y          | ✅ **100** لصفحة الدخول و**100** لصفحة المشاريع (الهدف ≥ 90)                                    |
| التغطية                  | تُقاس في CI؛ عتبات 80% للحزم و60% لـAPI مفروضة                                                  |
| Git                      | سلسلة commits صغيرة على `main` برسائل Conventional Commits                                      |

## ما أُنجز في P0

### 1. الأساسات والأدوات

- Monorepo: `pnpm@12.18.0` + Turborepo 2.11.10، Node ≥ 22.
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

## التحقق المنفذ

```text
pnpm lint       ✅
pnpm typecheck  ✅
pnpm test       ✅ 120 tests (+4 PgBouncer skipped locally)
pnpm build      ✅
pnpm format:check ✅
pnpm dev        ✅ من قاعدة بيانات نظيفة، /health = {"status":"ok","database":"up"}
pnpm exec playwright test ✅ 2 passed (journey + axe)
Lighthouse a11y ✅ 100 (sign-in) / 100 (projects)
```

## أخطاء حقيقية اكتشفتها الاختبارات وأُصلحت

| الخطأ                                                      | الأثر                                        | الإصلاح                                                     |
| ---------------------------------------------------------- | -------------------------------------------- | ----------------------------------------------------------- |
| `emailSchema` يرفض بريدًا فيه مسافات                       | رفض مدخلات صحيحة                             | تطبيع `trim().toLowerCase()` قبل التحقق                     |
| `mapMemberRow` يفترض كائن `Date` من SQL خام                | 500 عند قراءة الأعضاء                        | تحويل القيم النصية إلى `Date`                               |
| `isUniqueViolation` لا يفحص سلسلة `cause`                  | فشل تحويل 23505 إلى 409                      | المشي في سلسلة الأسباب                                      |
| `TenantAccessGuard` يمرر UUID غير صالح إلى القاعدة         | 500 بدل 400                                  | تحقق `uuidSchema` قبل الاستعلام                             |
| `db:migrate` و`db:seed:permissions` يستخدمان قاعدة الصيانة | هجرات وصلاحيات في `postgres` بدل `p01_dev`   | اشتقاق هدف الاتصال من `APP_DB_NAME` عبر `targetDatabaseUrl` |
| هجرة P1 تُنشئ مفاتيح مركبة قبل فهارسها الفريدة             | فشل الهجرة على قاعدة نظيفة                   | نقل الفهارس قبل `ALTER TABLE ... ADD CONSTRAINT`            |
| `INSERT ... RETURNING` على `projects` يخضع لسياسة `SELECT` | فشل إنشاء مشروع لغير مالك `project:read_all` | توليد `id` في التطبيق ثم القراءة داخل نفس المعاملة          |

## ما تبقى لإغلاق P0/P1

1. ✅ تم تشغيل `pnpm dev` من قاعدة بيانات نظيفة: `{"status":"ok","database":"up"}` + إنشاء شركتي seed.
2. ⏳ تشغيل CI فعليًا على GitHub (Postgres 18 + PgBouncer) بعد إنشاء المستودع البعيد وتوفير بيانات الاعتماد.
3. ✅ تم توليد `docs/api/openapi.json` بعد إضافة مسارات P1.
4. ⏳ مراجعة بشرية لمصفوفة الأدوار مع العميل (خاصة الأدوار المالية والـIT).
5. ✅ واجهة الويب (Next.js 16 + next-intl + RTL) لإنشاء الشركة→المشروع→المبنى→الطابق→المنطقة→المحل→الـlot.
6. ✅ الشريط العلوي بعناصره الستة ومجموعات التنقل A/B/C مع فلترة الصلاحيات.
7. ✅ SSE للإشعارات منفذ على الخادم والواجهة؛ ربط Redis وMinIO مؤجل عند الحاجة الفعلية.
8. ✅ اختبارات e2e (Playwright) وLighthouse a11y ≥ 90 (النتيجة 100/100).
9. ⏳ إزالة تحذير React الخاص بـ`ThemeScript` عند تبديل اللغة (سيناريو تطوير فقط، لا يؤثر على الوظائف).

## قرارات مؤقتة بانتظار المصادقة

| #   | القرار                                                | السبب                                                                    | البديل عند الرفض                           |
| --- | ----------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------ |
| 1   | PostgreSQL المحلي 17.11 مؤقتًا، والإنتاج/CI على 18    | Docker غير متاح محليًا                                                   | تثبيت 18 محليًا أو توفير Docker            |
| 2   | تحديد المعدل العام عبر Redis مؤجل إلى P1              | Redis غير موصول في P0؛ حد Better Auth بقاعدة البيانات يغطي نقاط المصادقة | إضافة `@nestjs/throttler` + Redis الآن     |
| 3   | اختبار PgBouncer اختياري محليًا وإلزامي في CI         | لا Docker محليًا                                                         | تشغيله محليًا عند توفر Docker              |
| 4   | `owner` يتطلب MFA فورًا بعد الإنشاء                   | المواصفة تفرض MFA لأدوار الإدارة                                         | السماح بفترة سماح محدودة قبل الإلزام       |
| 5   | بيانات التطوير بحسابين (`admin.a` و`admin.b`)         | إثبات العزل بين شركتين                                                   | إضافة شركات تجريبية أكثر                   |
| 6   | تأجيل PostGIS وتخزين الموقع في أعمدة رقمية + JSONB    | PostGIS غير متاح محليًا (ADR-0008)                                       | توفير صورة PostGIS والترحيل فورًا          |
| 7   | كتابة الهيكل تتطلب `project:update` مؤقتًا            | لا توجد صلاحية `project:structure_manage` في المصفوفة بعد                | إضافة صلاحية مستقلة للهيكل                 |
| 8   | بث الإشعارات باستعلام دوري (3s) بدل Redis/`pg_notify` | تجنب اعتماد تشغيلي جديد قبل الحاجة الفعلية؛ الحمل حاليًا منخفض           | التبديل إلى Redis Pub/Sub عند تعدد الخدمات |
| 9   | مفاتيح i18n لا تحتوي نقاطًا داخل الأسماء              | next-intl يفسر النقطة كمسار ويفشل في `MISSING_MESSAGE`                   | تسطيح بنية الرسائل أو استخدام مفاتيح مسطحة |
| 10  | E2E يعتمد حساب seed مسجل TOTP مسبقًا                  | لا يوجد مسار أتمتة لتسجيل TOTP في الاختبار                               | إضافة مساعد تسجيل TOTP داخل الاختبار       |

## عقبات

- **Docker غير متاح محليًا** → لا يمكن تشغيل PgBouncer أو PostgreSQL 18 أو PostGIS محليًا؛ CI هو المرجع.
- **بيانات العميل الناقصة**: اسم المنصة التجاري، الشعار، النطاق، مزود LLM، متطلبات إقامة البيانات (القسم 1.3 من `AGENTS.md`). استُخدمت أسماء محايدة (`P01 Platform`, `P01 Platform Test`) قابلة للتغيير عبر متغيرات البيئة.
- **`nestjs-zod` غير متوافق مع NestJS 12** → استُخدم `ZodValidationPipe` مخصص يعيد أخطاء zod 4 بتنسيق موحد.
- **تحميل Playwright يحتاج تعطيل تحقق TLS مؤقتًا** → `NODE_TLS_REJECT_UNAUTHORIZED=0` بسبب شهادة وسيطة موقعة ذاتيًا في بيئة التطوير؛ لا يُستخدم في CI.
- **تحذير React بشأن `<script>`** عند تبديل اللغة داخل العميل → مصدره `ThemeScript`؛ وظيفيًا لا يؤثر لكنه يحتاج إصلاحًا في P2.

## الخطوة التالية — P2 (الوثائق والميدان)

1. MinIO + presigned PUT + خط فحص ClamAV + GED كاملة (مستندات، إصدارات، visas، مراسلات).
2. Menu 08: الزيارات، الملاحظات، التحفظات (réserves)، الضوابط، الصور، التقرير اليومي.
3. Menu 09 (الجودة) وMenu 13 (الاجتماعات/PV/القرارات/المهام).
4. تصدير Excel/PDF أساسي وربط أول تقارير بالـGED.
5. إصلاح تحذير `ThemeScript` وإضافة اختبار a11y للصفحات الداخلية إلى بوابة CI.
