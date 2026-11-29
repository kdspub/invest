# Fix Deferred Notes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** إصلاح الملاحظات المؤجلة التي ما زالت موجودة بعد اكتمال فصل الشاشات، بترتيب حسب الأثر المالي ومخاطر تكرار العمليات، دون المساس بالأرقام المعتمدة إلا بقرار صريح من المالك.

**Architecture:** تُطبَّق الإصلاحات كسلسلة مهام TDD صغيرة: اختبار يثبت العيب أولاً، ثم أصغر تعديل يزيله، ثم إعادة تشغيل اختبارات الواجهة والخادم وفحوص الاتساق. أي تغيير يمس أرقاماً محفوظة أو 데이터 تاريخية يبقى مشروطاً بقسم «أسئلة تحتاج قرار المالك».

**Tech Stack:** Django + DRF + PostgreSQL، `pytest` + `pytest-django`، React + TypeScript + Vitest + Playwright.

**Spec:** `SPLIT_PLAN.md` (المرجع الأعلى للملاحظات المؤجلة)، `UX_REVIEW.md`، `IMPLEMENTATION_REPORT.md`، `docs/phase12_zakat_comparison_scenario.md`، `HANDOFF_PHASE_11_TO_16.md`، `docs/QUESTIONS.md`، `docs/PROPOSALS.md`، `CLAUDE.md`، `spec.md`، `CALCULATIONS.md`.

**تاريخ الخطة:** 2026-11-28  
**الفرع الحالي:** `feat/time-weight-and-parent-allocation`  
**آخر مرجع:** الوسم `refactor-split-completed` على `f6b7d96`.  
**قيد هذا الطلب:** هذه الخطة فقط؛ لا تعديل أي كود أو بيانات أثناء إعدادها.

---

## Global Constraints

- المال `Decimal` فقط، `Decimal(18,2)`؛ النسب `Decimal(12,8)`. ممنوع `float` في أي مكان.
- لا تقريب في الخطوات الوسيطة: يُقرَّب مرة واحدة في النهاية (`ROUND_HALF_UP`)، والتوزيع يستعمل «التقريب الموزَّع».
- السجلات المعلَّمة 🔒 إلحاقية: لا `UPDATE` ولا `DELETE`، بفرض في الخدمة وبمشغّلات PostgreSQL. التصحيح بسجل عكسي أو نسخة جديدة.
- لا حذف فعلي لأي سجل مالي. الشركات والأشخاص: `is_active` + `archived_at`.
- كل عملية رأسمالية في معاملة واحدة، وقاعدة التوازن `Σ allocation = Σ capital` تُفحص داخلها وتُرفض العملية كاملة إن انكسرت.
- كل عملية مالية تكتب `audit_log` في المعاملة نفسها (قديم/جديد، سبب، `decision_ref`، `effective_on`، `entered_at`).
- لا قيم رقمية مكتوبة في الكود (نسبة الزكاة، النصاب، نسب المنح، المواعيد…): كلها من `rule_set` مع حفظ `rule_set_version` في كل حساب.
- الاعتماد يقفل السجل. لا تعديل بعد `approved`؛ التغيير بنسخة تصحيحية. ممنوع إضافة دورة إقفال منفصلة.
- العمليات القابلة للإعادة idempotent (`idempotency_key`): التوزيع، الاستحقاق، مهمة إعادة الضخ التلقائية.
- الحسابات في طبقة خدمات نقية بلا اعتماد على HTTP أو ORM حيثما أمكن.
- admin واحد فقط. قاعدة «من أنشأ أو عدّل لا يعتمد» تسري على شريك الجهد لا على admin.
- لا بيع أصول، لا دفعات زكاة، لا تتبع دفع منح، لا فوائد على السلف، لا مستثمرون كمستخدمين.
- لا تُنشئ سلفة تلقائياً من أي عملية. السلف وإعادة التخصيص منفصلتان تماماً.
- لا تضف ميزات غير مذكورة؛ الاقتراحات تُكتب في `docs/PROPOSALS.md` وليس في الكود.
- أي reset/استيراد/عملية مالية أثناء التنفيذ يجب أن تتحقق أولاً من `POSTGRES_DB=kds_group_split_test` و`SELECT current_database()` = `kds_group_split_test`؛ لا تُلمس `kds_group` أبداً.

## Review Focus

- **حركات تخصيص بلا `participation_id`:** لا يجوز أن تُمرَّر بصمت في أي مسار إنشاء؛ المتوقع رفض العملية كاملة داخل المعاملة، مع بقاء الأرصدة القديمة غير المُتتبَّعة دون تصحيح رجعي. الاختبارات في Task 1.
- **مدة اهتلاك سالبة أو كسرية أو صفرية:** لا يجوز أن تصل للخادم بينما المعاينة تُظهر سنة واحدة؛ المتوقع رسالة عربية ومنع الإرسال في الواجهة، و`400` عربية وعدم إنشاء أصل في الخادم. الاختبارات في Task 2.
- **شارة فحوص الاتساق:** حقل الخادم هو `passed` لا `status`/`ok`؛ المتوقع أن تطابق الشارة عدد الصفوف الناجحة في التفاصيل. الاختبار في Task 3.
- **قوائم ما بعد الحفظ:** بعد تغيير حالة ميزانية/تسبيق زكاة/إعادة تخصيص/سلفة يجب تحديث القائمة المعروضة فوراً حتى لا تُكرَّر العملية أو تظهر حالة قديمة. الاختبارات في Task 5 وTask 7 وTask 8 وTask 9 وTask 10.
- **الضغط المكرر على أزرار الحفظ/الاعتماد:** كل طلب `POST`/`PATCH` مالي يجب أن يعطّل زره حتى انتهاء الطلب؛ لا يكفي تعطيل أزرار الميزانية وحدها. الاختبار الشامل في Task 21، مع Task 6 وTask 8.
- **قيم مالية جاهزة في النماذج:** لا يجوز أن تظهر مبالغ مثل `100000.00` قبل إدخال المستخدم؛ الاختبار في Task 21. أمّا مراجع القرار مثل `قرار-تخصيص-1` فحسب قرار المالك تُملأ تلقائياً ويمكن تغييرها؛ التنفيذ في Task 13 بعد التحقق من قواعد التواريخ في `spec.md`.
- **تغيير السنة التجارية:** تُحدَّث التواريخ والمراجع الافتراضية فقط، دون مسح قيمة كتبها المستخدم؛ تبيّن بالتحقق أن الكود الحالي لا يمسح المبالغ عند التبديل، فالحاجز وقائي. الاختبار في Task 13.
- **نطاق السنة والشركة:** اختيار سنة أو فرعية يجب أن يصفّ البطاقات وفحوص الاتساق و«بانتظار الاعتماد» معاً، لا جزءاً منها فقط. القرار مطلوب في سؤال القرار 8؛ لا مهمة تنفيذية قبل وروده.

---

## 1. جرد المصادر وحالة كل ملاحظة

### 1.1 ملاحظات `SPLIT_PLAN.md` القسم 10

| # | المصدر | الملاحظة | الحالة المُتحقَّق منها | مكان المعالجة في هذه الخطة |
|---|---|---|---|---|
| 1 | `SPLIT_PLAN.md:444-446` | تكرار مستمع `kds-auth-expired` | **موجود عمداً** في `App.tsx:258-267` و`287-296`؛ مُبقى خلال المرحلة 16 بنص صريح | Task 12 |
| 2 | `SPLIT_PLAN.md:448-453` | بديل مرجع القرار `"2026"` في `setAllocModalRef` | موجود في `App.tsx:454-457` | Task 13، بعد قرار المالك: تعبئة تلقائية قابلة للتعديل |
| 3 | `SPLIT_PLAN.md:455-457` | تواريخ ابتدائية ثابتة لسنة 2026 | موجودة في `App.tsx:114-209` و`TopBar.tsx:56` | Task 13 |
| 4 | `SPLIT_PLAN.md:459-465` | زر اعتماد توزيع يظهر لميزانية معتمدة سبق اعتماد توزيعها | موجود في `DistributionsScreen.tsx:84-126` | Task 8 |
| 5 | `SPLIT_PLAN.md:467-469` | عدم منع القيم السالبة/الكسرية لمدة الاهتلاك وانفصال المعاينة عن الحفظ | موجود في `AssetsScreen.tsx:153-161,179,195-197` | Task 2 |
| 6 | `SPLIT_PLAN.md:471-473` | إرسال `subsidiary_id: 0` و`fiscal_year_id: 0` | موجود في `BudgetsScreen.tsx:89-92` | Task 14 |
| 7 | `SPLIT_PLAN.md:475-483` | زر «التالي» في S15 يتجاهل البحث النصي | موجود في `AuditLogScreen.tsx:167-179` مقابل `:223` | Task 11 |
| 8 | `SPLIT_PLAN.md:485-492` | تناقض `daysLeft`/E2E | **مُصلح** في `5ea4004`؛ المنطق الحالي متفق مع الخادم | Task 15 كاختبار حماية فقط |
| 9 | `SPLIT_PLAN.md:494-498` | عدم تحديث الاستحقاقات بعد اعتماد التوزيع | **مُصلح** في `c673040`؛ الاستثناء الموثق هو `GET /api/entitlements/` إضافي | Task 8 يحفظ الاستثناء |
| 10.1 | `SPLIT_PLAN.md:500-502` | قائمة الميزانيات لا تُحدَّث بعد التقديم/الاعتماد/التصحيح | موجود في `BudgetDetailScreen.tsx:152-188` و`App.tsx:408-425,716-735` | Task 5 |
| 10.2 | `SPLIT_PLAN.md:503-504` | `allocated_capital` لا يُحدَّث بعد `reallocate` | موجود في `CapitalScreen.tsx:455-476` و`LoansScreen.tsx:396-414` | Task 9 |
| 10.3 | `SPLIT_PLAN.md:505-506` | `repayLoanId` لا يُهيَّأ عند أول سلفة | موجود في `App.tsx:324-328` و`LoansScreen.tsx:180-208` | Task 10 |
| 10.4 | `SPLIT_PLAN.md:507-508` | `zakatList`/`selectedZakatCard` لا يُحدَّثان بعد تسبيق | موجود في `ZakatScreen.tsx:172-194` | Task 7 |
| عالية | `SPLIT_PLAN.md:510-512` | حركات تخصيص بلا `participation_id` تُسقط من الزكاة والتوزيعات | موجود في `capital/services.py:699-789` (المسار الاحتياطي) و`core/api.py:526-543`؛ الحاجز الشامل يجب أن يكون في `_execute_capital_operation` | Task 1 |
| قرار | `SPLIT_PLAN.md:513` | الفرعيات غير النشطة في اكتمال الزكاة | قرار المالك: `الشركة المؤرشفة تستثنى من اكتمال الزكاة (السلوك الحالي)`؛ `zakat/services.py:115-120` يضع `is_active=True` بالفعل | اختبار وتوثيق فقط، بلا تغيير كود |

### 1.2 ملاحظات تقارير المراحل والوثائق المرافقة

