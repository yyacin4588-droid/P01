# الأعمال المتبقية — P01 Platform

> **آخر تحديث**: 2026-12-23 (إغلاق GATE-PGB-01 بتشغيل اختبارات PgBouncer الفعلية + تحديثات إعادة التصميم).
> كل بند له حالة (`PENDING` / `IN_PROGRESS` / `DONE` / `BLOCKED`)، دليل التحقق، وسبب الحجب إن وجد.
> الحكم العام: **READY WITH EXTERNAL BLOCKERS** — انظر `docs/PRODUCTION_READINESS_MATRIX.md` و`docs/FINAL_PRODUCTION_READINESS_REPORT.md`.

## المرحلة 1 — إصلاحات العيوب (DONE)

- [x] BUG-001: إضافة `'wasm-unsafe-eval'` إلى CSP الإنتاجي في `apps/web/src/proxy.ts` — مُتحقق بالترويسة الحيّة وE2E ‏P4.
- [x] BUG-002: مصادقة E2E بجلسة محفوظة (`storageState`) دون إضعاف حد المعدل الإنتاجي — E2E كاملة دون 429.
- [x] BUG-003: تحديد تبويب «التقارير» بـ`exact: true` في `e2e/p2-journey.spec.ts`.
- [x] BUG-004: إصلاح `e2e/p5-screenshots.spec.ts` لإنشاء بيانات ديناميكية عبر الواجهة دون معرّف ثابت.
- [x] BUG-005 (اكتُشف أثناء التغطية): اقتطاع الميليثانية في خاتم `dashboard-stream.ts` لمنع إعادة الصفوف.
- [x] BUG-006 (اكتُشف أثناء التغطية): هجرة `0014` تمنح DELETE على `schedule_dependencies` — كان `deleteScheduleDependency` غير قابل للوصول (42501).

## المرحلة 2 — الاعتماديات (DONE)

- [x] معالجة 1 critical + 6 high (+8 moderate +2 low) عبر `overrides` في `pnpm-workspace.yaml`.
- [x] `pnpm audit --audit-level=high` يخرج 0 (`No known vulnerabilities found`، أُعيد تأكيده في 2026-12-15).
- [x] إعادة `lint/typecheck/test/build` خضراء؛ التفاصيل في `docs/security/DEPENDENCY_AUDIT.md`.

## المرحلة 3 — التغطية (DONE)

- [x] `@p01/ai` فروع 93.88%، `@p01/schemas` فروع 100%، `@p01/offline` فروع 96.94%، `@p01/bim` فروع 81.74%.
- [x] `@p01/db` فروع 87.44% (شُغّل مع PgBouncer فعليًا في 2026-12-23: 396 ناجحًا / 28 ملفًا دون تخطٍ).
- [x] `@p01/api` فروع 64.31% عند عتبة التطبيقات 60% (216 ناجحًا)؛ `@p01/mobile` فروع 88.68%.
- [x] بوابات التغطية الثماني `PASS` دون أي تغيير في thresholds/exclude — `docs/testing/COVERAGE_REPORT.md`.

## المرحلة 4 — E2E (DONE)

- [x] `pnpm build` و`pnpm lint` و`pnpm typecheck` نهائيًا: 17/17 و17/17 و10/10.
- [x] API + Web إنتاجيان محليًا، `/health` سليم، وترويسة CSP تحمل `'wasm-unsafe-eval'`.
- [x] مجموعة Playwright كاملة: **11/11 PASS** (setup + a11y×3 + P1 + P2 + P3 + P4 + P5 + P5-screenshots + P6).

## المرحلة 5 — PgBouncer وRLS (DONE — 2026-12-23)

- [x] اختبارات RLS المباشرة خضراء ضمن `@p01/db`.
- [x] تشغيل الاختبارات الأربعة عبر PgBouncer transaction-mode فعلي — **PASS**: `pgbouncer 1.26.2` محليًا بوضع `transaction` و`scram-sha-256` على `p01_test`؛ `test:pgbouncer` → 4/4، وحزمة `@p01/db` كاملة → 396/396 دون تخطٍ. انظر `docs/security/RLS_PGBOUNCER_VERIFICATION.md` (القسم 6) و`BUGS.md` (`GATE-PGB-01`).
- [x] سلامة الهجرات من الصفر: `db:test:prepare` يطبق 0000–0014 على قاعدة فارغة.

## المرحلة 6 — التكاملات الحقيقية والحاويات (BLOCKED)

- [ ] MinIO/ClamAV/Redis حقيقية عبر Docker — **BLOCKED** (لا Docker). PostgreSQL 18 وPgBouncer محليًا حيّان ومُتحقق منهما (PgBouncer أُغلق 2026-12-23).
- [ ] `Trivy` لصور الحاويات وIaC، `Semgrep`، `gitleaks` — **BLOCKED** (أدوات غير مثبتة محليًا؛ التكوين موجود في CI).
- [ ] استبدال mock Graph API ببيانات Meta حقيقية في اختبار حي — **BLOCKED** (لا بيانات Meta).

## المرحلة 7 — النسخ الاحتياطي والحمل (جزئي موثق / الباقي BLOCKED)

