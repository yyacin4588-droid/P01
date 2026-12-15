# تقرير التغطية — P01 Platform

> **التاريخ**: 2026-12-15 (خط الأساس، ثم نتائج ما بعد الإصلاحات أدناه)
> **الأوامر**: `pnpm --filter @p01/<package> run test:coverage` لكل حزمة/تطبيق.
> **الحدود** (غير قابلة للتخفيض، وفق AGENTS.md §17.1 وإعدادات كل حزمة): الحزم statements/branches/functions/lines ≥ 80؛ التطبيقات (`@p01/api`، `@p01/mobile`) ≥ 60.

## الملخص (بعد إصلاحات المرحلة 3 — 2026-12-15)

| الحزمة/التطبيق | Statements | Branches | Functions | Lines | النتيجة                         |
| -------------- | ---------: | -------: | --------: | ----: | ------------------------------- |
| `@p01/shared`  |      97.70 |    91.04 |     91.66 | 97.68 | ✅ PASS                         |
| `@p01/ai`      |      99.12 |    93.88 |       100 | 99.07 | ✅ PASS                         |
| `@p01/schemas` |      99.75 |      100 |     98.95 | 99.74 | ✅ PASS                         |
| `@p01/offline` |        100 |    96.94 |       100 |   100 | ✅ PASS                         |
| `@p01/bim`     |      95.69 |    81.74 |     96.96 | 95.49 | ✅ PASS                         |
| `@p01/db`      |      95.53 |    87.44 |     98.95 | 96.24 | ✅ PASS                         |
| `@p01/api`     |      79.82 |    64.31 |     79.87 | 79.91 | ✅ PASS (عند عتبة التطبيقات 60) |
| `@p01/mobile`  |      94.92 |    88.68 |     94.30 | 94.73 | ✅ PASS                         |

أدلة التشغيل: `@p01/db` ‏387 ناجحًا + 4 متخطاة (PgBouncer) بـEXIT 0؛ `@p01/api` ‏216 ناجحًا بـEXIT 0. أُضيفت اختبارات حقيقية فقط (ملفات `*-branches.test.ts`) دون أي تغيير في `src` إلا إصلاحين موثقين في `BUGS.md` (BUG-005، BUG-006) ودون تغيير thresholds/exclude.

## خط الأساس (قبل الإصلاحات — للمرجعية التاريخية)

| الحزمة/التطبيق | Statements | Branches | Functions | Lines | النتيجة |
| -------------- | ---------: | -------: | --------: | ----: | ------- |
| `@p01/shared`  |      97.70 |    91.04 |     91.66 | 97.68 | ✅ PASS |
| `@p01/ai`      |      74.48 |    56.83 |     74.19 | 75.07 | ❌ FAIL |
| `@p01/schemas` |      86.69 |    43.05 |     46.87 | 86.32 | ❌ FAIL |
| `@p01/offline` |      81.01 |    56.48 |     74.62 | 81.46 | ❌ FAIL |
| `@p01/bim`     |      68.60 |    58.17 |     84.84 | 68.16 | ❌ FAIL |
| `@p01/db`      |      54.73 |    43.25 |     71.27 | 58.03 | ❌ FAIL |
| `@p01/api`     |      76.78 |    57.42 |     79.71 | 77.05 | ❌ FAIL |
| `@p01/mobile`  |      49.40 |    47.07 |     53.65 | 49.29 | ❌ FAIL |

## الملفات الأقل تغطية (خط الأساس)

### `@p01/ai`

- `retrieval.ts` 28.57% — `providers.ts` 51.35% — `assistants.ts` 71.42% — `text.ts` 76.92% — `tools.ts` 82.92% — `extractive.ts` 89.23%.

### `@p01/schemas`

- `parties.ts` 61.53% — `notification.ts` 66.66% — `planning.ts` 75% — `resources.ts` 78.57% — `ai.ts` 78.94% — `operations.ts` 79.41% — `collaboration.ts` 80.95% — `finance.ts` 82.05% — `bim.ts` 84.61% — `field.ts` 89.06%.
- الفروع منخفضة جدًا (43.05%) لأن مخططات كثيرة تعرّف تحققًا لم يُختبر مسار رفضه.

### `@p01/offline`

- `client.ts` 80.12% (branches 50.57%) — `transport.ts` 83.33% — `store.ts` 85.71% — `types.ts` 100%.

### `@p01/bim`

- `progress-render.ts` 1.02% (المساهم الأكبر في الفشل) — `ifc.ts` 91.09% — `clash.ts` 91.83% — `point-cloud.ts` 94.87% — `types.ts` 100%.

### `@p01/db`

- 0%: `admin.ts`, `exports.ts`؛ منخفضة: `collaboration.ts` 7.2%، `field.ts` 26.56%، `parties.ts` 38.13%، `resources.ts` 40.44%، `sync.ts` 44.5%، `dashboard-stream.ts` 46.87%، `finance.ts` 50.6%، `documents.ts` 55.19%، `planning.ts` 60.37%، `bim.ts` 67.72%، `whatsapp.ts` 71.42%، `operations.ts` 80.75%.

### `@p01/api`

- `virus-scanner.service.ts` 17.77% — `env.ts` 38.7% — `observations.controller.ts` 42.85% — `visits.controller.ts` 42.85% — `s3-storage.driver.ts` 52.29% — `meetings.controller.ts`/`contracts.controller.ts` 57.14% — عدة controllers عند 62.5–75% — `bootstrap.ts` 68.75% — `database.service.ts` 71.42% — `bim.service.ts` 75.8%.

### `@p01/mobile`

- 0%: `speech.ts`, `auth/permissions.ts`, `auth/token-store.ts`, `files/cache.ts`, `i18n/{ar,en,fr}.ts`, `lib/display.ts`, `preferences/storage.ts`, `workspace/storage.ts` — `lib/entities.ts` 78.8% — الباقي ≥ 95%.

## خطة المعالجة (المرحلة 3)

- إضافة اختبارات وحدة/مستودع حقيقية لكل ملف بلا تغيير `src` إلا لإصلاح عيب حقيقي.
- عدم تعديل إعدادات `coverage` أو thresholds أو `exclude` أو إضافة ignore.
- إعادة تشغيل `pnpm test:coverage` على مستوى الجذر والتحقق من 8/8 حزم/تطبيقات ناجحة.
