# CLAUDE.md — تعليمات وكيل البرمجة لمشروع GROUP KDS

## هوية المشروع
نظام إداري ومالي لإدارة مجموعة شركات (شركة أم حاضنة لرأس مال مجمّع + شركات فرعية)، والمستثمرين وشركاء الجهد، والميزانيات، والأرباح والخسائر، والاستحقاقات، والزكاة. الواجهة **عربية فقط RTL**.

## الوثائق (اقرأها قبل أي عمل)
| الملف | يحتوي |
|---|---|
| `spec.md` | **المرجع الأعلى** للقواعد |
| `DATA_MODEL.md` | الجداول والقيود |
| `CALCULATIONS.md` | المعادلات والاختبارات الرقمية (تُنسخ كما هي كاختبارات وحدة) |
| `WORKFLOWS.md` | مسارات العمل |
| `UI.md` | الشاشات |
| `SETTINGS.md` | الإعدادات في `rule_set` |
| `GLOSSARY.md` | المصطلحات |
| `PHASES.md` | خطة التنفيذ وأوامر كل مرحلة |

عند التعارض: `spec.md` ثم `DATA_MODEL.md` ثم `CALCULATIONS.md` ثم الباقي. **إذا وجدت تعارضاً أو فراغاً فتوقف واسأل، ولا تخمّن.**

## التقنية
Django + Django REST Framework + PostgreSQL. الأسماء بالإنجليزية في الكود وقاعدة البيانات. الواجهة: React + TypeScript (RTL) ما لم يُقرر المالك غير ذلك. اختبارات: `pytest` + `pytest-django`.

## قواعد حديدية (لا استثناء)
1. **المال `Decimal` فقط**، `Decimal(18,2)`؛ النسب `Decimal(12,8)`. ممنوع `float` في أي مكان.
2. **لا تقريب في الخطوات الوسيطة**: يُقرَّب مرة واحدة في النهاية (`ROUND_HALF_UP`)، والتوزيع يستعمل «التقريب الموزَّع» (الفرق على أكبر نصيب، والتعادل لأصغر `participation_id`).
3. **السجلات المعلَّمة 🔒 إلحاقية**: لا `UPDATE` ولا `DELETE`، بفرض في الخدمة **وبمشغّلات PostgreSQL**. التصحيح بسجل عكسي أو نسخة جديدة.
4. **لا حذف فعلي** لأي سجل مالي. الشركات والأشخاص: `is_active` + `archived_at`.
5. **كل عملية رأسمالية في معاملة واحدة**، وقاعدة التوازن `Σ allocation = Σ capital` تُفحص داخلها وتُرفض العملية كاملة إن انكسرت.
6. **كل عملية مالية تكتب `audit_log` في المعاملة نفسها** (قديم/جديد، سبب، `decision_ref`، `effective_on`، `entered_at`).
7. **لا قيم رقمية مكتوبة في الكود** (نسبة الزكاة، النصاب، نسب المنح، المواعيد…): كلها من `rule_set` مع حفظ `rule_set_version` في كل حساب.
8. **الاعتماد يقفل السجل.** لا تعديل بعد `approved`؛ التغيير بنسخة تصحيحية. ممنوع إضافة دورة إقفال منفصلة.
9. **العمليات القابلة للإعادة idempotent** (`idempotency_key`): التوزيع، الاستحقاق، مهمة إعادة الضخ التلقائية.
10. **الحسابات في طبقة خدمات نقية** (`services/` أو `calc/`) بلا اعتماد على HTTP أو ORM حيثما أمكن، لتُختبر مباشرة بأرقام `CALCULATIONS.md`.
11. admin **واحد** فقط. قاعدة «من أنشأ أو عدّل لا يعتمد» تسري على شريك الجهد لا على admin.
12. لا بيع أصول، لا دفعات زكاة، لا تتبع دفع منح، لا فوائد على السلف، لا مستثمرون كمستخدمين: خارج النطاق.
13. لا تُنشئ سلفة تلقائياً من أي عملية. السلف وإعادة التخصيص منفصلتان تماماً.
14. لا تضف ميزات غير مذكورة. اقتراحاتك تُكتب في `docs/PROPOSALS.md` وليس في الكود.

## بنية المشروع المقترحة
```
backend/
  config/            # إعدادات Django
  apps/
    core/            # fiscal_year, rule_set, audit_log, base models
    companies/       # company, company_split, person, participation, effort_assignment
    capital/         # operations, movements, allocation
    budgets/         # budget, lines, results, grants
    assets/          # asset, depreciation
    distributions/   # distribution, entitlement, choice, payment
    loans/           # intercompany_loan, repayment
    zakat/
    reports/
    imports/
  calc/              # حسابات نقية: rounding, time_weight, daily_split, depreciation, zakat
  tests/
frontend/
docs/
```

## أسلوب العمل
- **اختبارات أولاً (TDD):** اكتب الاختبار من `CALCULATIONS.md` (T00–T17) قبل التنفيذ. لا ينتهي أي عمل حسابي قبل نجاح اختباره بالرقم الدقيق.
- مرحلة واحدة في كل مرة حسب `PHASES.md`. لا تبدأ مرحلة قبل نجاح معيار الإنجاز للتي قبلها.
- التغييرات صغيرة، وكل مرحلة تنتهي بـcommit واضح: `phase-N: وصف`.
- الهجرات (migrations) مرتبة وقابلة للتشغيل من الصفر. المشغّلات تُكتب داخل هجرات `RunSQL`.
- أنهِ كل مرحلة بتشغيل: `pytest` كاملاً + `python manage.py check` + أوامر `check_*` المتاحة.
- لا تعتمد النجاح بلا تشغيل فعلي؛ اعرض مخرجات الأوامر.

## الأوامر
```
python manage.py migrate
python manage.py test_or_pytest      # استعمل: pytest
python manage.py check_capital_balance
python manage.py check_effort_ratios
python manage.py check_budget_equation
python manage.py check_distribution_sum
python manage.py check_entitlement_limits
python manage.py check_approver_separation
```

## الواجهة
عربية فقط، RTL، لا نصوص إنجليزية ظاهرة للمستخدم. ارجع إلى `UI.md` للشاشات و`GLOSSARY.md` للمصطلحات الموحدة. كل عملية مالية تعرض ملخص الأثر قبل التأكيد، ورسائل الرفض عربية.

## ما يجب فعله عند الشك
1. ابحث في الوثائق (`GLOSSARY.md` ثم `spec.md`).
2. إن لم تجد: توقف واكتب السؤال في `docs/QUESTIONS.md` وانتظر المالك.
3. لا تحسم قراراً مالياً بنفسك أبداً.
