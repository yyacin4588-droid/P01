# P01 — منصة إدارة مشاريع البناء والهندسة

منصة SaaS متعددة الشركات لإدارة مشاريع البناء والهندسة: دراسات، تنفيذ، مراقبة تقنية، جودة، مالية، توثيق، واستغلال.
المرحلة الحالية: **P6 مكتملة محليًا مع بوابات خارجية متبقية** (كل المراحل P0–P6 منفذة ومختبرة محليًا: PostgreSQL/RLS + مصادقة MFA + مشاريع وهرميتها + GED وجودة وتخطيط ومالية + BIM/4D + ذكاء اصطناعي ومحمول + استلام واستغلال). حكم الجاهزية الحالي: **READY WITH EXTERNAL BLOCKERS** — انظر `docs/FINAL_PRODUCTION_READINESS_REPORT.md`.

> المرجع الأعلى للمشروع هو [`AGENTS.md`](./AGENTS.md). هذا الملف يشرح التشغيل فقط، ولا يعدّل أي قرار معماري.

## المحتويات الحالية

| المسار                 | الوصف                                                               |
| ---------------------- | ------------------------------------------------------------------- |
| `apps/api`             | NestJS 12 — API معياري، OpenAPI 3.1، مصادقة Better Auth + TOTP      |
| `packages/db`          | مخطط Drizzle، الهجرات، خدمات النطاق، RLS، سجل التدقيق، seed التطوير |
| `packages/schemas`     | مخططات zod المشتركة بين الواجهة والـAPI                             |
| `packages/shared`      | الثوابت، الصلاحيات، قوالب الأدوار، الأخطاء، أدوات التشفير وUUIDv7   |
| `docs/adr`             | القرارات المعمارية                                                  |
| `docs/PROGRESS.md`     | سجل التقدم والقرارات المؤقتة                                        |
| `docs/roles-matrix.md` | مصفوفة الأدوار والصلاحيات المولدة من المصدر                         |
| `docs/runbooks`        | إجراءات التشغيل والاستعادة                                          |
| `infra/docker`         | Docker Compose لبيئة التطوير (PostgreSQL 18)                        |

## المتطلبات

- Node.js **≥ 22** (تم التطوير والتحقق على Node 26).
- pnpm **12.18.0** (`corepack enable`).
- PostgreSQL **18** (عبر Docker Compose) أو PostgreSQL 17+ محليًا مع تعديل روابط الاتصال.
- Docker (اختياري، لتشغيل PostgreSQL وPgBouncer محليًا).

## البدء السريع

```bash
corepack enable
pnpm install
cp .env.example .env
```

حرّر `.env` واضبط على الأقل:

- `BETTER_AUTH_SECRET` (32 حرفًا عشوائيًا على الأقل)
- `DATA_ENCRYPTION_KEY` (32 بايت base64: `openssl rand -base64 32`)
- `APP_DB_PASSWORD` و`AUTH_DB_PASSWORD`
- `DEV_SEED_PASSWORD` (لبيانات التطوير فقط)

ثم شغّل قاعدة البيانات:

```bash
docker compose --env-file .env -f infra/docker/docker-compose.dev.yml up -d postgres
pnpm dev
```

`pnpm dev` ينفذ تلقائيًا: بناء الحزم → إنشاء قاعدة البيانات والأدوار → الهجرات → مزامنة الصلاحيات → seed التطوير → تشغيل API في وضع المراقبة.

تحقق من الجاهزية:

```bash
curl http://localhost:4000/health
# {"status":"ok","database":"up"}
```

## بيانات التطوير

عند `SEED_DEV_DATA=true` و`NODE_ENV=development` فقط:

| الشركة             | البريد             | كلمة المرور              |
| ------------------ | ------------------ | ------------------------ |
| Alpha Construction | `admin.a@p01.test` | قيمة `DEV_SEED_PASSWORD` |
| Beta Ingénierie    | `admin.b@p01.test` | قيمة `DEV_SEED_PASSWORD` |

الحسابان يملكان دور `owner`، وMFA إلزامي لهذا الدور؛ يجب تسجيل TOTP قبل استدعاء نقاط النهاية المحمية بالشركة.

## الأوامر

