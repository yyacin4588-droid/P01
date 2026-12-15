# مراجعة الأمان — OWASP ASVS 4.0.3 Level 2

> **التاريخ**: 2026-11-16
> **النطاق**: `apps/api`, `apps/web`, `packages/db`, `packages/shared`, `packages/ai`, التخزين، المصادقة، عزل المستأجرين.
> **المنهجية**: مراجعة كود يدوية + حزمة اختبارات RLS + اختبارات API + فحص آلي (Semgrep/Trivy/gitleaks/audit) + مراجعة رؤوس HTTP ومسار الملفات.
> **الحالة النهائية**: **مقبول للإطلاق المشروط** — كل بنود Level 2 إما مغطاة أو مسجلة كمخاطر متبقية في القسم 9 مع خطة معالجة.
>
> **تحديث 2026-12-15 (خطة التنفيذ الرئيسية)**: أُعيد التحقق فعليًا — سلسلة lint/typecheck/test/build خضراء، تغطية 8/8، E2E ‏11/11، `pnpm audit --audit-level=high` نظيف (0 ثغرات)، وظهر `'wasm-unsafe-eval'` في CSP الإنتاجي الحي. أُضيفت الهجرة 0014 (BUG-006) وأُصلح خاتم `dashboard-stream` (BUG-005). بقيت المخاطر R-04 (PgBouncer) وR-07 (حمل) وR-08 (استعادة staging كاملة) مفتوحة كعوائق خارجية موثقة؛ ونُفّذ تمرين استعادة جزئي حقيقي (pg_dump/pg_restore: 220/220 مستأجرًا) لا يغني عن pgBackRest على staging.

---

## 1. ملخص تنفيذي

| المجال                     | النتيجة              | الدليل المختصر                                                                                         |
| -------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------ |
| عزل المستأجرين (RLS)       | ✅ مغطى              | `FORCE ROW LEVEL SECURITY` على كل الجداول، `withTenant` إلزامي، اختبارات عزل عبر PgBouncer في CI       |
| المصادقة و MFA             | ✅ مغطى              | Better Auth + TOTP + Argon2id + قفل/حدود مزود المصادقة                                                 |
| التصريح (Deny by default)  | ✅ مغطى              | `TenantAccessGuard` يرفض أي نقطة نهاية بلا `@RequirePermission`                                        |
| سجل التدقيق                | ✅ مغطى              | جدول append-only + سلسلة SHA-256 + منع UPDATE/DELETE على مستوى الدور                                   |
| أمن الملفات                | ✅ مغطى              | فحص ClamAV + checksum + حجم + magic bytes (`inspectFileSignature`) + صلاحية presigned                  |
| التشفير                    | ✅ مغطى              | AES-256-GCM للأسرار المخزنة، Argon2id لكلمات المرور، TLS عبر Caddy                                     |
| رؤوس الويب و CSP           | ✅ مغطى              | nonce + `strict-dynamic` + HSTS + `frame-ancestors 'none'`                                             |
| الحد من المعدل             | ✅ مغطى              | `@nestjs/throttler` عالمي + Redis مع fallback داخلي؛ حدود أشد للمساعد/الملفات/الأرشيف/التصدير/WhatsApp |
| CI الأمني                  | ✅ مغطى              | gitleaks + Semgrep + Trivy + pnpm audit + فحص OpenAPI                                                  |
| النسخ الاحتياطي والاستعادة | 🟡 غير مُختبر محليًا | الإعدادات والـrunbooks جاهزة؛ التمرين الفعلي في staging (R-08)                                         |

---

## 2. عزل المستأجرين (V4 Access Control / V1 Architecture)

### 2.1 الضوابط

1. كل جدول تشغيلي فيه `tenant_id UUID NOT NULL`، وكل جدول مشروع فيه `project_id`.
2. `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY` على كل جدول عام — المالك وsuperuser لا يتجاوزان السياسة.
3. سياسات `USING` + `WITH CHECK`؛ عند غياب `app.tenant_id` يعيد `current_setting(..., true)` قيمة `NULL` ⇒ **صفر صفوف** (فشل مغلق).
4. السياق يُضبط حصرًا داخل معاملة عبر `set_config('app.tenant_id', $1, true)` — لا `SET` على مستوى الجلسة.
5. اتصال التطبيق بدور `app_user` غير مالك؛ أدوار `app_auth` و`app_migrator` منفصلة.
6. دالة `withTenant(tenantId, fn)` هي المسار الوحيد المسموح، و`withUser` للمسارات التي تحتاج هوية المستخدم.
7. استثناءات موثقة فقط: `app.create_tenant`, `app.append_audit`, `app.resolve_api_key`, `app.touch_api_key`, `app.tenant_for_whatsapp_phone`, `app.find_tenant_user_by_phone` — كلها `SECURITY DEFINER` مع `search_path` مثبت.

