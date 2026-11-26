# Runbook — استعادة كاملة لقاعدة البيانات (Full Restore)

> **الهدف**: استعادة خدمة PostgreSQL بعد تلف البيانات أو فشل الخادم.
> **الأهداف**: RPO ≤ 15 دقيقة، RTO ≤ 4 ساعات.
> **الأدوات**: pgBackRest + MinIO (مستودع مشفّر) + Docker Compose.

---

## 1. متى يُستخدم

- تلف ملفات PostgreSQL (`PANIC`, `could not read block`, فشل fsck).
- حذف/تعديل جماعي غير مقصود لا يمكن علاجه بـPITR جزئي.
- فشل خادم كامل مع استبدال العتاد.

> لحذف صفوف محدودة استخدم [`restore-table.md`](./restore-table.md) أولًا؛ الاستعادة الكاملة هي الخيار الأخير.

---

## 2. قبل البدء (5 دقائق)

1. أعلن الحادث في قناة العمليات، وحدّد **لحظة الهدف** (UTC) قبل أول كتابة غير مرغوبة.
2. أوقف الكتابة:
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml stop api web
   ```
3. تحقق من سلامة النسخ:
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml run --rm backup \
     pgbackrest --stanza=p01 info
   ```
   يجب أن تظهر نسخة كاملة حديثة + WAL متصل حتى لحظة الهدف.
4. سجّل في `docs/PROGRESS.md` أو ticket الحادث: الوقت، السبب، لحظة الهدف، آخر نسخة.

---

## 3. الاستعادة (الطريقة الآمنة — وحدة تخزين جديدة)

> لا تستعد فوق البيانات الحالية قبل أخذ نسخة منها للتحليل الجنائي.

1. أنشئ وحدة تخزين جديدة:
   ```bash
   docker volume create p01-postgres-restore
   ```
2. شغّل حاوية مساعدة تستخدم الوحدة الجديدة:
   ```bash
   docker run --rm -it \
     -v p01-postgres-restore:/var/lib/postgresql \
     -v "$PWD/infra/backup:/etc/pgbackrest:ro" \
     -e PGBACKREST_STANZA=p01 \
     pgbackrest/pgbackrest:2.54.2 \
     bash
   ```
3. داخل الحاوية، استعد مع PITR:
   ```bash
   pgbackrest --stanza=p01 \
     --type=time "--target=2026-11-16 10:00:00+00" \
     --target-action=promote \
     --delta restore
   ```
   - للاستعادة إلى آخر WAL متاح: استبدل `--type=time` بـ`--type=immediate`.
4. تحقق من النتيجة:
   ```bash
   ls -la /var/lib/postgresql/18/docker/PG_VERSION
   cat /var/lib/postgresql/18/docker/postgresql.auto.conf | grep recovery
   ```
5. أوقف الحاوية، ثم بدّل الوحدات:
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml stop postgres
   docker volume create p01-postgres-broken-$(date +%Y%m%d%H%M)
   # انسخ الوحدة القديمة إليها إن أمكن، ثم:
   docker run --rm -v p01-postgres:/from -v p01-postgres-broken:/to alpine \
     sh -c 'cp -a /from/. /to/'
   docker run --rm -v p01-postgres-restore:/from -v p01-postgres:/to alpine \
     sh -c 'rm -rf /to/* && cp -a /from/. /to/'
   ```
   > بديل: عدّل `docker-compose.prod.yml` ليشير إلى `p01-postgres-restore` مؤقتًا.
6. شغّل PostgreSQL وتحقق:
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml up -d postgres
   docker compose -f infra/docker/docker-compose.prod.yml exec postgres \
     pg_isready -U postgres -d postgres
   ```

---

> للتمرين الشهري الآلي على staging (R-08) مع قياس RTO وتقرير JSON، استخدم [`restore-drill.md`](./restore-drill.md) قبل تنفيذ الخطوات اليدوية أدناه على الإنتاج.

## 4. التحقق بعد الاستعادة

```bash
# 1) عدد المستأجرين والمشاريع
docker compose -f infra/docker/docker-compose.prod.yml exec postgres \
  psql -U postgres -d p01 -c "select count(*) from tenants; select count(*) from projects;"

# 2) آخر سجل تدقيق وسلامة السلسلة
docker compose -f infra/docker/docker-compose.prod.yml exec postgres \
  psql -U postgres -d p01 -c \
  "select tenant_id, created_at, action from audit_log order by created_at desc limit 5;"

# 3) حالة الهجرات
docker compose -f infra/docker/docker-compose.prod.yml exec postgres \
  psql -U postgres -d p01 -c "select count(*) from drizzle.__drizzle_migrations;"
```

- شغّل اختبارات الدخان: `/health`، تسجيل دخول + TOTP، فتح مشروع، تنزيل وثيقة نظيفة.
- شغّل `pnpm --filter @p01/db test:pgbouncer` من جهاز العمليات إن توفر الوصول.

---

## 5. إعادة الخدمة

```bash
docker compose -f infra/docker/docker-compose.prod.yml up -d api web caddy
curl -fsS https://<domain>/health
```

1. أبلغ المستخدمين.
2. خذ نسخة كاملة جديدة فورًا:
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml run --rm backup \
     pgbackrest --stanza=p01 --type=full backup
   ```
3. وثّق التمرين/الحادث في `docs/runbooks/` مع الزمن الفعلي مقابل RTO.
4. راجع سبب الحادث وأضف إجراءً وقائيًا.

---

## 6. قائمة تحقق

- [ ] لحظة الهدف محددة وموثقة.
- [ ] الكتابة موقوفة.
- [ ] `pgbackrest info` سليم.
- [ ] نسخة من البيانات القديمة محفوظة.
- [ ] الاستعادة تمت على وحدة جديدة.
- [ ] فحص السلسلة والهجرات ناجح.
- [ ] اختبار دخان ناجح.
- [ ] نسخة كاملة جديدة بعد الاستعادة.
- [ ] الحادث موثق.
