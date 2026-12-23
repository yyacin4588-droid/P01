# M0 — تقرير تدقيق نظام المصادقة والأمان الحالي في P01

- **التاريخ**: 2026-12-23
- **النطاق**: M0 فقط (تدقيق دون تعديل كود أو قاعدة بيانات)
- **الحالة**: تقرير جاهز للمراجعة قبل بدء M1
- **المرجع**: خطة P01 Authentication & Account Security Roadmap

---

## 1. الخلاصة التنفيذية

النظام الحالي **قابل لإعادة الاستخدام والتطوير** ولا يحتاج إعادة بناء من الصفر. الأساس مبني على **Better Auth 1.7.18** داخل NestJS مع Drizzle ORM وPostgreSQL، ومكوّناته الأساسية جاهزة فعليًا:

- تسجيل ودخول بالبريد وكلمة المرور.
- تجزئة كلمات المرور بـArgon2id وفق معايير OWASP.
- جلسات ويب بكوكي آمن + جلسات محمول عبر Bearer.
- TOTP اختياري مع 10 رموز احتياطية وقفل مؤقت بعد المحاولات الفاشلة.
- RBAC وصلاحيات على مستوى المستأجر والمشروع مع RLS.
- صفحة أمان أساسية تعرض الجلسات وتسمح بإلغاء جلسة واحدة وتفعيل/تعطيل TOTP.

لكن الفجوات الأساسية مقابل خارطة الطريق واضحة:

1. **لا يوجد مزود بريد إلكتروني إطلاقًا** (لا مكتبة، لا إعدادات، لا callbacks)، وبالتالي:
   - تأكيد البريد غير مفعّل.
   - استعادة كلمة المرور غير مفعّلة.
   - تغيير البريد مع التحقق غير مفعّل.
   - OTP للجهاز الجديد غير موجود.
   - إشعارات الأمان عبر البريد غير موجودة.
2. **`emailVerified` يبدأ `false` ولا يمنع تسجيل الدخول** حاليًا.
3. **TOTP الإداري مفروض جزئيًا**: يُمنع الوصول لنقاط نهاية المستأجر عند غياب TOTP عبر `MFA_REQUIRED`، لكن:
   - المستخدم يستطيع تعطيل TOTP من مسار `two-factor/disable` دون منع من الخادم.
   - المصادقة الثنائية ليست شرطًا على مستوى تدفق تسجيل الدخول نفسه للأدوار الإدارية.
4. **لا توجد أدوار `Moderator` أو `Admin` أو `Super Admin` بالمعنى العام**؛ الموجود 12 دورًا داخل المستأجر، وأقرب ما يقابل ذلك: `owner` (مالك/أعلى صلاحية داخل الشركة)، `it_admin` (إدارة فنية)، وبقية الأدوار التشغيلية. لا يوجد Super Admin عابر للشركات.
5. **إدارة الجلسات جزئية**: عرض الجلسات وإلغاء جلسة واحدة موجودان، لكن لا يوجد "تسجيل الخروج من كل الأجهزة" في الواجهة، ولا أجهزة موثوقة، ولا سجل أحداث أمنية/محاولات دخول.
6. **مخاطر تقنية يجب معالجتها في M1–M3**:
   - `cookieCache` لمدة 5 دقائق قد يؤخر إبطال الجلسة بعد الحذف/الإلغاء إلى حين انتهاء الكاش (يجب التحقق باختبار).
   - جدول `auth.sessions` يخزّن `token` كنص خام.
   - `listSessions` يعيد رموز الجلسات إلى المتصفح (تُعرض بها كل الجلسات)، وهذا سطح هجوم إضافي عند وجود XSS.
   - لا يوجد قفل للحساب على محاولات كلمة المرور الفاشلة (الموجود حد معدل لكل IP + قفل TOTP).
7. **اختبارات المصادقة الحالية جيدة كخط أساس لكنها لا تغطي خارطة الطريق الجديدة** (لا اختبارات بريد، OTP، إلغاء جلسات متعدد، منع تعطيل MFA إداري، إعادة استخدام الرموز، إلخ).

**النتيجة**: نعتمد Better Auth كنواة، ونضيف فوقه طبقة بريد + سياسات أمان + جداول مساندة + أحداث أمنية + واجهة Security Center، دون استبدال المصادقة الحالية.

---

## 2. الوضع الحالي بالتفصيل

### 2.1 المكوّنات الرئيسية

