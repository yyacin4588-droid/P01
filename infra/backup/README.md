# النسخ الاحتياطي — pgBackRest

> **RPO ≤ 15 دقيقة، RTO ≤ 4 ساعات**. راجع [`docs/runbooks/restore-full.md`](../../docs/runbooks/restore-full.md).

## 1. الإعداد لمرة واحدة

```bash
cp infra/backup/pgbackrest.conf.example infra/backup/pgbackrest.conf
# املأ مفاتيح MinIO وكلمة مرور التشفير، ثم:
chmod 600 infra/backup/pgbackrest.conf
```

أنشئ الـstanza:

```bash
docker compose -f infra/docker/docker-compose.prod.yml --env-file .env.production \
  run --rm backup --stanza=p01 stanza-create
docker compose -f infra/docker/docker-compose.prod.yml --env-file .env.production \
  run --rm backup --stanza=p01 check
```

## 2. الجدول المقترح (cron على الخادم)

```cron
# تفاضلي يوميًا 02:00 UTC
0 2 * * * cd /srv/p01 && docker compose -f infra/docker/docker-compose.prod.yml --env-file .env.production run --rm backup --stanza=p01 --type=diff backup >> /var/log/p01-backup.log 2>&1

# كامل أسبوعيًا الأحد 01:00 UTC
0 1 * * 0 cd /srv/p01 && docker compose -f infra/docker/docker-compose.prod.yml --env-file .env.production run --rm backup --stanza=p01 --type=full backup >> /var/log/p01-backup.log 2>&1

# فحص يومي 06:00 UTC
0 6 * * * cd /srv/p01 && docker compose -f infra/docker/docker-compose.prod.yml --env-file .env.production run --rm backup --stanza=p01 check >> /var/log/p01-backup.log 2>&1
```

## 3. التحقق

```bash
docker compose -f infra/docker/docker-compose.prod.yml --env-file .env.production \
  run --rm backup --stanza=p01 info
```

يجب أن يظهر:

- نسخة كاملة حديثة.
- WAL مؤرشف حتى الآن (الفرق < 15 دقيقة).
- `status: ok` لكل نسخة.

## 4. تمرين الاستعادة

نفّذ شهريًا على staging بـ`node scripts/restore-drill.mjs` وفق [`restore-drill.md`](../../docs/runbooks/restore-drill.md) لقياس RTO وتوليد تقرير JSON، ثم سجّل النتيجة في `docs/PROGRESS.md`. المرجع اليدوي الكامل: [`restore-full.md`](../../docs/runbooks/restore-full.md).

## 5. ملاحظات

- المستودع مشفّر (`aes-256-cbc`)؛ فقدان `repo1-cipher-pass` = فقدان النسخ.
- `p01-backups` bucket منفصل عن `p01-documents` ويُنشأ تلقائيًا عبر `minio-init`.
- لا تضع `pgbackrest.conf` في git؛ أضفه إلى `.gitignore` إن لزم (الاسم غير مشمول حاليًا لأن `.env*` فقط مستثنى).
