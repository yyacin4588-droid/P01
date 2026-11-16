# Runbook — الاستجابة لحادث أمني (Security Incident Response)

> **الهدف**: احتواء الحادث، منع انتشاره، حفظ الأدلة، وإعادة الخدمة بأمان.
> **التصنيفات**: P0 = تسرب بيانات بين مستأجرين أو اختراق إداري. P1 = وصول غير مصرح محدود/ملف خبيث. P2 = محاولة فاشلة/إساءة استخدام.

---

## 1. أول 15 دقيقة

1. **أعلن الحادث** في قناة مخصصة، وعيّن قائدًا للحادث ومسجلًا للخط الزمني (UTC).
2. **لا تحذف أي شيء**: لا تمسح السجلات، لا تعيد تشغيل الخدمات قبل حفظ الحالة إن أمكن.
3. صنّف الحادث P0/P1/P2.
4. إن كان P0/P1، جمّد النشر وأوقف التغييرات.
5. احفظ الأدلة الأولية:
   ```bash
   mkdir -p incidents/$(date +%Y%m%d-%H%M)
   docker compose -f infra/docker/docker-compose.prod.yml logs --no-color --since 24h > incidents/<ts>/docker.log
   docker compose -f infra/docker/docker-compose.prod.yml exec postgres \
     pg_dump -U postgres -d p01 -Fc -f /tmp/incident.dump
   docker cp $(docker compose -f infra/docker/docker-compose.prod.yml ps -q postgres):/tmp/incident.dump incidents/<ts>/
   ```
6. إن كان هناك اشتباه في تسرب أسرار، ابدأ [`rotate-secrets.md`](./rotate-secrets.md) فورًا.

---

## 2. الاحتواء

### 2.1 تعليق مستأجر

```sql
-- بدور postgres (يتجاوز RLS)
update tenants set status = 'suspended' where id = '<tenant-id>';
```

`TenantAccessGuard` يرفض كل طلبات المستأجر المعلق برمز `TENANT_SUSPENDED`.

### 2.2 إبطال جلسات مستخدم

```sql
delete from auth.sessions where user_id = '<user-id>';
```

### 2.3 إبطال مفاتيح API

```sql
update api_keys set revoked_at = now() where tenant_id = '<tenant-id>' and revoked_at is null;
```

أو من الواجهة: `/t/<tenant>/admin` → مفاتيح API.

### 2.4 عزل الخدمة

```bash
docker compose -f infra/docker/docker-compose.prod.yml stop api
# أو اعزل المنفذ على الجدار الناري مع إبقاء الوصول التشخيصي
```

### 2.5 ملف خبيث

1. حدد `fileId` و`storageKey` من `files`.
2. أوقف التنزيل: الحالة `infected` تمنع ذلك أصلًا؛ إن كانت `clean` بالخطأ، حدّثها:
   ```sql
   update files set scan_status = 'infected', scan_message = 'quarantined by incident <id>' where id = '<file-id>';
   ```
3. احذف الكائن من MinIO بعد حفظ نسخة للتحليل في مخزن معزول.

---

## 3. التحقيق

1. استخرج سجلات التدقيق ذات الصلة:
   ```bash
   curl -fsS -H "Authorization: Bearer <admin-session-or-api-key>" \
     "https://<domain>/api/v1/tenants/<tenant>/admin/audit-export?format=jsonl" \
     -o incidents/<ts>/audit.jsonl
   ```
2. تحقق من سلامة السلسلة: أي فجوة أو اختلاف `prev_hash` = عبث محتمل.
3. راجع:
   - `auth.sessions` (أجهزة/عناوين IP جديدة).
   - `api_keys` (إنشاء/إبطال).
   - `whatsapp_messages` (رسائل صادرة غير متوقعة).
   - `files` (رفع/تنزيل غير عادي).
4. حدد النطاق: هل تسربت بيانات مستأجر آخر؟ استخدم اختبارات RLS كمرجع سلوكي.
5. وثّق كل خطوة بالوقت والمستخدم.

---

## 4. الإخطار

- **P0**: إخطار مالك المنصة والعميل المتأثر خلال **24 ساعة**، والجهة القانونية المختصة وفق قانون بلد العميل (مثال: 72 ساعة في GDPR).
- **P1**: إخطار داخلي خلال 24 ساعة، وتقرير للعميل إن تأثرت بياناته.
- لا تُفصح عن تفاصيل قابلة للاستغلال قبل الإصلاح.

---

## 5. الاستعادة

1. طبّق الإصلاح (كود/إعداد/دوران أسرار) واختبره في staging.
2. أعد الخدمة تدريجيًا:
   ```bash
   docker compose -f infra/docker/docker-compose.prod.yml up -d api web caddy
   curl -fsS https://<domain>/health
   ```
3. أعد تفعيل المستأجر بعد التحقق:
   ```sql
   update tenants set status = 'active' where id = '<tenant-id>';
   ```
4. أعد إنشاء مفاتيح API للمستخدمين المتأثرين.
5. راقب السجلات 72 ساعة.

---

## 6. ما بعد الحادث

- تقرير Postmortem بلا لوم خلال 5 أيام عمل: الخط الزمني، السبب الجذري، الأثر، الإجراءات الوقائية، المالك، الموعد.
- أضف اختبارًا آليًا يمنع تكرار السبب (خاصة عزل المستأجرين).
- حدّث `docs/security-review.md` والمخاطر المتبقية.
- تمرين استعادة/استجابة إن لزم.

---

## 7. قائمة تحقق

- [ ] الحادث مصنف وقائده معيّن.
- [ ] الأدلة محفوظة (سجلات، dump، audit).
- [ ] الاحتواء نُفذ (تعليق/إبطال/عزل).
- [ ] الأسرار المشتبه بها دُوّرت.
- [ ] النطاق محدد.
- [ ] الإخطار تم حسب السياسة.
- [ ] الإصلاح مختبر وأُعيدت الخدمة.
- [ ] Postmortem موثق.