| المكوّن | الموقع | الوظيفة الحالية |
| --- | --- | --- |
| إعداد Better Auth | `apps/api/src/auth/auth.ts` | email/password، sessions، twoFactor، bearer، rateLimit |
| خدمة المصادقة | `apps/api/src/auth/auth.service.ts` | تهيئة Better Auth عبر Drizzle adapter واستدعاء `getSession` |
| تحكم المصادقة | `apps/api/src/auth/auth.controller.ts` | تركيب كل مسارات `/api/auth/*` عبر Better Auth handler |
| تجزئة كلمة المرور | `apps/api/src/auth/password.ts` | Argon2id: `m=19456 KiB, t=2, p=1` |
| حارس الجلسة/API Key | `apps/api/src/auth/session.guard.ts` | جلسة Better Auth أو مفتاح API |
| حارس المستأجر والصلاحيات | `apps/api/src/auth/tenant-access.guard.ts` | التحقق من العضوية والصلاحيات و`MFA_REQUIRED` |
| كيانات Identity | `packages/db/src/schema/identity.ts` | `users`, `tenants`, `memberships`, `roles`, `permissions`, ... |
| كيانات Auth | `packages/db/src/schema/auth.ts` | `auth.sessions`, `auth.accounts`, `auth.verifications`, `auth.two_factors`, `auth.rate_limits` |
| عميل الويب | `apps/web/src/lib/auth-client.ts` | `better-auth/react` + `twoFactorClient` |
| صفحة الأمان | `apps/web/src/app/[locale]/account/security/page.tsx` | TOTP + قائمة الجلسات + إلغاء جلسة |
| صفحة الدخول/التسجيل/2FA | `apps/web/src/app/[locale]/(auth)/...` | تسجيل الدخول/التسجيل/تحقق TOTP |
| إعدادات البيئة | `apps/api/src/config/env.ts`, `.env.example` | أسرار المصادقة والتخزين والتكاملات |
| هجرة RLS | `packages/db/drizzle/0000_init.sql` | أدوار `app_user`/`app_auth` وسياسات RLS |

### 2.2 تدفق المصادقة الحالي

**التسجيل** (`POST /api/auth/sign-up/email`):
- ينشئ صفًا في `public.users` مع `emailVerified=false` افتراضيًا.
- ينشئ حساب credentials في `auth.accounts` مع كلمة مرور Argon2id.
- ينشئ جلسة فورية ويعيد كوكي الجلسة.
- **لا يرسل بريد تحقق**، والواجهة تنقل مباشرة إلى `/onboarding`.

**تسجيل الدخول** (`POST /api/auth/sign-in/email`):
- يتحقق من البريد وكلمة المرور.
- إذا كان `twoFactorEnabled=true` يعيد `twoFactorRedirect: true` ويتطلب خطوة TOTP/backup code.
- إذا لم يكن مفعّلًا يُنشئ الجلسة مباشرة.
- `emailVerified` **لا يُفحص** حاليًا لأن `requireEmailVerification` غير مفعّل في الإعدادات.

**TOTP** (إضافة Better Auth):
- `two-factor/enable` يتطلب كلمة المرور الحالية، ويعيد `totpURI` و10 backup codes.
- `two-factor/verify-totp` يؤكد التفعيل أو يكمل تسجيل الدخول.
- `two-factor/disable` يتطلب كلمة المرور الحالية.
- سر TOTP والرموز الاحتياطية مشفّرة في `auth.two_factors` عبر `encryptedText` (بمفتاح `DATA_ENCRYPTION_KEY`).
- قفل TOTP: 10 محاولات فاشلة → 15 دقيقة.

**الجلسات**:
- الويب: كوكي opaque (`better-auth.session_token`) مع `HttpOnly`, `Secure` في الإنتاج, `SameSite=Lax`, `Path=/`.
- المدة 7 أيام، تحديث كل يوم (`updateAge`)، وكاش كوكي 5 دقائق (`cookieCache`).
- المحمول: إضافة `bearer()` تقبل رمز الجلسة في `Authorization: Bearer`، ويُعاد الرمز في ترويسة `set-auth-token` بعد الدخول/التحقق.
- **لا يوجد حاليًا** access token قصير + refresh token دوّار (كما ذكر ADR-0003 كهدف لاحق).

**الحماية من CSRF/Origin**:
- `disableOriginCheck: false` مثبّت صراحة حتى في بيئة الاختبار.
- `trustedOrigins` = `WEB_ORIGIN` + `API_PUBLIC_URL`.
- طلبات المحمول الأصلية بدون `Origin/Referer` تُحقن لها قيمة `API_PUBLIC_URL` فقط عند وجود رأس `X-P01-Client: mobile`.
- CORS في Nest يحدد الأصول من `CORS_ORIGINS` مع `credentials: true` وليس `*`.

**تحديد المعدل**:
- Better Auth rate limit مفعّل ومخزّنه قاعدة البيانات (`auth.rate_limits`).
- عام: 100/دقيقة.
- مسارات خاصة: `sign-in/email` 5/دقيقة، `sign-up/email` 5/5 دقائق، مسارات TOTP 5/دقيقة.
- `AuthController` يستعمل `@SkipThrottle()` لأن Better Auth يتولى الحدود الخاصة به.
- الحد الحالي مرتبط بـIP بشكل أساسي وليس بقفل حسابي مستقل لمحاولات كلمة المرور.

