# أمر تسليم مهمة فصل شاشات النظام (المراحل 11 إلى 16)

المهمة: إكمال خطة فصل شاشات النظام الموضحة في ملف `SPLIT_PLAN.md` ابتداءً من **المرحلة 11** وحتى **المرحلة 16**، مع الالتزام الحرفي بكافة القيود الصارمة التالية.

---

## 1. أين بدأنا وأين وصلنا الآن
- **المستودع والفرع:** `c:\Users\Admin\Desktop\invest` — الفرع الحالي: `feat/time-weight-and-parent-allocation` (حالة `git status` نظيفة).
- **أصل المشكلة:** كان ملف `frontend/src/App.tsx` يتجاوز 5,286 سطراً، وقد تم تقليصه حتى الآن إلى **2,213 سطراً**.
- **المرجع المسجّل في المرحلة 0:**
  - `backups/pre_ux_impl_backup.json` (بيانات الاختبار المرجعية)
  - `backups/phase0_api_reference.json` (ردود الـ API الحسابية المرجعية)
  - `backups/phase0_ui_screens_and_payloads_reference.json` (لقطات الشاشات والـ 29 payload)
  - `docs/phase0_reference_checksums.json` (بصمات SHA-256)
  - وسم Git المرجعي: `baseline-before-split` (`16a0a13`).
- **المراحل المنجزة والمعتمدة (Commits جاهزة — لا تعدّلها ولا تعد تنفيذها):**
  - `5ea4004`: إصلاح `frontend/e2e/flow.spec.ts`
  - `c673040`: إصلاح الملاحظة 9 (تحديث الاستحقاقات تلقائياً بعد اعتماد التوزيع في S09)
  - `d8989e7`: المرحلة 1 — استخراج `ScreenKey` و `NavGroup` و `NAV_GROUPS` إلى `frontend/src/types/index.ts`
  - `58a4f3e`: المرحلة 2 — استخراج `Sidebar.tsx` و `TopBar.tsx` و `NotificationsPopover.tsx`
  - `833efa8`: المرحلة 3 — استخراج `LoginScreen.tsx` (`S01`)
  - `d3ca587`: المرحلة 4 — استخراج `DashboardScreen.tsx` (`S02`)
  - `c83b560`: المرحلة 5 — استخراج `CompaniesScreen.tsx` (`S03`)
  - `a6e7578`: المرحلة 6 — استخراج `ParticipantsScreen.tsx` (`S04`)
  - `7a0da68`: المرحلة 7 — استخراج `CapitalScreen.tsx` (`S05`) و `AllocationModal.tsx`
  - `8bfe41f`: المرحلة 8 — استخراج `BudgetsScreen.tsx` و `BudgetDetailScreen.tsx` (`S06`, `S07`, `S08`)
  - `a065c96`: المرحلة 9 — استخراج `DistributionsScreen.tsx` (`S09`) و `EntitlementsScreen.tsx` (`S10`)
  - `e365df3`: المرحلة 10 — استخراج `LoansScreen.tsx` (`S11`)

---

## 2. ما هو مطلوب منك الآن (المراحل المتبقية: 11 إلى 16)
اقرأ `SPLIT_PLAN.md` كاملاً أولاً، ثم نفّذ المراحل التالية **بالتتابع** (مرحلة بمرحلة، ولا تنتقل لمرحلة إلا بعد نجاح التي قبلها وتوثيقها في commit مستقل):
- **المرحلة 11:** استخراج `AssetsScreen.tsx` (`S12` — `frontend/src/screens/assets/AssetsScreen.tsx`) مع إبقاء معاينة الاهتلاك المباشرة داخل JSX حرفياً.
- **المرحلة 12:** استخراج `ZakatScreen.tsx` (`S13` — `frontend/src/screens/zakat/ZakatScreen.tsx`).
- **المرحلة 13:** استخراج `ReportsScreen.tsx` (`S14` — `frontend/src/screens/reports/ReportsScreen.tsx` مع نقل `REPORT_OPTIONS`).
- **المرحلة 14:** استخراج `AuditLogScreen.tsx` (`S15` — `frontend/src/screens/audit/AuditLogScreen.tsx`).
- **المرحلة 15:** استخراج شاشات الإدارة (`S16`, `S17` والمستخدمون) إلى:
  - `frontend/src/screens/admin/AdminSettingsScreen.tsx`
  - `frontend/src/screens/admin/AdminImportScreen.tsx`
  - `frontend/src/screens/admin/AdminUsersScreen.tsx`
- **المرحلة 16:** التحقق الشامل النهائي بعد اكتمال الفصل.

---

## 3. القيود الصارمة (إلزامية في كل مرحلة)
1. **النقل الحرفي:** انقل الـ JSX ومعالجات الأحداث حرفياً (نفس العناصر، الترتيب، الفئات، المعرّفات `id`، النصوص، الشروط، وترتيب طلبات الـ API وإعادة الجلب بعد الحفظ).
2. **الحالات والمشتقات في `App.tsx`:** تبقى جميع الـ `useState` (126 حالة) والـ `useEffect` (الـ 4 خطافات، **بما فيها المستمع المكرر `kds-auth-expired` دون حذفه**) والمشتقات في جسم `App` والدوال المشتركة داخل `App.tsx`، وتُمرر عبر **Typed Props** دون إضافة `any` جديد إلا حيث كان موجوداً.
3. **لا تغيير خارج النطاق:** لا تعدّل الحسابات ولا `backend/` ولا الاختبارات، ولا تُصلح أي ملاحظة أو خطأ تكتشفه (سجّله فقط في التقرير).
4. **عزل قاعدة الاختبار:** أي `flush` أو `loaddata` أو اختبار متصفح يجب أن يعمل **حصراً** على قاعدة PostgreSQL المنفصلة `kds_group_split_test` (تحقق دائماً من `SELECT current_database() == 'kds_group_split_test'`) ولا تمس قاعدة التطوير `kds_group`.
5. **بروتوكول التحقق لكل مرحلة (قبل النقل وبعد النقل):**
   - قبل النقل: أعد ضبط `kds_group_split_test` من `backups/pre_ux_impl_backup.json`، نفّذ سيناريو عمليات الشاشة من الواجهة وسجل الـ payloads المرسلة فعلياً والنتائج وفحوصات الاتساق (`check_*`).
   - بعد النقل: أعد ضبط `kds_group_split_test` وأعد نفس السيناريو وتأكد من التطابق 100%.
   - شغّل كافة الاختبارات: `frontend` (`npm test` + `npm run build` + `npm run test:e2e` + استعادة `frontend/tsconfig.tsbuildinfo`), و `backend` (`POSTGRES_DB=kds_group_split_test python -m pytest`), ومقارنة المرجع الكامل (بتاريخ مثبت `2026-11-27T12:00:00Z`), وفحص المتصفح بدور المدير (`admin`) وشريك الجهد (`karim_partner`) على حاسوب (`1280x800`) وهاتف (`390x844`).
   - اعمل commit مستقلاً لكل مرحلة وتأكد أن `git status` نظيف تماماً (يُمنع `git reset --hard`؛ استخدم `git revert` فقط عند الحاجة).
6. **قاعدة التوقف:** توقف فوراً دون commit للمرحلة الجارية إذا فشل أي اختبار، أو ظهر أي فرق مع المرجع أو بين قبل/بعد النقل، أو تعذر فحص مطلوب، أو احتجت تعديلاً خارج النطاق.
