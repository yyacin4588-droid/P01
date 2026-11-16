# Runbook — استعادة جدول أو صفوف محددة (Table / Row Restore)

> **الهدف**: استرجاع جدول أو صفوف دون استعادة قاعدة البيانات كاملة.
> **متى**: حذف جماعي غير مقصود، تلف جدول واحد، أو مقارنة بيانات تاريخية.

---

## 1. المبدأ

1. استعد النسخة إلى **قاعدة بيانات مؤقتة** (`p01_restore`) — لا تلمس الإنتاج.
2. استخرج البيانات المطلوبة من المؤقتة.
3. أدخلها في الإنتاج داخل معاملة واحدة مع تحقق مسبق.

> `audit_log` **لا يُستعاد بالكتابة المباشرة** (append-only). إن احتجت سجلاته للتحقيق، صدّرها من النسخة المؤقتة كملف واحفظها خارج قاعدة البيانات.

---

## 2. استعادة قاعدة مؤقتة

```bash
docker compose -f infra/docker/docker-compose.prod.yml run --rm backup \
  pgbackrest --stanza=p01 --type=time "--target=2026-11-16 09:30:00+00" \
  --target-action=promote --delta restore
```

أو من نسخة كاملة محددة:

```bash
docker compose -f infra/docker/docker-compose.prod.yml run --rm backup \
  pgbackrest --stanza=p01 --set=20261115-020000F --delta restore
```

ثم:

```bash
docker compose -f infra/docker/docker-compose.prod.yml up -d postgres
docker compose -f infra/docker/docker-compose.prod.yml exec postgres \
  psql -U postgres -c "create database p01_restore template template0;"
```

> بديل دون استبدال PGDATA: استعد نسخة كاملة إلى حاوية/خادم مؤقت منفصل، ثم:
>
> ```bash
> pg_dump -h <temp-host> -U postgres -d p01 -Fc -f /tmp/p01.dump
> pg_restore -h <prod-host> -U postgres -d p01_restore --table=public.projects /tmp/p01.dump
> ```

---

## 3. استخراج الجدول

### 3.1 من النسخة المؤقتة إلى ملف

```bash
docker compose -f infra/docker/docker-compose.prod.yml exec postgres \
  pg_dump -U postgres -d p01_restore --data-only --table=public.projects \
  --column-inserts > /tmp/projects.sql
```

### 3.2 أو نسخ صفوف محددة

```sql
-- داخل p01_restore
\copy (select * from projects where id in ('...','...')) to '/tmp/projects.csv' csv header
```

---

## 4. الإدخال في الإنتاج

1. **نسخة احتياطية فورية** قبل أي كتابة:
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml run --rm backup \
     pgbackrest --stanza=p01 --type=full backup
   ```
2. راجع الملف يدويًا (عدد الصفوف، المفاتيح الأجنبية، `tenant_id`).
3. نفّذ داخل معاملة:
   ```sql
   begin;
   -- تحقق من عدم وجود تعارض
   select count(*) from projects where id in ('...');
   \i /tmp/projects.sql
   -- تحقق من النتيجة
   select count(*) from projects where id in ('...');
   commit; -- أو rollback عند أي شك
   ```
4. تحقق من RLS: أي صف مستورد يجب أن يحمل `tenant_id` الصحيح؛ الاستيراد يتم بدور `postgres` (يتجاوز RLS)، لذا التحقق اليدوي إلزامي.
5. أعد تشغيل الكاش/الواجهة إن لزم، وسجّل العملية في ticket.

---

## 5. حالات خاصة

| الجدول              | ملاحظة                                                                   |
| ------------------- | ------------------------------------------------------------------------ |
| `audit_log`         | لا تكتب مباشرة؛ استخدم التصدير للتحقيق فقط                               |
| `document_versions` | الصف يشير إلى كائن في MinIO؛ استعادة الصف دون الكائن تعطي رابطًا معطوبًا |
| `files`             | تحقق من وجود الكائن عبر `storageKey` قبل الاستيراد                       |
| `sync_operations`   | سجل idempotency؛ استعادته قد تمنع إعادة تنفيذ عمليات لاحقة — راجع الأثر  |
| جداول المالية       | استخدم `NUMERIC` كما هو؛ لا تحوّل عبر float                              |

---

## 6. التحقق النهائي

- [ ] القاعدة المؤقتة استُعيدت بنجاح.
- [ ] عدد الصفوف المستخرجة مطابق للمتوقع.
- [ ] نسخة كاملة قبل الإدخال.
- [ ] المعاملة أُغلقت بـ`commit` بعد التحقق.
- [ ] `tenant_id` و`project_id` صحيحة.
- [ ] الوثائق المرتبطة تشير إلى كائنات موجودة.
- [ ] العملية موثقة.