### 2.3 الصلاحيات والأدوار الحالية

- الأدوار 12 دورًا نظاميًا لكل شركة، مولّدة من `packages/shared/src/roles.ts`:
  `owner`, `general_director`, `project_manager`, `design_engineer`, `site_engineer`, `technical_controller`, `quality_manager`, `accountant`, `procurement_manager`, `resource_manager`, `worker`, `it_admin`.
- كتالوج الصلاحيات في `packages/shared/src/permissions.ts` (59 صلاحية حسب آخر مزامنة).
- الأدوار التي تتطلب MFA حاليًا (`requiresMfa: true`):
  - `owner`
  - `general_director`
  - `accountant`
  - `it_admin`
- الفرض الحالي في `TenantAccessGuard`:
  - بعد التحقق من العضوية وحالة الشركة، إذا كان الدور يتطلب MFA و`user.twoFactorEnabled=false` → `403 MFA_REQUIRED`.
  - كما أن `TenantAccessGuard` يرفض أي endpoint لا يعلن `@RequirePermission` (Deny by default).
- **لا يوجد دور `moderator` ولا `super_admin` عام**. أقرب تطابق:
  - `owner`: أعلى صلاحية داخل الشركة.
  - `it_admin`: إدارة الحسابات والأدوار والأمان داخل الشركة.
  - لا يوجد مستوى إدارة عابر لكل الشركات (Platform Admin).
- ملاحظة سياسة: الخارطة تطلب إلزام MFA لـAdmin وSuper Admin فقط، بينما النظام الحالي يفرضه أيضًا على `general_director` و`accountant`. هذا تعارض حالي/مستهدف يجب حسمه قبل M6 (الإبقاء على السياسة الأشد أو تعديلها).

### 2.4 الطبقة الواعدة والـ API

- كل مسارات المصادقة تمر عبر `AuthController` إلى معالج Better Auth (`/api/auth/*`)؛ أي إضافات Better Auth (email verification، reset password، change email/password، revoke sessions) يمكن تفعيلها من نفس الإعداد دون بناء مسارات موازية.
- مسارات المجال محمية عبر `SessionGuard` ثم `TenantAccessGuard`، مع `@RequirePermission`.
- `GET /api/v1/me` يعيد:
  - `user.id/email/name/image/locale/twoFactorEnabled`
  - عضويات المستخدم (`memberships`).
- يستخدم `SessionGuard` أيضًا مفاتيح API (`p01_...`) ويحوّلها إلى principal خاص، لكن لا علاقة ذلك بجلسات المستخدم.
- **لا توجد حاليًا**:
  - مسارات مخصصة لتسجيل أحداث أمنية للمصادقة.
  - مسارات "تسجيل الخروج من كل الأجهزة" في واجهة الويب (قد تتوفر دوال Better Auth لكنها غير مستدعاة).
  - مسارات لإدارة الأجهزة الموثوقة أو OTP الجديد.

### 2.5 قاعدة البيانات وRLS

**جداول المصادقة الحالية** (`auth` schema):

| الجدول | الأعمدة المهمة | ملاحظات |
| --- | --- | --- |
| `auth.sessions` | `id`, `token`, `user_id`, `expires_at`, `ip_address`, `user_agent`, `created_at`, `updated_at` | الرمز مخزّن كنص خام؛ لا `tenant_id` لأن الجلسة على مستوى المستخدم العالمي |
| `auth.accounts` | `id`, `account_id`, `provider_id`, `user_id`, `password`, ... | `provider_id='credential'` لكلمات المرور |
| `auth.verifications` | `id`, `identifier`, `value`, `expires_at`, ... | جدول تحقق عام من Better Auth |
| `auth.two_factors` | `user_id`, `secret` (مشفّر), `backup_codes` (مشفّرة), `verified`, `failed_verification_count`, `locked_until` | TOTP والرموز الاحتياطية |
| `auth.rate_limits` | `id`, `key`, `count`, `last_request`, `created_at` | تحديد المعدل |

**جدول المستخدمين** (`public.users`):
- يحتوي `emailVerified`, `twoFactorEnabled`, `locale`, `phoneNumber`, `deletedAt`.
- فهرس فريد على `lower(email)`.

**الأدوار والعزل**:
- اتصال التطبيق: `app_user` (غير مالك) لعمليات المجال.
- اتصال المصادقة: `app_auth` منفصل، له صلاحية `USAGE ON SCHEMA auth` وDML على جداول `auth.*`.
- `app_user` ليس لديه وصول لمخطط `auth` (أُزيلت صلاحياته).
- RLS مفعّل ومفروض (`FORCE ROW LEVEL SECURITY`) على جداول `public` التشغيلية، مع سياسة `users_auth_all` لـ`app_auth` على `users`.
- جداول `auth.*` نفسها **ليست عليها RLS**؛ الأمان فيها قائم على فصل الأدوار وعدم منح `app_user` أي صلاحية عليها. هذا مقبول حاليًا لكن يجب أخذ ذلك في الاعتبار عند إضافة جداول أمان جديدة:
  - إما وضعها في `auth` بوصول `app_auth` فقط.
  - أو وضع `security_events` ضمن `public` مع RLS إن كانت مرتبطة بمستأجر.
