# نظام الإدارة المالية والإدارية لمجموعة الشركات — GROUP KDS

نظام إداري ومالي متكامل لإدارة مجموعة شركات (**شركة أم حاضنة لرأس المال المجمّع + شركات فرعية**)، والمستثمرين وشركاء الجهد، والميزانيات السنوية، وتوزيع الأرباح والخسائر اليومي والمرجّح زمنياً، والاستحقاقات والمدفوعات، والزكاة، وسجل التدقيق الإلحاقي (`append-only`). الواجهة الأمامية **عربية فقط (RTL)**.

---

## 1. المعمارية والتقنيات

| المكوّن | التقنية |
|---|---|
| **الواجهة الخلفية (Backend)** | Python 3.12+ / Django 6.1 / Django REST Framework / SimpleJWT |
| **قاعدة البيانات** | PostgreSQL 16 (مع مشغّلات `BEFORE UPDATE OR DELETE` لحماية الجداول الإلحاقية 🔒) |
| **محرك الحسابات (`backend/calc/`)** | دوال `Decimal` نقية 100% (`Decimal(18,2)` للمال، `Decimal(12,8)` للنسب، تقريب `ROUND_HALF_UP` وتوزيع الباقي على أكبر نصيب) |
| **الواجهة الأمامية (Frontend)** | React 19 + TypeScript + Vite (عربية بالكامل `dir="rtl"`) |
| **التقارير والتصدير** | 13 تقريراً بـ 6 فلاتر مع تصدير Excel (`.xlsx` RTL) وPDF (`.pdf` بخط عربي TrueType عبر `reportlab` + `arabic-reshaper` + `python-bidi`) |
| **الاختبارات** | `pytest` + `pytest-django` (75 اختبار خلفية) + `Vitest` (7 اختبارات مكونات) + `Playwright` (اختبار E2E شامل) |

---

## 2. التشغيل المحلي (Development Setup)

### أ. تشغيل قاعدة بيانات PostgreSQL عبر Docker

```bash
docker compose up -d
```
> تعمل حاوية `kds_postgres` على المنفذ المحلي `127.0.0.1:5433` (لتجنب التعارض مع أي خدمة PostgreSQL محلية على المنفذ `5432`).

### ب. إعداد وتشغيل الواجهة الخلفية (Django)

```bash
# تثبيت الحزم
pip install -e ".[dev]"

# تطبيق الهجرات ومشغّلات PostgreSQL وتحميل البنود والإعدادات الافتراضية
python backend/manage.py migrate

# فحص إعدادات Django
python backend/manage.py check

# استيراد بيانات الترحيل النموذجية من سنة 2025 (اختياري)
python backend/manage.py import_migration_2025 docs/samples/migration_2025_sample.json

# تشغيل خادم التطوير
python backend/manage.py runserver 127.0.0.1:8000
```

### ج. إعداد وتشغيل الواجهة الأمامية (React + Vite)

```bash
cd frontend
npm install
npm run dev
```

---

## 3. تشغيل الاختبارات وأوامر فحص الاتساق الستة

### أ. الاختبارات الآلية

```bash
# اختبارات الواجهة الخلفية ومحرك الحسابات (T00–T17 + المراحل 0–15)
python -m pytest -v

# فحص جودة وتنسيق الشيفرة
python -m ruff check backend

# اختبارات مكونات الواجهة الأمامية
cd frontend && npm test

# اختبار التدفق الكامل عبر المتصفح (Playwright E2E)
cd frontend && npm run test:e2e
```

### ب. أوامر فحص الاتساق الدورية (`check_*`)

يوفّر النظام 6 أوامر إدارة للتحقق من الثوابت المحاسبية والمالية (تُشغَّل أيضاً تلقائياً وتُعرض في لوحة المتابعة S02):

```bash
python backend/manage.py check_capital_balance      # توازن رأس المال المجمّع والتخصيصات (Σ capital == Σ allocation)
python backend/manage.py check_effort_ratios        # مجموع نسب شركاء الجهد = 100% يومياً لكل شركة فرعية
python backend/manage.py check_budget_equation      # معادلة توازن الميزانية والمنح والنتيجة الصافية
python backend/manage.py check_distribution_sum     # مجموع أنصبة التوزيع يساوي النتيجة الصافية بالضبط
python backend/manage.py check_entitlement_limits   # مجموع المدفوعات وإعادة الضخ لا يتجاوز قيمة الاستحقاق
python backend/manage.py check_approver_separation  # فصل صلاحيات الاعتماد (شريك الجهد لا يعتمد والمعتمد هو admin فقط)
```

---

## 4. النشر في بيئة الإنتاج (Production Deployment)

1. **متغيرات البيئة الأساسية:**
   - `DJANGO_SETTINGS_MODULE=config.settings.base` (أو ملف إعدادات إنتاج مخصص يرث من `base.py` مع `DEBUG=False`).
   - `DJANGO_SECRET_KEY`: مفتاح سري عشوائي طويل وآمن.
   - `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT`.
2. **بناء الواجهة الأمامية:**
   ```bash
   cd frontend && npm run build
   ```
   يُقدَّم مجلد `frontend/dist/` عبر Nginx مع توجيه طلبات `/api/` إلى خادم Gunicorn/Uvicorn المشغِّل لتطبيق Django.
