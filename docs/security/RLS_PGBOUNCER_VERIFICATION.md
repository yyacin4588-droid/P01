# التحقق من عزل المستأجرين وPgBouncer — P01 Platform

> **التاريخ**: 2026-12-15
> **النطاق**: `packages/db` (RLS، `withTenant`/`withUser`)، هجرات `0000`–`0014`، اختبارات PgBouncer transaction-mode.
> **آخر تحديث**: 2026-12-23 — أُغلقت بوابة PgBouncer بتشغيل فعلي لـ`pgbouncer 1.26.2` بوضع transaction-mode: 4/4 اختبارات PgBouncer ناجحة و396/396 لحزمة `@p01/db` دون تخطٍ (القسم 6).

## 1. البنية المتحقق منها بالكود

- كل جدول تشغيلي يحمل `tenant_id UUID NOT NULL` (وجداول المشاريع `project_id`).
- `ENABLE ROW LEVEL SECURITY` و`FORCE ROW LEVEL SECURITY` على كل الجداول العامة؛ دور التطبيق `app_user` غير مالك والدور `app_auth` منفصل.
- السياق يُضبط داخل المعاملة فقط عبر `set_config('app.tenant_id', $1, true)` و`set_config('app.user_id', $1, true)` في `packages/db/src/client.ts` (`withTenant`/`withUser`/`withTenantScope`).
- غياب السياق ⇒ `current_setting(..., true)` يعيد NULL ⇒ السياسة ترفض/تصفر الصفوف (فشل مغلق).
- الهجرات 15 ملفًا (`0000_init.sql` … `0014_schedule-dependencies-delete.sql`) وسجل `_journal.json` متسق؛ لا تعديل يدوي على المخطط. الهجرة 0014 تقدمية (forward-only) تصلح BUG-006: تضيف `GRANT DELETE` وسياسة DELETE مقيدة بالمستأجر/المشروع على `schedule_dependencies` (كان الحذف يفشل بـ42501).
- فهارس الجداول الكبيرة تبدأ بـ`tenant_id` (مختبر في `rls.test.ts`).

## 2. نتائج الاختبارات المحلية

| الاختبار                                                           | النتيجة              | الدليل                                                                         |
| ------------------------------------------------------------------ | -------------------- | ------------------------------------------------------------------------------ |
| عزل القراءة بين مستأجرين (tenants/memberships/projects…)           | ✅ PASS              | `packages/db/test/rls.test.ts` ضمن `pnpm test`                                 |
| الفشل المغلق بلا سياق (`select from tenants/memberships` بلا GUC)  | ✅ PASS              | `packages/db/test/rls.test.ts`                                                 |
| رفض الكتابة عبر المستأجرين (RLS violation 42501)                   | ✅ PASS              | `packages/db/test/rls.test.ts`                                                 |
| RLS مفعّل/مفروض على كل الجداول العامة + الفهارس تبدأ بـ`tenant_id` | ✅ PASS              | `packages/db/test/rls.test.ts`                                                 |
| عزل خدمات النطاق (projects, documents, finance, sync, AI, BIM…)    | ✅ PASS              | اختبارات `packages/db/test/*.test.ts` (387 ناجحًا بعد إضافة اختبارات الفروع)   |
| عزل HTTP بين مستأجرين A/B                                          | ✅ PASS              | `apps/api/test/tenants.test.ts`، `p6.test.ts`، `p5.test.ts` ضمن 152 اختبار API |
| **PgBouncer transaction-mode: فشل مغلق**                           | ✅ PASS (2026-12-23) | `packages/db/test/rls-pgbouncer.test.ts` — 4/4 مع PgBouncer 1.26.2             |
| **PgBouncer: عزل السياق مع التزامن**                               | ✅ PASS (2026-12-23) | نفس الملف — 4 اختبارات ناجحة                                                   |
| **PgBouncer: رفض الكتابة عبر المستأجرين**                          | ✅ PASS (2026-12-23) | نفس الملف                                                                      |