- `audit_log` الحالي append-only بسلسلة هاش لكل مستأجر، لكنه يسجل عمليات المجال عبر `appendAudit`، **ولا تسجّل مسارات Better Auth** أحداثًا فيه (نجاح/فشل الدخول، تغيير كلمة المرور...).

### 2.6 مزود البريد الإلكتروني

**لا يوجد مزود بريد إلكتروني في المستودع**:
- لا مكتبة `nodemailer` أو `resend` أو ما يعادلها في `package.json`.
- لا متغيرات `SMTP_*` أو `EMAIL_*` في `.env.example` أو `env.ts`.
- لا إعداد `emailVerification` أو `sendResetPassword` أو `sendVerificationEmail` في `auth.ts`.
- لا اختبارات إرسال بريد.
- الشيء الوحيد الموجود هو `ACME_EMAIL` في `docker-compose.prod.yml` الخاص بشهادات Caddy، وليس له علاقة ببريد المستخدمين.

هذا يعني أن M1 هي أول مرحلة تحتاج قرارًا خارجيًا (مزود البريد والبيانات السرية) قبل التنفيذ.

### 2.7 الواجهة الحالية

موجود:
- `/sign-in`: بريد + كلمة مرور، يعيد التوجيه إلى `/two-factor` عند `twoFactorRedirect`.
- `/sign-up`: إنشاء حساب ثم الانتقال إلى `/onboarding`.
- `/two-factor`: إدخال رمز TOTP.
- `/account/security`:
  - تفعيل/تعطيل TOTP (يتطلب كلمة المرور).
  - عرض QR والـsecret و10 رموز احتياطية.
  - عرض الجلسات النشطة (نوع المتصفح/الجهاز، آخر استخدام، IP إن وجد).
  - إلغاء جلسة واحدة (مع تعطيل زر الجلسة الحالية).
  - إشعار بصري إذا كان الدور يتطلب MFA والمستخدم لم يفعّله.

غير موجود:
- رابط/نموذج "نسيت كلمة المرور".
- تغيير كلمة المرور من داخل الحساب.
- تغيير البريد الإلكتروني.
- حالة تأكيد البريد.
- إعداد "التحقق عند الأجهزة الجديدة".
- قائمة أجهزة موثوقة.
- "تسجيل الخروج من جميع الأجهزة".
- سجل دخول/نشاط أمني أو إشعارات أمنية.
- Passkeys.
- مركز أمان متكامل كما في تصميم M4.

ملاحظة على الواجهة الحالية: صفحة الأمان تستدعي `authClient.listSessions()` وتقارن `session.token` مع رمز الجلسة الحالية، وتُرسل `session.token` إلى `revokeSession`. هذا يعني أن استجابة المتصفح تحتوي رموز كل الجلسات (رموز حاملة قابلة لإعادة الاستخدام). يجب في M3 تقييم تقليل تعريض الرموز (إلغاء بالمعرّف إن أمكن، أو إخفاء الرمز وإدارة الإلغاء من الخادم).

### 2.8 الاختبارات الحالية ذات الصلة

| الملف | ما يغطيه | نقاط ضعف مقابل الخارطة |
| --- | --- | --- |
| `apps/api/test/auth-flow.test.ts` | تسجيل → تفعيل TOTP → خروج → دخول مع TOTP؛ رفض رمز خاطئ؛ تدفق جوال مع `X-P01-Client` وBearer | لا يغطي البريد، reset password، OTP جهاز جديد، إلغاء جلسات، backup codes، انتهاء الجلسة |
| `apps/api/test/tenants.test.ts` | عزل مستأجرين عبر HTTP؛ 401 بدون جلسة؛ `MFA_REQUIRED` للمالك قبل التفعيل ثم السماح بعده | لا يختبر منع تعطيل TOTP الإداري، ولا إعادة المصادقة للعمليات الحساسة |
| `apps/api/test/sync.test.ts` | قبول Bearer صالح ورفض رمز مُعدّل؛ مزامنة offline | لا يختبر انتهاء الرمز أو إلغاء الجلسة أو تدوير الرموز |
| `apps/api/test/members-roles.test.ts` | CRUD الأعضاء والأدوار المخصصة، رفض تعديل الأدوار النظامية | لا يختبر ربط الأدوار بسياسة MFA أو Super Admin |
| `packages/db/test/rls*.test.ts` | فشل مغلق، عزل مستأجرين، عدم كتابة عبر المستأجرين، RLS على كل جداول public، فهارس، سلسلة audit | لا يغطي جداول `auth.*` أو أحداث أمان جديدة (لأنها غير موجودة) |
| اختبارات E2E (`apps/web/e2e/*`) | مسارات واجهة عامة/داخلية حسب الموجود | لا توجد E2E لـreset/verification/security center |

