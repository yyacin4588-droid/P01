# دليل التطوير المحلي — P0

## 1. المتطلبات

- Node.js ≥ 22 (تم التحقق على Node 26.13).
- pnpm 12.18.0:
  ```bash
  corepack enable
  corepack prepare pnpm@12.18.0 --activate
  ```
- PostgreSQL 18 (موصى به عبر Docker) أو PostgreSQL 17+ محليًا.
- Git.
- Docker (اختياري): لتشغيل PostgreSQL وPgBouncer.

## 2. الإعداد الأول

```bash
pnpm install
cp .env.example .env
```

قيم إلزامية في `.env`:

```dotenv
BETTER_AUTH_SECRET=<32+ random characters>
DATA_ENCRYPTION_KEY=<base64 of 32 random bytes>
APP_DB_PASSWORD=<strong password>
AUTH_DB_PASSWORD=<strong password>
DEV_SEED_PASSWORD=<development-only password>
```

توليد الأسرار:

```bash
openssl rand -base64 48   # BETTER_AUTH_SECRET
openssl rand -base64 32   # DATA_ENCRYPTION_KEY
```

### استخدام PostgreSQL محلي بدل Docker

`.env.example` يفترض منفذ **5433** (Docker). إذا كان PostgreSQL المحلي على 5432، عدّل:

```dotenv
MIGRATION_DATABASE_URL=postgres://postgres:<admin-password>@127.0.0.1:5432/postgres
DATABASE_URL=postgres://app_user:<APP_DB_PASSWORD>@127.0.0.1:5432/p01_dev
AUTH_DATABASE_URL=postgres://app_auth:<AUTH_DB_PASSWORD>@127.0.0.1:5432/p01_dev
```

> ملاحظة بيئة التطوير الحالية: PostgreSQL المحلي **18.7**، وهو نفس الإصدار المستهدف للإنتاج وCI.

### تشغيل PostgreSQL 18

```bash
docker compose --env-file .env -f infra/docker/docker-compose.dev.yml up -d postgres
```

## 3. تهيئة قاعدة البيانات والتشغيل

```bash
pnpm dev
```

هذا الأمر:

1. يبني حزم `packages/*`.
2. ينشئ قاعدة `p01_dev` والدورين `app_user` و`app_auth` إن لم يوجدا.
3. يطبق الهجرات.
4. يزامن كتالوج الصلاحيات (59 صلاحية).
5. ينشئ بيانات التطوير إذا `SEED_DEV_DATA=true`.
6. يشغّل API على `http://localhost:4000`.

تحقق:

```bash
curl http://localhost:4000/health
```

المتوقع:

```json
{ "status": "ok", "database": "up" }
```

## 4. الاختبارات

```bash
pnpm test            # 92 اختبارًا في P0 (+4 PgBouncer اختيارية)
pnpm test:coverage   # مع حدود التغطية
```

قاعدة الاختبار `p01_test` تُعاد تهيئتها تلقائيًا قبل كل تشغيل. لا تشغّل الاختبارات بالتوازي مع اختبارات أخرى على نفس القاعدة.

### اختبار العزل عبر PgBouncer (اختياري محليًا، إلزامي في CI)

```bash
# بعد pnpm db:test:prepare
docker compose --env-file .env -f infra/docker/docker-compose.dev.yml --profile pooling up -d pgbouncer
$env:PGBOUNCER_DATABASE_URL="postgres://app_user:<APP_DB_PASSWORD>@127.0.0.1:6433/p01_test"
pnpm --filter @p01/db test:pgbouncer
```

بدون `PGBOUNCER_DATABASE_URL` تُتخطى هذه الحزمة، لكن اختبارات RLS المباشرة تبقى إلزامية.

## 5. إعادة ضبط كاملة

```bash
# حذف قاعدة التطوير وإعادة بنائها
pnpm db:bootstrap
pnpm db:migrate
pnpm db:seed:permissions
pnpm db:seed
```

لإعادة قاعدة الاختبار فقط:

```bash
pnpm db:test:prepare
```

## 6. استكشاف الأخطاء