## 3. حالة PgBouncer

- **محليًا (2026-12-23)**: `pgbouncer 1.26.2` مثبت، ويعمل على `127.0.0.1:6433` بوضع `pool_mode=transaction` و`auth_type=scram-sha-256` و`ignore_startup_parameters=extra_float_digits,statement_timeout` مقابل `p01_test` بعد `pnpm db:test:prepare`. الاختبارات الأربعة نجحت (غير متخطاة)، وحزمة `@p01/db` كاملة أعطت 396/396.
- **في CI**: `.github/workflows/ci.yml` يشغّل حاوية `edoburu/pgbouncer:v1.26.1-p0` بوضع `POOL_MODE=transaction` على المنفذ 6432، ثم:
  `PGBOUNCER_DATABASE_URL=postgres://app_user:p01_ci_app@127.0.0.1:6432/p01_test pnpm --filter @p01/db test:pgbouncer`.
- **CI**: المسار مهيأ في `.github/workflows/ci.yml` (حاوية `edoburu/pgbouncer` بوضع transaction على 6432 ثم `test:pgbouncer`)، ولم يُشغَّل GitHub Actions بعد لغياب المستودع البعيد/التوكن؛ هذا لا يمنع إغلاق البوابة محليًا.
- **الحالة**: ✅ **PASS محليًا (2026-12-23)** — انظر القسم 6.

## 4. ملاحظات تدقيق

- لا توجد استعلامات SQL مبنية بالسلاسل في مسارات الإنتاج (Drizzle معلماتي).
- `tenant_id` لا يُؤخذ من جسم الطلب كمعامل ثقة؛ يُشتق من المسار بعد التحقق من العضوية.
- الدوال `SECURITY DEFINER` المستثناة موثقة في `docs/security-review.md` مع `search_path` مثبت.
- لا تغيير على سياسات RLS في خطة التنفيذ هذه عدا الهجرة التقدمية 0014 التي تضيف سياسة DELETE متماثلة (قيد المستأجر/المشروع نفسه) على `schedule_dependencies`.

## 5. تحديث 2026-12-15 (خطة التنفيذ الرئيسية)

- أُعيد تشغيل حزمة `@p01/db` كاملة: **387 ناجحًا + 4 متخطاة (PgBouncer)** ضمن `pnpm test` — عزل RLS المباشر مؤكد من جديد على كل الخدمات.
- `db:test:prepare` أعاد بناء قاعدة الاختبار من الصفر مطبقًا الهجرات 0000–0014 بنجاح (سلامة الهجرات من الصفر PASS).
- كانت بوابة PgBouncer **BLOCKED** في ذلك التاريخ لغياب Docker/حزمة `pgbouncer`، ثم أُغلقت فعليًا في 2026-12-23 بعد تثبيت `pgbouncer 1.26.2` — انظر القسم 6.

## 6. إغلاق بوابة PgBouncer (2026-12-23)

- **الإعداد:** `pgbouncer 1.26.2` على `127.0.0.1:6433` ← PostgreSQL 18 على `127.0.0.1:5432` قاعدة `p01_test`، مع `pool_mode=transaction`، `auth_type=scram-sha-256`، `max_client_conn=50`، `default_pool_size=10`، `ignore_startup_parameters=extra_float_digits,statement_timeout`، بعد `pnpm db:test:prepare` (تزامنت 59 صلاحية).
- **الاختبارات المستهدفة:** `PGBOUNCER_DATABASE_URL=postgres://app_user:***@127.0.0.1:6433/p01_test pnpm --filter @p01/db test:pgbouncer` → **Test Files 1 passed (1)، Tests 4 passed (4)**.
- **الحزمة كاملة:** نفس المتغير مع `pnpm --filter @p01/db test` → **Test Files 28 passed (28)، Tests 396 passed (396)** دون أي اختبار متخطى.
- **البند:** `GATE-PGB-01` → **FIXED** في `BUGS.md` والمرحلة 5 في `REMAINING_WORK.md` → **DONE**.