خط الأساس الحالي أخضر حسب سجل `docs/PROGRESS.md`، لكن **لا يوجد أي اختبار للبريد أو OTP البريدي أو إدارة الأجهزة الموثوقة أو مركز الأمان** لأن الميزات نفسها غير موجودة.

---

## 3. مطابقة الفجوات مع M1–M7

| المرحلة | الموجود القابل لإعادة الاستخدام | الفجوة | قرار التنفيذ المقترح |
| --- | --- | --- | --- |
| **M1** — المصادقة الأساسية | Better Auth email/password، Argon2id، جلسات، sign-up/sign-in/sign-out، `users.emailVerified` | لا بريد؛ `emailVerified` غير مفروض؛ لا reset password؛ لا change email/password في الواجهة؛ لا معالجة انتهاء جلسة في الواجهة | إضافة طبقة `Mailer` + مزود بريد + إعداد `emailVerification` و`sendResetPassword` في Better Auth، فرض التحقق، صفحات forgot/reset/verify، تغيير كلمة المرور/البريد مع إعادة تحقق |
| **M2** — OTP بالبريد للجهاز الجديد | جلسات + rate limit + `auth.verifications` + TOTP plugin (لا يستخدم OTP بريدي) | لا OTP بريدي، لا مفهوم "جهاز جديد"، لا موافقة جهاز | إضافة `email_verification_challenges` (رمز Hash، 5 دقائق، استخدام مرة واحدة، محاولات/إعادة إرسال) وربطه بتسجيل الدخول من جهاز جديد |
| **M3** — الأجهزة والجلسات | `auth.sessions` + صفحة أمان + إلغاء جلسة واحدة + Better Auth revoke APIs | لا logout all، لا أجهزة موثوقة 30 يومًا، لا إلغاء ثقة، لا إدارة أجهزة، مخاوف cookieCache/token | إضافة `trusted_devices` (رمز Hash لا خام)، تفعيل/إبطال الثقة، "خروج من كل الأجهزة"، وتقييم إلغاء cookieCache أو تقصيرها لضمان الإلغاء الفوري |
| **M4** — مركز الأمان والإشعارات | `audit_log` للمجال (غير مناسب لأحداث pre-tenant) | لا `security_events`، لا محاولات فاشلة، لا إشعارات أمنية، لا سجل دخول | إضافة `security_events` (بلا أسرار)، تسجيل نجاح/فشل الدخول والأجهزة الجديدة وتغييرات الأمان، إشعارات بريدية، صفحة Security Center |
| **M5** — وسائل الحماية الإضافية | twoFactor plugin + TOTP + backup codes + الواجهة | لا Passkeys/WebAuthn، لا إدارة موحدة للمصادقة، لا إعادة تحقق قبل التعديل/الحذف | الإبقاء على TOTP + backup codes، إضافة passkey plugin عند الحاجة، فرض إعادة التحقق، توحيد شاشة إدارة وسائل المصادقة |
| **M6** — حماية الحسابات الإدارية | `roleRequiresMfa` + `TenantAccessGuard` + `DEFAULT_ROLES` | الفرض حاليًا عبر 403 على نقاط المجال فقط؛ `two-factor/disable` مفتوح؛ لا إعادة مصادقة للعمليات الحساسة؛ لا تطابق تام مع أسماء Admin/Super Admin | نقل سياسة MFA إلى تدفق الدخول/الخادم، منع تعطيل MFA الإلزامي، إعادة مصادقة للعمليات الحساسة، تسجيل العمليات الإدارية، حسم مطابقة الأدوار |
| **M7** — الاختبارات والإطلاق | بنية اختبارات Vitest/Testcontainers/Playwright | غياب اختبارات البريد/OTP/إعادة الاستخدام/التخمين/إلغاء الجلسات/صلاحيات Admin/E2E | حزمة اختبارات أمان شاملة + مراجعة API/DB + E2E + توثيق تشغيلي |

---

## 4. ما يُعاد استخدامه / ما يُعدّل / ما يُضاف

### 4.1 يُعاد استخدامه كما هو (مع الحفاظ على التوافق)

- Better Auth 1.7.18 كليًا: email/password، الجلسات، الكوكي، Origin/CSRF، rate limit، twoFactor، bearer.
- Argon2id والإعدادات الحالية في `password.ts`.
- `SessionGuard` و`TenantAccessGuard` و`@RequirePermission`.
- RBAC الحالي: `roles`, `permissions`, `role_permissions`, `membership_roles`, `project_memberships`.
- عزل `app_user` / `app_auth` وRLS الحالية.
- واجهة `/account/security` الحالية كأساس لتوسيعها إلى Security Center.
- تصميم الجلسات والـ`ipAddress`/`userAgent` الموجود في `auth.sessions`.
- جدول `auth.verifications` يمكن الاستفادة منه أو استبداله بجدول OTP مخصص حسب قرار التصميم.

