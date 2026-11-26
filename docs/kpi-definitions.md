# تعريفات مؤشرات الأداء — P01 Platform

> المرجع الأعلى لمعادلات المؤشرات هو `AGENTS.md` (القسم 10). هذا الملف يوثق **التعريف الحسابي المنفذ فعليًا** لكل مؤشر، مع الجداول والنوافذ الزمنية، ويُحدَّث مع كل مرحلة. كل المؤشرات تُحسب من بيانات حقيقية داخل نطاق `tenant_id` و`project_id`، وتخضع لـRLS؛ لا قيم ثابتة ولا بيانات وهمية.

## الاصطلاحات العامة

| المصطلح          | التعريف                                                                                                                                                                                                                           |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rate(n, d)`     | نسبة مئوية بمنزلتين عشريتين: `round((n / d) × 10000) / 100`، وتعود `0` إذا كان `d ≤ 0`.                                                                                                                                           |
| السجلات المحذوفة | كل الاستعلامات تستثني `deleted_at IS NOT NULL` (حذف ناعم) ما لم يُذكر خلاف ذلك.                                                                                                                                                   |
| النافذة الزمنية  | مؤشرات P2/P3 لحظية (حتى وقت التوليد `generatedAt`)؛ الاستثناء الوحيد نافذة 30 يومًا لحركات المخزون في G08.                                                                                                                        |
| النطاق           | مشروع واحد داخل شركة واحدة (G01 على مستوى الشركة)؛ يمر عبر `app.can_access_project()` وRLS.                                                                                                                                       |
| مصدر الحقيقة     | جداول P2: `documents`, `quality_checks`, `snags`؛ جداول P3: `schedule_activities`, `contracts`, `work_certifications`, `progress_statements`, `payments`, `workforce_assignments`, `equipment`, `stock_items`, `stock_movements`. |

## G05 — لوحة القيادة للجودة (Menu 09)

الخدمة: `getQualityDashboard` في `packages/db/src/services/dashboard.ts`.
المسار: `GET /api/v1/tenants/:tenantId/projects/:projectId/dashboard/quality`.
الصلاحية: `quality_check:read`.

| #   | المؤشر (المفتاح)        | المعادلة / التعريف                                                        | الجدول والشرط                                                                                              |
| --- | ----------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 41  | `checksTotal`           | عدد الضوابط الكلي                                                         | `quality_checks` كل السجلات غير المحذوفة                                                                   |
| 41أ | `checksCompleted`       | الضوابط المنجزة                                                           | `quality_checks.status = 'completed'`                                                                      |
| 42  | `checksPending`         | الضوابط في الانتظار                                                       | `quality_checks.status = 'planned'`                                                                        |
| 43  | `nonConformitiesOpen`   | حالات عدم المطابقة المفتوحة                                               | `quality_checks.result = 'fail' AND closed_at IS NULL`                                                     |
| 44  | `nonConformitiesClosed` | حالات عدم المطابقة المغلقة                                                | `quality_checks.result = 'fail' AND closed_at IS NOT NULL`                                                 |
| 45  | `snagsByCompany`        | التحفظات حسب الشركة المسؤولة (المقاول/المتدخل)                            | `snags` مجمعة بـ`stakeholder_id` مع `INNER JOIN stakeholders`؛ التحفظات بلا شركة مسؤولة لا تظهر في التجميع |
| 46  | `snagsByLot`            | عدد التحفظات لكل `lot`                                                    | `snags` مجمعة بـ`lot_id` مع `LEFT JOIN lots` (يشمل الـlots بصفر تحفظات)                                    |
| 47  | `snagsByBuilding`       | عدد التحفظات لكل مبنى                                                     | `snags` مجمعة بـ`building_id` مع `LEFT JOIN buildings`                                                     |
| 48  | `snagsOverdue`          | التحفظات المتأخرة                                                         | `snags.due_date < now() AND status NOT IN ('closed', 'verified')`                                          |
| 49  | `snagClosureRate`       | نسبة رفع التحفظات = `rate(snagsClosed, snagsTotal)`                       | البسط `status = 'closed'`، المقام كل التحفظات غير المحذوفة                                                 |
| 50  | `qualityIndex`          | مؤشر الجودة المركب = `round(0.5 × snagClosureRate + 0.5 × checkPassRate)` | المدى 0–100؛ `checkPassRate = rate(checksPassed, checksCompleted)`                                         |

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

## G04 — لوحة قيادة الأشغال (Menu 08 / Menu 10)

الخدمة: `getFieldDashboard` في `packages/db/src/services/dashboard.ts`.
المسار: `GET /api/v1/tenants/:tenantId/projects/:projectId/dashboard/field`.
الصلاحية: `schedule:read` (تُعرض في لوحة المشروع لمالكي صلاحية الميدان).

| #   | المؤشر (المفتاح)           | المعادلة / التعريف                                                                | الجدول والشرط                                                        |
| --- | -------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| 31  | `physicalProgress`         | `Σ(progress × duration) / Σ(duration)` حيث `duration = end_date - start_date + 1` | `schedule_activities` غير المحذوفة و`status <> 'cancelled'`          |
| 32  | `progressByBuilding`       | نفس المعادلة مجمعة بـ`building_id` مع `LEFT JOIN buildings`                       | يشمل المباني بلا أنشطة (تقدم 0)                                      |
| 33  | `progressByFloor`          | نفس المعادلة مجمعة بـ`floor_id` مع `LEFT JOIN floors`                             | يشمل الطوابق بلا أنشطة                                               |
| 34  | `progressByRoom`           | نفس المعادلة مجمعة بـ`room_id` مع `LEFT JOIN rooms`                               | يعتمد على `schedule_activities.room_id` (هجرة 0006)                  |
| 35  | `progressByLot`            | نفس المعادلة مجمعة بـ`lot_id` مع `LEFT JOIN lots`                                 | يشمل حزم الأعمال بلا أنشطة                                           |
| 36  | `activitiesInProgress`     | عدد الأنشطة الجارية                                                               | `status = 'in_progress'`                                             |
| 37  | `activitiesStopped`        | عدد الأنشطة المتوقفة                                                              | `status = 'delayed'` (الحالة المرجعية للتوقف في تعداد P3)            |
| 38  | `activitiesNotStarted`     | عدد الأنشطة لم تبدأ                                                               | `status = 'not_started'`                                             |
| 39  | `activitiesCompleted`      | عدد الأنشطة المنتهية                                                              | `status = 'completed'`                                               |
| 40  | `zonesRequiringInspection` | عدد المناطق التي تستوجب تفتيشًا                                                   | `count(distinct snags.zone_id)` حيث التحفظة غير مغلقة والمنطقة محددة |

مؤشرات مساندة: `activitiesTotal` (كل الأنشطة غير الملغاة) و`generatedAt`.

ملاحظات دقة:

1. الوزن بالمدة الزمنية (وليس عدد الأنشطة) يمنع نشاطًا قصيرًا من تشويه التقدم الفيزيائي؛ مثال: 5 أيام عند 100% + 3 أيام عند 50% = `(500 + 150) / 8 = 81.25`.
2. الأنشطة الملغاة (`cancelled`) تُستبعد من كل الحسابات، والأنشطة المحذوفة ناعمًا أيضًا.
3. «أعمال متوقفة» تُفسَّر بـ`delayed` لأن تعداد P3 لا يحوي حالة `stopped` منفصلة؛ أي إضافة مستقبلية تتطلب تحديث هذا التعريف.
4. الأنشطة غير المرتبطة بمبنى/طابق/محل/lot لا تظهر في التجميعات لكنها تدخل في `physicalProgress` العام.

## G07 — لوحة القيادة المالية (Menu 12)

الخدمة: `getFinanceDashboard` في `packages/db/src/services/dashboard.ts`.
المسار: `GET /api/v1/tenants/:tenantId/projects/:projectId/dashboard/finance`.
الصلاحية: `finance:read`.

كل المبالغ تُحسب بعملة المشروع (`projects.currency`) وتُعاد كسلاسل `NUMERIC(18,4)`؛ الحساب الداخلي بوحدات `BigInt` بمقياس `10,000` لتفادي أخطاء الفاصلة العائمة.

| #   | المؤشر (المفتاح)         | المعادلة / التعريف                                       | الجدول والشرط                                                     |
| --- | ------------------------ | -------------------------------------------------------- | ----------------------------------------------------------------- |
| 61  | `budget`                 | ميزانية المشروع الأولية                                  | `projects.budget`                                                 |
| 62  | `committedAmount`        | مجموع مبالغ العقود السارية                               | `contracts` بعملة المشروع و`status NOT IN ('draft','terminated')` |
| 63  | `executedAmount`         | مجموع شهادات الأشغال المعتمدة                            | `work_certifications.status = 'certified'`                        |
| 64  | `paidAmount`             | مجموع الدفعات المكتملة                                   | `payments.status = 'completed'`                                   |
| 65  | `statementsSubmitted`    | كشوف التقدم المودعة                                      | `progress_statements.status IN ('submitted','approved','paid')`   |
| 66  | `certificationsVerified` | شهادات مراقَبة                                           | `work_certifications.status IN ('verified','certified')`          |
| 67  | `certificationsPending`  | شهادات في الانتظار                                       | `work_certifications.status IN ('draft','submitted')`             |
| 68  | `variance`               | الفارق المالي = `budget − committedAmount`               | يمكن أن يكون سالبًا (تجاوز الالتزامات)                            |
| 69  | `forecastExpenses`       | توقعات المصاريف = `max(committedAmount, executedAmount)` | تقدير متحفظ أعلى الالتزام والمنفذ                                 |
| 70  | `financialPosition`      | الوضعية المالية = `budget − executedAmount`              | يمكن أن تكون سالبة (تجاوز الميزانية)                              |

مؤشر مساند: `certificationsRejected` (`status = 'rejected'`) و`currency` و`generatedAt`.

ملاحظات دقة:

1. الشهادة لا تزيد `executedAmount` إلا عند `certified`؛ حالات `verified` و`submitted` لا تُحتسب منفذة.
2. الدفعات المعلقة/الملغاة لا تدخل `paidAmount`؛ الدفعة المكتملة فقط.
3. العقود المسودة أو المفسوخة لا تُحتسب ضمن الالتزامات.
4. تُستبعد كل السجلات المحذوفة ناعمًا، وتُفلتر كل الجداول بعملة المشروع لمنع خلط العملات.
5. `variance` و`financialPosition` قد يكونان سالبين ويُعرضان بذلك بوضوح في الواجهة.

## G08 — لوحة قيادة الموارد (Menu 15)

الخدمة: `getResourcesDashboard` في `packages/db/src/services/dashboard.ts`.
المسار: `GET /api/v1/tenants/:tenantId/projects/:projectId/dashboard/resources`.
الصلاحية: `resource:read`.

| #   | المؤشر (المفتاح)      | المعادلة / التعريف                                      | الجدول والشرط                                                              |
| --- | --------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------- |
| 71  | `workforcePresent`    | مجموع العدد الحاضر = `Σ headcount`                      | `workforce_assignments.status = 'active'` و`start_date ≤ today ≤ end_date` |
| 72  | `workforceExpected`   | العدد المتوقع خلال 7 أيام = `Σ headcount`               | `status = 'planned'` و`start_date ≤ today + 7`                             |
| 73  | `companiesMobilized`  | عدد الشركات المعبأة = `count(distinct stakeholder_id)`  | `workforce_assignments` حيث `stakeholder_id` محدد                          |
| 74  | `equipmentTotal`      | عدد المعدات الكلي                                       | `equipment` غير المحذوفة                                                   |
| 75  | `equipmentAvailable`  | المعدات المتاحة                                         | `equipment.status = 'available'`                                           |
| 75أ | `equipmentReadiness`  | جاهزية المعدات = `rate(equipmentReady, equipmentTotal)` | `equipmentReady` = الحالة `available` أو `in_use`                          |
| 76  | `deliveriesIncoming`  | توريدات واردة = عدد حركات الإدخال                       | `stock_movements.type = 'in'` خلال 30 يومًا الماضية                        |
| 77  | `deliveriesExpected`  | توريدات متوقعة = عدد بنود المخزون تحت الحد الأدنى       | `stock_items.quantity < min_quantity`                                      |
| 78  | `materialsMissing`    | مواد ناقصة = عدد بنود المخزون بكمية صفر                 | `stock_items.quantity = 0`                                                 |
| 79  | `teamProductivity`    | مردودية الفرق = متوسط التقدم المرجح بالمدة              | نفس معادلة `physicalProgress` على `schedule_activities`                    |
| 80  | `futureResourceNeeds` | احتياجات الموارد المستقبلية = `Σ headcount`             | `status = 'planned'` و`start_date > today + 7`                             |

ملاحظات دقة:

1. «توريدات متوقعة» فُسِّرت كمخزون تحت الحد الأدنى (إشارة إعادة توريد) لعدم وجود جدول أوامر شراء بعد؛ عند إضافة أوامر الشراء في مرحلة لاحقة يتغير التعريف ويُوثق.
2. العمالة «الحاضرة» تشترط تاريخ بداية ≤ اليوم وتاريخ نهاية فارغًا أو ≥ اليوم؛ التكليفات المنتهية لا تُحتسب.
3. «مردودية الفرق» مؤشر تقدم وليس إنتاجية فعلية (لا تُقاس ساعات العمل بعد)؛ يُعاد تسميته إذا أُضيف تتبع الساعات.
4. `equipmentReadiness` يعتبر المعدة «جاهزة» إذا كانت متاحة أو قيد الاستخدام، لأن المستخدمة فعليًا في الموقع جاهزة تشغيليًا.

## G01 — لوحة القيادة العامة (على مستوى الشركة)

الخدمة: `getGeneralDashboard` في `packages/db/src/services/dashboard.ts`.
المسار: `GET /api/v1/tenants/:tenantId/dashboard/general`.
الصلاحية: `project:read` (مع `project:read_all` لرؤية كل مشاريع الشركة؛ وإلا تُقيَّد بالعضويات عبر RLS).

| #   | المؤشر (المفتاح)      | المعادلة / التعريف                                                                       | الجدول والشرط                                                                                         |
| --- | --------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 1   | —                     | نظرة عامة على المشاريع تُعرض في صفحة المشاريع (شبكة/بطاقات)                              | `projects`                                                                                            |
| 2   | `activeProjects`      | المشاريع النشطة                                                                          | `projects.status = 'execution'`                                                                       |
| 3   | `suspendedProjects`   | المشاريع المعلقة                                                                         | `projects.status = 'suspended'`                                                                       |
| 4   | `completedProjects`   | المشاريع المنجزة/المغلقة                                                                 | `projects.status IN ('completed','closed')`                                                           |
| 5   | `averageProgress`     | متوسط التقدم المرجح بالمدة عبر كل مشاريع الشركة                                          | نفس معادلة G04 على `schedule_activities` مع ربط `projects`                                            |
| 6   | `financialByCurrency` | الوضعية المالية الإجمالية لكل عملة: `budget`, `executed`, `position = budget − executed` | `projects` + `work_certifications` المعتمدة، مجمعة بالعملة                                            |
| 7   | `lateProjects`        | المشاريع المتأخرة                                                                        | `planned_end_date < now()` و`status NOT IN ('completed','closed')`                                    |
| 8   | `stakeholdersCount`   | عدد الشركات المشاركة = `count(distinct contracts.stakeholder_id)`                        | `contracts` غير المحذوفة                                                                              |
| 9   | `openSnags`           | التحفظات المفتوحة                                                                        | `snags.status <> 'closed'`                                                                            |
| 10  | `performanceIndex`    | المؤشر العام للأداء المركب (0–100)                                                       | `round(0.4 × averageProgress + 0.2 × deadlineHealth + 0.2 × snagClosureRate + 0.2 × financialHealth)` |

تعريفات مساندة:

- `projectsTotal`: كل المشاريع غير المحذوفة.
- `snagClosureRate` = `rate(snagsClosed, snagsTotal)` على مستوى الشركة.
- `deadlineHealth` = `rate(projectsTotal − lateProjects, projectsTotal)`، وتعود `100` إذا لم توجد مشاريع.
- `financialHealth`: إذا كان `budgetTotal = 0` تعود `100`؛ وإلا فالتجاوز = `executedTotal − budgetTotal`، و`financialHealth = max(0, 100 − round(overrun × 100 / budgetTotal))` عند التجاوز، و`100` عند عدم التجاوز.
- `generatedAt`: طابع UTC.

ملاحظات دقة:

1. المؤشر المركب 10 يطابق القسم 10 من `AGENTS.md` بوزن 40% للتقدم و20% لكل من الآجال والتحفظات والمالية؛ أي تغيير يتطلب تحديث هذا الملف والاختبارات.
2. تجميع المالية يحافظ على فصل العملات: لا تُجمع MAD مع EUR في رقم واحد؛ يُعرض لكل عملة سطر مستقل، ويُستخدم مجموع الوحدات لأغراض حساب الصحة المالية فقط بعد تحويل ضمني — وهذا القيد موثق كقرار مؤقت في `PROGRESS.md`.
3. `financialHealth` يقارن المنفذ بالميزانية على مستوى الشركة، وليس الملتزم به؛ تجاوز الالتزامات يظهر في G07 لكل مشروع.
4. RLS تضمن أن المشاريع التي لا يملك المستخدم صلاحية `project:read_all` لها لا تدخل التجميع أصلًا (عبر `app.can_access_project`).

## G03 — لوحة القيادة التقنية (Menu 04 / Menu 05 / Menu 06)

الخدمة: `getTechnicalDashboard` في `packages/db/src/services/dashboard.ts`.
المسار: `GET /api/v1/tenants/:tenantId/projects/:projectId/dashboard/technical`.
الصلاحية: `schedule:read`.

تقدم كل تخصص يُحسب من تقدم حزم الأعمال (`lots`) المصنفة في التخصص، مرجحًا بعدد الأنشطة:

1. لكل `lot`: `lotProgress = Σ(activity.progress × duration) / Σ(duration)` (نفس معادلة G04) و`activityCount` = عدد الأنشطة غير الملغاة وغير المحذوفة.
2. لكل تخصص: `bucketProgress = round(Σ(lotProgress × activityCount) / Σ(activityCount))`، وتعود `0` إذا لم توجد أنشطة.
3. تصنيف الـlot إلى تخصص يتم بمطابقة كلمات مفتاحية في `lots.category` و`lots.name` (civil, electrical, hvac, plumbing, vrd, equipment, other) — التصنيف قابل للمراجعة عند اعتماد تصنيف صريح في بيانات الـlot.

| #   | المؤشر (المفتاح)            | المعادلة / التعريف                                               | الجدول والشرط                                                                                |
| --- | --------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| 21  | `civilProgress`             | تقدم فئة الهندسة المدنية                                         | تجميع الـlots المصنفة `civil`                                                                |
| 22  | `electricalProgress`        | تقدم الكهرباء (CFO/CFA)                                          | تجميع الـlots المصنفة `electrical`                                                           |
| 23  | `hvacProgress`              | تقدم التكييف والتهوية                                            | تجميع الـlots المصنفة `hvac`                                                                 |
| 24  | `plumbingProgress`          | تقدم السباكة والصرف                                              | تجميع الـlots المصنفة `plumbing`                                                             |
| 25  | `vrdProgress`               | تقدم التهيئة الخارجية                                            | تجميع الـlots المصنفة `vrd`                                                                  |
| 26  | `equipmentProgress`         | تقدم التجهيزات                                                   | تجميع الـlots المصنفة `equipment`                                                            |
| 27  | `technicalClashes`          | التصادمات التقنية المفتوحة                                       | `bim_clashes.status IN ('open','reviewed')`                                                  |
| 28  | `missingTechnicalDocuments` | الوثائق التقنية الناقصة                                          | `documents.current_version_id IS NULL` لأنواع `plan/technical_sheet/calculation_note/notice` |
| 29  | `visasPending`              | الاعتمادات (visas) في الانتظار                                   | نفس أنواع الوثائق مع `status = 'in_review'`                                                  |
| 30  | `coordinationAlerts`        | إنذارات التنسيق = `criticalClashes + delayedTechnicalActivities` | تصادمات خطيرة مفتوحة + أنشطة متأخرة في الـlots التقنية                                       |

مؤشرات مساندة: `criticalClashes` (تصادمات مفتوحة بخطورة `high` أو `critical`)، `delayedTechnicalActivities` (`schedule_activities.status = 'delayed'` داخل الـlots المصنفة غير `other`)، `progressByBucket` (سبع فئات مع `activities` و`lots`)، `progressByLot`، و`generatedAt`.

ملاحظات دقة:

1. التصنيف بالكلمات المفتاحية مؤقت لأن `lots` لا يحمل حقل تخصص صريحًا؛ عند إضافة `discipline` إلى `lots` يصبح التصنيف مباشرًا.
2. التصادمات المحلولة أو المتجاهلة (`resolved`/`ignored`) لا تُحتسب مفتوحة، لكنها تبقى في G10 لحساب نسبة الحل.
3. `coordinationAlerts` مؤشر مركب بسيط (جمع) وليس نسبة؛ يُعرض كعدد مطلق في الواجهة.
4. الوثائق التقنية تُقيَّد بأنواع محددة، ولا تشمل المراسلات أو محاضر الاجتماعات.

## G10 — لوحة 3D/4D والتوأم الرقمي (Menu 07 / Menu 10)

الخدمة: `getBimDashboard` في `packages/db/src/services/dashboard.ts`.
المسار: `GET /api/v1/tenants/:tenantId/projects/:projectId/dashboard/bim`.
الصلاحية: `bim:read`.

| #   | المؤشر (المفتاح)             | المعادلة / التعريف                                                                                                    | الجدول والشرط                                                |
| --- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 91  | `modelsTotal`/`modelsReady`  | جاهزية النماذج = `rate(modelsReady, modelsTotal)`                                                                     | `bim_models.status = 'ready'`                                |
| 92  | `fourDProgress`              | متوسط تقدم أنشطة التخطيط المرتبطة بعناصر BIM = `avg(schedule_activities.progress)`                                    | `bim_element_links` ⋈ `schedule_activities` غير المحذوفة     |
| 93  | `linkRate`                   | نسبة ربط 4D = `rate(elementsLinked, elementsTotal)`                                                                   | `elementsLinked` = عدد العناصر المميزة في روابط 4D           |
| 94  | `elementsNotExecuted`        | العناصر غير المنفذة = `max(0, elementsTotal − completedLinkedElements)`                                               | `completedLinkedElements` = عناصر مرتبطة بأنشطة تقدمها ≥ 100 |
| 95  | `progressRendersReady`       | رسوم تطور المشروع الجاهزة                                                                                             | `bim_progress_renders.status = 'ready'`                      |
| 96  | `pointCloudsReady`           | السحابات النقطية الجاهزة (جولات/مسوح)                                                                                 | `bim_point_clouds.status = 'ready'`                          |
| 97  | `upcomingElements`           | عناصر مرحلة قادمة = عناصر مرتبطة بأنشطة `not_started` تبدأ خلال 30 يومًا                                              | `bim_element_links` ⋈ `schedule_activities`                  |
| 98  | `clashesTotal`/`clashesOpen` | التصادمات الكلية والمفتوحة                                                                                            | المفتوحة = `status IN ('open','reviewed')`                   |
| 99  | `clashResolutionRate`        | نسبة حل التصادمات = `rate(resolved, clashesTotal)`                                                                    | `resolved` = `status IN ('resolved','ignored')`              |
| 100 | `digitalTwinIndex`           | مؤشر التوأم الرقمي = `round(0.4 × linkRate + 0.2 × clashResolutionRate + 0.2 × modelReadiness + 0.2 × fourDProgress)` | المدى 0–100                                                  |

مؤشرات مساندة: `modelsProcessing` (`uploaded`/`processing`)، `modelsFailed`، `elementsTotal`، `elementsLinked`، `clashesWithSnags`، `pointCloudsTotal`، `progressRendersProcessing`، `progressRendersFailed`، و`generatedAt`.

ملاحظات دقة:

1. المؤشر المركب 100 يطابق القسم 10 من `AGENTS.md` بأوزان 40% لتغطية الربط و20% لكل من حل التصادمات وجاهزية النماذج وتقدم 4D؛ أي تغيير يتطلب تحديث هذا الملف والاختبارات.
2. «العناصر غير المنفذة» تعتمد على ربط 4D؛ العنصر غير المرتبط أصلًا لا يُحتسب منفذًا ولا غير منفذ، ويظهر في `linkRate` فقط.
3. `fourDProgress` متوسط بسيط لكل رابط، وليس مرجحًا بالمدة أو الكمية؛ يُعاد تعريفه عند إدخال أوزان الكميات.
4. التصادم المرتبط بتحفظة لا يُعد محلولًا تلقائيًا؛ يبقى مفتوحًا حتى تغيير حالته إلى `resolved` أو `ignored`.
5. كل الاستعلامات مقيدة بـ`tenant_id` و`project_id` وتستثني المحذوف ناعمًا، وتخضع لـRLS عبر `withTenant`.

## G02 — لوحة القيادة المعمارية (Menu 03)

الخدمة: `getArchitectureDashboard` في `packages/db/src/services/dashboard.ts`.
المسار: `GET /api/v1/tenants/:tenantId/projects/:projectId/dashboard/architecture`.
الصلاحية: `document:read`.

| #   | المؤشر (المفتاح)          | المعادلة / التعريف                                          | الجدول والشرط                                                                                             |
| --- | ------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 11  | `projectsInDesign`        | مشاريع في طور التصميم                                       | `projects.status = 'design'` داخل الشركة (مشروع اللوحة يجب أن يكون قابلاً للوصول)                         |
| 12  | `plansInProduction`       | مخططات قيد الإنتاج                                          | `documents.type = 'plan' AND status = 'draft'`                                                            |
| 13  | `plansSubmittedForReview` | مخططات مسلّمة للمراقبة                                      | `documents.type = 'plan' AND status = 'in_review'`                                                        |
| 14  | `plansApproved`           | مخططات معتمدة                                               | `documents.type = 'plan' AND status = 'approved'`                                                         |
| 15  | `plansRejected`           | مخططات مرفوضة (وثائق فريدة)                                 | `count(distinct document_id)` من `document_visas` حيث `decision = 'rejected'` والوثيقة `type = 'plan'`    |
| 16  | `plansAwaitingRevision`   | مخططات في انتظار التعديل                                    | مخططات نسختها الحالية (`current_version_id`) تحمل تأشيرة `rejected`                                       |
| 17  | `revisionsCount`          | عدد المراجعات (الإصدارات)                                   | `document_versions` المنتمية لمخططات غير محذوفة                                                           |
| 18  | `designedArea`            | المساحات المنجزة تصميمًا (م²)                               | `sum(rooms.area)` للمحلات الواقعة في مبانٍ تملك مخططًا معتمدًا واحدًا على الأقل (`documents.building_id`) |
| 19  | `designProgress`          | تقدم الدراسات المعمارية = `rate(plansApproved, plansTotal)` | `plansTotal` = كل مخططات المشروع غير المحذوفة                                                             |
| 20  | `coordinationAlerts`      | إنذارات التنسيق المعماري                                    | `plansAwaitingRevision + مخططات in_review` لم تُحدَّث منذ أكثر من 14 يومًا                                |

ملاحظات دقة:

1. `plansRejected` يُحتسب على مستوى الوثيقة لا النسخة: مخطط واحد برسالتَي رفض يبقى مخططًا واحدًا، بينما يزداد `revisionsCount`.
2. `plansAwaitingRevision` يشترط أن تكون التأشيرة المرفوضة على **النسخة الحالية** تحديدًا؛ رفض نسخة قديمة استُبدلت لا يُبقي المخطط في قائمة الانتظار.
3. `designedArea` لا يجمع مساحات المبنى كاملًا، بل المحلات (`rooms`) الفعلية المرتبطة بطوابق (`floors`) المبنى، لتجنّب احتساب المساحات غير المبرمجة.
4. `coordinationAlerts` لا يعدّ المخططات المرفوضة مرتين؛ الانتظار يُحسب مرة واحدة، والمراجعات المتأخرة تُضاف إليه.
5. كل الاستعلامات مقيدة بـ`tenant_id` و`project_id` وتستثني المحذوف ناعمًا، وتخضع لـRLS عبر `withTenant`؛ الوصول إلى مشروع خارج صلاحية المستخدم يُرفض قبل تنفيذ الاستعلامات (`loadProjectRow`).

## G09 — لوحة القيادة الذكية (Menu 16)

الخدمة: `getAiDashboard` في `packages/db/src/services/ai.ts`.
المسار: `GET /api/v1/tenants/:tenantId/projects/:projectId/ai/dashboard`.
الصلاحية: `ai:use`.

| #   | المؤشر (المفتاح)       | المعادلة / التعريف                                                                                            | الجدول والشرط                                                                    |
| --- | ---------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 81  | `automatedAlerts`      | عدد التوصيات من النوع `alert`                                                                                 | `ai_recommendations` بحالة `new`/`acknowledged`                                  |
| 82  | `predictedDelays`      | أنشطة التخطيط المتوقفة = `field.activitiesStopped`                                                            | `schedule_activities.status = 'delayed'`؛ وكيل تنبؤي مؤقت حتى تفعيل نموذج التنبؤ |
| 83  | `photoAnomalies`       | عدد التوصيات من النوع `anomaly`                                                                               | `ai_recommendations.type = 'anomaly'`                                            |
| 84  | `documentaryConflicts` | تضاربات وثائقية = `document.plansObsolete + document.documentsMissingVersion`                                 | من لوحة G06؛ لا تُحتسب النسخ المرفوضة مرتين                                      |
| 85  | `technicalRisks`       | توصيات `risk` بمصدر `technical` أو `snag`                                                                     | `ai_recommendations.type = 'risk' AND source IN ('technical','snag')`            |
| 86  | `financialRisks`       | توصيات `risk` بمصدر `finance`                                                                                 | `ai_recommendations.type = 'risk' AND source = 'finance'`                        |
| 87  | `planningRisks`        | توصيات `prediction` أو أي توصية بمصدر `planning`                                                              | `ai_recommendations.type = 'prediction' OR source = 'planning'`                  |
| 88  | `recommendationsOpen`  | التوصيات المفتوحة = مجموع كل التوصيات غير المحذوفة بحالة `new`/`acknowledged`                                 | كل الأنواع والمصادر داخل نطاق tenant/project                                     |
| 89  | `priorityActions`      | الأعمال ذات الأولوية = التوصيات ذات الخطورة `high` أو `critical`                                              | `severity IN ('high','critical')`                                                |
| 90  | `projectHealthIndex`   | `round(0.35 × scheduleScore + 0.25 × qualityScore + 0.20 × financeScore + 0.20 × documentScore)`، المدى 0–100 | تفصيل الدرجات أدناه؛ كل درجة تُقصّ إلى [0،100] قبل الترجيح                       |

مؤشرات مساندة: `bySeverity` و`byType` (مرتبة تنازليًا) و`generatedAt`.

تفصيل الدرجات المركّبة للمؤشر 90:

- `scheduleScore = clamp(field.physicalProgress − (field.activitiesStopped / field.activitiesTotal) × 25)`؛ إذا لم توجد أنشطة فنسبة التأخير = 0.
- `qualityScore = snagsTotal > 0 ? clamp(100 − ((snagsOpen + snagsRaised) / snagsTotal) × 100) : 100`.
- `financeScore = budget > 0 ? clamp(100 − max(0, (executedAmount − budget) / budget) × 100) : 100`.
- `documentScore = documentsTotal > 0 ? clamp(100 − ((documentsInReview + documentsMissingVersion) / documentsTotal) × 100) : 100`.
- `clamp(x) = max(0, min(100, x))`؛ الناتج النهائي يُقرّب إلى عدد صحيح ويُقصّ مرة أخيرة إلى [0،100].

ملاحظات دقة:

1. كل توصيات AI تُقيد بـ`tenant_id` و`project_id` و`deleted_at IS NULL` وتخضع لـRLS عبر `withTenant`؛ لوحات G04/G05/G06/G07 المستدعاة داخليًا مقيدة بالنطاق نفسه.
2. المؤشر 82 وكيل حالي يعتمد على حالة `delayed` في التخطيط، لا على نموذج تنبؤ منفصل؛ تغييره إلى تنبؤ فعلي يتطلب تحديث هذا الملف والاختبارات.
3. المؤشر 84 يجمع مخرجات لوحة G06 ولا يقرأ `ai_recommendations`؛ «التضارب» هنا حالة وثائقية قابلة للتحقق لا رأي نموذج.
4. المؤشرات 85–87 تتداخل جزئيًا: توصية واحدة قد تُحتسب في أكثر من مؤشر إذا كانت `type='prediction'` و`source='planning'` مثلًا؛ المجموع لا يُفترض أن يساوي `recommendationsOpen`.
5. المؤشر 90 مؤشر مركب؛ أي تعديل في الأوزان (35/25/20/20) أو في معادلات الدرجات يتطلب تحديث هذا الملف والاختبارات في نفس الـcommit.

## المجموعات الأخرى

| المجموعة | المرحلة | الحالة                                                                            |
| -------- | ------- | --------------------------------------------------------------------------------- |
| G02      | P2      | منفذة بالكامل في `getArchitectureDashboard` (المؤشرات 11–20) وواجهة تبويب الوثائق |
| G09      | P5      | منفذة بالكامل في `getAiDashboard` (المؤشرات 81–90) — التعريف مفصل أعلاه           |

## قواعد التحديث

1. أي مؤشر جديد أو تغيير في معادلته يتطلب تحديث هذا الملف في نفس الـcommit.
2. كل مؤشر مركب (10، 50، 90، 100) يجب أن يملك صفحة شرح منهجية في الواجهة أو رابطًا إلى هذا الملف.
3. اختبارات لوحات القيادة تتحقق من المعادلات على بيانات معروفة (fixtures) وليس من وجود الحقول فقط.