| العرض                                                          | السبب المرجح                                  | الحل                                                                                   |
| -------------------------------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------- |
| `Missing required environment variable`                        | `.env` ناقص أو غير محمّل                      | تأكد من وجود `.env` في جذر المستودع                                                    |
| `password authentication failed for user "app_user"`           | كلمة المرور في `DATABASE_URL` لا تطابق الدور  | أعد تشغيل `pnpm db:bootstrap` بعد تصحيح `.env`                                         |
| `permission denied for table ...`                              | الاتصال بـ`app_user` خارج `withTenant`        | استخدم `withTenant` أو `withUser` دائمًا                                               |
| `0 rows` غير متوقع                                             | سياق المستأجر غير مضبوط                       | تحقق من `set_config('app.tenant_id', ..., true)` داخل المعاملة                         |
| `MFA_REQUIRED`                                                 | دور يتطلب MFA والحساب لم يسجل TOTP            | سجل TOTP عبر `/api/auth/two-factor/enable` ثم `/verify-totp`                           |
| فشل اختبارات API بعد تعديل `packages/db`                       | `dist` قديم                                   | `pnpm build:packages` ثم أعد الاختبار                                                  |
| `Cannot find module '@vercel/turbopack/postcss'` في `next dev` | `.next/dev` قديم بعد إعادة ربط `node_modules` | احذف `apps/web/.next` وأعد تشغيل `next dev`؛ لا حاجة لتغيير التبعيات                   |
| خمسة اختبارات PDF/DOE تعيد 503 مع `Chromium launch failed`     | متصفح Playwright غير مثبت محليًا              | `pnpm exec playwright install chromium` ثم أعد `pnpm test`                             |
| Expo CLI يعدّل `apps/mobile/tsconfig.json` تلقائيًا            | إعداد TypeScript الجذري في CLI                | شغّل Metro مع `EXPO_NO_TYPESCRIPT_SETUP=1` وأعد الملفات المعدّلة عبر Git إذا لزم الأمر |
| `pnpm: command not found` في هذه البيئة                        | pnpm غير موجود على PATH                       | استخدم الرابط المحلي `~/.local/bin/pnpm` (أو أضفه إلى PATH)                            |
| `adb devices` فارغ أو شاشة القفل تظهر في لقطة الجهاز           | الجهاز غير موصول أو مقفل بنمط                 | اطلب من المستخدم توصيله وفتحه؛ لا تحاول تجاوز قفل الشاشة                               |

## 7. الهجرات

- لا تعدّل قاعدة البيانات يدويًا.
- عدّل مخطط Drizzle في `packages/db/src/schema` ثم:
  ```bash
  pnpm --filter @p01/db generate
  ```
- راجع ملف SQL الناتج يدويًا، خصوصًا: `FORCE ROW LEVEL SECURITY`، السياسات، والصلاحيات.
- الهجرات forward-only. لا تعدّل هجرة مطبقة؛ أنشئ هجرة جديدة.

## 8. قبل إنشاء PR

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

يجب أن تنجح السلسلة كاملة، وأن يبقى `docs/api/openapi.json` متزامنًا مع الكود:

```bash
pnpm --filter @p01/api openapi:export
git diff --exit-code docs/api/openapi.json
```

## 9. نموذج BIM كامل لاختبار العارض ثلاثي الأبعاد

الملف `packages/bim/test/fixtures/full-building.ifc` هو نموذج IFC4 حقيقي للاختبار والتطوير (مبنى واحد، 3 طوابق، 48 عنصرًا بكميات QTO وخصائص مواد). يُستخدم في اختبارات `@p01/bim`، وهو مُرفوع أيضًا إلى مستأجر التطوير `alpha-construction` / المشروع `0045-0045` بحالة `ready`.

لفتح العارض بعد تشغيل المجموعة المحلية:

1. سجّل الدخول على `http://localhost:3000/ar/sign-in` بالحساب `admin.a@p01.test` وكلمة المرور من `DEV_SEED_PASSWORD`، ثم أدخل رمز TOTP من `~/.local/bin/p01-totp`.
2. افتح `http://localhost:3000/ar/t/alpha-construction/p/01a219c8-0d7c-7410-9a85-06ca87242b9a/bim`، واختر تبويب «العارض ثلاثي الأبعاد».
3. اختر النموذج «Full Building — 3 storeys»؛ يجب أن يظهر `canvas` و48 عنصرًا و3 طوابق، مع إمكانية اختيار العناصر وعرض معلوماتها.

إذا أُعيدت تهيئة قاعدة البيانات، يُرفع النموذج من الواجهة: تبويب «النماذج» → «استيراد نموذج IFC» → اختر الملف `packages/bim/test/fixtures/full-building.ifc` ← انتظر حتى تصبح الحالة `ready`. تُنشأ данные الاختبار هذه داخل `p01_dev` فقط؛ لا تُحمّل في الإنتاج.

## 10. التحقق على جهاز أندرويد حقيقي (USB)

```bash
adb devices                                # يجب أن يظهر الجهاز بحالة device ومفتوحًا
adb reverse tcp:8081 tcp:8081
adb reverse tcp:4000 tcp:4000
cd apps/mobile
EXPO_NO_TYPESCRIPT_SETUP=1 EXPO_NO_TELEMETRY=1 expo start --port 8081
adb shell am start -a android.intent.action.VIEW -d exp://localhost:8081 -p host.exp.exponent
adb exec-out screencap -p > /tmp/opencode/device-expo.png
adb shell uiautomator dump /sdcard/window.xml && adb shell cat /sdcard/window.xml
```

الشروط والمحدودات:

- لا تُجرَّب تجاوز قفل الشاشة؛ إذا ظهر `keyguard_pattern_view` في تفريغ الواجهة، اطلب من المستخدم فتح الجهاز ثم أعد المحاولة.
- Expo Go لا يوفّر `expo-speech-recognition`؛ الإملاء الصوتي يتطلب development build. الاستيراد الكسول في `apps/mobile/src/speech.ts` يمنع انهيار التطبيق ويظهر رسالة «الإملاء غير متاح».
- عند إعادة تشغيل Metro بعد تعديل ملفات الحزم، تحقق من سطر `Android Bundled ... modules` خلوّه من تحذيرات routes وأخطاء JS قبل الحكم على الواجهة.