### 2.2 الأدلة

| الدليل                  | الملف                                                                                                                                                                                                                 |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| مخطط RLS والسياسات      | `packages/db/drizzle/0000_init.sql`، `packages/db/drizzle/0009_*.sql`، `0010_*.sql`                                                                                                                                   |
| تغليف المعاملات         | `packages/db/src/client.ts` (`withTenant`/`withUser`/`withTenantScope`)                                                                                                                                               |
| اختبارات العزل المباشر  | `packages/db/test/rls.test.ts` — «only exposes rows of the current tenant»، «fails closed when no tenant context is set»، «rejects writes that target another tenant»، «enables and forces RLS on every public table» |
| اختبارات PgBouncer (CI) | `packages/db/test/rls-pgbouncer.test.ts` — «keeps concurrent tenant contexts separate»، «rejects cross-tenant writes through the pool»                                                                                |
| عزل API بين مستأجرين    | `apps/api/test/tenants.test.ts` — «denies reading another tenant profile»؛ `apps/api/test/p6.test.ts` — «hides acceptance data from another tenant»                                                                   |

### 2.3 نتيجة المراجعة

- لا يوجد أي استعلام إنتاجي يبني SQL نصيًا بالسلاسل؛ كل الاستعلامات معلماتية عبر Drizzle.
- `tenant_id` لا يُقبل أبدًا من جسم الطلب كمعامل ثقة؛ يُشتق من المسار بعد تحقق العضوية.
- فهارس الجداول الكبيرة تبدأ بـ`tenant_id` (اختبار «starts every tenant_id index with tenant_id»).

---

## 3. المصادقة والجلسات (V2 Authentication / V3 Session)

| الضابط                                | الحالة | الدليل                                                                                                                                   |
| ------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Better Auth كمزود وحيد                | ✅     | `apps/api/src/auth/auth.ts`                                                                                                              |
| TOTP إلزامي لأدوار الإدارة/المالية/IT | ✅     | `roleRequiresMfa` في `packages/shared/src/roles.ts`؛ الفرض في `tenant-access.guard.ts` برمز `MFA_REQUIRED`                               |
| اختبار فرض MFA                        | ✅     | `apps/api/test/tenants.test.ts` — «blocks owner endpoints until the owner enables MFA»                                                   |
| دورة تسجيل كاملة مع TOTP              | ✅     | `apps/api/test/auth-flow.test.ts` — «signs up, enrolls TOTP, signs out and signs back in with a TOTP code»، «rejects invalid TOTP codes» |
| Argon2id                              | ✅     | إعداد Better Auth في `apps/api/src/auth/auth.ts` بمعاملات OWASP الدنيا                                                                   |
| كوكي جلسة Web                         | ✅     | `HttpOnly` + `Secure` (في الإنتاج) + `SameSite=Lax` عبر Better Auth                                                                      |
| جلسة المحمول                          | ✅     | توكن جلسة موقّع من Better Auth عبر `set-auth-token`، محفوظ في `expo-secure-store`                                                        |
| إعادة استخدام refresh token           | N/A    | لا refresh token منفصل؛ جلسة موقعة واحدة (ADR-0017)                                                                                      |
| مفاتيح API                            | ✅     | `app.resolve_api_key` + `app.touch_api_key` + تحقق النطاقات في `TenantAccessGuard`                                                       |

**ملاحظة تصميمية**: مفاتيح API لا ترتبط بـMFA مباشرة، لكن إنشاءها يتطلب `admin:manage` وهو دور يتطلب MFA، وتنتهي صلاحيتها بالإبطال الفوري (`revokedAt`). هذا مقبول لمفاتيح الخدمات.

---

## 4. التصريح (V4)