### 4.2 يُعدّل تعديلًا محدودًا

- `apps/api/src/auth/auth.ts`:
  - إضافة `emailVerification` و`sendResetPassword` و`sendVerificationEmail` و`changeEmail`/`changePassword` حسب واجهات Better Auth.
  - تقييم `session.cookieCache` لتجنب تأخر الإلغاء.
  - إضافة حدود معدل لمسارات OTP/إعادة الإرسال.
  - ربط أحداث الأمان (`databaseHooks` أو طبقة خدمة) لتسجيل الأحداث.
- `apps/api/src/auth/password.ts` أو خدمة مساعدة: إضافة Hash/verify لرموز OTP والأجهزة الموثوقة (HMAC/SHA-256 + pepper إن لزم) دون تخزين الخام.
- `apps/api/src/auth/tenant-access.guard.ts`: الحفاظ على الرفض عند غياب MFA مع إضافة سياسات إعادة المصادقة لاحقًا.
- `packages/db/src/schema/identity.ts` / `auth.ts`: إضافة حقول/جداول جديدة عبر migrations مستقلة.
- `apps/web/src/app/[locale]/(auth)/...` و`/account/security`: إضافة الصفحات والحالات والترجمات.
- `apps/api/src/config/env.ts` و`.env.example`: إضافة إعدادات البريد (بدون أي قيم سرية حقيقية).

### 4.3 يُضاف جديدًا (مقترح مبدئي قابل للمراجعة)

| الكيان/المكوّن | المسؤولية | ملاحظات تصميمية |
| --- | --- | --- |
| `Mailer` module | إرسال بريد موحد + قوالب ar/fr/en | يهيأ عبر مزود قابل للتبديل؛ يمنع إرسال أسرار في السجلات؛ يدعم retry |
| `user_security_settings` | تفضيلات الحماية لكل مستخدم (OTP للأجهزة الجديدة، إشعارات) | القيم الافتراضية من الخادم؛ سياسات الأدوار تتغلب على تفضيل المستخدم |
| `trusted_devices` | بصمة جهاز + انتهاء 30 يومًا + آخر استخدام + إلغاء | **يُخزّن hash للرمز/البصمة وليس الرمز الخام** |
| `security_events` | سجل أحداث أمنية: دخول ناجح/فاشل، جهاز جديد، تغيير بريد/كلمة مرور، تغييرات أمان | لا يحتوي كلمات مرور أو OTP أو tokens؛ حذف/احتفاظ محكوم |
| `email_verification_challenges` | OTP 6 أرقام (Hash)، صلاحية 5 دقائق، استخدام مرة واحدة، عدد المحاولات، إعادة إرسال | قيود فريدة/فهارس حسب `user_id` ونوع الغرض |
| `user_authenticators` | توحيد وسائل المصادقة (TOTP/Passkey) عند M5 | يمكن البدء بالاعتماد على `auth.two_factors` ثم إضافة Passkeys عند تفعيلها |
| صفحات ونقاط API للبريد والجلسات | forgot/reset/verify/change email/password، إدارة الجلسات، مركز الأمان | تبقى ضمن نطاق Better Auth أو API محمي بـ`SessionGuard` |

> ملاحظة: اقتراح الجداول مبدئي ولا يُنفّذ قبل الموافقة على التقرير. أي Migration يجب أن تكون مستقلة وقابلة للتطبيق على قاعدة قائمة.

---

## 5. المخاطر والملاحظات الأمنية مرتبة حسب الأولوية

### أولوية عالية

1. **غياب بريد التحقق واستعادة كلمة المرور**: أي مستخدم يستطيع التسجيل ببريد غير مملوك له ثم استخدام الحساب، ولا توجد وسيلة لاستعادة الحساب. (M1)
2. **عدم فرض `emailVerified`**: `emailVerified=false` لا يمنع تسجيل الدخول حاليًا. (M1)
3. **سياسة MFA الإدارية قابلة للإبطال**: الدور الذي يتطلب MFA يستطيع استدعاء `POST /api/auth/two-factor/disable` (مع كلمة المرور) فيصبح MFA معطلًا؛ سيُمنع لاحقًا من نقاط المجال لكنه لم يُمنع من تعطيل الحماية، كما أن تدفق الدخول نفسه لا يفرض MFA على الأدوار الإدارية. (M6) [المسار: `apps/api/src/auth/tenant-access.guard.ts:96`، `apps/web/.../security/page.tsx`]
4. **عدم وجود أي اختبار لحالات البريد/OTP/إلغاء الجلسات**: أي تنفيذ بدون اختبارات سيكون غير مقبول وفق شروط الخارطة. (M7 + كل مرحلة)
5. **عدم وجود مزود بريد ولا أسرار إعداده**: يجب قرار العميل/المزود قبل كتابة كود M1.

