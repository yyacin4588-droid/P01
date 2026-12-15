# ذاكرة المشروع التنفيذية — P01 Platform

> مرجع سريع للوكيل/المهندس التالي. المرجع الأعلى يبقى `AGENTS.md`، والحالة التاريخية في `docs/PROGRESS.md`.

## الهوية والبنية

- منصة SaaS متعددة الشركات لإدارة مشاريع البناء والهندسة (GED, réserves, qualité, planning, finance, BIM, IA, mobile offline).
- Monorepo pnpm + Turborepo:
  - `apps/web` Next.js 16 (ar/fr/en + RTL) — `apps/web/src/proxy.ts` للرؤوس وCSP.
  - `apps/api` NestJS 12 + OpenAPI 3.1 + Better Auth (TOTP، bearer) + throttler (Redis/fallback).
  - `apps/worker` BullMQ workers.
  - `apps/mobile` Expo / React Native + SQLite/SQLCipher + PowerSync + tus.
  - `packages/db` Drizzle + PostgreSQL 18 + RLS (`withTenant`/`withUser`) + 15 هجرة (`0000`–`0014`؛ 0014 إصلاح BUG-006 لسياسة DELETE على `schedule_dependencies`).
  - `packages/shared`, `schemas`, `ui`, `ai`, `bim`, `offline`.
- عزل المستأجرين: RLS إلزامي مع `FORCE ROW LEVEL SECURITY`، دور `app_user` غير مالك، `set_config('app.tenant_id', …, true)` داخل المعاملة فقط.
- الأدوار والصلاحيات: 20 قسمًا، 12 دورًا نظاميًا، 59 صلاحية (`docs/roles-matrix.md`)، فحص guard + RLS معًا.

## أوامر التحقق

```bash
pnpm lint
pnpm typecheck
pnpm test              # يبني الحزم + يجهز قاعدة الاختبار + كل الاختبارات
pnpm test:coverage     # يفرض حدود التغطية: الحزم ≥80%، التطبيقات (api/mobile) ≥60% — 8/8 PASS (2026-12-15)
pnpm build
pnpm format:check
pnpm test:restore-drill
pnpm --filter @p01/api openapi:export   # ثم git diff --exit-code docs/api/openapi.json
pnpm test:e2e          # يتطلب API (4000) + Web (3000) + E2E_TOTP_SECRET
```

## البيئة المحلية الحالية

- Node v26.15.0؛ pnpm 12.18.0 عبر `/home/haito/.local/bin/pnpm`.
- PostgreSQL 18.7 محلي: `/home/haito/pg-local` (بيانات `/home/haito/pg-data`)، تشغيل:
  `LD_LIBRARY_PATH=/home/haito/pg-local/usr/lib /home/haito/pg-local/usr/bin/pg_ctl -D /home/haito/pg-data -l /home/haito/pg-data/server.log start`
- لا Docker/PgBouncer/Redis/MinIO/ClamAV محليًا.
- لا مستودع Git بعيد (`git remote -v` فارغ).
- Playwright Chromium مثبت.
- حسابات dev: `admin.a@p01.test` / `admin.b@p01.test` بكلمة المرور من `DEV_SEED_PASSWORD` في `.env`؛ سر TOTP في `/home/haito/.local/share/p01-dev-totp.txt`؛ أدوات مساعدة `/home/haito/.local/bin/p01-totp`.
- استخدم `http://localhost:3000` لا `127.0.0.1:3000` للويب. عند فشل Turbopack بعد إعادة الربط احذف `apps/web/.next` وأعد التشغيل.
- Expo/Metro: `EXPO_NO_TYPESCRIPT_SETUP=1 EXPO_NO_TELEMETRY=1` ثم `expo start`; استعد أي تعديل تلقائي على `tsconfig` إن حدث.

## ملفات محفوظة (لا تُحذف/تُستبدل)

- `all.md`، `allCODE/`، `docs/FULL_PROJECT_REPORT.md` — أعمال موجودة مسبقًا وغير متتبعة.
- `docs/PROGRESS.md`، `docs/adr/` (20)، `docs/runbooks/` (9)، `docs/kpi-definitions.md`، `docs/roles-matrix.md`، `docs/security-review.md`، `docs/client-approval-session.md`.

## خط الأساس والوثائق التنفيذية

- خط الأساس: `docs/EXECUTION_BASELINE.md` (اختبارات 435/4 متخطاة، تغطية، تدقيق، بيئة).
- العيوب: `BUGS.md`.
- القرارات: `DECISIONS.md`.
- التغييرات: `CHANGELOG.md`.
- المتبقي: `docs/REMAINING_WORK.md`.
- مصفوفة الجاهزية: `docs/PRODUCTION_READINESS_MATRIX.md` (الحكم: READY WITH EXTERNAL BLOCKERS).
- التقرير النهائي: `docs/FINAL_PRODUCTION_READINESS_REPORT.md`.
- تفاصيل: `docs/testing/COVERAGE_REPORT.md`، `docs/security/DEPENDENCY_AUDIT.md`، `docs/security/RLS_PGBOUNCER_VERIFICATION.md`، `docs/acceptance/CLIENT_DECISION_REGISTER.md`.

## قواعد العمل

- لا TODO/كود وهمي/بيانات mock في مسارات الإنتاج.
- كل شاشة: loading/empty/error + صلاحيات + i18n ثلاثي + RTL.
- لا تعدل مخطط DB يدويًا؛ الهجرات forward-only.
- لا تخفض حدود التغطية أو تتخطَّ اختبارات فاشلة.
- لا commit/push دون طلب صريح؟ (المشروع يطلب commits صغيرة عند التنفيذ؛ لا دفع لمستودع بعيد.)
- عند تعديل سلوك أمني/مصادقة/ملفات/مالي راجع `docs/security-review.md` وحدّثه.