1. كل نقطة نهاية تحمل `@RequirePermission(...)` صراحةً؛ غياب التصريح ⇒ `ForbiddenException` برمز `FORBIDDEN` (رفض افتراضي).
2. الفحص المزدوج إلزامي: Guard على مستوى الدور + RLS على مستوى قاعدة البيانات.
3. الأدوار تُحمَّل من قاعدة البيانات لكل طلب، لا من التوكن.
4. `project_memberships` تقيد الوصول داخل الشركة؛ كل خدمة مشروع تتحقق من العضوية.
5. مفاتيح API: يجب أن يمنح المفتاح الصلاحية **و** أن يملك منشئه الصلاحية الحالية — إلغاء صلاحية المنشئ يبطل المفتاح تلقائيًا.

الأدلة: `apps/api/src/auth/tenant-access.guard.ts`، `apps/api/test/p6.test.ts` — «authenticates API key requests and enforces scopes»، «keeps API keys isolated between tenants».

---

## 5. التحقق من المدخلات و API (V5 / V13)

- كل جسم/استعلام/مسار يمر عبر مخطط zod مشترك في `packages/schemas` قبل الوصول للخدمة.
- أخطاء التحقق موحدة عبر `AllExceptionsFilter` ولا تسرب stack traces أو تفاصيل SQL.
- CORS: قائمة أصول صريحة من `CORS_ORIGINS`، `credentials: true`، لا `*`.
- OpenAPI 3.1 يُولد آليًا ويُقارن في CI (`docs/api/openapi.json`) لمنع كسر العقد.
- حدود الحجم: `MAX_UPLOAD_SIZE_BYTES`، و`express.json` بحد افتراضي، و`request_body` في Caddy للإنتاج.

---

## 6. أمن الملفات (V12)

| الضابط                 | الحالة | الدليل                                                                                                                                                  |
| ---------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| رفع مباشر presigned    | ✅     | `FilesService.initializeUpload` — رابط الرفع يوقّع مفتاح `quarantine/`، والمفتاح النهائي `tenant/{tenantId}/project/{projectId}/...` لا يُقرأ قبل الفحص |
| تقييد النوع والحجم     | ✅     | `createUploadUrl` يمرر `contentType` و`maxSizeBytes`                                                                                                    |
| التحقق من الحجم الفعلي | ✅     | `headObject` ومقارنته بالحجم المعلن في `completeUpload`                                                                                                 |
| checksum SHA-256       | ✅     | `hashObject` + رفض `FILE_CHECKSUM_MISMATCH`                                                                                                             |
| فحص الفيروسات          | ✅     | `VirusScannerService` (ClamAV INSTREAM)؛ الإنتاج يرفض `CLAMAV_MODE=none` عند الإقلاع                                                                    |
| منع تنزيل غير النظيف   | ✅     | `getDownloadUrl` يرفض `scanStatus !== 'clean'` برمز `FILE_NOT_CLEAN`                                                                                    |
| فحص magic bytes        | ✅     | `inspectFileSignature` يرفض التنفيذيات وعدم تطابق العائلة الثنائية مع `content-type`/الامتداد قبل `markFileScanResult` (`FILE_TYPE_MISMATCH`)           |
| الحجر الصحي الفعلي     | ✅     | الرفع إلى `tenant/{tenantId}/quarantine/...`، والنقل إلى `.../project/.../files/...` فقط بعد `clean` عبر `StorageService.moveObject`                    |
| عزل المعاينة           | 🟡     | التنزيل بـ`Content-Disposition: attachment` من التخزين؛ لا معاينة PDF/Office داخل iframe                                                                |

**ملاحظة**: الملفات المرفوعة تبقى في prefix `quarantine/` حتى يقرر ClamAV أنها نظيفة؛ الملفات المصابة أو الفاشلة لا تُنقل ولا يُصدر لها رابط تنزيل (R-02 مُعالج).

---

## 7. التشفير والأسرار (V6 / V7)

- `DATA_ENCRYPTION_KEY`: 32 بايت base64، AES-256-GCM، تنسيق `v1.<iv>.<tag>.<ciphertext>`؛ يُستخدم لتشفير رموز WhatsApp المخزنة فقط حاليًا.
- `BETTER_AUTH_SECRET`: ≥ 32 حرفًا، يوقّع الجلسات.
- `STORAGE_URL_SECRET`: HMAC لروابط التخزين المحلي (تطوير)؛ في الإنتاج S3/MinIO بتوقيع AWS SigV4.
- لا أسرار في الكود؛ `.env` مستثنى؛ gitleaks على كل push وعلى كامل التاريخ دوريًا.
- سجل التدقيق ينقّي الحقول الحساسة قبل الكتابة (`packages/shared/src/redact.ts`).

