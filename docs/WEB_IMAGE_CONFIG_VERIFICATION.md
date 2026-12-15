# التحقق من تهيئة صورة Web الإنتاجية (NEXT_PUBLIC_API_URL)

> **التاريخ**: 2026-12-15
> **النطاق**: مسار تهيئة عنوان API من متغير GitHub حتى الحزمة المنشورة في GHCR، قبل إعادة بناء الصورة بالنطاق الحقيقي.
> **الخلاصة**: الآلية سليمة ومثبتة تجريبيًا، لكن كان هناك سقوط صامت إلى عنوان تجريبي عند غياب المتغير — أُغلق بحارس CI وبحارس Dockerfile في هذه الجولة. متغير المستودع `P01_PUBLIC_URL` **غير مضبوط حاليًا** (`total_count=0`)، وبالتالي أي دفع إلى `main` سيفشل عمدًا في خطوة التحقق لصورة web حتى يُضبط.

---

## 1. مسار التهيئة الدقيق (Configuration Flow)

```
GitHub repository variable  P01_PUBLIC_URL            (غير مضبوط حاليًا)
        │
        ▼  ${{ vars.P01_PUBLIC_URL || 'https://p01.example.com' }}
.github/workflows/ci.yml — خطوة Build image (وظيفة images، مصفوفة web)
        │  --build-arg NEXT_PUBLIC_API_URL=<url>
        ▼
apps/web/Dockerfile
  ARG NEXT_PUBLIC_API_URL
  ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL      (+ حارس: رفض القيمة الفارغة)
  RUN pnpm --filter @p01/web build                  (Next.js build)
        │
        ▼  Next.js يضمّن قيم NEXT_PUBLIC_* حرفيًا وقت البناء
apps/web/src/lib/config.ts
  export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000')...
        │
        ▼
.next/static (حزم العميل) + .next/standalone (خادم الإنتاج)
        │
        ▼  COPY إلى مرحلة runtime (لا npm/corepack وقت التشغيل)
الصورة p01-web ← Trivy scan ← دفع GHCR (عند push إلى main فقط)
ghcr.io/yyacin4588-droid/p01-web:{<full-sha>,latest}
```

نقاط جوهرية مثبتة:

- القيمة المدخلة وقت بناء Next.js هي التي تُضمّن؛ **قيمة وقت التشغيل** في `docker-compose.prod.yml` (`environment.NEXT_PUBLIC_API_URL`) عديمة الأثر على صورة مبنية أصلًا (أضيف تعليق توضيحي في compose).
- البناء عبر compose المحلي يمرّر `P01_PUBLIC_URL` الإلزامي (`${P01_PUBLIC_URL:?…}`) كـbuild-arg، فالمساران (CI وcompose) يتشاركان نفس الآلية.
- النشر إلى GHCR يحدث فقط عند `push` إلى `main`؛ تشغيل يدوي `workflow_dispatch` يبني ويفحص دون دفع.

## 2. الدليل التجريبي على التضمين (Embed Verification)

بُنيت الواجهة محليًا بقيمة مميزة `NEXT_PUBLIC_API_URL=https://api-verify.invalid` ثم فُحصت المخرجات:

| المخرج                               |   Sentinel مضمّن | Placeholder | `localhost:4000` | اسم المتغير `NEXT_PUBLIC_API_URL` |
| ------------------------------------ | ---------------: | ----------: | ---------------: | --------------------------------: |
| `.next/static` (88 ملفًا)            | 7 مرات / 7 ملفات |           0 |                0 |                                 0 |
| `.next/standalone` (ما يُنسخ للصورة) | 8 مرات / 8 ملفات |           0 |                0 |                             **0** |

مثال من حزمة عميل: `let t="https://api-verify.invalid".replace(/\/$/,"")` — أي أن `config.ts` حُوّل لقيمة حرفية. غياب اسم المتغير من standalone يثبت أن إعادة ضبطه وقت التشغيل لا تغيّر شيئًا.

ثم أعيد البناء بالقيمة المحلية الافتراضية `http://localhost:4000`: ظهرت 7 مرات في static و8 في standalone، و0 لـsentinel/placeholder — **مسار التطوير المحلي لم يتغير** (`apps/web/.env.example` وfallback في `config.ts` بلا أي تعديل).

