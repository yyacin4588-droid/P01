# Runbook — تدوير الأسرار (Secrets Rotation)

> **القاعدة**: كل سر له إجراء تدوير مستقل. نفّذ التدوير في نافذة صيانة، ووثّق التاريخ والسبب.
> **تحذير**: `DATA_ENCRYPTION_KEY` يتطلب إعادة تشفير البيانات قبل التبديل؛ لا تغيّره دون الخطوة 3.

---

## 1. جدول الأسرار

| السر                               | الأثر عند التغيير                         | نافذة صيانة | المصدر              |
| ---------------------------------- | ----------------------------------------- | ----------- | ------------------- |
| `BETTER_AUTH_SECRET`               | إبطال كل الجلسات (إعادة دخول إلزامية)     | نعم         | `.env.production`   |
| `DATA_ENCRYPTION_KEY`              | تعذّر فك رموز WhatsApp المخزنة            | نعم         | `.env.production`   |
| `STORAGE_URL_SECRET`               | إبطال روابط التخزين الموقعة (تطوير فقط)   | لا          | `.env.production`   |
| `APP_DB_PASSWORD`                  | انقطاع API حتى التحديث                    | نعم         | PostgreSQL + `.env` |
| `AUTH_DB_PASSWORD`                 | انقطاع مصادقة Better Auth                 | نعم         | PostgreSQL + `.env` |
| `STORAGE_S3_ACCESS_KEY_ID/SECRET`  | انقطاع الرفع/التنزيل                      | نعم         | MinIO + `.env`      |
| `WHATSAPP_APP_SECRET/VERIFY_TOKEN` | رفض webhook حتى التحديث                   | لا          | Meta + `.env`       |
| `AI_API_KEY`                       | فشل LLM/التضمين (يسقط إلى extractive)     | لا          | مزود AI + `.env`    |
| `DEV_SEED_PASSWORD`                | لا أثر في الإنتاج (`SEED_DEV_DATA=false`) | لا          | `.env`              |
| مفاتيح API (`p01_…`)               | إبطال العميل المتأثر                      | لا          | الواجهة/API         |

---

## 2. `BETTER_AUTH_SECRET`

1. أنشئ سرًا جديدًا:
   ```bash
   openssl rand -base64 48
   ```
2. حدّث `.env.production` على الخادم.
3. أعد تشغيل API:
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml up -d --no-deps api
   ```
4. تحقق: `/health` ثم تسجيل دخول جديد.
5. أبلغ المستخدمين بإعادة الدخول. الجلسات القديمة أصبحت غير صالحة تلقائيًا.

---

## 3. `DATA_ENCRYPTION_KEY` (الأخطر)

البيانات المشفرة حاليًا: `whatsapp_configs.access_token_ciphertext` فقط.

### 3.1 إعادة التشفير

1. خذ نسخة كاملة:
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml run --rm backup \
     pgbackrest --stanza=p01 --type=full backup
   ```
