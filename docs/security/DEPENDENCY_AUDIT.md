# تدقيق الاعتماديات — P01 Platform

> **التاريخ**: 2026-12-15
> **الأمر**: `pnpm audit --json` (pnpm 12.18.0، 1503 اعتمادية إجمالًا: 960 prod، 315 dev، 266 optional).
> **النتيجة**: 17 ثغرة — **1 critical، 6 high، 8 moderate، 2 low**.
> **الحالة**: ✅ **مُعالجة بالكامل (2026-12-15)** — `pnpm audit --audit-level=high` → `No known vulnerabilities found` (خروج 0). انظر قسم «النتيجة النهائية» أدناه.

## ملخص الثغرات

|   # | الشدة    | الحزمة        | النطاق المصاب       | الإصلاح    | المعرّف             | المسارات الرئيسية                                                                                     |
| --: | -------- | ------------- | ------------------- | ---------- | ------------------- | ----------------------------------------------------------------------------------------------------- |
|   1 | Critical | `cross-spawn` | `>=7.0.0 <7.1.0`    | `>=7.1.0`  | GHSA-ghv9-86vm-4v8m | `eslint` وتوابع `typescript-eslint`                                                                   |
|   2 | High     | `cross-spawn` | `>=7.0.4 <7.1.0`    | `>=7.1.0`  | GHSA-m6qr-m48x-3xhh | `eslint` + `@react-native/dev-middleware` عبر `expo`/`better-auth`                                    |
|   3 | High     | `cross-spawn` | `>=7.0.0 <7.1.1`    | `>=7.1.1`  | GHSA-w3gc-668g-rf8f | `eslint` وتوابعها                                                                                     |
|   4 | High     | `unzipper`    | `<=0.12.4`          | `>=0.12.5` | GHSA-2756-j7rr-9464 | `apps/api > exceljs > unzipper`                                                                       |
|   5 | High     | `ws`          | `>=8.0.0 <8.23.0`   | `>=8.23.0` | GHSA-37g9-w4hg-h9qr | `lighthouse > puppeteer-core > ws`، `better-auth > drizzle-orm > expo-sqlite > expo > @expo/cli > ws` |
|   6 | High     | `ws`          | `>=7.0.0 <7.5.14`   | `>=7.5.14` | GHSA-37g9-w4hg-h9qr | `better-auth > drizzle-orm > expo-sqlite > expo > react-native > ws`                                  |
|   7 | High     | `minimatch`   | `>=11.0.0 <=11.0.6` | `>=11.0.7` | GHSA-cf2h-pxjq-68xw | `lighthouse > @sentry/node > … > minimatch`، `apps/api > @nestjs/cli > minimatch`                     |
|   8 | Moderate | `esbuild`     | `<=0.24.2`          | `>=0.25.0` | GHSA-67mh-4wv8-2f99 | `better-auth > drizzle-kit > @esbuild-kit/* > esbuild`                                                |
|   9 | Moderate | `uuid`        | `<11.1.1`           | `>=11.1.1` | GHSA-w5hq-g745-h8pq | `apps/api > exceljs > uuid`                                                                           |
|  10 | Moderate | `minimatch`   | `>=7.0.0 <11.0.1`   | `>=11.0.1` | GHSA-g3hv-75wg-m249 | `eslint > @eslint/config-array > minimatch`                                                           |
|  11 | Moderate | `minimatch`   | `>=7.4.0 <=11.0.7`  | `>=11.0.8` | GHSA-c859-jr93-m5j4 | `eslint` وتوابعها                                                                                     |
|  12 | Moderate | `minimatch`   | `>=11.0.3 <=11.0.7` | `>=11.0.8` | GHSA-hqmv-qgp3-jx75 | `lighthouse > @sentry/node > … > minimatch`، `apps/api > @nestjs/cli > minimatch`                     |
|  13 | Moderate | `glob`        | `>=13.0.5 <=14.0.5` | `>=14.0.6` | GHSA-qxr8-q827-836c | `lighthouse > @sentry/node > @sentry/bundler-plugins > glob`                                          |
|  14 | Moderate | `glob`        | `<=14.0.5`          | `>=14.0.6` | GHSA-c6wh-w8c3-cv3g | `exceljs > archiver > archiver-utils > glob`، `exceljs > unzipper > fstream > rimraf > glob`          |
|  15 | Moderate | `terser`      | `>=5.0.0 <5.51.3`   | `>=5.51.3` | GHSA-6jpm-p5cq-9q44 | `vitest > vite > terser`، `expo > metro-minify-terser > terser`                                       |
|  16 | Low      | `esbuild`     | `>=0.27.3 <0.28.1`  | `>=0.28.1` | GHSA-g7r4-m6w7-qqqr | `tsx > esbuild`، `drizzle-kit > tsx > esbuild`                                                        |
|  17 | Low      | `node-forge`  | `<=1.4.3`           | `>=1.4.4`  | GHSA-w73w-hhm4-q25p | `expo > @expo/cli > node-forge`                                                                       |