الصورة المنشورة حاليًا (`sha256:bd62546b…` عند `9064e5c`) بُنيت بالسقوط الاحتياطي لأن المتغير غير مضبوط، أي عنوانها المدمج `https://p01.example.com` حتمًا وفق الآلية المثبتة أعلاه.

## 3. القضايا المكتشفة والإصلاحات المطبقة

| #   | القضية                                                                                                                                                          | الخطورة | الإصلاح في هذه الجولة                                                                                                                                                                                                                                                                                                                                             |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | سقوط صامت: `vars.P01_PUBLIC_URL` غير مضبوط (`total_count=0`) ⇒ تُبنى صورة web بـ`https://p01.example.com` وتُنشر على `latest` عند كل دفع إلى main دون أي تحذير. | عالية   | خطوة `Validate production API URL (web image)` في CI قبل البناء، تعمل فقط لمصفوفة web في مسار النشر (`push` إلى `main`) وتفشل المهمة برسالة واضحة إن كان المتغير فارغًا أو به `example.com/org/net` أو `localhost`/`127.0.0.1` أو ليس `https` origin بلا مسار. تحقق محليًا بسبع حالات (فارغ/placeholder/loopback/http/مسار/ftp مرفوضة؛ https وhttps+منفذ مقبولة). |
| 2   | `ARG NEXT_PUBLIC_API_URL` بلا افتراضي في Dockerfile: بناء مباشر دون `--build-arg` كان سيُمرّر فراغًا ويُنتج سلوك fallback صامتًا (نسبي/محلي).                   | متوسطة  | حارس `RUN` في مرحلة build يفشل فورًا إن كانت القيمة فارغة.                                                                                                                                                                                                                                                                                                        |
| 3   | متغير runtime في compose يوحي خطأً بإمكانية التبديل دون إعادة بناء.                                                                                             | منخفضة  | تعليق توضيحي فقط (القيمة أبقيناها لمحاذاة النية وتوافق أي قراءة مستقبلية).                                                                                                                                                                                                                                                                                        |
| 4   | بناء PR/يدوي ما زال يستخدم الـfallback التجريبي لف purpose الفحص (لا يُدفع).                                                                                    | معلومة  | مقبول عمدًا: النشر محكوم بالحارس في البند 1؛ لا حاجة لكسر فحوص PR قبل ضبط النطاق.                                                                                                                                                                                                                                                                                 |

**أثر فوري مقصود**: دفع هذه الجولة إلى `main` سيجعل وظيفة `web` في CI تفشل عند خطوة التحقق (بقية الوظائف خضراء) حتى يُضبط المتغير. هذا فشل-مغلق (fail-closed) مقصود بدل صورة إنتاجية خاطئة بصمت.

## 4. ضبط متغير GitHub (مرة واحدة)

المستودع `yyacin4588-droid/P01` — **Repository variable** (ليس Secret؛ القيمة عنوان علني):

- واجهة: Settings ← Secrets and variables ← Actions ← تبويب **Variables** ← New repository variable ← الاسم `P01_PUBLIC_URL`، القيمة `https://<production-domain>` (مثال: `https://p01.example-dz.com` — بلا مسار، و`/` أخيرة واحدة مقبولة لأن التطبيق يحذفها).
- ‏CLI (إنشاء): `gh api -X POST repos/yyacin4588-droid/P01/actions/variables -f name=P01_PUBLIC_URL -f value='https://<production-domain>'`
- ‏CLI (تحديث): `gh api -X PATCH repos/yyacin4588-droid/P01/actions/variables/P01_PUBLIC_URL -f value='https://<production-domain>'`
- تحقق: `gh api repos/yyacin4588-droid/P01/actions/variables/P01_PUBLIC_URL --jq .value`

> لا تُضبط القيمة بسرّ هنا: النطاق الإنتاجي النهائي من قرار العميل (التوثيق المعلق في `docs/acceptance/CLIENT_DECISION_REGISTER.md`). يمكن ضبطها مؤقتًا بنطاق staging للتحقق ثم تبديلها قبل الإنتاج.

## 5. إجراء البناء والتحقق (بعد ضبط المتغير)

