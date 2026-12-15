# التحقق من عزل المستأجرين وPgBouncer — P01 Platform

> **التاريخ**: 2026-12-15
> **النطاق**: `packages/db` (RLS، `withTenant`/`withUser`)، هجرات `0000`–`0014`، اختبارات PgBouncer transaction-mode.
> **آخر تحديث**: 2026-12-15 (بعد خطة التنفيذ الرئيسية) — أُضيفت الهجرة 0014 (BUG-006) وأُعيد تأكيد عزل 387 اختبارًا.

## 1. البنية المتحقق منها بالكود

- كل جدول تشغيلي يحمل `tenant_id UUID NOT NULL` (وجداول المشاريع `project_id`).
- `ENABLE ROW LEVEL SECURITY` و`FORCE ROW LEVEL SECURITY` على كل الجداول العامة؛ دور التطبيق `app_user` غير مالك والدور `app_auth` منفصل.
- السياق يُضبط داخل المعاملة فقط عبر `set_config('app.tenant_id', $1, true)` و`set_config('app.user_id', $1, true)` في `packages/db/src/client.ts` (`withTenant`/`withUser`/`withTenantScope`).
- غياب السياق ⇒ `current_setting(..., true)` يعيد NULL ⇒ السياسة ترفض/تصفر الصفوف (فشل مغلق).
- الهجرات 15 ملفًا (`0000_init.sql` … `0014_schedule-dependencies-delete.sql`) وسجل `_journal.json` متسق؛ لا تعديل يدوي على المخطط. الهجرة 0014 تقدمية (forward-only) تصلح BUG-006: تضيف `GRANT DELETE` وسياسة DELETE مقيدة بالمستأجر/المشروع على `schedule_dependencies` (كان الحذف يفشل بـ42501).
- فهارس الجداول الكبيرة تبدأ بـ`tenant_id` (مختبر في `rls.test.ts`).

## 2. نتائج الاختبارات المحلية

| الاختبار                                                           | النتيجة          | الدليل                                                                         |
| ------------------------------------------------------------------ | ---------------- | ------------------------------------------------------------------------------ |
| عزل القراءة بين مستأجرين (tenants/memberships/projects…)           | ✅ PASS          | `packages/db/test/rls.test.ts` ضمن `pnpm test`                                 |
| الفشل المغلق بلا سياق (`select from tenants/memberships` بلا GUC)  | ✅ PASS          | `packages/db/test/rls.test.ts`                                                 |
| رفض الكتابة عبر المستأجرين (RLS violation 42501)                   | ✅ PASS          | `packages/db/test/rls.test.ts`                                                 |
| RLS مفعّل/مفروض على كل الجداول العامة + الفهارس تبدأ بـ`tenant_id` | ✅ PASS          | `packages/db/test/rls.test.ts`                                                 |
| عزل خدمات النطاق (projects, documents, finance, sync, AI, BIM…)    | ✅ PASS          | اختبارات `packages/db/test/*.test.ts` (387 ناجحًا بعد إضافة اختبارات الفروع)   |
| عزل HTTP بين مستأجرين A/B                                          | ✅ PASS          | `apps/api/test/tenants.test.ts`، `p6.test.ts`، `p5.test.ts` ضمن 152 اختبار API |
| **PgBouncer transaction-mode: فشل مغلق**                           | ⏸ SKIPPED محليًا | `packages/db/test/rls-pgbouncer.test.ts` — يتطلب `PGBOUNCER_DATABASE_URL`      |
| **PgBouncer: عزل السياق مع التزامن**                               | ⏸ SKIPPED محليًا | نفس الملف — 4 اختبارات متخطاة                                                  |
| **PgBouncer: رفض الكتابة عبر المستأجرين**                          | ⏸ SKIPPED محليًا | نفس الملف                                                                      |

## 3. حالة PgBouncer

- **محليًا**: غير متاح (لا Docker ولا حزمة `pgbouncer`). الاختبارات الأربعة تُتخطى تلقائيًا بـ`describe.skipIf(!pooled)`.
- **في CI**: `.github/workflows/ci.yml` يشغّل حاوية `edoburu/pgbouncer:v1.26.1-p0` بوضع `POOL_MODE=transaction` على المنفذ 6432، ثم:
  `PGBOUNCER_DATABASE_URL=postgres://app_user:p01_ci_app@127.0.0.1:6432/p01_test pnpm --filter @p01/db test:pgbouncer`.
- **لا يوجد تشغيل فعلي لـCI** لغياب المستودع البعيد/التوكن ⇒ حالة البوابة: **BLOCKED (بيئة خارجية)** وليست PASS.
- عند توفير Docker/PgBouncer محليًا يمكن تشغيل الاختبارات الأربعة دون تعديل عبر ضبط `PGBOUNCER_DATABASE_URL` مع كلمة مرور `APP_DB_PASSWORD` الصحيحة.

## 4. ملاحظات تدقيق

- لا توجد استعلامات SQL مبنية بالسلاسل في مسارات الإنتاج (Drizzle معلماتي).
- `tenant_id` لا يُؤخذ من جسم الطلب كمعامل ثقة؛ يُشتق من المسار بعد التحقق من العضوية.
- الدوال `SECURITY DEFINER` المستثناة موثقة في `docs/security-review.md` مع `search_path` مثبت.
- لا تغيير على سياسات RLS في خطة التنفيذ هذه عدا الهجرة التقدمية 0014 التي تضيف سياسة DELETE متماثلة (قيد المستأجر/المشروع نفسه) على `schedule_dependencies`.

## 5. تحديث 2026-12-15 (خطة التنفيذ الرئيسية)

- أُعيد تشغيل حزمة `@p01/db` كاملة: **387 ناجحًا + 4 متخطاة (PgBouncer)** ضمن `pnpm test` — عزل RLS المباشر مؤكد من جديد على كل الخدمات.
- `db:test:prepare` أعاد بناء قاعدة الاختبار من الصفر مطبقًا الهجرات 0000–0014 بنجاح (سلامة الهجرات من الصفر PASS).
- بوابة PgBouncer تبقى **BLOCKED**: لا Docker ولا حزمة `pgbouncer` على هذه البيئة (تحقق بـ`command -v pgbouncer` → مفقود)، والاختبارات الأربعة تُتخطى تلقائيًا. لا تُغلق هذه البوابة إلا بتشغيل فعلي في CI/staging — انظر القسم 3.
