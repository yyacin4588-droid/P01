# سجل العيوب التنفيذي — P01 Platform

> الحالات: `OPEN` / `IN_PROGRESS` / `FIXED` / `BLOCKED`
> هذا السجل يتابع العيوب الفعلية المكتشفة أثناء خطة التنفيذ (وليست قائمة رغبات).

| المعرف      | الخطورة         | الوصف                                                                                                                                       | الملف/الدليل                                                                                                                       | الحالة             |
| ----------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| BUG-001     | High (إنتاج)    | CSP الإنتاجي يمنع WebAssembly فيعار BIM ثلاثي الأبعاد                                                                                       | `apps/web/src/proxy.ts` (`buildCsp`)                                                                                               | FIXED              |
| BUG-002     | Medium (اختبار) | حد معدل `/sign-in/email` (5/60ث) يصادم تسجيل الدخول المتكرر في E2E                                                                          | `apps/api/src/auth/auth.ts` (`rateLimit.customRules`)                                                                              | FIXED              |
| BUG-003     | Low (اختبار)    | `getByRole('tab', { name: 'التقارير' })` يطابق أيضًا «التقارير اليومية»                                                                     | `e2e/p2-journey.spec.ts:204`                                                                                                       | FIXED              |
| BUG-004     | Medium (اختبار) | `p5-screenshots.spec.ts` يعتمد مشروعًا ثابتًا وبيانات غير موجودة في قاعدة جديدة                                                             | `e2e/p5-screenshots.spec.ts`                                                                                                       | FIXED              |
| BUG-005     | Medium (إنتاج)  | خاتم بث تغييرات لوحة القيادة يعيد الصفوف عند تجاوز الصفحة: مقارنات `timestamptz` بدقة ميكروثانية مقابل `Date` بملليثانية                    | `packages/db/src/services/dashboard-stream.ts` (`cursorCondition`)                                                                 | FIXED              |
| BUG-006     | High (إنتاج)    | `deleteScheduleDependency` غير قابل للوصول: هجرة 0005 لم تمنح `app_user` صلاحية DELETE ولا سياسة DELETE على `schedule_dependencies` (42501) | `packages/db/drizzle/0014_schedule-dependencies-delete.sql`                                                                        | FIXED              |
| GATE-COV-01 | Medium          | فشل حدود التغطية في 7 حزم/تطبيقات (ai, schemas, offline, bim, db, api, mobile)                                                              | `docs/testing/COVERAGE_REPORT.md`                                                                                                  | FIXED              |
| SEC-DEP-01  | Critical/High   | 17 ثغرة اعتماديات (1 critical، 6 high، 8 moderate، 2 low)                                                                                   | `docs/security/DEPENDENCY_AUDIT.md`                                                                                                | FIXED              |
| SEC-DEP-02  | Critical        | ثغرة Vite الحرجة GHSA-p4f5-76q4-ffq7 في الإصدار 8.3.6 كشفتها بوابة `pnpm audit` في GitHub Actions                                           | `pnpm-workspace.yaml` (override إلى 8.3.7), `pnpm-lock.yaml`                                                                       | FIXED (2026-12-23) |
| GATE-E2E-01 | High            | مجموعة E2E الكاملة غير مثبتة بعد (4 إخفاقات سابقة متوقعة)                                                                                   | `e2e/`                                                                                                                             | FIXED              |
| GATE-PGB-01 | High            | اختبارات PgBouncer (4) عبر transaction-mode                                                                                                 | `packages/db/test/rls-pgbouncer.test.ts`                                                                                           | FIXED (2026-12-23) |
| BUG-007     | High (إنتاج)    | رفض Better Auth طلبات تسجيل الدخول من تطبيق Expo لأن `fetch` الأصلي يحذف ترويسة `Origin`                                                    | `apps/api/src/auth/auth.controller.ts`, `apps/api/src/auth/auth.ts`, `apps/mobile/src/api/http.ts`                                 | FIXED (2026-12-23) |
| BUG-008     | Critical (جوال) | فتح نموذج التحفظة في Expo Go ينهار لأن `expo-speech-recognition` يرمي خطأ عند الاستيراد لغياب الوحدة الأصلية                                | `apps/mobile/src/speech.ts`                                                                                                        | FIXED (2026-12-23) |
| BUG-009     | Low (جوال)      | ظهور `{count}` خامًا ورمز الدور `owner` غير مترجم في شاشات المشاريع والإعدادات                                                              | `apps/mobile/src/lib/display.ts`, `apps/mobile/src/i18n/{ar,en,fr}.ts`, `apps/mobile/app/{projects,settings,project/settings}.tsx` | FIXED (2026-12-23) |