| الأمر                                   | الوظيفة                                                                             |
| --------------------------------------- | ----------------------------------------------------------------------------------- |
| `pnpm dev`                              | تهيئة قاعدة البيانات ثم تشغيل API                                                   |
| `pnpm build`                            | بناء كل الحزم والتطبيقات                                                            |
| `pnpm lint`                             | ESLint على كل المشروع                                                               |
| `pnpm typecheck`                        | TypeScript strict + اختبارات الأنواع                                                |
| `pnpm test`                             | بناء الحزم + تجهيز قاعدة الاختبار + كل الاختبارات (936 ناجحًا + 4 متخطاة PgBouncer) |
| `pnpm test:coverage`                    | نفس السابق مع حدود التغطية الإلزامية (الحزم ≥80%، التطبيقات ≥60%)                   |
| `pnpm format:check`                     | فحص تنسيق Prettier                                                                  |
| `pnpm test:e2e`                         | Playwright شامل (11/11) — يتطلب API على 4000 وWeb على 3000 و`E2E_TOTP_SECRET`       |
| `pnpm db:setup`                         | bootstrap + migrate + permissions + seed                                            |
| `pnpm db:test:prepare`                  | إعادة إنشاء مخططات قاعدة الاختبار (الهجرات 0000–0014 من الصفر)                      |
| `pnpm audit --audit-level=high`         | تدقيق الاعتماديات (حاليًا: No known vulnerabilities found)                          |
| `pnpm --filter @p01/api openapi:export` | توليد `docs/api/openapi.json` (يُتحقق بغياب diff)                                   |

## حالة التحقق (2026-12-15)

- السلسلة الكاملة خضراء: `pnpm lint && pnpm typecheck && pnpm test && pnpm build` (17/17، 17/17، 15/15، 10/10 مهام Turbo).
- التغطية 8/8 PASS دون تخفيض أي حد — التفاصيل في `docs/testing/COVERAGE_REPORT.md`.
- E2E: ‏11/11 PASS على بناء الإنتاج (رحلات P1–P6 + وصولية + لقطات).
- التدقيق: `pnpm audit --audit-level=high` نظيف — `docs/security/DEPENDENCY_AUDIT.md`.
- المتبقي BLOCKED خارجيًا فقط: PgBouncer/Docker/MinIO/ClamAV فعليًا، CI على GitHub، pgBackRest واستعادة staging، اختبار حمل ≥100K صف، مفاتيح LLM/Meta، جهاز Android، و46 قرار عميل — انظر `docs/REMAINING_WORK.md`.

## العزل بين الشركات

- كل جدول تشغيلي فيه `tenant_id`، وRLS مفعّل ومفروض (`FORCE ROW LEVEL SECURITY`) على كل الجداول.
- اتصال التطبيق يستخدم `app_user` غير المالك؛ اتصال المصادقة يستخدم `app_auth` منفصلًا.
- كل استعلام يمر عبر `withTenant(tenantId, userId, fn)` الذي يضبط `app.tenant_id` و`app.user_id` بـ`set_config(..., true)` داخل المعاملة.
- غياب السياق = صفر صفوف، وليس كل الصفوف.
- اختبارات العزل في `packages/db/test/rls.test.ts` وبوابة اختيارية عبر PgBouncer في `packages/db/test/rls-pgbouncer.test.ts`.

## الوثائق

- [التقرير النهائي للجاهزية](./docs/FINAL_PRODUCTION_READINESS_REPORT.md)
- [مصفوفة جاهزية الإنتاج](./docs/PRODUCTION_READINESS_MATRIX.md)
- [الأعمال المتبقية](./docs/REMAINING_WORK.md)
- [سجل التقدم](./docs/PROGRESS.md)
- [مصفوفة الأدوار](./docs/roles-matrix.md)
- [دليل التطوير المحلي](./docs/runbooks/local-development.md)
- [قرارات معمارية](./docs/adr/)

## المساهمة

- اتبع `AGENTS.md` حرفيًا.
- رسائل commit بصيغة Conventional Commits بالإنجليزية.
- لا تُدمج تغييرات دون نجاح: `pnpm lint && pnpm typecheck && pnpm test && pnpm build`.