2. أوقف API (لمنع كتابة رموز جديدة أثناء التدوير):
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml stop api
   ```
3. نفّذ سكربت إعادة التشفير داخل حاوية API (يستخدم مفتاحًا قديمًا وجديدًا صريحين):
   ```bash
   OLD_KEY='<base64-old>'
   NEW_KEY='<base64-new>'
   docker compose -f infra/docker/docker-compose.prod.yml run --rm \
     -e OLD_KEY="$OLD_KEY" -e NEW_KEY="$NEW_KEY" \
     -e DATABASE_URL="$MIGRATION_DATABASE_URL" api \
     node --input-type=module -e '
       import { Client } from "pg";
       import { decryptString, encryptString } from "@p01/shared";
       const client = new Client({ connectionString: process.env.DATABASE_URL });
       await client.connect();
       try {
         await client.query("begin");
         const { rows } = await client.query(
           "select id, access_token_ciphertext from whatsapp_configs",
         );
         for (const row of rows) {
           const plaintext = decryptString(row.access_token_ciphertext, process.env.OLD_KEY);
           const ciphertext = encryptString(plaintext, process.env.NEW_KEY);
           await client.query(
             "update whatsapp_configs set access_token_ciphertext = $1 where id = $2",
             [ciphertext, row.id],
           );
         }
         await client.query("commit");
         console.log(`re-encrypted ${rows.length} rows`);
       } catch (error) {
         await client.query("rollback");
         throw error;
       } finally {
         await client.end();
       }
     '
   ```
4. حدّث `DATA_ENCRYPTION_KEY` في `.env.production`.
5. أعد تشغيل API، واختبر إرسال رسالة WhatsApp من شاشة التكاملات.
6. احتفظ بالمفتاح القديم في مخزن أسرار لمدة 30 يومًا للطوارئ ثم أتلفه.

> **ملاحظة**: تنسيق التشفير الحالي `v1.<iv>.<tag>.<ciphertext>` بلا `keyId`. عند إضافة مفاتيح متعددة مستقبلًا، أضف `keyId` إلى التنسيق قبل التدوير التالي.

---

## 4. كلمات مرور قاعدة البيانات

1. أنشئ كلمة مرور قوية (≥ 32 حرفًا).
2. غيّرها في PostgreSQL:
   ```sql
   alter role app_user with password '<new>';
   alter role app_auth with password '<new>';
   ```
3. حدّث `APP_DB_PASSWORD`/`AUTH_DB_PASSWORD` و`DATABASE_URL`/`AUTH_DATABASE_URL` في `.env.production`.
4. أعد تشغيل API وweb.
5. تحقق من `/health` (يفحص اتصال قاعدة البيانات) ومن تسجيل الدخول.

---

## 5. مفاتيح S3/MinIO

1. أنشئ مستخدمًا جديدًا في MinIO بنفس السياسة (`readwrite` على bucket `p01-documents`).
2. حدّث `STORAGE_S3_ACCESS_KEY_ID` و`STORAGE_S3_SECRET_ACCESS_KEY`.
3. أعد تشغيل API.
4. اختبر: رفع وثيقة → `complete` → تنزيل.
5. احذف المستخدم القديم بعد 24 ساعة.

---

## 6. WhatsApp

1. أنشئ App Secret جديدًا في Meta Developer Console (أو جدّد الرمز).
2. حدّث `WHATSAPP_APP_SECRET` و`WHATSAPP_VERIFY_TOKEN` في `.env.production`.
3. أعد تشغيل API.
4. من Meta، أعد إرسال تحقق webhook (`hub.challenge`) وتأكد من نجاحه.
5. أرسل رسالة اختبار من رقم مصرح.

> رموز الوصول الخاصة بكل مستأجر تُدار من `/t/<tenant>/admin` وتُخزن مشفرة؛ لا تضعها في `.env`.

---

## 7. مزود AI

1. أنشئ مفتاحًا جديدًا عند المزود.
2. حدّث `AI_API_KEY` (و`AI_BASE_URL` إن تغيّر).
3. أعد تشغيل API.
4. اختبر سؤالًا في المساعد؛ تحقق من `provider` في الاستجابة.
5. ألغِ المفتاح القديم عند المزود.

---

## 8. مفاتيح API الخاصة بالمنصة

1. من `/t/<tenant>/admin` أنشئ مفتاحًا جديدًا (يظهر مرة واحدة).
2. حدّث العميل/التكامل.
3. أبطِل المفتاح القديم.
4. راجع `audit_log` للتأكد من عدم استخدام المفتاح القديم بعد الإبطال.

---

## 9. قائمة تحقق

- [ ] نوع السر وسببه موثقان.
- [ ] نسخة احتياطية قبل التدوير (للأسرار الحرجة).
- [ ] السر الجديد قوي وعشوائي.
- [ ] الخدمة أُعيد تشغيلها واختُبرت.
- [ ] السر القديم أُبطل/أُتلف بعد فترة السماح.
- [ ] التدوير مسجل في سجل العمليات.