- [~] تمرين استعادة حقيقي جزئي: `pg_dump`/`pg_restore` على قاعدة اختبار فعلية استعاد **220/220 مستأجرًا، 293/293 مشروعًا، 72 جدولًا** — دليل على مسار النسخ/الاستعادة، لكنه **ليس** بديلًا عن pgBackRest PITR.
- [ ] تمرين استعادة pgBackRest فعلي على staging وقياس RTO/RPO — **BLOCKED** (لا Docker/pgBackRest/staging).
- [x] خطة الاستعادة واختبارات الوحدة (`pnpm test:restore-drill`) موجودة ومختبرة.
- [ ] اختبار حمل على staging ببيانات ≥100k صف وp95 ≤500ms — **BLOCKED**؛ الأحجام المحلية: audit_log 6049، documents 182، snags 194، projects 293، tenants 220.
- [ ] تحديث `docs/runbooks/load-test.md` بنتائج staging فعلية (يُنتظر البيئة).

## المرحلة 8 — تحسينات P4 المؤجلة (MP4 + مقارنة زمنية مكتملان / الباقي BLOCKED / SCOPE)

البنود المؤجلة صراحة بالقرار 45:

- [x] فيديو MP4 لتطور المشروع: `renderProgressMp4` عبر `ffmpeg` (H.264/yuv420p/faststart) مع بديل GIF تلقائي عند غياب `ffmpeg`؛ مثبت في صورة API وCI ومختبر بوحدة وتكامل (2026-12-22).
- [x] مقارنة prévu/réalisé الزمنية: حاسبة نقية في `packages/bim/src/comparison.ts` + مخطط استعلام + نقطة `GET .../bim/4d/planned-actual` + تبويب «المقارنة» في BIM مع تلوين planned/actual/variance وتفاصيل العنصر؛ 10 اختبارات وحدة واختبار تكامل HTTP وE2E ‏P4 (2/2) وتحقق حي على `P4-MXYXXE7L` (2026-12-22).
- [ ] المقارنة البصرية «مخطط/منفذ» عبر مسح Potree/صور الموقع (تحتاج بيانات مسح حقيقية)، BVH/IfcOpenShell، WebXR، Potree، أداء نموذج >100MB.
- **الحالة**: **BLOCKED** للبنود المتبقية لنقص البنية (IfcOpenShell/Python، بيانات مسح Potree حقيقية) و/أو قرار العميل 45؛ نواة BIM (استيراد IFC، عارض، clash AABB، point-cloud، تقدم 4D، فيديو MP4، مقارنة زمنية) منفذة ومختبرة وE2E ‏P4 خضراء.

## المرحلة 9 — إضافات P5 الإنتاجية (BLOCKED / SCOPE)

- [ ] RAG هجين pgvector/BM25 — **BLOCKED**: لا pgvector/ParadeDB؛ التنفيذ الحالي JSONB + FTS موثق بـADR-0013.
- [ ] OCR عربي/فرنسي (PaddleOCR) — **BLOCKED**: لا خدمة OCR/عينات حقيقية.
- [ ] مزود LLM حقيقي — **BLOCKED**: لا مفاتيح/DPA؛ طبقة التجريد والمسار الاستخراجي جاهزان ومختبران.
- [ ] WhatsApp Cloud API رسمي حي — **BLOCKED**: لا بيانات Meta؛ التكامل والـwebhook الموقّع والاختبارات موجودة.
- [ ] تحقق جهاز Android حقيقي (بصري/صوتي) — **BLOCKED**: `SM_J400F` مقفل/منقطع؛ الإملاء يحتاج development build لا Expo Go.

## المرحلة 10 — CI/CD الفعلي (BLOCKED)

- [x] فحص `.github/workflows/ci.yml`: يشمل lint/typecheck/tests+coverage/build/OpenAPI/PgBouncer وبوابات الأمان (gitleaks/audit/Semgrep/Trivy).
- [ ] تشغيل GitHub Actions فعليًا — **BLOCKED**: لا remote (`git remote -v` فارغ) ولا توكن.
- [ ] نشر staging/production عبر GHCR/Caddy — **BLOCKED**: لا بيئة/أسرار.

## المرحلة 11 — قرارات العميل (DONE للفهرس / PENDING للاعتماد)

- [x] إنشاء `docs/acceptance/CLIENT_DECISION_REGISTER.md` بالـ46 قرارًا وكلها `PENDING` + البيانات المطلوبة من العميل.
- [ ] اعتماد العميل للقرارات — **BLOCKED**: يتطلب جلسة العميل (اسم تجاري، نطاق، مزود LLM، إقامة بيانات، Tenant Zero…).

## المرحلة 12 — تحديث الوثائق (DONE)

- [x] تحديث `README.md` (الحالة P6 + التحصين، أرقام الاختبارات، الأوامر الفعلية).
- [x] تحديث `docs/PROGRESS.md` بنتائج التنفيذ.
- [x] تحديث `docs/security-review.md` (تدقيق نظيف، CSP، هجرة 0014، مخاطر متبقية محدثة).
- [x] توثيق حالة النشر/التشغيل والبيانات المطلوبة للإنتاج في التقرير النهائي.
- [x] التحقق من عقد OpenAPI: `openapi:export` دون diff.

## المرحلة 13 — التقرير النهائي (DONE)

- [x] `docs/FINAL_PRODUCTION_READINESS_REPORT.md` بحكم واحد صريح: **READY WITH EXTERNAL BLOCKERS**.
- [x] تحديث `CHANGELOG.md` و`BUGS.md` و`PRODUCTION_READINESS_MATRIX.md` و`PROJECT_MEMORY.md` و`DECISIONS.md`.
