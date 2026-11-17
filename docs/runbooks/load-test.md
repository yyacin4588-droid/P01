# Runbook — اختبار الحمل (Load Test)

> **الهدف**: إثبات ميزانية الأداء: p95 ≤ 500ms لاستعلامات لوحة القيادة مع بيانات واقعية، وحزمة JS ≤ 300KB.
> **الأداة**: `scripts/load-test.mjs` (Node ≥ 22، بلا اعتماديات خارجية).

---

## 1. المتطلبات

- بيئة **staging** ببيانات قريبة من الإنتاج (≥ 100 ألف صف في الجداول الكبيرة).
- مفتاح API بصلاحية `dashboard:read` (أو `project:read`) للمستأجر والمشروع المستهدفين.
- وصول شبكي إلى `https://<staging-domain>`.

---

## 2. إنشاء مفتاح API

من `/t/<tenant>/admin` → «مفاتيح API» → إنشاء مفتاح بصلاحية قراءة فقط. انسخه فورًا (يظهر مرة واحدة).

---

## 3. التشغيل

```bash
LOAD_TEST_BASE_URL="https://staging.example.com" \
LOAD_TEST_TOKEN="p01_xxxxxxxxxxxx_yyyyyyyy" \
LOAD_TEST_TENANT_ID="<uuid>" \
LOAD_TEST_PROJECT_ID="<uuid>" \
LOAD_TEST_CONCURRENCY=16 \
LOAD_TEST_DURATION_SECONDS=60 \
LOAD_TEST_P95_MS=500 \
node scripts/load-test.mjs
```

### المتغيرات

| المتغير                      | الافتراضي            | الوصف                                                |
| ---------------------------- | -------------------- | ---------------------------------------------------- |
| `LOAD_TEST_BASE_URL`         | — (إلزامي)           | أصل API                                              |
| `LOAD_TEST_TOKEN`            | — (إلزامي)           | مفتاح API (`p01_…`)                                  |
| `LOAD_TEST_TENANT_ID`        | — (إلزامي)           | معرّف المستأجر                                       |
| `LOAD_TEST_PROJECT_ID`       | — (إلزامي)           | معرّف المشروع                                        |
| `LOAD_TEST_PATH`             | `/dashboard/quality` | المسار النسبي بعد `/api/v1/tenants/<t>/projects/<p>` |
| `LOAD_TEST_CONCURRENCY`      | 8                    | عدد الطلبات المتزامنة                                |
| `LOAD_TEST_DURATION_SECONDS` | 30                   | مدة القياس                                           |
| `LOAD_TEST_WARMUP_SECONDS`   | 5                    | تسخين مستبعد من القياس                               |
| `LOAD_TEST_P95_MS`           | 500                  | عتبة الفشل                                           |
| `LOAD_TEST_MAX_ERROR_RATE`   | 0.01                 | نسبة الأخطاء المسموحة                                |

---

## 4. القراءة والتفسير

يطبع السكربت:

```
requests=... errors=... rps=... p50=...ms p95=...ms p99=...ms max=...ms
```

- **p95 > العتبة** ⇒ فشل (exit 1). افحص:
  - فهارس تبدأ بـ`tenant_id`.
  - استعلامات `dashboard` المجمعة (`apps/api/src/dashboard`).
  - حجم البيانات و`EXPLAIN (ANALYZE, BUFFERS)`.
- **أخطاء 5xx** ⇒ راجع سجلات API وPostgreSQL.
- **أخطاء 401/403** ⇒ المفتاح/النطاق/المستأجر غير صحيح.
- **rps منخفض مع p95 مرتفع** ⇒ عنق زنبرك في قاعدة البيانات أو CPU.

---

## 5. سيناريوهات إضافية

```bash
# قائمة وثائق كبيرة (ترقيم صفحات)
LOAD_TEST_PATH="/documents?page=1&pageSize=50"

# تحفظات مفتوحة
LOAD_TEST_PATH="/snags?status=open&pageSize=50"

# لوحة الجودة
LOAD_TEST_PATH="/dashboards/quality"
```

> راجع مسارات لوحات القيادة الفعلية في `apps/api/src/dashboard` أو `docs/api/openapi.json`.

---

## 6. قواعد السلامة

- لا تشغّل الاختبار على الإنتاج أثناء ساعات العمل.
- ابدأ بـ`concurrency=4` ثم ارفع تدريجيًا.
- أوقف فورًا عند أخطاء 5xx متتالية.
- لا تستخدم مفتاحًا إداريًا؛ مفتاح قراءة فقط.
- بعد الاختبار، أبطِل المفتاح.
- **حدود المعدل**: الاختبار يرسل من عنوان IP واحد، والحد الافتراضي 300 طلب/دقيقة لكل مسار. على staging اضبط `RATE_LIMIT_MAX=100000` مؤقتًا أو `RATE_LIMIT_ENABLED=never`، ثم أعد القيم الأصلية بعد الاختبار. لا تفعل ذلك على الإنتاج.

---

## 7. التوثيق

سجّل في `docs/PROGRESS.md` أو تقرير الأداء:

- التاريخ، البيئة، حجم البيانات.
- concurrency، المدة، rps.
- p50/p95/p99.
- أي تغييرات/فهارس أُضيفت.
- المقارنة بالميزانية (p95 ≤ 500ms).

---

## 8. قائمة تحقق

- [ ] staging ببيانات واقعية.
- [ ] مفتاح قراءة فقط.
- [ ] تسخين ثم قياس.
- [ ] p95 ≤ 500ms (أو خطة تحسين موثقة).
- [ ] نسبة أخطاء ≤ 1%.
- [ ] المفتاح أُبطل بعد الاختبار.
- [ ] حدود المعدل عُدّلت مؤقتًا على staging وأُعيدت بعد الاختبار.
- [ ] النتائج موثقة.