## تفاصيل

### BUG-001 — CSP الإنتاجي وWasm الخاص بـBIM

- **الأثر**: في بناء الإنتاج (`NODE_ENV=production`) يُرسل CSP بلا `'wasm-unsafe-eval'`، فيفشل `WebAssembly.compile/instantiate` الذي يعتمد عليه `web-ifc` عند فتح عارض BIM.
- **الإصلاح المطلوب**: إضافة `'wasm-unsafe-eval'` إلى `script-src` مع الإبقاء على nonce و`strict-dynamic` وعدم إضافة `'unsafe-eval'` في الإنتاج.
- **التحقق**: بناء الإنتاج، فحص ترويسة CSP، وتحميل صفحة BIM باستخدام متصفح فعلي دون أخطاء Wasm.

### BUG-002 — تصادم حد تسجيل الدخول في E2E

- **الأثر**: كل اختبار E2E يسجل الدخول بحساب واحد؛ بعد 5 محاولات في دقيقة يعيد Better Auth 429 وتفشل الاختبارات التالية.
- **الإصلاح المطلوب**: إعداد صريح لحد تسجيل الدخول عبر متغير بيئة (القيمة الافتراضية تبقى 5/60ث للإنتاج)، وتشغيل E2E بقيمة اختبار مرتفعة أو مشاركة جلسة واحدة؛ مع الإبقاء على اختبار حد المعدل.
- **التحقق**: تشغيل E2E كاملًا من قاعدة نظيفة دون 429، وبقاء الحد الافتراضي في الإنتاج.

### BUG-003 — غموض محدد تبويب التقارير

- **الإصلاح**: استخدام `exact: true` لمحدد تبويب «التقارير».
- **التحقق**: اختبار P2 يصل إلى تبويب التقارير ويصدّر الملف.

### BUG-004 — بيانات لقطات P5 غير موجودة

- **الأثر**: الاختبار يفتح مشروعًا بمعرّف ثابت (`01a1d175-…`) وينتظر سجلات demo («Valider le plan de coffrage…»، «Rapport de contrôle béton — démo IA»، محادثة، وإعداد WhatsApp) غير منشأة في seed التطوير.
- **الإصلاح المطلوب**: توليد العزل والمشروع والوثيقة والمحادثة وإعداد WhatsApp عبر API/الواجهة داخل الاختبار (أو fixture مستقلة) بدل الاعتماد على بيانات ثابتة.
- **التحقق**: تشغيل الاختبار على قاعدة اختبار/تطوير نظيفة مع إنتاج اللقطات الخمس.

### BUG-005 — إعادة صفوف خاتم لوحة القيادة

- **الأثر**: أعمدة `timestamptz` بدقة ميكروثانية بينما خاتم العميل `Date` بدقة ملليثانية؛ مقارنة `gt/eq` الخام تعيد صف الحد في الصفحة التالية (اكتشفه اختبار `admin-exports-stream.test.ts` الجديد).
- **الإصلاح**: اقتطاع الطرفين إلى الميليثانية عبر `date_trunc('milliseconds', created_at)` في الشرط والفرز داخل `cursorCondition`/`listDashboardChanges`.
- **التحقق**: الاختبار الجديد يتصفح حتى الاستنفاد دون تكرار أي معرف؛ اختبارات `dashboard-stream` القائمة تنجح.

### BUG-006 — حذف تبعية التخطيط غير قابل للوصول

- **الأثر**: `deleteScheduleDependency` تفشل دائمًا بخطأ PostgreSQL 42501 لأن هجرة 0005 منحت `schedule_dependencies` صلاحيات SELECT/INSERT/UPDATE فقط وبلا سياسة DELETE (اكتشفه وكيل اختبارات التخطيط).
- **الإصلاح**: هجرة تقدمية `0014_schedule-dependencies-delete.sql` تضيف `GRANT DELETE` وسياسة `schedule_dependencies_delete` بنفس قيد المستأجر/المشروع المستخدم في سياسات الجدول الأخرى وجداول الربط المماثلة (0009).
- **التحقق**: `test:prepare` من قاعدة فارغة يطبق السلسلة كاملة بما فيها 0014؛ اختبار التخطيط الجديد يؤكد نجاح الحذف واختفاء الصف و404 عند التكرار.

### GATE-PGB-01 — عزل المستأجرين عبر PgBouncer transaction-mode

