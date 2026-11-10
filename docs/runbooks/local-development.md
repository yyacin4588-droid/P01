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

> ملاحظة بيئة التطوير الحالية: PostgreSQL المحلي **17.11**، بينما الإنتاج وCI على **18**. الفرق موثق في ADR-0005.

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
4. يزامن كتالوج الصلاحيات (57 صلاحية).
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

| العرض                                                | السبب المرجح                                 | الحل                                                           |
| ---------------------------------------------------- | -------------------------------------------- | -------------------------------------------------------------- |
| `Missing required environment variable`              | `.env` ناقص أو غير محمّل                     | تأكد من وجود `.env` في جذر المستودع                            |
| `password authentication failed for user "app_user"` | كلمة المرور في `DATABASE_URL` لا تطابق الدور | أعد تشغيل `pnpm db:bootstrap` بعد تصحيح `.env`                 |
| `permission denied for table ...`                    | الاتصال بـ`app_user` خارج `withTenant`       | استخدم `withTenant` أو `withUser` دائمًا                       |
| `0 rows` غير متوقع                                   | سياق المستأجر غير مضبوط                      | تحقق من `set_config('app.tenant_id', ..., true)` داخل المعاملة |
| `MFA_REQUIRED`                                       | دور يتطلب MFA والحساب لم يسجل TOTP           | سجل TOTP عبر `/api/auth/two-factor/enable` ثم `/verify-totp`   |
| فشل اختبارات API بعد تعديل `packages/db`             | `dist` قديم                                  | `pnpm build:packages` ثم أعد الاختبار                          |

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
