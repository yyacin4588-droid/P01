# Runbook — تمرين الاستعادة الآلي (R-08)

> **الهدف**: تنفيذ تمرين استعادة كاملة على staging بقياس الزمن الفعلي مقابل **RTO ≤ 4 ساعات**، وتوليد تقرير قابل للمراجعة فور توفر المستودع وبيئة staging.
> **السكربت**: [`scripts/restore-drill.mjs`](../../scripts/restore-drill.mjs)
> **المرجع الكامل**: [`restore-full.md`](./restore-full.md) — هذا السكربت يؤتمت الخطوات غير التدميرية على وحدة تخزين مستقلة، ولا يبدّل وحدة الإنتاج.

---

## 1. المتطلبات

- Docker متاح على جهاز العمليات، مع الوصول إلى مستودع pgBackRest (MinIO) عبر `infra/backup/pgbackrest.conf`.
- نسخة `pgbackrest.conf` محلية غير مودعة في Git (مستثناة في `.gitignore`) ومملوءة بمفاتيح MinIO وكلمة مرور التشفير.
- متغير `POSTGRES_PASSWORD` لكلمة مرور الحاوية المؤقتة (لا تُكتب في السكربت ولا في YAML).
- منفذ محلي حر لpostgres المؤقت (الافتراضي `55432`).

---

## 2. معاينة الخطة بلا تنفيذ

```bash
PGBACKREST_CONF=infra/backup/pgbackrest.conf \
  node scripts/restore-drill.mjs --dry-run
```

لا ينشئ هذا الأمر وحدات ولا حاويات ولا تقارير؛ يطبع خطة الأوامر فقط للمراجعة.

---

## 3. تنفيذ التمرين

```bash
export PGBACKREST_CONF=infra/backup/pgbackrest.conf
export POSTGRES_PASSWORD='<from-secret-manager>'
export RESTORE_TARGET_TIME='2026-11-26 10:00:00+00'  # أو 'latest'
export RESTORE_REPORT=docs/runbooks/restore-drill-report.json

node scripts/restore-drill.mjs
```

الخيارات الاختيارية:

| المتغير             | الافتراضي                                  | الغرض                |
| ------------------- | ------------------------------------------ | -------------------- |
| `PGBACKREST_STANZA` | `p01`                                      | اسم stanza           |
| `RESTORE_DB_NAME`   | `p01`                                      | قاعدة فحص الدخان     |
| `RESTORE_PORT`      | `55432`                                    | منفذ postgres المؤقت |
| `RESTORE_VOLUME`    | `p01-restore-<timestamp>`                  | وحدة الاستعادة       |
| `RESTORE_CONTAINER` | `p01-restore-<timestamp>`                  | اسم الحاوية المؤقتة  |
| `RESTORE_LOG_DIR`   | مجلد مؤقت                                  | سجلات pgBackRest     |
| `RESTORE_REPORT`    | `docs/runbooks/restore-drill-<stamp>.json` | مسار التقرير         |
| `PGBACKREST_IMAGE`  | `pgbackrest/pgbackrest:2.54.2`             | صورة pgBackRest      |
| `POSTGRES_IMAGE`    | `postgres:18`                              | صورة postgres        |

أضف `--keep-volume` للاحتفاظ بالوحدة عند انتهاء التمرين للفحص الجنائي؛ الافتراضي حذف الحاوية والوحدة.

---

## 4. ما يفعله السكربت بالترتيب

1. `pgbackrest info` للتأكد من سلامة المستودع قبل الاستعادة.
2. إنشاء وحدة تخزين جديدة لا تمس بيانات الإنتاج.
3. استعادة PITR (`--target-action=promote`) أو أحدث WAL (`--type=immediate`).
4. تشغيل postgres مؤقت على منفذ منفصل بـ`PGDATA=/var/lib/postgresql/18/docker`.
5. انتظار `pg_isready` حتى 120 ثانية، ثم أربعة استعلامات دخان:
   `tenants`، `projects`، آخر خمسة سجلات `audit_log`، وعدد هجرات Drizzle.
6. كتابة تقرير JSON يحوي `elapsedMs`، و`withinRto`، ونتيجة كل خطوة، ونص الفشل إن وُجد.
7. تنظيف الحاوية والوحدة ما لم يُطلب `--keep-volume`.

---

## 5. بعد التمرين

- أرفق التقرير بـ`docs/PROGRESS.md` وسجّل الزمن الفعلي مقابل 4 ساعات، واسم المستأنف، ولحظة الهدف.
- إن فشل أي استعلام دخان، لا تُعلن الاستعادة ناجحة؛ راجع [`restore-full.md`](./restore-full.md) القسم 4.
- هذا التمرين لا يغني عن فحص سلامة سلسلة التدقيق ولا عن اختبارات PgBouncer في CI.

---

## 6. التحقق من السكربت بلا بنية تحتية

```bash
pnpm test:restore-drill   # 4 اختبارات لوحدة تخطيط الأوامر، بلا Docker
```

هذه الاختبارات تتحقق من مسار `latest` مقابل المسار الموقوت، وعدم تضمين كلمة المرور في وسائط الأوامر، وتغطية استعلامات الدخان الأربعة.
