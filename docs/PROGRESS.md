# سجل التقدم — P01 Platform

> آخر تحديث: **2026-11-10** — المرحلة النشطة: **P0 — الأساسات**

## الحالة العامة

| البند                    | الحالة                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------- |
| المرحلة                  | P0 — Foundation                                                                         |
| اكتمال النطاق            | ✅ مكتمل محليًا (عدا تشغيل CI فعليًا بعد إنشاء المستودع البعيد)                         |
| الاختبارات               | **92 ناجحًا** (16 shared + 12 schemas + 35 db + 29 api) + 4 PgBouncer تتخطى محليًا      |
| Lint / Typecheck / Build | ✅ ناجحة                                                                                |
| التغطية                  | shared 97.4% / schemas 100% / db 93.84% / api 90% (الفروع: 90.32 / 100 / 85.09 / 80.35) |
| Git                      | 9 commits على `main` برسائل Conventional Commits                                        |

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

## التحقق المنفذ

```text
pnpm lint       ✅
pnpm typecheck  ✅
pnpm test       ✅ 92 tests (+4 PgBouncer skipped locally)
pnpm build      ✅
pnpm dev        ✅ من قاعدة بيانات نظيفة، /health = {"status":"ok","database":"up"}
```

## أخطاء حقيقية اكتشفتها الاختبارات وأُصلحت

| الخطأ                                                      | الأثر                                      | الإصلاح                                                     |
| ---------------------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------- |
| `emailSchema` يرفض بريدًا فيه مسافات                       | رفض مدخلات صحيحة                           | تطبيع `trim().toLowerCase()` قبل التحقق                     |
| `mapMemberRow` يفترض كائن `Date` من SQL خام                | 500 عند قراءة الأعضاء                      | تحويل القيم النصية إلى `Date`                               |
| `isUniqueViolation` لا يفحص سلسلة `cause`                  | فشل تحويل 23505 إلى 409                    | المشي في سلسلة الأسباب                                      |
| `TenantAccessGuard` يمرر UUID غير صالح إلى القاعدة         | 500 بدل 400                                | تحقق `uuidSchema` قبل الاستعلام                             |
| `db:migrate` و`db:seed:permissions` يستخدمان قاعدة الصيانة | هجرات وصلاحيات في `postgres` بدل `p01_dev` | اشتقاق هدف الاتصال من `APP_DB_NAME` عبر `targetDatabaseUrl` |

## ما تبقى قبل إغلاق P0 نهائيًا

1. ✅ تم تشغيل `pnpm dev` من قاعدة بيانات نظيفة: `{"status":"ok","database":"up"}` + إنشاء شركتي seed.
2. تشغيل CI فعليًا على GitHub (Postgres 18 + PgBouncer) بعد إنشاء المستودع البعيد.
3. ✅ تم توليد `docs/api/openapi.json` (11 مسارًا) وسيُضاف إلى Git.
4. مراجعة بشرية لمصفوفة الأدوار مع العميل (خاصة الأدوار المالية والـIT).

## قرارات مؤقتة بانتظار المصادقة

| #   | القرار                                             | السبب                                                                    | البديل عند الرفض                       |
| --- | -------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------- |
| 1   | PostgreSQL المحلي 17.11 مؤقتًا، والإنتاج/CI على 18 | Docker غير متاح محليًا                                                   | تثبيت 18 محليًا أو توفير Docker        |
| 2   | تحديد المعدل العام عبر Redis مؤجل إلى P1           | Redis غير موصول في P0؛ حد Better Auth بقاعدة البيانات يغطي نقاط المصادقة | إضافة `@nestjs/throttler` + Redis الآن |
| 3   | اختبار PgBouncer اختياري محليًا وإلزامي في CI      | لا Docker محليًا                                                         | تشغيله محليًا عند توفر Docker          |
| 4   | `owner` يتطلب MFA فورًا بعد الإنشاء                | المواصفة تفرض MFA لأدوار الإدارة                                         | السماح بفترة سماح محدودة قبل الإلزام   |
| 5   | بيانات التطوير بحسابين (`admin.a` و`admin.b`)      | إثبات العزل بين شركتين                                                   | إضافة شركات تجريبية أكثر               |

## عقبات

- **Docker غير متاح محليًا** → لا يمكن تشغيل PgBouncer أو PostgreSQL 18 محليًا؛ CI هو المرجع.
- **بيانات العميل الناقصة**: اسم المنصة التجاري، الشعار، النطاق، مزود LLM، متطلبات إقامة البيانات (القسم 1.3 من `AGENTS.md`). استُخدمت أسماء محايدة (`P01 Platform`, `P01 Platform Test`) قابلة للتغيير عبر متغيرات البيئة.
- **`nestjs-zod` غير متوافق مع NestJS 12** → استُخدم `ZodValidationPipe` مخصص يعيد أخطاء zod 4 بتنسيق موحد.

## الخطوة التالية — P1

1. مخطط المشاريع: `projects → buildings → floors → zones → rooms → lots` مع RLS واختبارات عزل.
2. واجهة Next.js 16 + Tailwind v4 + shadcn/ui + next-intl (ar/fr/en) + RTL.
3. هيكل التنقل: الشريط العلوي (6 عناصر) ومجموعات A/B/C.
4. `project_memberships` ونطاق المشروع في الصلاحيات.
5. SSE للإشعارات، وربط Redis وMinIO عند الحاجة الفعلية.