- **الإصلاح/التحقق (2026-12-23):** ثُبّت `pgbouncer 1.26.2` محليًا وشُغّل بوضع `pool_mode=transaction` مع `auth_type=scram-sha-256` و`ignore_startup_parameters=extra_float_digits,statement_timeout` على قاعدة `p01_test` المهيأة بـ`pnpm db:test:prepare`، ثم شُغّل:
  `PGBOUNCER_DATABASE_URL=… pnpm --filter @p01/db test:pgbouncer` → **4/4 ناجحة** (0 متخطاة).
- **تحقق أوسع:** `pnpm --filter @p01/db test` مع نفس المتغير → **28 ملفًا / 396 اختبارًا ناجحًا** دون أي تخطٍ.
- **الدليل الدائم:** `docs/security/RLS_PGBOUNCER_VERIFICATION.md` (القسم 6).

### BUG-007 — رفض تسجيل الدخول الأصلي بسبب فحص Origin

- **الأثر**: تطبيق Expo يرسل `fetch` أصليًا لا يحمل ترويسة `Origin`، وبعد إبقاء فحص Origin مفعّلًا في Better Auth رُفض تسجيل الدخول من الجهاز الحقيقي.
- **الإصلاح**: إرسال `X-P01-Client: mobile` من عميل الجوال؛ يحقن الخادم `env.apiPublicUrl` قيمةً لـ`Origin` فقط للطلبات الأصلية المعلّمة التي لا تحمل `Origin`/`Referer`، مع تثبيت `advanced.disableOriginCheck: false`؛ واختبارات API الافتراضية تحاكي جلسة المتصفح بـ`Origin` موثوق.
- **التحقق**: اختبارات HTTP للجوال 10/10، و`auth-flow` 3/3، وتسجيل دخول فعلي مع TOTP على `SM_J400F` عبر API محدث.

### BUG-008 — انهيار نموذج التحفظة في Expo Go

- **الأثر**: `expo-speech-recognition` يستدعي `requireNativeModule` عند الاستيراد، والوحدة غير مضمّنة في Expo Go، فينهار فتح نموذج التحفظة.
- **الإصلاح**: فحص `requireOptionalNativeModule('ExpoSpeechRecognition')` قبل الاستيراد الديناميكي وإخفاء الإملاء مع رسالة غير متاح على الأجهزة/البناءات التي لا تدعمه.
- **التحقق**: اختبار مسار غياب الوحدة، وفتح النموذج على الجهاز الحقيقي دون انهيار وظهور رسالة «الإملاء الصوتي غير متاح على هذا الجهاز.»؛ اختبارات المحمول 13 ملفًا/101 اختبار.

### BUG-009 — نصوص خام وأسماء أدوار غير مترجمة في الجوال

- **الإصلاح**: دالة `formatRoles` مع مفاتيح أدوار في ar/fr/en، وتمرير `count` لترجمة «عضو في …»، وتحديث شاشات المشاريع والإعدادات.
- **التحقق**: اختبار `formatRoles` ضمن `display-branches`، ومعاينة الجهاز تُظهر «عضو في 1 شركات · المالك».

## عيوب/عوائق خارجية مسجلة (ليست عيوب كود)

- غياب مستودع Git بعيد وتوكن CI ⇒ التحقق الفعلي من GitHub Actions وdeploy غير ممكن محليًا.
- غياب Docker وRedis/MinIO/ClamAV ⇒ تكامل البنية التحتية الحي غير ممكن في هذه البيئة (PgBouncer أُغلق محليًا 2026-12-23).
- غياب بيانات العميل الـ46 (المزود، Meta، اسم المنصة، الجهاز الحقيقي…) ⇒ قرارات وميزات مرتبطة بها تبقى معلقة.

### SEC-DEP-02 — ترقية Vite الحرجة بعد فحص GitHub Actions

- **الأثر:** فحص `pnpm audit --audit-level=high` على CI فشل بثغرة حرجة في `vite@8.3.6` (GHSA-p4f5-76q4-ffq7، الإصدار المصحح 8.3.7).
- **الإصلاح:** إضافة override في `pnpm-workspace.yaml` لتثبيت `vite` على 8.3.7 و`plist` على 5.0.1 وتحديث `pnpm-lock.yaml`؛ `pnpm audit --audit-level=high` يعيد «No known vulnerabilities found»، و`plist` كان يظهر في صورة API عبر `expo > xcode > simple-plist`.
- **إضافي:** تشغيل Prettier على 34 ملفًا مرتبطًا كان فحص `pnpm format:check` في CI يفشل بسببها.
