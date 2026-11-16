# Runbook — توسعة التخزين (Storage Expansion)

> **الهدف**: معالجة نقص مساحة القرص بأمان دون فقدان بيانات.
> **المكونات**: PostgreSQL (وحدة `p01-postgres`)، MinIO (وحدة `p01-minio`)، صور/سجلات Docker.

---

## 1. المراقبة والإنذار

| العتبة | الإجراء                             |
| ------ | ----------------------------------- |
| 70%    | مراجعة النمو وتنظيف الملفات المؤقتة |
| 85%    | تخطيط توسعة خلال أسبوع              |
| 95%    | توسعة فورية / إيقاف الرفع مؤقتًا    |

```bash
df -h /
docker system df -v
docker volume ls
du -sh /var/lib/docker/volumes/p01-* 2>/dev/null
```

---

## 2. تنظيف آمن (قبل التوسعة)

1. **صور Docker القديمة**:
   ```bash
   docker image prune -af --filter "until=168h"
   ```
2. **سجلات الحاويات**:
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml logs --no-color > /tmp/p01-$(date +%F).log
   # ثم إعداد log rotation في /etc/docker/daemon.json:
   # { "log-driver": "json-file", "log-opts": { "max-size": "50m", "max-file": "5" } }
   ```
3. **تصديرات التدقيق القديمة** بعد التأكد من وجودها في bucket بـObject Lock.
4. **الملفات المؤقتة** في `STORAGE_LOCAL_ROOT` (تطوير فقط؛ الإنتاج S3).
5. **لا تحذف**: وحدات `p01-postgres` أو `p01-minio`، أو أي ملف في `documents/`.

> بعد أي تنظيف، تحقق من `/health` ومن رفع/تنزيل وثيقة.

---

## 3. توسعة PostgreSQL

### 3.1 إن كانت البيانات على قرص منفصل (موصى به)

1. أوقف الكتابة:
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml stop api web
   ```
2. خذ نسخة كاملة:
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml run --rm backup \
     pgbackrest --stanza=p01 --type=full backup
   ```
3. أوقف PostgreSQL:
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml stop postgres
   ```
4. انسخ الوحدة إلى القرص الجديد:
   ```bash
   docker run --rm -v p01-postgres:/from -v /mnt/new-disk/p01-postgres:/to alpine \
     sh -c 'cp -a /from/. /to/'
   ```
5. عدّل `docker-compose.prod.yml` لتركيب `/mnt/new-disk/p01-postgres` بدل الوحدة، أو استخدم `--mount`.
6. شغّل PostgreSQL وتحقّق:
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml up -d postgres
   docker compose -f infra/docker/docker-compose.prod.yml exec postgres pg_isready -U postgres -d p01
   ```
7. أعد تشغيل API/web واختبر.

### 3.2 إن كانت على وحدة Docker

1. أضف قرصًا جديدًا إلى الخادم.
2. انسخ الوحدة كما في 3.1 (خطوات 1–5).
3. احتفظ بالوحدة القديمة أسبوعًا قبل حذفها:
   ```bash
   docker volume rm p01-postgres-old
   ```

---

## 4. توسعة MinIO

MinIO بوضع وحدة واحدة لا يدعم التوسعة Online. الخيارات:

### 4.1 قرص أكبر (الأبسط)

1. أوقف API (لمنع الرفع):
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml stop api
   ```
2. أوقف MinIO.
3. انسخ البيانات إلى القرص الجديد:
   ```bash
   docker run --rm -v p01-minio:/from -v /mnt/new-disk/p01-minio:/to alpine \
     sh -c 'cp -a /from/. /to/'
   ```
4. عدّل التركيب في compose، شغّل MinIO.
5. تحقق:
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml exec minio \
     mc alias set local http://127.0.0.1:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD"
   docker compose -f infra/docker/docker-compose.prod.yml exec minio \
     mc ls local/p01-documents | head
   ```
6. أعد تشغيل API واختبر رفع/تنزيل.

### 4.2 التوسع الأفقي (لاحقًا)

- أضف عقد MinIO جديدة بنمط distributed erasure coding (4+ عقد).
- استخدم `mc mirror` لنقل البيانات ثم بدّل الـendpoint.
- وثّق التغيير في ADR.

---

## 5. ضغط البيانات القديمة

- **الوثائق**: لا تُحذف تلقائيًا؛ أرشفة نهاية المشروع تُنتج ZIP في GED.
- **سجلات التدقيق**: تصدير يومي إلى bucket بـObject Lock، مع الاحتفاظ 10 سنوات (قابل للإعداد).
- **الصور/الفيديو**: يمكن حذف نسخ المعاينة فقط بعد التأكد من وجود الأصل.

---

## 6. التحقق بعد التوسعة

- [ ] `df -h` يظهر مساحة كافية (> 40% حرة).
- [ ] PostgreSQL يعمل و`/health` يظهر `database: up`.
- [ ] MinIO يعمل والكائنات موجودة.
- [ ] رفع وثيقة → فحص → تنزيل ناجح.
- [ ] نسخة احتياطية جديدة بعد التوسعة.
- [ ] الوحدة/القرص القديم محفوظ مؤقتًا.
