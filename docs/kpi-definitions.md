# تعريفات مؤشرات الأداء — P01 Platform

> المرجع الأعلى لمعادلات المؤشرات هو `AGENTS.md` (القسم 10). هذا الملف يوثق **التعريف الحسابي المنفذ فعليًا** لكل مؤشر، مع الجداول والنوافذ الزمنية، ويُحدَّث مع كل مرحلة. كل المؤشرات تُحسب من بيانات حقيقية داخل نطاق `tenant_id` و`project_id`، وتخضع لـRLS؛ لا قيم ثابتة ولا بيانات وهمية.

## الاصطلاحات العامة

| المصطلح          | التعريف                                                                                 |
| ---------------- | --------------------------------------------------------------------------------------- |
| `rate(n, d)`     | نسبة مئوية بمنزلتين عشريتين: `round((n / d) × 10000) / 100`، وتعود `0` إذا كان `d ≤ 0`. |
| السجلات المحذوفة | كل الاستعلامات تستثني `deleted_at IS NOT NULL` (حذف ناعم) ما لم يُذكر خلاف ذلك.         |
| النافذة الزمنية  | مؤشرات P2 لحظية (حتى وقت التوليد `generatedAt`)؛ لا نوافذ تراكمية بعد.                  |
| النطاق           | مشروع واحد داخل شركة واحدة؛ يمر عبر `app.can_access_project()` وRLS.                    |
| مصدر الحقيقة     | جداول P2: `documents`, `quality_checks`, `snags`, `lots`, `buildings`.                  |

## G05 — لوحة القيادة للجودة (Menu 09)

الخدمة: `getQualityDashboard` في `packages/db/src/services/dashboard.ts`.
المسار: `GET /api/v1/tenants/:tenantId/projects/:projectId/dashboard/quality`.
الصلاحية: `quality_check:read`.

| #   | المؤشر (المفتاح)        | المعادلة / التعريف                                                        | الجدول والشرط                                                           |
| --- | ----------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 41  | `checksTotal`           | عدد الضوابط الكلي                                                         | `quality_checks` كل السجلات غير المحذوفة                                |
| 41أ | `checksCompleted`       | الضوابط المنجزة                                                           | `quality_checks.status = 'completed'`                                   |
| 42  | `checksPending`         | الضوابط في الانتظار                                                       | `quality_checks.status = 'planned'`                                     |
| 43  | `nonConformitiesOpen`   | حالات عدم المطابقة المفتوحة                                               | `quality_checks.result = 'fail' AND closed_at IS NULL`                  |
| 44  | `nonConformitiesClosed` | حالات عدم المطابقة المغلقة                                                | `quality_checks.result = 'fail' AND closed_at IS NOT NULL`              |
| 45  | `snagsByCompany`        | التحفظات حسب الشركة — **مؤجل إلى P3**                                     | يتطلب ربط التحفظة بمقاول/شركة عبر `lots → contracts`؛ غير موجود بعد     |
| 46  | `snagsByLot`            | عدد التحفظات لكل `lot`                                                    | `snags` مجمعة بـ`lot_id` مع `LEFT JOIN lots` (يشمل الـlots بصفر تحفظات) |
| 47  | `snagsByBuilding`       | عدد التحفظات لكل مبنى                                                     | `snags` مجمعة بـ`building_id` مع `LEFT JOIN buildings`                  |
| 48  | `snagsOverdue`          | التحفظات المتأخرة                                                         | `snags.due_date < now() AND status NOT IN ('closed', 'verified')`       |
| 49  | `snagClosureRate`       | نسبة رفع التحفظات = `rate(snagsClosed, snagsTotal)`                       | البسط `status = 'closed'`، المقام كل التحفظات غير المحذوفة              |
| 50  | `qualityIndex`          | مؤشر الجودة المركب = `round(0.5 × snagClosureRate + 0.5 × checkPassRate)` | المدى 0–100؛ `checkPassRate = rate(checksPassed, checksCompleted)`      |

مؤشرات مساندة من نفس الاستعلام:

- `checksFailed` = `quality_checks.result = 'fail'`، و`checksPassed` = `result = 'pass'`.
- `snagsTotal`، و`snagsOpen` (`open`)، و`snagsRaised` (`raised`)، و`snagsVerified` (`verified`)، و`snagsClosed` (`closed`).

ملاحظات دقة:

1. `checksPassed` يُحسب على كل الضوابط ذات النتيجة `pass`، بينما مقام `checkPassRate` هو الضوابط المنجزة (`status = 'completed'`). هذا يعكس أن النتيجة `pass` لا تُسجل إلا بعد التنفيذ، ويُعاد تقييمه إذا سمح نموذج البيانات بنتيجة `pass` لضابط غير منجز.
2. عند غياب أي تحفظات أو ضوابط منجزة، تعود النسبة `0` (وليس `100` أو `NaN`)، ويظهر ذلك بوضوح في الواجهة.
3. `qualityIndex` يُقرب إلى عدد صحيح، ويُعرض في الواجهة بصيغة `NN/100`.
4. حالات عدم المطابقة تُشتق من نتيجة الضابط `fail`، وليس من جدول مستقل؛ إغلاقها يتم بتسجيل `closed_at`/`closed_by` عبر نقطة تحديث الضابط.

