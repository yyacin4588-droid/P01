# سجل التغييرات — P01 Platform

> يسجل هذا الملف التغييرات المنفذة أثناء خطة التنفيذ الرئيسية (2026-12-15) فوق خط الأساس `2c5951f`.

## [Unreleased] — 2026-12-15

### Baseline

- تسجيل خط الأساس التنفيذي في `docs/EXECUTION_BASELINE.md`: 435 اختبارًا ناجحًا و4 متخطاة، فشل التغطية في 7 حزم، 17 ثغرة اعتماديات، 4 عيوب معروفة قابلة لإعادة الإنتاج.
- إنشاء ملفات المتابعة: `PROJECT_MEMORY.md`، `BUGS.md`، `DECISIONS.md`، `CHANGELOG.md`، `docs/REMAINING_WORK.md`، `docs/PRODUCTION_READINESS_MATRIX.md`، `docs/testing/COVERAGE_REPORT.md`، `docs/security/DEPENDENCY_AUDIT.md`، `docs/security/RLS_PGBOUNCER_VERIFICATION.md`، `docs/acceptance/CLIENT_DECISION_REGISTER.md`.

### Fixed

- BUG-001: إضافة `'wasm-unsafe-eval'` فقط إلى CSP الإنتاج (دون `'unsafe-eval'`) في `apps/web/src/proxy.ts`؛ تحقق عبر ترويسة CSP ونجاح E2E لـBIM.
- BUG-002/003/004: مصادقة E2E بجلسة محفوظة (`storageState`) دون إضعاف حد المعدل الإنتاجي، محدد تبويب دقيق، ولقطات P5 ببيانات ديناميكية عبر الواجهة (11/11 E2E ناجحة).
- SEC-DEP-01: تثبيت إصدارات مصححة عبر `overrides` في `pnpm-workspace.yaml`؛ `pnpm audit --audit-level=high` نظيف.
- BUG-005: اقتطاع `date_trunc('milliseconds', …)` في شرط خاتم `dashboard-stream.ts` لمنع إعادة الصفوف بين الصفحات.
- BUG-006: هجرة `0014_schedule-dependencies-delete.sql` تمنح DELETE وسياسة DELETE مقيدة بالمستأجر/المشروع على `schedule_dependencies`؛ حُذف التبعية يعمل الآن (اختبار محدّث في `planning-documents-branches.test.ts`).
- GATE-COV-01: اختبارات فروع حقيقية جديدة في الحزم السبع؛ كل بوابات التغطية PASS دون تغيير thresholds (تفاصيل في `docs/testing/COVERAGE_REPORT.md`).

### Added / Synced

- مزامنة وثائق المرحلتين 12–13: `README.md`، `docs/PROGRESS.md`، `docs/security-review.md`، `PROJECT_MEMORY.md`، `DECISIONS.md`، `docs/PRODUCTION_READINESS_MATRIX.md`، `docs/REMAINING_WORK.md`، `docs/security/RLS_PGBOUNCER_VERIFICATION.md`، `docs/security/DEPENDENCY_AUDIT.md`.
- التقرير النهائي `docs/FINAL_PRODUCTION_READINESS_REPORT.md` بحكم **READY WITH EXTERNAL BLOCKERS** وأدلة كل بوابة.
- تمرين استعادة جزئي موثق (pg_dump/pg_restore: 220/220 مستأجرًا) — لا يُحسب بديلًا عن pgBackRest على staging.