### أولوية متوسطة

6. **`cookieCache` 5 دقائق**: قد يسمح بمتابعة استخدام جلسة بعد إلغائها حتى انتهاء الكاش؛ يجب التحقق باختبار وتعديل الإعداد إن لزم. (M3)
7. **تخزين `auth.sessions.token` كنص خام**: Better Auth يخزنه كذلك افتراضيًا؛ عند إدارة الأجهزة الموثوقة يجب عدم تخزين رموزها الخام، والأفضل تقييم تقليل الاعتماد على الرمز الخام في جدول الجلسات. (M3)
8. **`listSessions` يعيد رموز الجلسات للواجهة**: يمكن أن تُستغل عند XSS؛ يجب إخفاء الرموز أو استخدام إلغاء بالمعرّف/خدمة خادم. (M3)
9. **لا قفل حسابي لمحاولات كلمة المرور**: الموجود هو rate limit مرتبط بـIP وقد يتجاوز المهاجم عبر IPs متعددة؛ يلزم قفل تدريجي/سياسة محاولات لكل حساب. (M1/M7)
10. **لا أحداث أمنية للمصادقة**: `audit_log` يغطي عمليات المجال فقط؛ أحداث الدخول والتغييرات الحساسة غير مسجلة. (M4)
11. **تطابق الأدوار غير موجود**: `Moderator/Admin/Super Admin` ليست أسماء أدوار حالية؛ يجب اعتماد خريطة رسمية قبل M6. (قرار)

### أولوية منخفضة / تحسينات

12. **تدوير رموز المحمول**: Bearer الحالي هو رمز جلسة ثابت حتى انتهاء الجلسة (7 أيام)، بينما ADR-0003 يستهدف access قصير + refresh دوّار؛ يُعالج لاحقًا دون كسر الجوال الحالي. (M3/M7)
13. **سياسة كلمة المرور**: الخادم يفرض الطول 12–128 فقط، بينما الويب يفرض تعقيدًا (حروف كبيرة/صغيرة/رقم)؛ يجب توحيد القاعدة على الخادم إن كانت مطلوبة. (M1)
14. **رسائل خطأ Better Auth والواجهة**: `auth-errors.ts` يترجم رموزًا حالية؛ يجب إضافة حالات البريد/OTP الجديدة وعدم كشف وجود الحساب في مسارات استعادة كلمة المرور. (M1/M4)
15. **RLS على جداول auth الجديدة**: قرار صريح: `auth` schema بوصول `app_auth` فقط أو جداول public مع RLS. يجب توثيقه ADR إن أضيف نمط جديد. (M1)
16. **أسماء أدوار/وصف FR canonical**: يجب الحفاظ على أسماء الأدوار الحالية وعدم إعادة تسميتها إلا بقرار وترحيل بيانات. (M6)

---

## 6. قرارات مطلوبة قبل M1 (لم تُتخذ في M0)

1. **مزود البريد الإلكتروني**: Resend / SMTP عبر مزود / Amazon SES / غير ذلك. وما هي متغيرات البيئة المطلوبة (مفاتيح تُضبط في Render/الخادم، لا في Git)؟ من عنوان المرسل؟
2. **سياسة MFA الحالية**: هل نُبقي `general_director` و`accountant` ضمن الأدوار الإلزامية MFA كما في ADR-0003، أم نلتزم حرفيًا بـAdmin/Super Admin فقط؟ (توصية: الإبقاء على السياسة الأشد واعتبارها سياسة أمان قائمة، مع توثيقها).
3. **خريطة الأدوار**: هل نعتبر `owner` = Super Admin داخل الشركة و`it_admin` = Admin، أم نحتاج دور Platform Admin/Super Admin عابر للشركات؟ (لا يوجد حاليًا أي نموذج عابر للشركات في RBAC).
4. **تأكيد البريد عند التسجيل**: هل يُمنع تسجيل الدخول قبل التأكيد، أم يُسمح بجلسة محدودة تُجبر على التأكيد قبل الوصول للمشاريع؟ (الخارطة تقول "تأكيد البريد إلزامي" — التوصية: منع الوصول للمشاريع قبل التأكيد، مع مسار واضح لإعادة الإرسال).
5. **OTP للجهاز الجديد**: هل يُطلب OTP عند أول دخول من متصفح/جهاز غير موثوق فقط، أم عند كل جهاز جديد بما فيه الجلسات الحالية بعد نشر M2؟ وكيف تُعرّف بصمة الجهاز (User-Agent + IP أم كوكي جهاز موقّع + hash)؟
6. **سياسة الجلسات**: هل نُطفئ `cookieCache` أو نخفضه لضمان إلغاء فوري؟ وهل المدة 7 أيام مقبولة بعد إضافة "تذكرني"؟
7. **حدود OTP وإعادة الإرسال**: القيم المقترحة (5 محاولات، إعادة إرسال كل 60 ثانية، حد يومي) تحتاج اعتمادًا.

