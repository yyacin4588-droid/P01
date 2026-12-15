# Runbook — النشر والتحديث (Deploy & Upgrade)

> **الهدف**: نشر إصدار جديد بأمان مع هجرات تقدمية فقط وإمكانية تراجع.
> **البيئات**: `dev` (محلي)، `staging` (نسخة مصغرة)، `production`.

---

## 1. المتطلبات لمرة واحدة

1. خادم Linux به Docker Engine 27+ وDocker Compose v2.
2. DNS: `P01_DOMAIN` و`storage.P01_DOMAIN` يشيران إلى الخادم.
3. منافذ 80/443 مفتوحة (Caddy يصدر الشهادات تلقائيًا).
4. `.env.production` مشتق من `.env.example` مع:
   - `NODE_ENV=production`
   - `STORAGE_DRIVER=s3` و`CLAMAV_MODE=clamd` (يفرضهما مخطط البيئة)
   - `REDIS_PASSWORD` عشوائي وآمن لعناوين URL (بدون `@` أو `:`)، و`RATE_LIMIT_MAX`/`RATE_LIMIT_TTL_MS` حسب الحمل المتوقع
   - `BETTER_AUTH_SECRET` و`DATA_ENCRYPTION_KEY` عشوائيان
   - `CORS_ORIGINS` و`WEB_ORIGIN` و`API_PUBLIC_URL` على النطاق الحقيقي
   - `SEED_DEV_DATA=false`
5. نسخة احتياطية أولية + التحقق من `pgbackrest info`.

---

## 2. بناء الصور

### 2.1 على الخادم (موصى به)

```bash
git pull --ff-only
docker compose -f infra/docker/docker-compose.prod.yml --env-file .env.production build
```

> تُمرَّر `NEXT_PUBLIC_API_URL` كـbuild arg من `P01_PUBLIC_URL`. **تغيير النطاق يتطلب إعادة بناء صورة web.**

### 2.2 من CI (GHCR)

عند تفعيل الدفع إلى GHCR (فرع `main`)، اسحب الصور:

```bash
docker login ghcr.io -u <user> --password-stdin
docker compose -f infra/docker/docker-compose.prod.yml pull
```

> صور CI تُبنى بعنوان placeholder ما لم يُضبط متغير المستودع `P01_PUBLIC_URL` ‏(GitHub → Settings → Secrets and variables → Actions → Variables) قبل الدفع؛ عند ضبطه تُبنى صورة web بعنوان API الحقيقي لأنّ `NEXT_PUBLIC_API_URL` يُدمج وقت البناء. صورة PostgreSQL المخصصة (pgBackRest) لا تُنشر إلى GHCR وتُبنى من المصدر على الخادم دائمًا، وتُسحب فقط صورتا api وweb عبر `pull`.

---

## 3. أول نشر

1. شغّل PostgreSQL وMinIO وRedis وClamAV:
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml up -d postgres minio redis clamd
   ```
2. أنشئ الأدوار وقاعدة البيانات (مرة واحدة):
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml run --rm api \
     node packages/db/dist/scripts/bootstrap.js
   ```
3. طبّق الهجرات:
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml run --rm api \
     node packages/db/dist/scripts/migrate.js
   ```
4. ازرع الصلاحيات:
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml run --rm api \
     node packages/db/dist/scripts/seed-permissions.js
   ```
5. أنشئ أول مستأجر من `/sign-up` (Tenant Zero) ثم فعّل MFA للحساب الإداري.
6. ارفع الواجهة والـAPI والوكيل العكسي:
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml up -d api web caddy
   ```
7. تحقق:
   ```bash
   curl -fsS https://<domain>/health
   curl -fsS -o /dev/null -w "%{http_code}\n" https://<domain>/
   ```

---

## 4. نشر تحديث

1. **قبل النشر**:
   - تأكد من نجاح CI (lint/typecheck/tests/build/أمان).
   - اقرأ `docs/PROGRESS.md` للتغييرات.
   - خذ نسخة احتياطية:
     ```bash
     docker compose -f infra/docker/docker-compose.prod.yml run --rm backup \
       pgbackrest --stanza=p01 --type=full backup
     ```
2. **الهجرات** (تقدمية فقط):
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml run --rm api \
     node packages/db/dist/scripts/migrate.js
   ```
3. **الصور**:
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml build api web
   docker compose -f infra/docker/docker-compose.prod.yml up -d --no-deps api web
   ```
4. **التحقق**:
   - `/health` = `{"status":"ok","database":"up"}`.
   - تسجيل دخول + TOTP.
   - فتح مشروع، رفع وثيقة، فحص `clean`، تنزيل.
   - سؤال للمساعد مع مصادر.
5. راقب 15 دقيقة: أخطاء 5xx، زمن الاستجابة، طوابير المهام.

---

## 5. التراجع (Rollback)

> الهجرات **forward-only**: لا تراجع مخططًا بالكتابة اليدوية.

| الحالة                 | الإجراء                                                                          |
| ---------------------- | -------------------------------------------------------------------------------- |
| فشل كود بلا تغيير مخطط | أعد نشر الصورة السابقة: `docker compose ... up -d --no-deps api web` مع tag سابق |
| فشل هجرة غير مدمّرة    | أصلح الهجرة في إصدار جديد (forward fix)                                          |
| فشل هجرة مدمّرة        | استعد النسخة الكاملة حسب [`restore-full.md`](./restore-full.md)                  |
| فشل تكامل خارجي        | عطّل الميزة عبر إعداد البيئة (مثل `AI_PROVIDER=extractive`) وأعد النشر           |

احتفظ بآخر 3 صور موسومة على الخادم:

```bash
docker image ls | grep p01
docker tag p01-api:latest p01-api:rollback-$(date +%Y%m%d)
```

---

## 6. الصيانة

- **النسخ**: كامل أسبوعي + تفاضلي يومي + WAL مستمر (pgBackRest).
- **التمرين**: استعادة شهرية على staging + DR كامل فصلي.
- **التحديثات الأمنية**: HIGH ≤ 7 أيام، CRITICAL ≤ 48 ساعة.
- **الشهادات**: Caddy تلقائي؛ راقب `docker logs caddy`.
- **السجلات**: دوران Docker log كما في [`storage-expansion.md`](./storage-expansion.md).

---

## 7. قائمة تحقق النشر

- [ ] CI أخضر.
- [ ] نسخة احتياطية حديثة.
- [ ] `.env.production` صحيح (لا أسرار افتراضية).
- [ ] الهجرات طُبقت بنجاح.
- [ ] الصور بُنيت/سُحبت.
- [ ] `/health` و`/` يعملان.
- [ ] دخول + TOTP + رفع/تنزيل وثيقة.
- [ ] مراقبة 15 دقيقة نظيفة.
- [ ] الإصدار موسوم وموثق في `docs/PROGRESS.md`.