---

## 8. السجلات والاتصالات (V7 / V9)

- `audit_log` append-only: `REVOKE UPDATE, DELETE` + trigger `app.audit_log_immutable()` + سلسلة `h_n = SHA-256(h_{n-1} || canonical(entry))` لكل مستأجر.
- اختبار السلسلة: `packages/db/test/rls.test.ts` — «keeps audit entries hash-chained per tenant».
- تصدير التدقيق: `GET /api/v1/tenants/:tenantId/admin/audit-export?format=jsonl|csv` بصلاحية `audit:read`، سقف 100,000 صف، ويسجل `audit.exported`.
- رؤوس الويب في `apps/web/src/proxy.ts`: CSP بنونس لكل طلب، `strict-dynamic`، `frame-ancestors 'none'`، HSTS سنتان، `nosniff`، `Referrer-Policy`، `Permissions-Policy`.
- API: Helmet + إخفاء `X-Powered-By` + `trust proxy = 1` خلف Caddy.
- WhatsApp: توقيع `X-Hub-Signature-256` إلزامي على POST، و`hub.verify_token` على GET؛ غياب السر ⇒ رفض (fail-closed).

---

## 8.1 الحد من المعدل (V13 / Anti-Automation)

- `ThrottlerGuard` عالمي على كل المسارات عبر `APP_GUARD`، مع `@SkipThrottle()` على `/api/auth` لأن Better Auth يطبق حدوده الأشد لكل مسار.
- التخزين: `RedisThrottlerStorage` بنص Lua ذري (نافذة + حجب)، وRedis إلزامي في الإنتاج (`REDIS_URL`)؛ عند تعذر Redis يعمل fallback داخلي لكل نسخة بدل إسقاط الخدمة.
- الحد الافتراضي: 300 طلب/دقيقة لكل مسار ولكل IP، مع حجب 60 ثانية (`RATE_LIMIT_MAX`/`RATE_LIMIT_TTL_MS`/`RATE_LIMIT_BLOCK_MS`).
- حدود أشد: المساعد 20/د، رفع الملفات 60/د، الأرشيف 10/د، التصدير 30/د، تصدير التدقيق 5/د، WhatsApp صادر 30/د، وارد 600/د، مزامنة 120/د.
- الاستجابة 429 تحمل `Retry-After` وتغليف `RATE_LIMITED` عبر `AllExceptionsFilter`؛ اختبار التكامل `apps/api/test/rate-limit.test.ts` يثبت السلوك.

---

## 9. المخاطر المتبقية المقبولة