---

## 7. خطة اختبار الحد الأدنى لكل مرحلة (خط أساس M7)

- **M1**: تسجيل + إرسال تحقق (mock Mailer) + منع الدخول قبل التحقق + إعادة إرسال + استعادة كلمة المرور وتغييرها + تغيير البريد مع تحقق + انتهاء الجلسة + عدم كشف الحساب.
- **M2**: OTP 6 أرقام، انتهاء 5 دقائق، استخدام مرة واحدة، رفض إعادة الاستخدام، حد المحاولات، إعادة الإرسال، عدم اعتبار الجهاز موثوقًا قبل النجاح، رفض تجاوز API مباشرة.
- **M3**: عرض الجلسات، إلغاء جلسة واحدة، logout all، صلاحية 30 يومًا للجهاز الموثوق، إلغاء الثقة، اختبار تأخر الإلغاء مع cookieCache.
- **M4**: تسجيل نجاح/فشل الدخول، الأجهزة الجديدة، تغييرات كلمة المرور/البريد/الأمان، إرسال تنبيهات بريدية، عدم تسجيل الأسرار.
- **M5**: TOTP اختياري، رموز استرداد، Passkeys عند تفعيلها، إعادة تحقق قبل إزالة وسيلة.
- **M6**: منع تعطيل MFA الإلزامي من الخادم (وليس الواجهة فقط)، إعادة مصادقة العمليات الحساسة، عدم تجاوز السياسة عبر API مباشرة، تسجيل العمليات الإدارية.
- **M7**: حزمة اختبارات أمان API (تخمين، إعادة استخدام OTP، إلغاء جلسات، صلاحيات Admin)، E2E للواجهات، مراجعة أمنية API/DB، وتوثيق نهائي.

---

## 8. مراجع الملفات التي تم فحصها

- `apps/api/src/auth/auth.ts`
- `apps/api/src/auth/auth.service.ts`
- `apps/api/src/auth/auth.controller.ts`
- `apps/api/src/auth/password.ts`
- `apps/api/src/auth/session.guard.ts`
- `apps/api/src/auth/tenant-access.guard.ts`
- `apps/api/src/auth/decorators.ts`
- `apps/api/src/config/env.ts`
- `apps/api/src/me/me.controller.ts`
- `apps/api/src/bootstrap.ts`
- `apps/api/src/api.module.ts`
- `packages/db/src/schema/auth.ts`
- `packages/db/src/schema/identity.ts`
- `packages/db/src/seed/dev.ts`
- `packages/db/src/seed/permissions.ts`
- `packages/db/src/services/roles.ts`
- `packages/db/drizzle/0000_init.sql` (RLS/الأدوار/الصلاحيات)
- `packages/shared/src/roles.ts`
- `packages/shared/src/permissions.ts`
- `apps/api/test/auth-flow.test.ts`
- `apps/api/test/tenants.test.ts`
- `apps/api/test/sync.test.ts`
- `apps/api/test/members-roles.test.ts`
- `apps/api/test/support.ts`
- `packages/db/test/rls.test.ts`
- `packages/db/test/rls-pgbouncer.test.ts`
- `apps/web/src/lib/auth-client.ts`
- `apps/web/src/lib/auth-errors.ts`
- `apps/web/src/lib/config.ts`
- `apps/web/src/app/[locale]/(auth)/sign-in/page.tsx`
- `apps/web/src/app/[locale]/(auth)/sign-up/page.tsx`
- `apps/web/src/app/[locale]/(auth)/two-factor/page.tsx`
- `apps/web/src/app/[locale]/account/security/page.tsx`
- `apps/web/messages/{ar,fr,en}.json` (مفاتيح `auth` و`security`)
- `apps/web/src/proxy.ts` و`apps/web/src/app/[locale]/(auth)/layout.tsx`
- `docs/adr/0003-authentication-better-auth.md`
- `.env.example`
- `infra/docker/docker-compose.prod.yml`

---

## 9. الخلاصة والتوصية

- **M0 مكتمل**: تم حصر المكوّنات الحالية، الجلسات، الأدوار، قاعدة البيانات، الـAPI، الواجهات، الاختبارات، وغياب مزود البريد.
- **القرار المعماري المقترح**: الاستمرار على Better Auth وتوسيعه، مع إضافة Mailer + جداول الأمان المقترحة + سياسات الخادم، دون إعادة بناء المصادقة.
- **لا يبدأ M1 قبل اعتماد**:
  1. مزود البريد وإعداداته،
  2. حل تعارض سياسة MFA الحالية (ADR-0003) مع الخارطة،
  3. خريطة الأدوار (owner/it_admin مقابل Admin/Super Admin)،
  4. سياسة تأكيد البريد والجهاز الجديد.