## G06 — لوحة القيادة الوثائقية (Menu 11)

الخدمة: `getDocumentDashboard` في `packages/db/src/services/dashboard.ts`.
المسار: `GET /api/v1/tenants/:tenantId/projects/:projectId/dashboard/documents`.
الصلاحية: `document:read`.

| #   | المؤشر (المفتاح)          | المعادلة / التعريف               | الجدول والشرط                                                          |
| --- | ------------------------- | -------------------------------- | ---------------------------------------------------------------------- |
| 51  | `documentsTotal`          | عدد الوثائق الكلي                | `documents` غير المحذوفة                                               |
| 52  | `plansTotal`              | المخططات المتاحة                 | `documents.type = 'plan'`                                              |
| 53  | `plansObsolete`           | المخططات المتقادمة               | `documents.type = 'plan' AND status = 'superseded'`                    |
| 54  | `plansApproved`           | المخططات المعتمدة                | `documents.type = 'plan' AND status = 'approved'` (لا تُحتسب المؤرشفة) |
| 55  | `documentsInReview`       | وثائق في الانتظار (قيد المراجعة) | `documents.status = 'in_review'`                                       |
| 56  | `documentsMissingVersion` | وثائق ناقصة (بلا نسخة مرفوعة)    | `documents.current_version_id IS NULL`                                 |
| 57  | `reportsProduced`         | تقارير منتجة                     | `documents.type = 'report'`                                            |
| 58  | `minutesRecorded`         | محاضر (PV) مسجلة                 | `documents.type = 'minutes'`                                           |
| 59  | `correspondenceIncoming`  | مراسلات واردة                    | `documents.type = 'correspondence' AND direction = 'incoming'`         |
| 60  | `correspondenceOutgoing`  | مراسلات صادرة                    | `documents.type = 'correspondence' AND direction = 'outgoing'`         |

تجميعات مساندة:

- `byType`: عدد الوثائق لكل نوع (`documents.type`) مرتبة تنازليًا.
- `byStatus`: عدد الوثائق لكل حالة (`documents.status`) مرتبة تنازليًا.
- `generatedAt`: طابع UTC لتوليد اللوحة.

ملاحظات دقة:

1. «وثائق ناقصة» في المواصفة غامضة؛ فُسِّرت هنا بأنها وثيقة منطقية بلا أي نسخة مرفوعة (`current_version_id IS NULL`). الوثيقة التي لها نسخة مرفوعة لكنها لم تُعتمد ليست «ناقصة»، بل تظهر في `documentsInReview`.
2. الوثيقة المؤرشفة (`archived`) تبقى ضمن `documentsTotal` لأن الحذف الناعم لم يحدث؛ إن أراد العميل استبعاد الأرشيف من العد الكلي فهو تغيير تعريف يحتاج قرارًا صريحًا.
3. `plansApproved` يعدّ فقط الحالة `approved`؛ المخطط الذي كان معتمدًا ثم أصبح `superseded` لا يُحتسب معتمدًا، ويُحتسب في `plansObsolete`.

## المجموعات الأخرى (G01–G04 وG07–G10)

هذه المجموعات تعتمد بيانات لم تُنفذ بعد (مالية، تخطيط، موارد، BIM، AI) وتُستكمل تعريفاتها في مراحلها:

| المجموعة | المرحلة | الحالة                                                              |
| -------- | ------- | ------------------------------------------------------------------- |
| G01      | P3      | يعتمد على المشاريع والمالية والتخطيط؛ تُعرّف مع لوحة القيادة العامة |
| G02/G03  | P2/P4   | مؤشرات المخططات جاهزة جزئيًا في G06؛ التخصصات والتصادمات في P4      |
| G04      | P3      | يعتمد على أنشطة التخطيط وتقدم الأشغال                               |
| G07/G08  | P3      | يعتمد على الكميات والكشوف والموارد                                  |
| G09      | P5      | يعتمد على مخرجات AI والتوصيات                                       |
| G10      | P4      | يعتمد على BIM و4D والتوأم الرقمي                                    |

## قواعد التحديث

1. أي مؤشر جديد أو تغيير في معادلته يتطلب تحديث هذا الملف في نفس الـcommit.
2. كل مؤشر مركب (10، 50، 90، 100) يجب أن يملك صفحة شرح منهجية في الواجهة أو رابطًا إلى هذا الملف.
3. اختبارات لوحات القيادة تتحقق من المعادلات على بيانات معروفة (fixtures) وليس من وجود الحقول فقط.