| المصدر | الملاحظة | الحالة | المعالجة |
|---|---|---|---|
| `docs/phase12_zakat_comparison_scenario.md:9-16` | الأرقام المعتمدة 2027، تسبيق 10,000.00، مستحق 776,878.36 | مرجع محفوظ، لا يُعدَّل | Task 1 يوضح أثر التصحيح المحتمل فقط |
| `docs/phase12_zakat_comparison_scenario.md:14` | Carry-in/out لم يُختبر | فجوة تغطية؛ الاختبار الحالي لا يكشف تجاهل الـ carryover | Task 16 (اختبار إيجابي + إثبات FAIL بأثر رجعي) |
| `docs/phase12_zakat_comparison_scenario.md:16` | `check_effort_ratios` يفشل ببيانات `royal sit` والفرعية الفارغة | موجود، متوقع، بيانات اختبار فقط | سؤال القرار 3 |
| `docs/phase12_zakat_comparison_scenario.md:17` | حالة قاعدة الاختبار بعد السيناريو غير موثقة في المستند | لا خلل حالي؛ أُعيد ضبطها في المرحلة 16 | Task 16 يضيف توثيق الحالة |
| `IMPLEMENTATION_REPORT.md:31-43` | نص «بانتظار قرارك» متروك رغم تنفيذ القرار `5d58576` | موجود | Task 17 |
| `IMPLEMENTATION_REPORT.md:47-55` | سجلات تجريبية تحتاج قرار تنظيف | موجودة | سؤال القرار 3 |
| `IMPLEMENTATION_REPORT.md:59-67` | مقارنة الأرقام قبل/بعد | مرجع محفوظ | Task 1 وTask 16 يجب ألا يكسرا الثوابت |
| `IMPLEMENTATION_REPORT.md:86` | شارة «بانتظار اكتمال الميزانيات والنصاب» | صحيحة في S13 | لا إجراء |
| `UX_REVIEW.md:150-154` (#12) | زر «إصدار نسخة تصحيحية» غير معطّل أثناء الإرسال | موجود جزئياً؛ الأزرار الأخرى عُطّلت في `8e3067c` | Task 6 |
| `UX_REVIEW.md:156-160` (#13) | قيم نموذج S05 تبقى عند تبديل التبويب | قرار المالك: يُفرَّغ النموذج عند التبديل بين أنواع العملية فقط | مهمة «إعادة تعيين نموذج رأس المال» في دفعة القرارات |
| `UX_REVIEW.md:162-167` (#14) | معاينة الاهتلاك | **معاينة مُصلَحة** في `fdbbf79`؛ بقي فحص الإدخال | Task 2 |
| `UX_REVIEW.md:169-176` (#15) | نصوص إنجليزية في S15/S16 | جزء مُصلح في `57893ad`؛ المفاتيح الخام باقية | Task 18 |
| `UX_REVIEW.md:188-193` (#17) | سجل تعديلات بنود الميزانية | نسبة الفرق أُضيفت؛ السجل مفقود | نُقل إلى ملحق C كاقتراح واجهة، لا مهمة تنفيذية |
| `UX_REVIEW.md:34` (#18) | كشف حساب S04 بلا جدول حركات | قديم/غير موجود حالياً | مُستبعد من التنفيذ؛ مُثبت في الجرد |
| `UX_REVIEW.md:226-234,236-246,315-328,373-375` | مقترحات P3 غير منفذة | اقتراحات لا أخطاء مؤجلة | ملحق C فقط |
| `frontend/src/App.tsx:135-208` | مبالغ جاهزة في النماذج المالية | موجودة (`capAmount`، `reallocAmount`، `payAmount`، `loanAmount`، `repayAmount`، `assetValue`، `zakatAdvAmount`، `ruleVal` وغيرها) | Task 21 |
| `frontend/src/App.tsx:120,131,139,147,155` | مراجع قرار جاهزة (`splitRef`، `rebalanceRef`، `capRef`، `allocModalRef`، `reallocRef`) | قرار المالك: تعبئة تلقائية من السنة مع إمكانية التغيير اليدوي | Task 13 |
| `frontend/src/screens/**/*.tsx` | أزرار حفظ/اعتماد بلا تعطيل أثناء الطلب | موجودة في معظم الشاشات؛ `isBusyBudget` يغطي جزءاً من S08 فقط | Task 21 (مع Task 6 وTask 8) |
| `docs/QUESTIONS.md:8-10` | تحويل `effort_only` عند إعادة الضخ | سؤال مفتوح | سؤال القرار 2 |
| `docs/PROPOSALS.md:7-8` | اقتراح إضافة `process_withdraw_deadlines` | قديم/خاطئ: الأمر موجود منذ `4f2afbe` | Task 17 |
| `docs/PROPOSALS.md:9-14` | 2FA، تنبيه 1 أوت، أرشفة pg_dump | مقترحات | سؤال القرار 5 |
| `HANDOFF_PHASE_11_TO_16.md:47-56` | منع أي تنظيف يمس السلوك في المرحلة 16 | قيد منفَّذ | لا إجراء |
| `docs/superpowers/plans/2026-11-29-screen-extractions-phases-12-16.md` | خطة الاستخراج والثوابت | مرجع منفَّذ | لا إجراء |

---

## 2. خريطة الملفات

- `backend/apps/capital/services.py:440-543` — نقطة الكتابة الوحيدة `_execute_capital_operation`؛ فيها يُفرض شرط `participation_id` لكل المسارات.
- `backend/apps/capital/services.py:699-789` — `reallocate()` ومساره الاحتياطي الذي يُزال.
- `backend/apps/capital/services.py:546-695,792-1126` — بقية مسارات الإنشاء: `add_capital` و`allocate_capital` و`withdraw_capital` و`record_loss_reduction` و`record_profit_reinvest` و`opening_balance`.
- `backend/apps/core/api.py:412,456,501,528` — نقاط رأس المال التي تمرّ عبر الحاجز نفسه.
- `backend/apps/capital/models.py:127-133` — قابلية `participation` للفراغ (لا تُغيَّر؛ المنع في الخدمة).
- `backend/apps/reports/services.py:69-101,187,219-262,318` و`backend/apps/core/api.py:1581-1590` — نطاق لوحة التحكم؛ **مؤجل إلى سؤال القرار 8**.
- `backend/apps/zakat/services.py:115-120,177-205,235-263,282-332,401-449,531-540` — اكتمال الزكاة، الأرصدة، التسبيقات، الاعتماد، وقراءة/إنشاء الـ carryover.
- `backend/apps/budgets/services.py:179-207` — سنة استحقاق النسخة التصحيحية.
- `backend/apps/assets/services.py:21-78` و`backend/calc/depreciation.py:41-42` — رفض مدة الاهتلاك غير الموجبة على الخادم.
- `backend/apps/core/api.py:790-812` — نقطة `/api/assets/`؛ يُضاف فيها تحقق صريح من العدد الصحيح برسالة عربية.
- `frontend/src/App.tsx:114-209,258-296,302-307,408-425,716-777` — الحالات المشتركة، المستمع المكرر، التواريخ والمراجع والمبالغ الافتراضية، تحديث لوحة التحكم.
- `frontend/src/screens/dashboard/DashboardScreen.tsx:256-289` — شارة الفحوص؛ ونطاق البطاقات **مؤجل إلى سؤال القرار 8**.
- `frontend/src/screens/budgets/BudgetsScreen.tsx:89-92` و`BudgetDetailScreen.tsx:152-188,293-310` — إنشاء الميزانية وتحديث القائمة.
- `frontend/src/screens/capital/CapitalScreen.tsx:455-476` و`frontend/src/screens/loans/LoansScreen.tsx:180-229,396-414` — إعادة التخصيص والسلف.
- `frontend/src/screens/profits/DistributionsScreen.tsx:84-126` — زر اعتماد التوزيع.
- `frontend/src/screens/zakat/ZakatScreen.tsx:172-194` — تسبيق الزكاة.
- `frontend/src/screens/audit/AuditLogScreen.tsx:40-69,88-143,167-179,187-190,223` — الفلاتر والترقيم والنصوص الخام.
- `frontend/src/screens/assets/AssetsScreen.tsx:153-161,179,195-197` — مدة الاهتلاك والمعاينة.
- `frontend/src/screens/**/*.tsx` — جرد أزرار `POST`/`PATCH` لحماية الضغط المكرر (Task 21).
- `frontend/src/screens/admin/AdminSettingsScreen.tsx:138-152` — مفاتيح `rule_set` الخام.
- `frontend/src/screens/auth/LoginScreen.tsx:37-45` — `dir` لحقل اسم المستخدم.
- `frontend/src/App.test.tsx` و`frontend/e2e/flow.spec.ts` — اختبارات الواجهة.
- `backend/tests/` — يُنشأ `test_fix_deferred_capital_tracking.py` و`test_fix_deferred_assets.py`، وتُوسَّع `test_phase4_capital.py` و`test_phase9_zakat.py` و`test_phase10_corrections.py` و`test_phase12_imports.py` و`test_phase14_reports.py`.

---

## 3. مهام التنفيذ مرتبة حسب الأثر

> أُبقيت أرقام المهام الأصلية كما هي حتى تبقى إحالات مراجعة الطلب صالحة. لذلك توجد فجوة عند Task 4 (نُقل إلى سؤال القرار 8) وعند Task 19 (نُقل إلى ملحق C)، والمهمة الجديدة هي Task 21.

### Task 1: منع حركات تخصيص بلا `participation_id` في كل مسارات الإنشاء

**الأثر:** مالي مباشر — أعلى أولوية.  
**الدليل:** `SPLIT_PLAN.md:510-512`؛ `capital/services.py:440-543` (نقطة الكتابة الوحيدة)؛ `capital/services.py:580,632,688,781,1013,1041,1118` (كل المسارات)؛ `core/api.py:412,456,501,528`؛ `capital/models.py:127-133`؛ `calc/time_weight.py:94-115`؛ `zakat/services.py:177-205`؛ `docs/phase12_zakat_comparison_scenario.md:9,12`.  
**الملفات:**
- Modify: `backend/apps/capital/services.py:440-543`
- Modify: `backend/apps/capital/services.py:699-789`
- Modify: `backend/apps/core/api.py:412,456,501,528,526-543`
- Test: `backend/tests/test_fix_deferred_capital_tracking.py` (جديد)
- Test: `backend/tests/test_phase4_capital.py` و`backend/tests/test_phase12_imports.py` (تبقى ناجحة)

**Interfaces:**
- Consumes: `_execute_capital_operation(*, kind, effective_on, decision_ref, capital_lines, allocation_lines, performed_by, note, entered_at)`؛ وكل دوال `add_capital` و`allocate_capital` و`withdraw_capital` و`reallocate` و`record_loss_reduction` و`record_profit_reinvest` و`opening_balance` التي تمرّ عبرها.
- Produces: ثابت واحد: كل `AllocationMovement` تُنشأ داخل `_execute_capital_operation` يجب أن يكون لها `participation_id` غير فارغ؛ `reallocate()` يرفض الرصيد غير المُتتبَّع برسالة `لا يمكن إنشاء حركة تخصيص دون تحديد مشارك.`؛ لا تغيير في توقيعات الدوال العامة.

**التعديل المقترح:** ضع الفحص بعد `_normalize_allocation_tuple` وقبل `AllocationMovement.objects.create` داخل `_execute_capital_operation`، ليشمل المسارات السبعة جميعها. في `reallocate()` احذف الفرع الذي يضيف `(subsidiary, ±amount, None, None)`؛ إذا لم تغطِّ الأرصدة المُتتبَّعة المبلغ، تُرفض العملية كاملة داخل المعاملة قبل أي `audit_log`. لا تُعدَّل السجلات القديمة ولا تُضاف تصحيحات تلقائياً.

**ماذا يحدث للأرصدة القديمة غير المُتتبَّعة؟** تبقى كما هي وفق قرار المالك في سؤال القرار 6 (`لا تصحيح رجعي`). تستمر في الظهور في `get_subsidiary_allocation_balance()` وفي `check_capital_balance`، لكنها مستبعدة من منطق الزكاة والتوزيع على مستوى المشارك. بعد هذه المهمة تُرفض أي محاولة إعادة تخصيص تعتمد عليها بدلاً من إنشاء صفوف جديدة بلا `participation_id`.

**هل يغيّر أرقاماً موجودة؟** لا للأرقام المحفوظة. نعم لسلوك المستقبل فقط: منع إنشاء أرقام جديدة غير مُتتبَّعة.

**جدول مسارات إنشاء التخصيص ومصدر `participation_id` اليوم:**

| المسار | نقطة الاستدعاء | مصدر `participation_id` اليوم | الحكم بعد الإصلاح |
|---|---|---|---|
| `add_capital()` مع `allocations` | `capital/services.py:580`، الصفوف في `:570` | وسيط `participation` مُكرَّر في كل سطر ثلاثي | صحيح؛ يبقى |
| `add_capital()` بلا `allocations` | `capital/services.py:580` | لا تُنشأ حركات تخصيص أصلاً | لا شيء لرفضه |
| `allocate_capital()` | `capital/services.py:632`، الصفوف في `:623` | وسيط `participation` صريح في كل سطر رباعي | صحيح؛ يبقى |
| `withdraw_capital(from_subsidiary=None)` | `capital/services.py:668-676` | `alloc_lines` فارغ | لا شيء لرفضه |
| `withdraw_capital(from_subsidiary=...)` | `capital/services.py:685,688` | وسيط `participation` صريح | صحيح؛ يبقى |
| `reallocate(participation=...)` | `capital/services.py:729-731,781` | وسيط `participation` صريح | صحيح؛ يبقى |
| `reallocate(participation=None)` ورصيد متتبع كافٍ | `capital/services.py:733-776` | توزيع نسبي على صفوف `participation__isnull=False` بتقريب موزَّع | صحيح؛ يبقى |
| `reallocate(participation=None)` ورصيد متتبع غير كافٍ | `capital/services.py:777-779` | `None` صريح في الصفّين | **العيب**؛ رفض كامل داخل المعاملة |
| `record_loss_reduction()` | `capital/services.py:886,966,971,976,994,1006,1013` | `part` صريح من `investor_reductions` في كل سطر | صحيح؛ يبقى |
| `record_profit_reinvest()` | `capital/services.py:1041,1046` | وسيط `participation` صريح | صحيح؛ يبقى |
| `opening_balance()` بصفوف ثنائية | `capital/services.py:1084-1114,1118` | توسيع نسبي على `capital_lines` | صحيح؛ يبقى |
| `opening_balance()` بصفوف ثلاثية/رباعية | `capital/services.py:1115-1116` | ما يمرّره المستدعي، وقد يكون `None` صريحاً | يُرفض إن كان `None` |
| `_execute_capital_operation()` بصفوف ثنائية عامة | `capital/services.py:482,487-491` | `default_part` من حركة رأس مال واحدة فقط، وإلا `None` | خطر كامن؛ يُرفض عند `None` |

> قبل التنفيذ: الحالة الثامنة هي عملية تجارية صحيحة اليوم لكنها تعتمد على أرصدة قديمة بلا مشارك. التحقق مشروط بسؤال المالك في التعليمات المرافقة؛ لا يُنشأ رفضها قبل ورود الإجابة.

- [ ] **Step 1: اكتب الاختبار الفاشل**

```python
DEC = "DEC-UNTRACKED-REJECT"

@pytest.mark.parametrize("case", ["executor_default", "opening_explicit_none", "reallocate_fallback"])
def test_every_allocation_creation_path_rejects_none_participation(case, admin_user, subs, participants):
    # executor_default: سطرا رأس مال + سطر تخصيص ثنائي => default_part=None حالياً
    # opening_explicit_none: (subsidiary, amount, None) صريح
    # reallocate_fallback: لا participation ولا رصيد متتبع كافٍ
    with pytest.raises(CapitalValidationError, match="لا يمكن إنشاء حركة تخصيص دون تحديد مشارك"):
        run_case(case, decision_ref=DEC)
    assert AllocationMovement.objects.filter(decision_ref=DEC).count() == 0
    assert CapitalOperation.objects.filter(decision_ref=DEC).count() == 0
    assert AuditLog.objects.filter(decision_ref=DEC).count() == 0


def test_reallocate_api_rejects_untracked_amount(client, admin_user, subs):
    response = client.post(
        "/api/capital/reallocate/",
        {
            "from_subsidiary": subs[0].id,
            "to_subsidiary": subs[1].id,
            "amount": "100000.00",
            "decision_ref": "DEC-UNTRACKED-API",
            "effective_on": "2026-06-01",
        },
        format="json",
    )
    assert response.status_code == 400
    assert "لا يمكن إنشاء حركة تخصيص دون تحديد مشارك" in str(response.data)
    assert AllocationMovement.objects.filter(decision_ref="DEC-UNTRACKED-API").count() == 0
```

- [ ] **Step 2: شغّل الاختبار وتأكد أنه يفشل**

Run: `$env:POSTGRES_DB='kds_group_split_test'; python -m pytest tests/test_fix_deferred_capital_tracking.py -v`  
Expected: FAIL — الحالات الثلاث تنشئ حركات بـ `participation=None`، و`reallocate` يُعيد `201`.

- [ ] **Step 3: نفّذ التعديل الأدنى**

أضف في `_execute_capital_operation` بعد `_normalize_allocation_tuple` وقبل إنشاء `AllocationMovement`:

```python
if line_part is None:
    raise CapitalValidationError("لا يمكن إنشاء حركة تخصيص دون تحديد مشارك.")
```

ثم احذف فرع `else` في `reallocate()` الذي يضيف الصفين بـ `None`.

- [ ] **Step 4: شغّل الاختبار وتأكد أنه ينجح**

Run: `$env:POSTGRES_DB='kds_group_split_test'; python -m pytest tests/test_fix_deferred_capital_tracking.py tests/test_phase4_capital.py tests/test_phase12_imports.py -v`  
Expected: PASS؛ اختبارات المسارات المُتتبَّعة تبقى ناجحة، ولا تظهر صفوف جديدة بلا مشارك.

- [ ] **Step 5: تحقق من الثوابت**

Run: `python manage.py check && python manage.py check_capital_balance && python manage.py check_budget_equation && python manage.py check_distribution_sum && python manage.py check_entitlement_limits && python manage.py check_approver_separation`  
Expected: كلها ناجحة؛ `check_effort_ratios` يبقى كما هو بانتظار قرار البيانات.

- [ ] **Step 6: Commit**

`git commit -m "fix(capital): reject untracked allocations in every creation path"`

---

### Task 2: منع مدة اهتلاك سالبة/كسرية/صفرية في الواجهة والخادم

**الأثر:** مالي — تمنع رقم اهتلاك خاطئاً مستقبلاً، وتضمن ألا يتجاوز الخادم تحقق الواجهة.  
**الدليل:** `SPLIT_PLAN.md:467-469`؛ `UX_REVIEW.md:162-167`؛ `AssetsScreen.tsx:153-161,179,195-197`؛ `assets/services.py:40-41`؛ `calc/depreciation.py:41-42`؛ `core/api.py:790-812`.  
**الملفات:**
- Modify: `frontend/src/screens/assets/AssetsScreen.tsx:153-161,179,195-197`
- Modify: `backend/apps/core/api.py:790-812`
- Test: `frontend/src/App.test.tsx`
- Test: `backend/tests/test_fix_deferred_assets.py` (جديد)

**Interfaces:**
- Consumes: `assetLife: string` من حقل `asset-life`، و`request.data["useful_life_years"]` في `/api/assets/`.
- Produces: `normalizedLife: number` عدد صحيح `>= 1` يُستعمل في المعاينة والحمولة معاً؛ والخادم يرفض `0` و`-2` و`2.5` بـ `400` ورسالة عربية قبل إنشاء `Asset`.

**التعديل المقترح:** في الواجهة تحقق عند `onChange` وفي زر الحفظ، وامنع الإرسال واعرض رسالة عربية إذا كانت القيمة غير عدد صحيح موجب؛ احذف `Math.max(1, Math.floor(...))` من المعاينة واستخدم القيمة المُتحقَّق منها نفسها. في الخادم أضف تحققاً صريحاً من العدد الصحيح الموجب قبل `int(...)`، برسالة `مدة اهتلاك الأصل بالسنوات يجب أن تكون عدداً صحيحاً موجباً.`، ولا تعتمد على رسالة `ValueError` الإنجليزية الناتجة عن `int("2.5")`.

**هل يغيّر أرقاماً موجودة؟** لا. يمنع فقط إدخالاً جديداً كان سينتج رقماً خاطئاً.

- [ ] **Step 1: اكتب الاختبار الفاشل (الواجهة)**

```tsx
fireEvent.change(screen.getByLabelText(/مدة الاهتلاك/), { target: { value: "-2.5" } });
fireEvent.click(screen.getByRole("button", { name: /حفظ الأصل/ }));
expect(fetch).not.toHaveBeenCalledWith(expect.stringContaining("/api/assets/"), expect.anything());
expect(screen.getByText(/مدة الاهتلاك يجب أن تكون عدداً صحيحاً لا يقل عن سنة واحدة/)).toBeInTheDocument();
```

- [ ] **Step 2: اكتب الاختبار الفاشل (الخادم)**

```python
@pytest.mark.parametrize("raw", ["0", "-2", "2.5"])
def test_asset_api_rejects_invalid_useful_life(client, admin_user, sub, raw):
    before = Asset.objects.count()
    response = client.post(
        "/api/assets/",
        {
            "subsidiary_id": sub.pk,
            "category": "آلات",
            "name": "أصل اختبار",
            "original_value": "500000.00",
            "acquired_on": "2026-01-01",
            "useful_life_years": raw,
        },
        format="json",
    )
    assert response.status_code == 400
    assert "مدة اهتلاك الأصل بالسنوات يجب أن تكون عدداً صحيحاً موجباً." in str(response.data)
    assert Asset.objects.count() == before
```

- [ ] **Step 3: شغّل الاختبارات وتأكد أنها تفشل**

Run: `npx vitest run src/App.test.tsx -t "S12 rejects invalid asset life"` → Expected: FAIL — الواجهة ترسل `-2.5` بعد تقريبه إلى `1`.  
Run: `$env:POSTGRES_DB='kds_group_split_test'; python -m pytest tests/test_fix_deferred_assets.py -v` → Expected: FAIL — حالة `2.5` تعطي رسالة `ValueError` إنجليزية بدلاً من الرسالة العربية؛ حالتا `0` و`-2` مرفوضتان بالفعل في الخدمة وتبقيان ناجحتين بعد التعديل.

- [ ] **Step 4: نفّذ التعديل الأدنى**

أضف دالة تحقق محلية في `AssetsScreen` واستخدم نتيجتها في المعاينة والـ POST. في `core/api.py:75` أضف `_parse_positive_int(raw: Any, label: str = "مدة الاهتلاك بالسنوات") -> int` بجوار `_parse_decimal`، واستدعِها في `assets_view` بدل `int(request.data["useful_life_years"])`؛ ترفع `ValueError` بالرسالة العربية نفسها قبل `int(...)`, فيُعاد `_domain_error_response`. اترك `create_asset()` كما هو كحاجز ثانٍ.

- [ ] **Step 5: شغّل الاختبارات وتأكد أنها تنجح**

Run: `npx vitest run src/App.test.tsx && $env:POSTGRES_DB='kds_group_split_test'; python -m pytest tests/test_fix_deferred_assets.py -v`  
Expected: PASS؛ واختبار `4` سنوات يعطي الحمولة `useful_life_years: 4` في الحقلين، والمعاينة تحسب 4 سنوات دون `Math.floor`.

- [ ] **Step 6: Commit**

`git commit -m "fix(assets): validate useful life in UI and API"`

---

### Task 3: إصلاح شارة «N/M سليمة» لقراءة حقل `passed`

**الأثر:** عرض معلومة خاطئة — المثال المذكور في الطلب.  
**الدليل:** `DashboardScreen.tsx:256-262` يقيس `status === "approved" || c.ok`، بينما `reports/services.py:84-99` يُصدر `passed`؛ التفاصيل في `DashboardScreen.tsx:284-289` تستخدم `chk.passed`.  
**الملفات:**
- Modify: `frontend/src/screens/dashboard/DashboardScreen.tsx:256-262`
- Test: `frontend/src/App.test.tsx`

**Interfaces:**
- Consumes: `dashboard.consistency_checks: Array<{ label: string; passed: boolean }>`.
- Produces: نص الشارة `{passedCount}/{checks.length} سليمة`.

**التعديل المقترح:** حسب العدد من `c.passed === true` فقط، مع بقاء تفاصيل الفحوص كما هي.

**هل يغيّر أرقاماً موجودة؟** لا؛ يغيّر نصاً معروضاً فقط.

- [ ] **Step 1: اكتب الاختبار الفاشل**

```tsx
render(<App initialUser={adminUser} initialToken="tok" initialScreen="S02" />);
// dashboard mock: 4 checks passed=true، 2 checks passed=false
expect(screen.getByText("4/6 سليمة")).toBeInTheDocument();
```

- [ ] **Step 2:** Run: `npx vitest run src/App.test.tsx -t "S02 consistency badge counts passed field"` → Expected: FAIL — يظهر `0/6 سليمة`.
- [ ] **Step 3:** غيّر تعبير العد إلى `checks.filter((c: any) => c.passed === true).length`.
- [ ] **Step 4:** Run: `npx vitest run src/App.test.tsx` → Expected: PASS.
- [ ] **Step 5:** Commit: `fix(dashboard): count consistency checks by passed flag`.

---

### Task 4: مؤجلة — نُقلت إلى سؤال القرار 8

لا تُنفَّذ هذه المهمة في هذه الدفعة. تفاصيل الدليل والاختبارين المقترحين محفوظة في «سؤال القرار 8» أدناه. رقم Task 4 مُبقى فقط لعدم كسر إحالات المراجعة السابقة.

---

### Task 5: تحديث قائمة الميزانيات بعد التقديم والاعتماد والنسخة التصحيحية

**الأثر:** عرض معلومة خاطئة وتحفيز تكرار العملية.  
**الدليل:** `SPLIT_PLAN.md:500-502`؛ `BudgetDetailScreen.tsx:152-159,181-188,293-310`؛ `App.tsx:408-425,716-735`.  
**الملفات:**
- Modify: `frontend/src/App.tsx:408-425,716-735`
- Modify: `frontend/src/screens/budgets/BudgetDetailScreen.tsx:152-188,293-310`
- Modify: `frontend/src/screens/budgets/BudgetsScreen.tsx:168-175`
- Test: `frontend/src/App.test.tsx`

**Interfaces:**
- Consumes: `openBudgetDetail()` و`setBudgets`.
- Produces: بعد كل عملية حالة، `budgets` يحتوي صفاً بحالة `submitted`/`approved`/`correction` الجديدة قبل الرجوع إلى S06.

**التعديل المقترح:** أضف `setBudgets` إلى خصائص شاشة التفاصيل، واستدعِ `GET /api/budgets/` بالتوازي مع `setDashboard` بعد كل نجاح.

**هل يغيّر أرقاماً موجودة؟** لا.

- [ ] **Step 1: اكتب الاختبار الفاشل**

```tsx
await clickByName("تقديم للاعتماد");
await waitFor(() => expect(fetch).toHaveBeenCalledWith(expect.stringContaining("/api/budgets/"), expect.anything()));
fireEvent.click(screen.getByRole("button", { name: /العودة إلى قائمة الميزانيات/ }));
expect(screen.getByText("مقدَّمة للاعتماد")).toBeInTheDocument();
```

- [ ] **Step 2:** Run: `npx vitest run src/App.test.tsx -t "S06 list refreshes after budget submit"` → Expected: FAIL.
- [ ] **Step 3:** نفّذ التعديل المقترح.
- [ ] **Step 4:** Run: `npx vitest run src/App.test.tsx` → Expected: PASS.
- [ ] **Step 5:** Commit: `fix(budgets): refresh list after status changes`.

---

### Task 6: تعطيل زر «إصدار نسخة تصحيحية» أثناء الإرسال

**الأثر:** منع تكرار عملية.  
**الدليل:** `UX_REVIEW.md:150-154`؛ `8e3067c` عطّل أزراراً أخرى؛ `BudgetDetailScreen.tsx:200-207` بلا حماية.  
**الملفات:** `frontend/src/screens/budgets/BudgetDetailScreen.tsx:200-207`؛ `frontend/src/App.test.tsx`.

**Interfaces:**
- Consumes: `isBusyBudget: boolean`.
- Produces: زر التصحيح `disabled={isBusyBudget}`.

**التعديل المقترح:** أضف نفس حالة الإشغال المستعملة في زر الحفظ/التقديم إلى زر التصحيح فقط.

**هل يغيّر أرقاماً موجودة؟** لا.

- [ ] **Step 1:** اختبار فاشل: ابدأ طلب التصحيح دون حلّه، ثم `expect(screen.getByRole("button", { name: /إصدار نسخة تصحيحية/ })).toBeDisabled()`.
- [ ] **Step 2:** Run: `npx vitest run src/App.test.tsx -t "S08 correction button disabled while saving"` → Expected: FAIL.
- [ ] **Step 3:** أضف `disabled={isBusyBudget}`.
- [ ] **Step 4:** Run: `npx vitest run src/App.test.tsx` → Expected: PASS.
- [ ] **Step 5:** Commit: `fix(budgets): disable correction button while submitting`.

---

### Task 7: تحديث `zakatList` و`selectedZakatCard` بعد تسبيق الزكاة

**الأثر:** عرض معلومة مالية قديمة؛ قد يحفّر إدخال تسبيق مكرر.  
**الدليل:** `SPLIT_PLAN.md:507-508`؛ `ZakatScreen.tsx:172-194` يقارن بـ `:97-99,122-124`.  
**الملفات:** `frontend/src/screens/zakat/ZakatScreen.tsx:172-194`؛ `frontend/src/App.test.tsx`.

**Interfaces:**
- Consumes: `POST /api/zakat/advances/` ثم `GET /api/zakat/`.
- Produces: `zakatList` و`selectedZakatCard` يعكسان التوزيع الجديد للتسبيق فوراً.

**التعديل المقترح:** بعد نجاح POST أعد جلب `/api/zakat/` وأعد تعيين البطاقة المختارة بنفس منطق `calculate`/`approve`.

**هل يغيّر أرقاماً موجودة؟** لا؛ التسبيق نفسه محفوظ بالفعل، الخلل في العرض فقط.

- [ ] **Step 1:** اختبار فاشل: بعد `10,000.00` تسبيق، `expect(screen.getByTestId("zakat-advance-total")).toHaveTextContent("10,000.00 د.ج")`.
- [ ] **Step 2:** Run: `npx vitest run src/App.test.tsx -t "S13 refreshes after advance"` → Expected: FAIL.
- [ ] **Step 3:** أضف إعادة الجلب وتحديث الحالتين.
- [ ] **Step 4:** Run: `npx vitest run src/App.test.tsx` → Expected: PASS.
- [ ] **Step 5:** Commit: `fix(zakat): refresh cards after recording advance`.

---

### Task 8: إخفاء زر اعتماد التوزيع بعد اعتماده ومنع الإرسال المكرر

**الأثر:** منع تكرار عملية مالية.  
**الدليل:** `SPLIT_PLAN.md:465`؛ `DistributionsScreen.tsx:84-126`؛ `App.tsx:762-777`؛ الخادم idempotent لكن الواجهة تسمح بالضغط.  
**الملفات:**
- Modify: `frontend/src/screens/profits/DistributionsScreen.tsx:84-126`
- Modify: `frontend/src/App.tsx:762-777`
- Test: `frontend/src/App.test.tsx`، `frontend/e2e/flow.spec.ts`

**Interfaces:**
- Consumes: `budgets` و`distributions`.
- Produces: `approvableBudgets = budgets.filter(b => b.status === "approved" && !distributions.some(d => d.budget === b.id && d.status === "approved"))`.

**التعديل المقترح:** استبعاد الميزانيات ذات التوزيع المعتمد من عرض الأزرار، مع الإبقاء على إعادة جلب `/api/entitlements/` والقيم `payEntId`/`choiceEntId` الموثقة في `c673040`.

**هل يغيّر أرقاماً موجودة؟** لا.

- [ ] **Step 1:** اختبار فاشل: بعد اعتماد توزيع، `expect(screen.queryByRole("button", { name: /اعتماد توزيع/ })).not.toBeInTheDocument()` وعدد طلبات `/api/distributions/approve/` يبقى 1.
- [ ] **Step 2:** Run: `npx vitest run src/App.test.tsx -t "S09 hides approve after distribution is approved"` → Expected: FAIL.
- [ ] **Step 3:** نفّذ الفلتر مع الحفاظ على الاستثناء الموثق.
- [ ] **Step 4:** Run: `npx vitest run src/App.test.tsx && npm run test:e2e` → Expected: PASS، E2E يبقى 1/1.
- [ ] **Step 5:** Commit: `fix(distributions): hide approve button after approval`.

---

### Task 9: تحديث `allocated_capital` بعد إعادة التخصيص في S05 وS11

**الأثر:** عرض معلومة مالية قديمة.  
**الدليل:** `SPLIT_PLAN.md:503-504`؛ `CapitalScreen.tsx:455-476` يحدّث `capitalOverview` فقط؛ `LoansScreen.tsx:396-414` لا يحدّث شيئاً.  
**الملفات:** `frontend/src/App.tsx:230-240`، `frontend/src/screens/capital/CapitalScreen.tsx:455-476`، `frontend/src/screens/loans/LoansScreen.tsx:396-414`، `frontend/src/App.test.tsx`.

**Interfaces:**
- Consumes: `loadCommonData(token)`.
- Produces: `companies[].allocated_capital` و`capitalOverview` محدثان بعد `POST /api/capital/reallocate/`.

**التعديل المقترح:** استدعِ `loadCommonData(token)` بعد نجاح إعادة التخصيص في الشاشتين، مع إبقاء تحديث `capitalOverview` في S05.

**هل يغيّر أرقاماً موجودة؟** لا؛ عرض فقط.

- [ ] **Step 1:** اختبار فاشل: `expect(fetch).toHaveBeenCalledWith(expect.stringContaining("/api/companies/"), expect.anything())` بعد إعادة التخصيص في S05 وS11.
- [ ] **Step 2:** Run: `npx vitest run src/App.test.tsx -t "allocated capital refreshes after reallocation"` → Expected: FAIL.
- [ ] **Step 3:** نفّذ التعديل.
- [ ] **Step 4:** Run: `npx vitest run src/App.test.tsx` → Expected: PASS.
- [ ] **Step 5:** Commit: `fix(capital): refresh common data after reallocation`.

---

### Task 10: تهيئة `repayLoanId` عند إنشاء أول سلفة

**الأثر:** خطر تكرار/توجيه عملية إلى معرّف فارغ.  
**الدليل:** `SPLIT_PLAN.md:505-506`؛ `App.tsx:324-328`؛ `LoansScreen.tsx:180-208`.  
**الملفات:** `frontend/src/screens/loans/LoansScreen.tsx:180-208`، `frontend/src/App.test.tsx`.

**Interfaces:**
- Consumes: نتيجة `POST /api/loans/` (`lns[0].id`).
- Produces: `setRepayLoanId(String(created.id))` فور الإنشاء.

**التعديل المقترح:** بعد نجاح الإنشاء وقبل فتح نموذج السداد، عيّن المعرّف الجديد إذا كان `repayLoanId` فارغاً.

**هل يغيّر أرقاماً موجودة؟** لا.

- [ ] **Step 1:** اختبار فاشل: من `loans=[]` أنشئ سلفة، ثم `expect(screen.getByLabelText(/السلفة المراد سدادها/)).toHaveValue(String(newId))`.
- [ ] **Step 2:** Run: `npx vitest run src/App.test.tsx -t "S11 selects first created loan for repayment"` → Expected: FAIL.
- [ ] **Step 3:** نفّذ التعديل.
- [ ] **Step 4:** Run: `npx vitest run src/App.test.tsx` → Expected: PASS.
- [ ] **Step 5:** Commit: `fix(loans): select newly created loan for repayment`.

---

### Task 11: إصلاح ترقيم سجل التدقيق مع البحث النصي

**الأثر:** عرض معلومة خاطئة/صفحة فارغة.  
**الدليل:** `SPLIT_PLAN.md:475-483`؛ `AuditLogScreen.tsx:167-179` مقابل `:223`.  
**الملفات:** `frontend/src/screens/audit/AuditLogScreen.tsx:167-179,223`، `frontend/src/App.test.tsx`.

**Interfaces:**
- Consumes: `auditFilterObject` و`auditFilterSearch` و`auditPage` و`pageSize=25`.
- Produces: `nextDisabled` محسوب من نفس مرشّح الجدول.

**التعديل المقترح:** استخرج دالة `visibleLogs` واحدة يستعملها الجدول وزر «التالي».

**هل يغيّر أرقاماً موجودة؟** لا.

- [ ] **Step 1:** اختبار فاشل: 30 سجلاً، بحث يُنتج سجلاً واحداً، `expect(screen.getByRole("button", { name: /التالي/ })).toBeDisabled()`.
- [ ] **Step 2:** Run: `npx vitest run src/App.test.tsx -t "S15 next disabled after text search"` → Expected: FAIL.
- [ ] **Step 3:** نفّذ الدالة المشتركة.
- [ ] **Step 4:** Run: `npx vitest run src/App.test.tsx` → Expected: PASS.
- [ ] **Step 5:** Commit: `fix(audit): use combined filters for pagination`.

---

### Task 12: إزالة تكرار مستمع انتهاء الجلسة

**الأثر:** معالجة حدث مرتين؛ ليس رقماً مالياً.  
**الدليل:** `SPLIT_PLAN.md:444-446,399-400`؛ `HANDOFF_PHASE_11_TO_16.md:48`؛ `App.tsx:258-267,287-296`.  
**ملاحظة تنفيذية:** يجوز تنفيذه فقط بعد الوسم `refactor-split-completed`؛ كان ممنوعاً أثناء المرحلة 16.  
**الملفات:** `frontend/src/App.tsx:258-296`، `frontend/src/App.test.tsx`.

**Interfaces:**
- Consumes: حدث `kds-auth-expired` من `api.ts:31-35`.
- Produces: تسجيل واحد فقط لـ `kds-auth-expired`، ورسالة عربية واحدة عند إطلاق الحدث. لا يستخدم المعالج `window.alert`؛ يكتب `errorMsg`.

**التعديل المقترح:** حذف إحدى الكتلتين المتطابقتين مع الإبقاء على الرسالة العربية وتنظيف المستمع عند unmount.

**هل يغيّر أرقاماً موجودة؟** لا.

- [ ] **Step 1: اكتب اختباراً يفشل فعلاً قبل الإصلاح**

```tsx
const addSpy = vi.spyOn(window, "addEventListener");
render(<App initialUser={adminUser} initialToken="tok" />);

const registrations = addSpy.mock.calls.filter(([type]) => type === "kds-auth-expired");
expect(registrations).toHaveLength(1);
```

لا تختبر `window.alert` هنا؛ المعالج الحالي يضبط `setErrorMsg` فقط، لذا فإن عدّ الـ alert يعطي صفراً قبل الإصلاح وبعده ولا يكشف العيب.

- [ ] **Step 2:** Run: `npx vitest run src/App.test.tsx -t "auth expired handler runs once"` → Expected: FAIL — `registrations` طوله `2` قبل حذف إحدى الكتلتين.
- [ ] **Step 3:** احذف إحدى الكتلتين، ثم أضف تأكيداً ثانياً:

```tsx
act(() => window.dispatchEvent(new Event("kds-auth-expired")));
expect(screen.getAllByText("انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.")).toHaveLength(1);
```

- [ ] **Step 4:** Run: `npx vitest run src/App.test.tsx` → Expected: PASS — تسجيل واحد، ورسالة واحدة، ولا يوجد مستمع متبقٍ بعد unmount.
- [ ] **Step 5:** Commit: `fix(auth): remove duplicate session expiry listener`.

---

### Task 13: اشتقاق تواريخ النماذج من السنة دون مسح ما كتبه المستخدم

**الأثر:** عرض/تسجيل — القيم الافتراضية للتواريخ لسنة 2026 قد تُرسل مع حركة تُسجَّل في 2027، فيُكتب `effective_on` خطأً. **تحديث بعد قرار المالك:** مرجع القرار (`decision_ref`) أصبح داخل هذه المهمة؛ يُملأ تلقائياً من السنة المختارة ويبقى قابلاً للتعديل، عملاً بالقرار `مرجع القرار يملأ تلقائياً ويمكنني تغييره.`

**شرط قبل التنفيذ:** يجب عرض قاعدة التاريخ الافتراضي لكل نموذج متأثر مستنداً إلى `spec.md`؛ فإن كانت القاعدة غير واضحة في الوثيقة يتوقف العمل ويُسأل المالك، ولا يُخمَّن تاريخ.

**الدليل:** `SPLIT_PLAN.md:448-457`؛ `App.tsx:114-209,298-372,454-457`؛ `TopBar.tsx:46-47`.  
**الملفات:** `frontend/src/App.tsx:114-209,298-372,454-457`، `frontend/src/components/layout/TopBar.tsx:56`، `frontend/src/App.test.tsx`.

**نتيجة التحقق المطلوب:** تغيير السنة **لا يمسح المبلغ المكتوب في الكود الحالي**. `TopBar.tsx:46-47` يستدعي `setGlobalFyLabel` فقط، والتأثير في `App.tsx:298-372` يعيد جلب بيانات الشاشة ولا يستدعي أي `setCapAmount`/`setReallocAmount`/غيرها. إذن عبارة «يُمسح المبلغ الذي كتبه المستخدم» في الصيغة السابقة كانت غير دقيقة؛ حاجز `touchedFields` هنا وقاية من الإصلاح نفسه، وليس إصلاحَ عيب قائم. يبقى العيب الحقيقي هو التاريخ والمرجع الثابتان لسنة 2026.

**Interfaces:**
- Consumes: `globalFyLabel` وبداية/نهاية السنة التجارية المختارة، وحالة `touchedFields` التي تُضاف في هذه المهمة.
- Produces: قيم افتراضية للتواريخ والمراجع مشتقة من السنة المختارة، بلا نص `"2026"` ثابت؛ وأي حقل كتبه المستخدم يبقى كما هو بعد تغيير السنة.

**التعديل المقترح:** استخدم دالة اشتقاق واحدة من `globalFyLabel`/`fiscalYear` لقيم `useState` الابتدائية ولخيار `TopBar`. عند تغيير السنة، حدّث فقط الحقول التي لم يلمسها المستخدم (`!touchedFields.has(field)`)، وتشمل المراجع (`splitRef`، `rebalanceRef`، `capRef`، `allocModalRef`، `reallocRef`). لا تُصفَّر المبالغ. يُطبَّق هذا بعد التحقق من قواعد `spec.md` لكل حقل، ولا يُخمَّن تاريخ غير موثق.

**هل يغيّر أرقاماً موجودة؟** لا للأرقام المحفوظة؛ يمنع فقط إنشاء حركة جديدة بتاريخ سنة سابقة.

- [ ] **Step 1: اكتب الاختبار الفاشل**

```tsx
const dateInput = screen.getByLabelText(/تاريخ الإيداع في صندوق الشركة الأم/);
fireEvent.change(screen.getByLabelText(/السنة التجارية/), { target: { value: "2027" } });
expect(dateInput).toHaveValue("2027-01-01");

const amount = screen.getByLabelText(/مبلغ الإيداع في صندوق الشركة الأم/);
fireEvent.change(amount, { target: { value: "123456.78" } });
fireEvent.change(screen.getByLabelText(/السنة التجارية/), { target: { value: "2028" } });
expect(amount).toHaveValue("123456.78");
expect(dateInput).toHaveValue("2028-01-01");
```

- [ ] **Step 2:** Run: `npx vitest run src/App.test.tsx -t "form dates follow selected fiscal year without erasing typed values"` → Expected: FAIL — التاريخ يبقى `"2026-01-01"`؛ تأكيد المبلغ ناجح قبل الإصلاح أيضاً، وهذا هو المقصود لأنه لا عيب فيه حالياً.
- [ ] **Step 3:** نفّذ دالة الاشتقاق للتواريخ، وأضف `touchedFields` لحقول التواريخ، واستخدمها عند تغيير السنة. لا تلمس مراجع القرار.
- [ ] **Step 4:** Run: `npx vitest run src/App.test.tsx` → Expected: PASS؛ اختيار 2026 ما زال يعطي القيم الحالية، واختيار 2027/2028 يعطي تواريخ السنة الجديدة دون لمس المبالغ أو مراجع القرار.
- [ ] **Step 5:** Commit: `fix(ui): derive form dates from selected fiscal year`.

---

### Task 14: منع إرسال المعرّف `0` عند إنشاء ميزانية

**الأثر:** عرض معلومة خاطئة ورفض `400` غير مفهوم للمستخدم.  
**الدليل:** `SPLIT_PLAN.md:471-473`؛ `BudgetsScreen.tsx:89-92`.  
**الملفات:** `frontend/src/screens/budgets/BudgetsScreen.tsx:89-92`، `frontend/src/App.test.tsx`.

**Interfaces:**
- Consumes: `newBudgetSubId` و`newBudgetFyId` (نصوص قد تكون فارغة).
- Produces: زر الحفظ معطّل حتى يكون المعرّفان صالحين، أو حمولة بلا حقلين عندما لا يُختارا.

**التعديل المقترح:** تحقق من `Number("")` قبل الإرسال، واعرض رسالة عربية «اختر الفرعية والسنة التجارية أولاً»؛ لا ترسل `0`.

**هل يغيّر أرقاماً موجودة؟** لا.

- [ ] **Step 1:** اختبار فاشل: اترك الحقلين فارغين واضغط حفظ؛ `expect(fetch).not.toHaveBeenCalled()` ويظهر النص العربي.
- [ ] **Step 2:** Run: `npx vitest run src/App.test.tsx -t "S06 rejects zero ids before create"` → Expected: FAIL.
- [ ] **Step 3:** نفّذ التحقق.
- [ ] **Step 4:** Run: `npx vitest run src/App.test.tsx` → Expected: PASS.
- [ ] **Step 5:** Commit: `fix(budgets): reject unselected ids before create`.

---

### Task 15: تثبيت سيناريو `daysLeft` وسنة الاستحقاق التصحيحية بإثبات FAIL حقيقي

**الأثر:** حماية رقمية، لا إصلاح جديد.  
**الدليل:** `SPLIT_PLAN.md:485-493` (مُصلح في `5ea4004`)؛ `IMPLEMENTATION_REPORT.md:31-43` (مُصلح في `5d58576`)؛ فرق `5d58576` يغيّر `fiscal_year=current_fy` إلى `fiscal_year=fy` في `_apply_post_approval_budget_correction`.  
**الملفات:** `backend/tests/test_phase10_corrections.py`، `frontend/e2e/flow.spec.ts:162,356,364,373,380`.

**Interfaces:**
- Consumes: `CORRECTION_DIFF` من ميزانية 2026، و`compute_withdraw_deadline_for_entitlement()`.
- Produces: اختبار يمنع ربط الاستحقاق التصحيحي بسنة 2027، ويمنع موعد `2028-08-01`، مع بقاء عدّ الأيام في E2E كما هو.

**التعديل المقترح:** أضف تأكيدات صريحة فقط؛ لا تغيير سلوك. إثبات الأحمر يتم في worktree منفصل بعكس إصلاح `5d58576`، لا في الشجرة الحالية.

**هل يغيّر أرقاماً موجودة؟** لا.

- [ ] **Step 1: أضف الاختبار**

```python
from datetime import date

from apps.distributions.services import compute_withdraw_deadline_for_entitlement

def test_correction_diff_keeps_original_budget_fiscal_year(admin_user, fy_2026, fy_2027, budget_2026):
    diff = Entitlement.objects.get(kind=Entitlement.Kind.CORRECTION_DIFF, correction_of__isnull=False)
    assert diff.fiscal_year == fy_2026
    assert compute_withdraw_deadline_for_entitlement(diff) == date(2027, 8, 1)
```

- [ ] **Step 2: أخضر على الشجرة الحالية**

Run: `$env:POSTGRES_DB='kds_group_split_test'; python -m pytest tests/test_phase10_corrections.py -k correction_diff_keeps_original_budget_fiscal_year -v`  
Expected: PASS — `fiscal_year` هو 2026 والموعد `2027-08-01`.

- [ ] **Step 3: إثبات أن الاختبار يفشل عند عودة العيب (red proof)**

```powershell
$red = "$env:LOCALAPPDATA\Temp\opencode\red-task15"
git worktree add "$red" HEAD
git -C "$red" show 5d58576 -- backend/apps/budgets/services.py | git -C "$red" apply -R
Copy-Item backend/tests/test_phase10_corrections.py "$red\backend\tests\test_phase10_corrections.py"
Set-Location "$red\backend"
$env:POSTGRES_DB='kds_group_split_test'
python -m pytest tests/test_phase10_corrections.py -k correction_diff_keeps_original_budget_fiscal_year -v
```

Expected: FAIL — `diff.fiscal_year` يصبح `fy_2027` والموعد `2028-08-01`. بعد التسجيل احذف الـ worktree بـ `git worktree remove "$red"`. لا تُنفَّذ هذه الخطوة في دليل العمل الأصلي.

- [ ] **Step 4: ثبّت E2E**

ثبّت الوقت قبل `page.goto()` بـ `await page.clock.setFixedTime(new Date("2026-11-26T12:00:00Z"));`؛ الموعد في الحمولة هو `"2027-08-01"` (`flow.spec.ts:324`). ثم توقّع نصّاً واحداً فقط، دون تعبير بديل يسمح بالنصّين معاً:

```ts
await expect(page.getByText("متبقي 248 يوماً")).toHaveCount(1);
await expect(page.getByText("انتهت المهلة")).toHaveCount(0);
```

القيمة `248` هي `(2027-08-01 − 2026-11-26)` بالأيام وفق `Math.ceil` في `EntitlementsScreen.tsx:230-260`.  
Run: `npm run test:e2e` → Expected: 1 passed.

- [ ] **Step 5: Commit**

`git commit -m "test: pin correction due date with proven red case"`

---

### Task 16: تغطية الـ carryover باختبار إيجابي وإثبات FAIL وتوثيق حالة القاعدة

**الأثر:** فجوة اختبار مالي، لا خلل مؤكد. الاختبار الحالي للصفر يمرّ حتى لو كان الكود يتجاهل الـ carryover تماماً.  
**الدليل:** `docs/phase12_zakat_comparison_scenario.md:14,17`؛ `calc/zakat.py:136-144`؛ `zakat/services.py:191-205,531-540`.  
**الملفات:** `backend/tests/test_fix_deferred_carryover.py` (جديد)؛ `backend/tests/test_phase9_zakat.py`؛ `docs/phase12_zakat_comparison_scenario.md`.

**Interfaces:**
- Consumes: `PartnerZakatInput.carried_in`، `compute_group_zakat()`، `ZakatCarryover`، `_gather_group_zakat_inputs()`.
- Produces: اختبار يُثبت أن `carry_in` يُخصَم مرة واحدة من `remaining`، وينتج `carried_out` عند الزيادة، ولا يغيّر `advances_share`؛ واختبار تكامل يقرأ `4720.00` من السجل القديم.

**التعديل المقترح:** احتفظ باختبار الصفر الموثق، وأضف اختباراً رقمياً إيجابياً واختبار تكامل، ثم أثبت بالأثر الرجاعي أنهما يفشلان عند تجاهل الـ carryover. لا تغيير في سلوك الحساب.

**هل يغيّر أرقاماً موجودة؟** لا.

- [ ] **Step 1: اكتب اختبار الصفر الموثق والاختبار الإيجابي**

```python
from decimal import Decimal

from calc.zakat import PartnerZakatInput, compute_group_zakat

def test_phase12_carryover_zero_is_preserved():
    result = compute_group_zakat(
        partners=[PartnerZakatInput(1, Decimal("100000.00"), Decimal("0.00"), Decimal("0.00"))],
        group_investments_net=Decimal("0.00"),
        group_rent_advances=Decimal("0.00"),
        nisab=Decimal("10000.00"),
        zakat_rate=Decimal("0.025"),
        total_zakat_advances=Decimal("1000.00"),
    )
    p = result.by_person[1]
    assert p.carried_in == Decimal("0.00")
    assert p.remaining == Decimal("1500.00")


def test_carryover_is_applied_once_without_inflating_advances():
    result = compute_group_zakat(
        partners=[PartnerZakatInput(1, Decimal("100000.00"), Decimal("0.00"), Decimal("1000.00"))],
        group_investments_net=Decimal("0.00"),
        group_rent_advances=Decimal("0.00"),
        nisab=Decimal("10000.00"),
        zakat_rate=Decimal("0.025"),
        total_zakat_advances=Decimal("1000.00"),
    )
    p = result.by_person[1]
    assert p.due == Decimal("2500.00")
    assert p.advances_share == Decimal("1000.00")
    assert p.carried_in == Decimal("1000.00")
    assert p.remaining == Decimal("500.00")
    assert p.carried_out == Decimal("0.00")
```

- [ ] **Step 2: اكتب اختبار التكامل**

في نهاية سيناريو `test_phase9_zakat.py` الذي ينشئ `ZakatCarryover` بقيمة `4720.00` من 2026 إلى 2027، أضف:

```python
inputs, *_ = _gather_group_zakat_inputs(fy_2027)
assert next(i for i in inputs if i.person_id == person_x.pk).carried_in == Decimal("4720.00")
```

- [ ] **Step 3: إثبات أن الاختبار يفشل عند عودة العيب (red proof)**

في worktree منفصل عدّل سطرين فقط: في `backend/calc/zakat.py:137` استبدل `due - adv_share - carried_in` بـ `due - adv_share`؛ وفي `backend/apps/zakat/services.py:204` استبدل `carried_in=carried_in` بـ `carried_in=ZERO`. شغّل الاختبارين من Step 1 وStep 2 داخل ذلك الـ worktree مع `$env:POSTGRES_DB='kds_group_split_test'`. Expected: FAIL — `remaining` يصبح `1500.00` بدل `500.00`، و`getattr(..., "carried_in")` يصبح `0.00` بدل `4720.00`. ثم احذف الـ worktree؛ لا تعدّل الشجرة الحالية.

- [ ] **Step 4: أخضر على الشجرة الحالية**

Run: `$env:POSTGRES_DB='kds_group_split_test'; python -m pytest tests/test_fix_deferred_carryover.py tests/test_phase9_zakat.py -v`  
Expected: PASS، مع بقاء الأرقام المعتمدة `776,878.36` و`10,000.00` دون تغيير.

- [ ] **Step 5: حدّث المستند بسطر واحد**

في `docs/phase12_zakat_comparison_scenario.md` سجّل: «حالة قاعدة `kds_group_split_test` بعد المرحلة 16 مُعاد ضبطها، مع تحقق `connection.settings_dict["NAME"]` و`SELECT current_database()` قبل أي إعادة ضبط». لا تلمس `kds_group`.

- [ ] **Step 6: Commit**

`git commit -m "test: pin zakat carryover with proven red case"`

---

### Task 17: تصحيح النصوص القديمة المتناقضة في الوثائق

**الأثر:** معلومة خاطئة للمطورين، لا لل المستخدم النهائي.  
**الدليل:** `IMPLEMENTATION_REPORT.md:43` مقابل `:17`؛ `docs/PROPOSALS.md:7-8` يقترح أمراً موجوداً في `backend/apps/distributions/management/commands/process_withdraw_deadlines.py`.  
**الملفات:** `IMPLEMENTATION_REPORT.md:31-43`، `docs/PROPOSALS.md:7-8`.

**Interfaces:**
- Consumes: التوثيق الحالي.
- Produces: نص يقول إن القرار نُفّذ في `5d58576`، وحذف/تصحيح اقتراح الأمر الموجود.

**التعديل المقترح:** تعديل الوثائق فقط؛ لا سلوك برمجي.

**هل يغيّر أرقاماً موجودة؟** لا.

- [ ] **Step 1:** افتح الملفين وقارن `:17` بـ `:43` وتحقق من وجود ملف الأمر.
- [ ] **Step 2:** عدّل النص ليقول: «نُفّذ بقرارك في `5d58576`: رُبطت الاستحقاقات بسنة الميزانية الأصلية 2026 وموعد 2027-08-01 بدلاً من 2027/2028-08-01؛ الأرقام 614 يوماً و+10,000.00 د.ج كانت وصفاً للوضع قبل التعديل.»
- [ ] **Step 3:** في `docs/PROPOSALS.md`، استبدل الاقتراح بـ: «تم بالفعل: `python manage.py process_withdraw_deadlines` متوفر منذ `4f2afbe`.»
- [ ] **Step 4:** Commit: `docs: remove stale deferred notes`.

---

### Task 18: تعريب المفاتيح التقنية في S15 وS16

**الأثر:** عرض معلومة غير مفهومة/إنجليزية للمستخدم.  
**الدليل:** `UX_REVIEW.md:169-176`؛ `57893ad` عرّب أخطاء JWT/JSON فقط؛ `AuditLogScreen.tsx:187,190` و`AdminSettingsScreen.tsx:138-152` يعرضان مفاتيح خاماً.  
**الملفات:** `frontend/src/screens/audit/AuditLogScreen.tsx:88-92,116-143,187-190`، `frontend/src/screens/admin/AdminSettingsScreen.tsx:138-152`، ملف ترجمة مشترك جديد `frontend/src/i18n/technicalLabels.ts`، `frontend/src/App.test.tsx`.

**Interfaces:**
- Consumes: `log.action`، `log.object_type`، `rule.key`، `rule.value`.
- Produces: `translateAction()` و`translateObjectType()` و`translateRuleKey()` و`formatRuleValue()` ترجع نصوصاً عربية؛ القيم الرقمية تبقى `Decimal`/نصاً منسقاً عربياً.

**التعديل المقترح:** أضف خريطة ترجمة مغلقة للمفاتيح المعروفة، مع بديل عربي عام للمفتاح غير المعروف بدلاً من إظهار الإنجليزية.

**هل يغيّر أرقاماً موجودة؟** لا.

- [ ] **Step 1:** اختبار فاشل: `expect(screen.queryByText("capital profit reinvest")).not.toBeInTheDocument()` و`expect(screen.getByText(/إعادة ضخ أرباح رأس المال/)).toBeInTheDocument()`.
- [ ] **Step 2:** Run: `npx vitest run src/App.test.tsx -t "technical keys are Arabic in S15 and S16"` → Expected: FAIL.
- [ ] **Step 3:** أنشئ الخريطة واستخدمها في المكونين.
- [ ] **Step 4:** Run: `npx vitest run src/App.test.tsx && npm run build` → Expected: PASS.
- [ ] **Step 5:** Commit: `fix(ui): translate technical audit and rule keys`.

---

### Task 19: مؤجلة — نُقلت إلى ملحق C

لا تُنفَّذ هذه المهمة في هذه الدفعة. محتواها الكامل محفوظ في «ملحق C / C.1» كاقتراح واجهة. رقم Task 19 مُبقى فقط لعدم كسر إحالات المراجعة السابقة.

---

### Task 20: ضبط `dir="ltr"` لحقل اسم المستخدم في S01

**الأثر:** بقية الواجهة.  
**الدليل:** `UX_REVIEW.md:31`؛ `LoginScreen.tsx:37-45` بلا `dir`، بينما `AdminUsersScreen.tsx:67-73` و`AdminImportScreen.tsx:116-123` مُصلَحة.  
**الملفات:** `frontend/src/screens/auth/LoginScreen.tsx:37-45`، `frontend/src/App.test.tsx`.

**Interfaces:**
- Consumes: حقل `#login-username`.
- Produces: `dir="ltr"` على الحقل فقط؛ باقي الشاشة RTL.

**التعديل المقترح:** أضف الخاصية ولا تغيّر التسمية العربية.

**هل يغيّر أرقاماً موجودة؟** لا.

- [ ] **Step 1:** اختبار فاشل: `expect(screen.getByLabelText("اسم المستخدم")).toHaveAttribute("dir", "ltr")`.
- [ ] **Step 2:** Run: `npx vitest run src/App.test.tsx -t "login username is LTR"` → Expected: FAIL.
- [ ] **Step 3:** أضف `dir="ltr"`.
- [ ] **Step 4:** Run: `npx vitest run src/App.test.tsx` → Expected: PASS.
- [ ] **Step 5:** Commit: `fix(login): render username LTR`.

---

### Task 21: إزالة المبالغ الجاهزة وتوحيد حماية الضغط المكرر

**الأثر:** مالي — مبلغ جاهز قد يُرسل دون قصد، والضغط المكرر على زر حفظ/اعتماد قد ينشئ حركتين؛ الخادم idempotent في بعض العمليات فقط ولا يغني عن تعطيل الواجهة. **نُفِّذت Task 21 بالفعل؛ مراجع القرار لم تُمسَّ فيها، وأصبحت ضمن Task 13 بعد قرار المالك.**

**الدليل:** `App.tsx:135-208` (`capAmount/capAllocAmount="100000.00"`، `reallocAmount="50000.00"`، `payAmount="5000.00"`، `loanAmount="50000.00"`، `repayAmount="10000.00"`، `assetValue="500000.00"`، `zakatAdvAmount="25000.00"`، `ruleVal="600000.00"`)؛ أمّا `capRef` و`allocModalRef` و`reallocRef` فتُعامل في Task 13 وفق قرار المالك؛ `UX_REVIEW.md:150-154`؛ `isBusyBudget` في `App.tsx:74` يغطي جزءاً من S08 فقط.

**جرد الأزرار المطلوب تغطيتها:** كل `POST`/`PATCH` في `screens/companies`، `screens/participants`، `screens/capital` (بما فيها `AllocationModal`)، `screens/budgets`، `screens/assets`، `screens/profits`، `screens/loans`، `screens/zakat`، `screens/admin`؛ وتبقى Task 6 وTask 8 مسؤولتين عن زر التصحيح وزر اعتماد التوزيع.  
**الملفات:**
- Modify: `frontend/src/App.tsx:74,135-208`
- Modify: `frontend/src/screens/**/*.tsx` (كل معالج `POST`/`PATCH`)
- Create: `frontend/src/hooks/useSubmitGuard.ts`
- Test: `frontend/src/App.test.tsx`

**Interfaces:**
- Consumes: دوال `apiFetch` الحالية وحالات `setErrorMsg`/`setSuccessMsg`.
- Produces: `useSubmitGuard<T extends string>()` يُرجع `{ isBusy(key: T): boolean; run(key: T, task: () => Promise<void>): Promise<void> }`؛ كل زر مالي يمرّر مفتاحاً ثابتاً ويصبح `disabled={isBusy(key)}` حتى انتهاء `task` في `finally`.

**التعديل المقترح:** صفّر قيم المبالغ فقط في `useState`، ولا تعرض قاعدة `ruleVal` قبل جلبها من الخادم. اترك مراجع القرار (`capRef`، `allocModalRef`، `reallocRef`، `splitRef`، `rebalanceRef`) كما هي في هذه المهمة؛ اشتقاقها من السنة وتعبئتها التلقائية مؤجَّل إلى Task 13 بعد قرار المالك. طبّق `useSubmitGuard` على كل أزرار الجرد أعلاه. احتفظ بإعادة جلب القوائم في Task 5 و7 و8 و9 و10.

**هل يغيّر أرقاماً موجودة؟** لا؛ يمنع فقط إرسال قيم لم يدخلها المستخدم، ويمنع تكرار الإرسال.

- [ ] **Step 1: اختبار القيم الجاهزة الفاشل**

```tsx
const cases = [
  ["S05", /مبلغ الإيداع في صندوق الشركة الأم/],
  ["S11", /مبلغ السلفة/],
  ["S12", /القيمة الأصلية للأصل/],
  ["S13", /مبلغ تسبيق الزكاة/],
] as const;

for (const [initialScreen, label] of cases) {
  render(<App initialUser={adminUser} initialToken="tok" initialScreen={initialScreen} />);
  expect(screen.getByLabelText(label)).toHaveValue("");
  expect(screen.queryByDisplayValue(/100000\.00|50000\.00|5000\.00|25000\.00|600000\.00/)).toBeNull();
}
```

- [ ] **Step 2: اختبار الضغط المكرر الفاشل**

```tsx
// PARAMETERIZED over every POST/PATCH button in the inventory above.
deferredFetch("/api/loans/", { method: "POST" });
render(<App initialUser={adminUser} initialToken="tok" initialScreen="S11" />);
const save = screen.getByRole("button", { name: /تسجيل السلفة/ });
fireEvent.click(save);
expect(save).toBeDisabled();
fireEvent.click(save);
expect(fetchCalls("/api/loans/", "POST")).toHaveLength(1);
resolveDeferred();
await waitFor(() => expect(save).toBeEnabled());
```

- [ ] **Step 3:** Run: `npx vitest run src/App.test.tsx -t "no prefilled financial defaults|submit buttons ignore double clicks"` → Expected: FAIL — القيم المعروضة ليست فارغة، والزر يبقى مفعّلاً أثناء الطلب ويُرسل مرتين.

- [ ] **Step 4:** أنشئ `useSubmitGuard` واستخدمه في كل أزرار الجرد، وصفّر حالات المبالغ فقط في `App.tsx`؛ لا تلمس مراجع القرار.

- [ ] **Step 5:** Run: `npx vitest run src/App.test.tsx && npm run build && npm run test:e2e` → Expected: PASS؛ اختبارات Task 6 وTask 8 تبقى ناجحة ولا يتغير عدد طلبات E2E.

- [ ] **Step 6:** Commit: `fix(forms): clear financial defaults and guard every submit button`.

---

## 4. أسئلة تحتاج قرار المالك

> لا تُنفَّذ البنود المرتبطة بهذه الأسئلة قبل ورود قرار صريح. تُسجَّل الإجابة في `docs/QUESTIONS.md` أولاً.

1. **هل تدخل الفرعيات غير النشطة في شرط اكتمال ميزانيات الزكاة؟**
   - الدليل: `SPLIT_PLAN.md:513` يقول إن التنفيذ لا يضع قيد `is_active`، لكن `backend/apps/zakat/services.py:115-120` يضع `is_active=True` بالفعل (منذ `5989374`)؛ و`spec.md:605-607` و`WORKFLOWS.md:143-145` يشترطان اعتماد ميزانيات «كل الشركات الفرعية». ورد في تقرير سابق أن بعض الفرعيات الخمس غير نشطة، لكن الأدلة المتاحة لا تؤكد ذلك: `docs/phase12_zakat_comparison_scenario.md:9` يحدد الفرعيات الخمس بالمعرفات 2–6، و`:21` يمنع تغيير حالة أي شركة، و`:23` يسجّل السؤال مفتوحاً؛ وقاعدة `kds_group_split_test` تُظهر أن 2–6 كلها `is_active=True`، وكذلك `backups/pre_ux_impl_backup.json`.
   - **القرار المُسجَّل من المالك:** `الشركة المؤرشفة تستثنى من اكتمال الزكاة (السلوك الحالي).` (سُجِّل نصاً في `docs/QUESTIONS.md`). لا يُغيَّر منطق الخدمة؛ يُضاف اختبار يثبت الاستبعاد وتوضيح في `spec.md`. الأثر الرقمي على بيانات المرجع الحالية لا شيء لأن الخمس المطلوبة نشطة فعلاً.

2. **هل نصاب 2027 البالغ `12,000,000` مقصود؟**
   - الدليل: `backups/pre_ux_impl_backup.json` السجل pk=8 (`nisab=12000000`, `effective_from=2027-01-01`)؛ `core/services.py:33-36` يختاره على 2027-12-31؛ `zakat/services.py:235-245` يقبله؛ لا يوجد `12000000` الثابت في كود الحساب.
   - **القرار المُسجَّل من المالك:** `نصاب 2027 يغير من الإعدادات. لا تغير الكود ولا القيمة.` (سُجِّل نصاً في `docs/QUESTIONS.md`). تُنفَّذ تحقق قراءة فقط على `kds_group_split_test` داخل معاملة تُلغى، دون تعديل القيمة أو الكود.
   - الأثر الرقمي: نعم؛ المستحق الموثق `776,878.36 د.ج` مبني على هذه القيمة، وتبقى كما هي.

3. **ماذا نفعل بالسجلات التجريبية التي تُفشل `check_effort_ratios`؟**
   - الدليل: `IMPLEMENTATION_REPORT.md:47-55`؛ `docs/phase12_zakat_comparison_scenario.md:16`؛ `royal sit` والفرعية الفارغة `''`.
   - القرار المطلوب: (أ) أرشفة/تنظيف عبر سجلات تصحيحية بأمر منك، أو (ب) الإبقاء عليها مع توثيق الفشل المتوقع.
   - الأثر الرقمي: لا يغيّر الأرقام المالية، لكنه يغيّر نتيجة أمر الفحص.

4. **هل تُصفَّر قيم نموذج S05 عند التبديل بين الإضافة/السحب/إعادة التخصيص؟**
   - الدليل: `UX_REVIEW.md:156-160` مقابل قاعدة الحفاظ على الـ126 حالة في `SPLIT_PLAN.md:8`.
   - **القرار المُسجَّل من المالك:** `نموذج رأس المال يفرغ عند التبديل بين الإضافة والسحب وإعادة التخصيص.` (سُجِّل نصاً في `docs/QUESTIONS.md`). يُصفَّر المبلغ ويُعاد المرجع والتاريخ الافتراضيان عند تبديل نوع العملية فقط؛ لا يمسّ تنقّل الشاشات ولا نافذة التخصيص.
   - الأثر الرقمي: لا، لكنه يمنع نقل مبلغ من تبويب لآخر بالخطأ.

5. **هل تُنفَّذ مقترحات `docs/PROPOSALS.md` (2FA، تنبيه قبل 1 أوت، أرشفة `pg_dump` جانبية)؟**
   - الدليل: `docs/PROPOSALS.md:9-14`؛ كلها لم تُنفَّذ.
   - القرار المطلوب: اختيار ما يُدرج في خطة منفصلة؛ لا يُضاف أي منها لهذه الخطة تلقائياً لأن `CLAUDE.md:14` يمنع الميزات غير المذكورة.
   - الأثر الرقمي: لا مباشر، لكن التنبيه المبكر قد يغيّر توقيت إعادة الضخ التلقائية.

6. **هل تُصحَّح حركات التخصيص القديمة غير المُتتبَّعة بعد منعها في Task 1؟**
   - **القرار المُسجَّل من المالك:** `لا تصحيح رجعي`.
   - الدليل: `backups/pre_ux_impl_backup.json` كل حركات `allocationmovement` بلا `participation`؛ `docs/phase12_zakat_comparison_scenario.md:9,12` يعطي مثال `30,000,000.00` مقابل `31,000,000.00` محتملة؛ الفرق المشتق `+26,098.37 د.ج` في المستحق والمتبقي.
   - الأثر الرقمي: لا تغيير في الأرقام المعتمدة؛ تبقى السجلات القديمة كما هي، ويقتصر Task 1 على منع صفوف جديدة بلا `participation_id`. أي تصحيح لاحق يحتاج قراراً جديداً صريحاً، ولا يجوز عمل `UPDATE` على السجلات 🔒.

7. **ما مصير مقترحات P3 غير المنفذة في `UX_REVIEW.md`؟**
   - الدليل: `UX_REVIEW.md:226-234,236-246,315-328,373-375`: نماذج modal/drawer، شريط مهام عاجلة، تصدير سريع في S05/S09/S10/S13، إضافة مستثمر مع ضخ أولي.
   - القرار المطلوب: إدراجها في خطة واجهة منفصلة أو إغلاقها كاقتراحات مرفوضة.
   - الأثر الرقمي: لا.

8. **هل يُعمَّم نطاق السنة والشركة على كل أقسام لوحة التحكم؟ (المهمة السابقة Task 4)**
   - الدليل: `UX_REVIEW.md:11-12`؛ `App.tsx:302-307`؛ `reports/services.py:121-127,138-185,187,219-262,318`؛ `DashboardScreen.tsx:104-165`. السنة والشركة تصلان إلى بعض الاستعلامات، لكن البطاقات وفحوص الاتساق و«بانتظار الاعتماد» تبقى على مستوى المجموعة.
   - القرار المطلوب: (أ) تمرير `fiscal_year_id` و`company_id` إلى كل استعلامات `build_dashboard()` وشريط التنبيهات، أو (ب) الإبقاء على عرض المجموعة لهذه الأقسام وتغيير العنوان فقط. لا تغيير في معادلات الحساب.
   - اختبار الخادم المقترح بعد القرار (أ): `GET /api/dashboard/?fiscal_year=2027&company_id=2` → `pending_approvals == []` وكل `consistency_checks` محصورة في الشركة `2` أو `None`.
   - اختبار الواجهة المقترح بعد القرار (أ): تغيير «نطاق العرض» إلى `2` يخفي `فرعية-6` ويجعل عدّاد «بانتظار الاعتماد» `0`.
   - الأثر الرقمي: لا يغيّر الأرقام المحفوظة، لكنه يغيّر ما يُعرض عند اختيار نطاق.

9. **ماذا نفعل بمراجع القرار الجاهزة في النماذج المالية؟ (وحَّد Task 13 وTask 21)**
   - الدليل: `App.tsx:120,131,139,147,155` فيها `splitRef="قرار-تقسيم-1"` و`rebalanceRef="قرار-جهد-1"` و`capRef="قرار-رأس-مال-1"` و`allocModalRef="قرار-تخصيص-أم-1"` و`reallocRef="قرار-تخصيص-1"`. كانت Task 13 تطلب اشتقاقها من السنة، وTask 21 تطلب تفريغها؛ تعارضٌ حُسم بتأجيل القرار، فلا تُمسّ في أي منهما الآن.
   - **القرار المُسجَّل من المالك:** `مرجع القرار يملأ تلقائياً ويمكنني تغييره.` (سُجِّل نصاً في `docs/QUESTIONS.md`). يُشتقّ المرجع الافتراضي من السنة التجارية المختارة مع الإبقاء على أي قيمة كتبها المستخدم؛ هذا يلغي الاستثناء السابق ويُدخل المراجع في نطاق Task 13.
   - الأثر الرقمي: لا يغيّر الأرقام المحفوظة، لكنه يغيّر `decision_ref` الذي يُسجَّل في `audit_log` للحركات الجديدة التي تُنشأ بالقيم الافتراضية.

---

## 5. ملحق A — ملاحظات مُستبعدة من التنفيذ مع السبب

| الملاحظة | السبب |
|---|---|
| `SPLIT_PLAN.md:485-492` خطأ `daysLeft`/E2E | أُصلح في `5ea4004`؛ Task 15 يضيف حماية فقط |
| `SPLIT_PLAN.md:494-498` تحديث الاستحقاقات بعد الاعتماد | أُصلح في `c673040`؛ الاستثناء موثق ومحفوظ في Task 8 |
| `UX_REVIEW.md:34` كشف حساب S04 | غير موجود في الكود الحالي؛ سجل تاريخي |
| `UX_REVIEW.md:143-148` خطأ 401 الإنجليزي | أُصلح في `57893ad` |
| `UX_REVIEW.md:104-109` تداخل الشريط/الجداول | أُصلح في `caec492` + `e735266`؛ تحقق المرحلة 16 عند 1280×800 و390×844 ناجح |
| `UX_REVIEW.md:132-137` تكرار صفوف الزكاة/شارة النصاب | أُصلح في `f7e2843` + `109eed3` |
| `UX_REVIEW.md:178-182` شارة بانتظار الاعتماد وفلاتر S06/S15 | أُصلح جزئياً؛ المتبقي في سؤال القرار 8 وTask 11 |
| `UX_REVIEW.md:188-193` سجل تعديلات بنود الميزانية في S08 | نُقل من Task 19 إلى ملحق C؛ اقتراح قابلية تتبع لا إصلاح مؤجل |
| حركات التخصيص القديمة بلا `participation_id` | قرار المالك: `لا تصحيح رجعي`؛ Task 1 يمنع الجديد فقط |
| `docs/PROPOSALS.md:7-8` إضافة `process_withdraw_deadlines` | الأمر موجود بالفعل؛ Task 17 يصحّح الوثيقة فقط |
| قيد عدم تنظيف المرحلة 16 في `SPLIT_PLAN.md:399-403` | انتهى بوسم `refactor-split-completed`؛ لا ينطبق على مرحلة الإصلاح هذه |

## 6. ملحق B — التسلسل المقترح للتنفيذ

1. Task 1 → 2 → 6 → 8 → 21 → 16 (الأثر المالي، حماية الإرسال، والحماية الرقمية).
2. Task 3 → 5 → 7 → 9 → 11 → 18 (المعلومات الخاطئة).
3. Task 10 → 12 → 13 → 14 → 15 → 20 → 17 (بقية الواجهة والتوثيق).
4. Task 4 وTask 19 خارج التسلسل: الأول بانتظار قرار سؤال القرار 8، والثاني منقول إلى ملحق C كاقتراح واجهة.
5. بعد كل مهمة: `pytest` كامل، `npm test`، `npm run build`، `npm run test:e2e`، `manage.py check`، وكل `check_*` مع تحقق قاعدة `kds_group_split_test`.
6. بعد كل مجموعة: commit مستقل بصيغة `fix(<domain>): <وصف عربي أو إنجليزي قصير>` حسب نظام المشروع.
7. لا يُنشأ وسم جديد قبل ورود إجابة سؤال القرار 8 وبقية الأسئلة المفتوحة، وإعادة تشغيل المرحلة 16 كاملة.

---

## 7. ملحق C — المقترحات المنقولة من المهام (لا تُنفَّذ في هذه الدفعة)

### C.1 سجل مرئي لتعديلات بنود الميزانية في S08 (المهمة السابقة Task 19)

- **المصدر:** `UX_REVIEW.md:36,354`؛ `fdbbf79` أضاف نسبة الفرق فقط في `BudgetDetailScreen.tsx:228-234`.
- **الاقتراح:** عرض جدول صغير محلي بأسطر «الند: القديم ← الجديد» داخل S08 قبل الحفظ، دون تخزين جديد وتعديل في `audit_log`.
- **الواجهة المقترحة:** `BudgetDetailScreen.tsx:228-234` و`frontend/src/App.test.tsx`.
- **اختبار مقترح لو أُذن لاحقاً:** غيّر بنداً من `900000.00` إلى `750000.00`، ثم `expect(screen.getByText(/900,000.00 د.ج → 750,000.00 د.ج/)).toBeInTheDocument()`.
- **السبب في نقله:** تحسين قابلية تتبع مقترح، وليس عيباً مالياً مؤجلاً؛ يخضع لقاعدة «لا تضف ميزات غير مذكورة» في `CLAUDE.md:14`.

### C.2 مقترحات P3 الأخرى

- `UX_REVIEW.md:226-234,236-246,315-328,373-375`: نماذج modal/drawer، شريط مهام عاجلة، تصدير سريع في S05/S09/S10/S13، إضافة مستثمر مع ضخ أولي.
- `docs/PROPOSALS.md:9-14`: 2FA، تنبيه قبل 1 أوت، أرشفة `pg_dump` جانبية.
- كلها تبقى هنا أو عند سؤال القرار 5؛ لا يُضاف أي منها إلى التنفيذ بدون قرار صريح.