1. **ادفع إلى `main`** (أي commit، أو إعادة تشغيل بحدث push): التشغيل اليدوي `workflow_dispatch` لا يدفع إلى GHCR.
2. راقب: `gh run watch <run-id> --exit-status` — خطوة التحقق يجب أن تطبع `Web image will be built with NEXT_PUBLIC_API_URL host: <domain>`، ثم Build/Scan/Push لصورة web.
3. **استخرج الـdigest** من سجل مهمة web أو من السجل مباشرة:
   ```bash
   gh run view <run-id> --job <web-job-id> --log | grep -a 'digest:'
   docker buildx imagetools inspect ghcr.io/yyacin4588-droid/p01-web:latest   # يلزم docker login بقراءة packages
   ```
4. **تحقق من محتوى الحزمة داخل الصورة** (الصورة بلا grep؛ Node متاح — كشف العنوان الصحيح وغياب التجريبي/المحلي):
   ```bash
   docker run --rm --entrypoint node ghcr.io/yyacin4588-droid/p01-web:latest -e "
   const fs=require('fs'),path=require('path');
   const roots=['/app/apps/web/.next/static','/app/apps/web/.next/standalone'];
   const needles={'intended':'https://<production-domain>','placeholder':'p01.example.com','localhost':'http://localhost:4000'};
   const counts=Object.fromEntries(Object.keys(needles).map(k=>[k,0]));
   const walk=d=>fs.readdirSync(d,{withFileTypes:true}).forEach(e=>{const p=path.join(d,e.name); if(e.isDirectory())walk(p); else {try{const s=fs.readFileSync(p,'utf8'); for(const [k,n] of Object.entries(needles)) counts[k]+=s.split(n).length-1;}catch{}}});
   roots.forEach(walk); console.log(counts);"
   ```
   المتوقع: `intended ≥ 1` و`placeholder = 0` و`localhost = 0`.
5. **تحقق محلي مكافئ قبل الدفع** (اختياري، بلا Docker):
   ```bash
   NEXT_PUBLIC_API_URL=https://<production-domain> pnpm --filter @p01/web build
   grep -rl '<production-domain>' apps/web/.next/static | head   # يجب أن توجد نتائج
   grep -rl 'p01.example.com' apps/web/.next/static apps/web/.next/standalone | head   # يجب أن تكون فارغة
   ```
6. انشر على الخادم: `P01_IMAGE_TAG=latest docker compose -f infra/docker/docker-compose.prod.yml pull web && … up -d --no-deps web` مع `.env.production` بنفس `P01_PUBLIC_URL`.

## 6. التراجع (Rollback)

وسما الصورة المحفوظان في GHCR: `<full-commit-sha>` (غير قابل للكتابة فوقه) و`latest` (يُكتب فوقه كل دفع). للتراجع لصورة web السابقة دون إعادة بناء:

```bash
# .env.production على الخادم:
P01_IMAGE_TAG=<previous-full-sha>
docker compose -f infra/docker/docker-compose.prod.yml pull web
docker compose -f infra/docker/docker-compose.prod.yml up -d --no-deps web
```

- الـdigest السابق الموثّق: `sha256:bd62546b38e263b88b868336e8e8d4effa93a50a7c4ffe24b37739969c2ebf7d` (بناء `9064e5c` — العنوان التجريبي، أي حالة ما قبل الإصلاح).
- بديل أدق (تثبيت بالهاش رغم تحديث `latest`):
  ```bash
  docker pull ghcr.io/yyacin4588-droid/p01-web@sha256:<digest>
  ```
- التراجع لا يمس API ولا البيانات؛ صورة web عديمة الحالة. إن كان العيب مخططًا/بيانات فهو خارج نطاق هذه الصورة (راجع `docs/runbooks/deploy.md` §5).

## 7. الملفات المعدّلة في هذه الجولة

| الملف                                   | التعديل                                                          |
| --------------------------------------- | ---------------------------------------------------------------- |
| `.github/workflows/ci.yml`              | خطوة تحقق fail-closed قبل بناء صورة web في مسار النشر            |
| `apps/web/Dockerfile`                   | حارس رفض `NEXT_PUBLIC_API_URL` فارغ + تحديث تعليق مثال البناء    |
| `infra/docker/docker-compose.prod.yml`  | تعليق: قيمة runtime معلوماتية فقط (المضمّن وقت البناء هو الحاكم) |
| `docs/WEB_IMAGE_CONFIG_VERIFICATION.md` | هذا التقرير                                                      |
| `docs/PROGRESS.md`                      | تسجيل الجولة                                                     |

لم يُعدَّل أي كود تطبيق (`apps/web/src`) ولا إعدادات التطوير المحلي.