3. **المهمة اليومية المجدولة (`cron` / `systemd timer`):**
   لتنفيذ إعادة الضخ التلقائية للأرباح غير المسحوبة بعد حلول آخر موعد للسحب (`1 أوت` أو بعد مهلة الـ 30 يوماً) وتشغيل الفحوصات الدورية:
   ```bash
   # يومياً الساعة 00:05 بتوقيت الجزائر (Africa/Algiers)
   5 0 * * * /usr/bin/python /path/to/backend/manage.py shell -c "from datetime import date; from apps.distributions.services import process_withdraw_deadlines; process_withdraw_deadlines(as_of=date.today())"
   10 0 * * * /usr/bin/python /path/to/backend/manage.py check_capital_balance && /usr/bin/python /path/to/backend/manage.py check_effort_ratios && /usr/bin/python /path/to/backend/manage.py check_budget_equation && /usr/bin/python /path/to/backend/manage.py check_distribution_sum && /usr/bin/python /path/to/backend/manage.py check_entitlement_limits && /usr/bin/python /path/to/backend/manage.py check_approver_separation
   ```

---

## 5. النسخ الاحتياطي والاستعادة لقاعدة بيانات PostgreSQL

بما أن السجلات المالية والتاريخية في النظام إلحاقية (`append-only`) ومحمية بمشغّلات قاعدة البيانات، يجب أخذ نسخ احتياطية يومية كاملة بصيغة PostgreSQL Custom Format (`-Fc`) مع حفظها في موقع خارجي مشفّر:

### أ. أخذ نسخة احتياطية (Backup)

```bash
# عبر حاوية Docker
docker exec -t kds_postgres pg_dump -U kds_user -d kds_group -Fc > backups/kds_group_$(date +%Y%m%d_%H%M%S).dump

# أو مباشرة عبر pg_dump على الخادم
PGPASSWORD="$POSTGRES_PASSWORD" pg_dump -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f "backups/kds_group_$(date +%Y%m%d_%H%M%S).dump"
```

### ب. استعادة نسخة احتياطية (Restore) واختبار سلامتها

```bash
# استعادة النسخة في قاعدة بيانات نظيفة
docker exec -i kds_postgres pg_restore -U kds_user -d kds_group --clean --if-exists < backups/kds_group_YYYYMMDD_HHMMSS.dump

# التحقق الفوري بعد الاستعادة بتشغيل أوامر الفحص الستة
python backend/manage.py check_capital_balance
python backend/manage.py check_effort_ratios
python backend/manage.py check_budget_equation
python backend/manage.py check_distribution_sum
python backend/manage.py check_entitlement_limits
python backend/manage.py check_approver_separation
```

---

## 6. قائمة المخاطر المتبقية وضوابط التخفيف (Residual Risks)

| # | الخطر المتبقي | الأثر المحتمل | ضابط التخفيف الموصى به |
|---|---|---|---|
| 1 | **تركّز الصلاحيات في حساب `admin` الواحد** (تصميم مقصود حسب المواصفات §18) | أي اختراق لبيانات دخول `admin` يتيح اعتماد الميزانيات والحركات الرأسمالية وتغيير الإعدادات | استخدام كلمة مرور قوية، تقييد الوصول بالشبكة الخاصة (VPN/IP allowlist)، والمراجعة الدورية لتقرير سجل التدقيق الإلحاقي (`audit_log` المحمي بمشغّل قاعدة البيانات ضد المسح والتعديل). |
| 2 | **نسيان إدخال قيمة النصاب السنوي (`nisab`) في `rule_set`** | بقاء حسابات الزكاة في حالة «مسودة ناقصة» (`draft_incomplete`) ومنع اعتمادها | يعرض النظام تنبيهاً صريحاً في لوحة المتابعة وشاشة الزكاة ويرفض الاعتماد حتى يُدخل `admin` قيمة النصاب الرسمية للسنة التجارية. |
| 3 | **استحقاق شريك جهد فقط (`effort_only`) غير مسحوب حتى حلول موعد إعادة الضخ التلقائية** | شريك الجهد فقط لا يملك حساب مساهمة مالية في رأس المال المجمّع، فتتوقف إعادة الضخ التلقائية إن وُجد له رصيد غير مسحوب除非 يُحوَّل نوع مشاركته إلى `effort_and_money` أو يُسدَّد نقداً قبل الموعد | مراجعة بطاقة التنبيهات في لوحة المتابعة قبل 1 أوت لتسديد مستحقات شركاء الجهد الصرف أو تحويل مشاركة من يرغب بالاستثمار المالي إلى `effort_and_money`. |
| 4 | **العمليات النقدية التي تتم خارج النظام** (إخراج الزكاة الفعلي، صرف المنح، نقل السيولة الفعلي بين الفرعيات عند إعادة التخصيص، أو بيع الأصول) | اختلاف الرصيد البنكي الفعلي في الفرعية عن الأرصدة الدفترية إن لم يحدّث شريك الجهد بنود السيولة في الميزانية | الالتزام بمطابقة كشوف الحسابات البنكية والخزينة مع شاشة المطابقة (S08) قبل تقديم ميزانية الفرعية للاعتماد. |
| 5 | **توقف مشغّل المهام اليومية (`cron`) في الخادم** | تأخر تنفيذ `process_withdraw_deadlines` في يوم 1 أوت | الدالة `process_withdraw_deadlines(as_of=...)` مصممة لتكون **idempotent** وتعتمد على تاريخ السريان (1 جانفي من السنة التالية) بغض النظر عن يوم التشغيل الفعلي. |