| #    | الخطر                                          | الأثر                                           | التخفيف الحالي                                                                                                                            | المعالجة المستهدفة                                                     |
| ---- | ---------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| R-01 | ✅ مُعالج — فحص magic bytes مضاف               | ملف بامتداد/نوع مضلل يُرفض قبل الفحص أو التنزيل | `inspectFileSignature` + ClamAV + منع التنزيل قبل `clean` + `nosniff`                                                                     | لا إجراء — اختبارات الوحدة والتكامل تغطي التنفيذيات وعدم التطابق       |
| R-02 | ✅ مُعالج — حجر صحي فعلي في التخزين            | ملف مصاب يبقى في المخزن حتى الحذف               | رفع إلى `quarantine/` ثم نقل إلى `files/` فقط بعد `clean`؛ لا رابط تنزيل قبل ذلك                                                          | لا إجراء — الاختبار يثبت النقل وعدم وجود الكائن النهائي قبل الفحص      |
| R-03 | ✅ مُعالج — throttling عام + Redis             | إساءة استخدام/DoS                               | `ThrottlerGuard` عالمي + `RedisThrottlerStorage` (Lua) + fallback داخلي + حدود مسار أشد + اختبار 429                                      | لا إجراء — راقب `RATE_LIMITED` واضبط `RATE_LIMIT_MAX` حسب الحمل        |
| R-04 | اختبار PgBouncer لا يعمل محليًا                | قد يمر خلل سياق في بيئة بلا pooling             | الحزمة تعمل في CI على PgBouncer transaction-mode                                                                                          | تشغيلها في staging قبل كل إصدار                                        |
| R-05 | PostgreSQL 17 محليًا مقابل 18 مستهدفًا         | فرق سلوك محتمل                                  | CI يستخدم `postgres:18`                                                                                                                   | ترقية بيئة التطوير إلى 18                                              |
| R-06 | `style-src 'unsafe-inline'` في CSP             | خطر XSS نمطي محدود                              | `script-src` بنونس + `strict-dynamic`، لا HTML غير موثوق                                                                                  | مزامنة nonce للأنماط أو hash عند توفر دعم Next                         |
| R-07 | لا اختبار حمل إنتاجي بعد                       | أداء p95 غير مثبت على العتاد الحقيقي            | ميزانيات محددة + استعلامات مفهرسة                                                                                                         | تشغيل `scripts/load-test.mjs` على staging وتوثيق النتائج               |
| R-08 | تمرين استعادة كامل لم يُنفذ محليًا             | RTO غير مثبت                                    | runbooks + pgBackRest + RPO 15 د/RTO 4 س؛ **جزئي 2026-12-15**: pg_dump/pg_restore فعلي استعاد 220/220 مستأجرًا و72 جدولًا على قاعدة خادشة | تنفيذ تمرين staging شهري (pgBackRest PITR) وتوثيقه في `docs/runbooks/` |
| R-09 | ✅ مُعالج — استخراج PDF/Office مضاف            | فهرسة AI محدودة بالنصوص                         | `unpdf` للـPDF + `fflate`/`exceljs` لحزم Office + إصلاح الترتيب البصري للعربية                                                            | لا إجراء — 11 اختبار وحدة + اختبار تكامل؛ OCR للممسوح يبقى مؤجلًا      |
| R-10 | لا PostGIS محليًا                              | الموقع الجغرافي محدود                           | ADR-0008 يحدد مسار الترحيل                                                                                                                | تفعيل PostGIS عند توفر الحاوية                                         |
| R-11 | WhatsApp tokens تُشفَّر بمفتاح واحد بلا Key ID | تدوير المفتاح يتطلب إعادة تشفير                 | إجراء موثق في `rotate-secrets.md`                                                                                                         | إضافة `keyId` إلى تنسيق التشفير لدعم مفاتيح متعددة                     |

---

## 10. التحقق الآلي

| الفحص                              | الأمر                                                            | النتيجة                                                                                   |
| ---------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Lint                               | `pnpm lint`                                                      | ✅ 17/17                                                                                  |
| Typecheck                          | `pnpm typecheck`                                                 | ✅ 17/17                                                                                  |
| اختبارات الوحدة والتكامل           | `pnpm test`                                                      | ✅ 15 حزمة (API 147، db 112، schemas 35، mobile 45، ai 19، shared 24، offline 12، bim 10) |
| عزل RLS مباشر                      | `pnpm --filter @p01/db test`                                     | ✅                                                                                        |
| عزل PgBouncer                      | `pnpm --filter @p01/db test:pgbouncer`                           | ⏳ CI فقط                                                                                 |
| بناء الإنتاج                       | `pnpm build`                                                     | ✅ 10/10                                                                                  |
| OpenAPI                            | `pnpm --filter @p01/api openapi:export` + `git diff --exit-code` | ✅ في CI                                                                                  |
| gitleaks / Semgrep / Trivy / audit | `.github/workflows/ci.yml`                                       | ⏳ CI فقط (لا GitHub Actions محليًا)                                                      |
| E2E P1–P6 + P5 AI                  | `pnpm test:e2e`                                                  | ✅ محليًا (يتطلب خوادم dev و`E2E_TOTP_SECRET`)                                            |

---

## 11. التوقيع

| الدور               | الاسم                    | التاريخ    | القرار                     |
| ------------------- | ------------------------ | ---------- | -------------------------- |
| مراجعة أمنية (وكيل) | P01 Platform Engineering | 2026-11-17 | مقبول مع المخاطر R-04…R-11 |
| مالك المنتج         | _بانتظار تعيين العميل_   | —          | —                          |

> **شرط الإطلاق**: توقيع مالك المنتج بعد استكمال R-08 (تمرين استعادة staging). بقية المخاطر مقبولة زمنيًا وتُراجع كل ربع سنة.