## تحليل الأثر

- **ثغرات وقت التطوير/البناء** (`eslint`, `lighthouse`, `@nestjs/cli`, `vitest/vite/terser`, `tsx/esbuild`): لا تُشحن في حزمة الإنتاج لكنها تدخل بوابة `pnpm audit --audit-level=high` وتُعالج عبر overrides.
- **ثغرات على مسار الإنتاج**:
  - `exceljs > unzipper` (Zip Slip عند فك أرشيفات ZIP): يُستخدم في مسارات الاستيراد/التصدير؛ يجب رفع `unzipper` إلى `>=0.12.5`.
  - `exceljs > uuid` (عدم فحص حدود buffer في v3/v5/v6): رفع `uuid` أو overrides متوافق.
  - `expo-sqlite > @expo/cli > ws/node-forge`: تسحب `better-auth > drizzle-orm` اعتماديات `expo-sqlite` الاختيارية إلى شجرة API رغم عدم استخدامها على الخادم؛ تُعالج عبر overrides أو تثبيت نسخ آمنة.
  - `cross-spawn` عبر `@react-native/dev-middleware` يأتي أيضًا من مسار API غير المستخدم وقت التشغيل لكن يجب إغلاقه.

## خطة المعالجة

1. إضافة `pnpm.overrides` في `package.json` الجذر لتثبيت النسخ المصححة: `cross-spawn@>=7.1.1`، `unzipper@>=0.12.5`، `ws@>=8.23.0` (وفرع 7 عبر 7.5.14+ حسب التوافق)، `minimatch@>=11.0.8` حيث لا يكسر ESLint، `glob@>=14.0.6`، `terser@>=5.51.3`، `esbuild@>=0.25.0` (مع التحقق من توافق `tsx`/`drizzle-kit`)، `uuid@>=11.1.1`، `node-forge@>=1.4.4`.
2. تشغيل `pnpm install` وتحديث القفل، ثم `pnpm audit --audit-level=high` (يجب 0 high/critical) وتوثيق أي moderate/low متبقٍ.
3. تشغيل `pnpm lint && pnpm typecheck && pnpm test && pnpm build` للتأكد من عدم كسر.
4. إذا تعذّر ترقية حزمة لكسر توافق مؤكد، توثيق الثغرة كـ`RISK_ACCEPTED`/`BLOCKED` مع سبب ومقارنة بدائل — دون إسكات التدقيق.

## حالة بند CI

- `.github/workflows/ci.yml` يشغّل `pnpm audit --audit-level=high` ويفشل على high/critical.
- لا يوجد تشغيل CI فعلي لغياب المستودع البعيد.

## النتيجة النهائية (2026-12-15)

نُفّذت خطة المعالجة عبر `overrides` في `pnpm-workspace.yaml` (الإصدارات المصححة المثبتة: `cross-spawn 7.1.2`، `unzipper 0.12.5`، `ws 8.23.2/7.5.15`، `minimatch 11.0.13`، `esbuild 0.28.2`، `uuid 11.1.1`، `glob 14.0.9`، `archiver-utils>glob 14.0.9`، `terser 5.51.4`، `node-forge 1.4.5`) ثم `pnpm install` لتحديث القفل.

- `pnpm audit --audit-level=high` → **`No known vulnerabilities found`** (EXIT 0)، أُعيد تأكيده بعد إغلاق الخطة.
- سلسلة التحقق الكاملة بعد التثبيت خضراء: `build:packages` ‏7/7 ثم لاحقًا `lint/typecheck/test/build` ‏17/17 و17/17 و15/15 و10/10.
- قيد التوافق الموثق الوحيد: `archiver-utils>glob` ثُبّت على 14.0.9 لأن exceljs/archiver يستعملان واجهة `.sync` الشائعة في glob@14 (تحقق فعليًا بتشغيل مسارات الاستيراد/التصدير في الاختبارات).
