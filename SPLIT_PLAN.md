# خطة دراسة وفصل شاشات النظام المالي المجمّع (GROUP KDS) — النسخة المعتمدة المحدّثة
**الملف المستهدف:** `frontend/src/App.tsx` (5,286 سطراً)  
**المرجع:** `spec.md`، `UI.md`، `CALCULATIONS.md`، `GLOSSARY.md`  
**قرارات المالك المعتمدة:**
1. **نمط تمرير البيانات:** خصائص صريحة محددة بالأنواع (**Typed Props**).
2. **هيكل المجلدات:** تجميع الشاشات المترابطة وظيفياً داخل مجلدات فرعية متخصصة (`budgets`, `profits`, `admin`).
3. **الأخطاء والملاحظات:** تُؤجل إلى مرحلة تنقيح مستقلة بعد اكتمال الفصل واعتماد تطابق السلوك.
4. **سلامة الحالة والتأثيرات:** إبقاء جميع حالات `useState` (وعددها الدقيق **126 حالة**) وجميع خطافات `useEffect` (وعددها **4 خطافات**) في `App.tsx` كما هي لحفظ سلوك بقاء القيم عند التنقل بين الشاشات وثبات توقيت وعدد طلبات الـ API.
5. **الحسابات المشتقة:** الحسابات المشتقة الموجودة في جسم `App` تبقى في جسم `App.tsx` وتُمرَّر كـ Props، والحسابات الموجودة داخل JSX تنتقل مع شاشتها حرفياً دون إعادة كتابة.
6. **عزل قاعدة بيانات الاختبار:** إعادة ضبط البيانات تتم حصراً على قاعدة PostgreSQL منفصلة للاختبار فقط (`kds_group_split_test`) مع التحقق البرمجي من اسم القاعدة المتصلة (`SELECT current_database()`) قبل أي `flush`، ويُمنع المساس بقاعدة التطوير الحالية (`kds_group`).
7. **تثبيت التاريخ:** يُثبَّت تاريخ اليوم أثناء الاختبار والمقارنة المرجعية في الواجهة والخادم دون تعديل كود النظام.
8. **ضوابط Git:** التأكد من نظافة `git status` على الملفات المتتبعة، واستعمال **`git revert`** حصراً للتراجع، مع حظر `git reset --hard`.

---

## 1. ملخص الدراسة والتحليل الفني للنظام الحالي

### 1.1 التقنية وطريقة التشغيل وعلاقة الملف بالمنظومة
- **الواجهة الأمامية (Frontend):**
  - مبنية على **React 19** و **TypeScript 5.7** باستخدام **Vite 6**، باتجاه `dir="rtl"` وواجهة عربية 100%.
  - التوجيه داخلي بالكامل عبر الحالة `const [screen, setScreen] = useState<ScreenKey>(initialScreen)` في المكون الجذر `App`.
  - التنسيقات في ملف `frontend/src/styles.css` (890 سطراً) مستورد في `frontend/src/main.tsx`.
- **الاختبارات:**
  - اختبارات المكونات والوحدات (Frontend): **Vitest 3** و `@testing-library/react 16.2` في `frontend/src/App.test.tsx` (7 اختبارات).
  - اختبارات التدفق الشامل (E2E): **Playwright** في `frontend/e2e/flow.spec.ts`.
  - اختبارات الخادم والحسابات (Backend): **pytest + pytest-django** في `backend/tests/` (84 اختباراً).
- **الخلفية وقواعد البيانات (Backend):**
  - **Django + Django REST Framework + PostgreSQL**، وتقرأ إعدادات القاعدة من متغير البيئة `POSTGRES_DB` (الافتراضي `kds_group` على المنفذ `5433`).
- **علاقة `App.tsx` ببقية ملفات الواجهة:**
  - `main.tsx`: يستورد `App` ويعرضه داخل `<React.StrictMode>`.
  - `App.test.tsx`: يختبر `App` مباشرة عبر تمرير الخصائص `initialUser` و `initialToken` و `initialScreen`.
  - `api.ts`: يقدّم `apiFetch` و `apiDownloadBlob` وواجهة `AuthUser`؛ ويُطلق الحدث `window.dispatchEvent(new Event("kds-auth-expired"))` عند تلقي 401.
  - `components/SharedComponents.tsx`: يقدّم المكونات المشتركة الثمانية المعتمدة في `UI.md` (`MoneyInput`, `PercentInput`, `StatusBadge`, `ImpactSummary`, `BalanceCheck`, `Timeline`, `DecisionRef`, `ReasonDialog`) ودالتي التنسيق `formatDzd` و `formatRatioPercent`.

---

## 2. حصر الشاشات والنوافذ المنبثقة وأرقام أسطرها في الكود الحالي

| المعرّف | اسم الشاشة / النافذة | نوعها | نطاق الأسطر في `App.tsx` | عدد الأسطر | التبويب / الموضع |
|:---:|:---|:---:|:---:|:---:|:---|
| **—** | هيكل التنقل والإطار العام (Sidebar + TopBar) | Layout Shell | 577 – 716 | 140 | دائم في كافة الشاشات بعد الدخول |
| **P-Notif** | نافذة المعاملات المعلقة بانتظار الاعتماد | نافذة منبثقة (Popover) | 718 – 767 | 50 | زر TopBar `notif-trigger-btn` |
| **S01** | تسجيل الدخول | شاشة مستقلة | 460 – 506 | 47 | تظهر عندما `!user` |
| **S02** | لوحة المتابعة التنفيذية | شاشة | 781 – 1054 | 274 | قائمة: 1. الرئيسية |
| **P-Check** | تفاصيل فحوصات الاتساق الدورية الستة | قسم قابل للطي (Collapse) | 1030 – 1052 | 23 | داخل شاشة S02 |
| **S03** | الشركات (الأم، الفرعيات، تقسيم الجهد/المال) | شاشة | 1056 – 1378 | 323 | قائمة: 2. الهيكل ورأس المال |
| **S04** | المشاركون (المستثمرون وشركاء الجهد وتوازن 100%) | شاشة | 1380 – 1721 | 342 | قائمة: 2. الهيكل ورأس المال |
| **S05** | رأس المال والحركات الرأسمالية والوزن الزمني | شاشة | 1723 – 2430 | 708 | قائمة: 2. الهيكل ورأس المال |
| **P-Alloc** | نافذة تخصيص رأس المال للفرعيات من صندوق الأم | نافذة مشروطة (Modal) | 1771 – 1965 | 195 | داخل S05 بعد الإيداع أو بزر تخصيص |
| **S06** | قائمة الميزانيات الختامية وإنشاؤها | شاشة | 2447 – 2601 | 155 | قائمة: 3. الدورة المالية (`!selectedBudget`) |
| **S07** | محرر الميزانية الختامية (العمودان المتوازيان) | شاشة فرعية تفصيلية | 2602 – 2761 + 2869 – 3023 | 315 | تظهر عند اختيار ميزانية (`selectedBudget`) |
| **S08** | شاشة مطابقة الميزانية ومراجعة الفروق (admin) | بطاقة مدمجة للمطابقة | 2763 – 2795 | 33 | أعلى محرر S07 عندما `status === "submitted"` |
| **P-Corr** | نافذة طلب سبب النسخة التصحيحية للميزانية | نافذة حوارية مشروطة | 2832 – 2867 | 36 | تفتح بزر إصدار نسخة تصحيحية في S07 |
| **S09** | النتائج والتوزيعات ومقاطع الحساب اليومي | شاشة (تبويب أ) | 3049 – 3221 | 173 | قائمة: الأرباح والاستحقاقات (`distributions`) |
| **S10** | الاستحقاقات والمدفوعات وخيارات الشركاء | شاشة (تبويب ب) | 3226 – 3522 | 297 | قائمة: الأرباح والاستحقاقات (`entitlements`) |
| **P-Rev** | نافذة طلب سبب عكس الدفعة النقدية | نافذة حوارية مشروطة | 3436 – 3465 | 30 | تفتح بزر عكس دفعة في S10 |
| **S11** | السلف بين الفرعيات وإعادة تخصيص رأس المال | شاشة (تبويبان) | 3524 – 3862 | 339 | قائمة: 3. الدورة المالية |
| **S12** | الأصول والاهتلاكات الثابتة | شاشة | 3864 – 4153 | 290 | قائمة: 3. الدورة المالية |
| **P-Sched** | جدول الاهتلاك السنوي للأصل المختار | لوحة تفصيلية مشروطة | 4029 – 4073 | 45 | تفتح بزر عرض الجدول في S12 |
| **S13** | وحدة الزكاة الشرعية وتفصيل أوعية الشركاء | شاشة | 4155 – 4455 | 301 | قائمة: 3. الدورة المالية |
| **S14** | مركز التقارير الـ 13 المعتمدة والتصدير | شاشة | 4457 – 4669 | 213 | قائمة: 4. التقارير والإدارة |
| **S15** | سجل التدقيق الإلحاقي | شاشة | 4671 – 4879 | 209 | قائمة: 4. التقارير والإدارة |
| **P-Diff** | عارض مقارنة التغييرات الموثقة جنباً إلى جنب | لوحة مقارنة تفصيلية | 4721 – 4796 | 76 | تفتح بزر مقارنة التغييرات في S15 |
| **S16** | إعدادات النظام وإصدارات القواعد المعتمدة | شاشة (تبويب أ) | 4910 – 5035 | 126 | قائمة: إدارة النظام (`settings`) |
| **S17** | السنوات التجارية والاستيراد والترحيل من 2025 | شاشة (تبويب ب) | 5038 – 5169 | 132 | قائمة: إدارة النظام (`import`) |
| **P3-03** | إدارة حسابات شركاء الجهد | شاشة (تبويب ج) | 5171 – 5278 | 108 | قائمة: إدارة النظام (`users`) |

---

## 3. الجدول الكامل لجميع حالات `useState` المستخرج آلياً من الكود (126 حالة)

تم استخراج جميع استدعاءات `useState` آلياً من `frontend/src/App.tsx` (من السطر 120 إلى السطر 283)، وعددها الإجمالي الدقيق **126 حالة**.  
جميع هذه الحالات الـ 126 تبقى معرّفة في `App.tsx` وتُمرَّر كـ **Typed Props** للشاشات المعنية، مما يحفظ قيمها عند التنقل بين الشاشات تماماً كما في السلوك الحالي:

| # | السطر | متغير الحالة ودالة التحديث | القيمة الابتدائية والنوع | الشاشة / المكون المستهلك | مكان البقاء | هل تبقى قيمتها عند التنقل بين الشاشات؟ |
|:---:|:---:|:---|:---|:---:|:---:|:---|
| 1 | 120 | `[user, setUser]` | `useState<AuthUser \| null>(initialUser)` | عام / كافة الشاشات | `App.tsx` | نعم |
| 2 | 121 | `[token, setToken]` | `useState<string \| null>(initialToken)` | عام / كافة طلبات الـ API | `App.tsx` | نعم |
| 3 | 122 | `[screen, setScreen]` | `useState<ScreenKey>(initialScreen)` | عام / التوجيه والشريط الجانبي | `App.tsx` | نعم (يتغير عند اختيار شاشة) |
| 4 | 123 | `[errorMsg, setErrorMsg]` | `useState<string>("")` | عام / شريط التنبيهات | `App.tsx` | نعم (يُصفّر عند النقر بالقائمة الجانبية عبر `clearMessages`) |
| 5 | 124 | `[successMsg, setSuccessMsg]` | `useState<string>("")` | عام / شريط التنبيهات | `App.tsx` | نعم (يُصفّر عند النقر بالقائمة الجانبية عبر `clearMessages`) |
| 6 | 127 | `[globalFyLabel, setGlobalFyLabel]` | `useState<string>("2026")` | TopBar / S02 / S05 | `App.tsx` | نعم |
| 7 | 128 | `[globalSubId, setGlobalSubId]` | `useState<string>("all")` | TopBar / S02 | `App.tsx` | نعم |
| 8 | 129 | `[showNotifPanel, setShowNotifPanel]` | `useState<boolean>(false)` | TopBar / P-Notif | `App.tsx` | نعم (يُغلق `false` عند النقر بالقائمة الجانبية) |
| 9 | 132 | `[usernameInput, setUsernameInput]` | `useState<string>("")` | S01 تسجيل الدخول | `App.tsx` | نعم |
| 10 | 133 | `[passwordInput, setPasswordInput]` | `useState<string>("")` | S01 تسجيل الدخول | `App.tsx` | نعم |
| 11 | 136 | `[dashboard, setDashboard]` | `useState<any>(null)` | S02 + TopBar + S07 | `App.tsx` | نعم (يُحدّث عند زيارة S02 أو تقديم/اعتماد ميزانية) |
| 12 | 137 | `[companies, setCompanies]` | `useState<any[]>([])` | عام / TopBar / S02..S14 | `App.tsx` | نعم |
| 13 | 138 | `[participants, setParticipants]` | `useState<any[]>([])` | S03 / S04 / S05 / S14 / Users | `App.tsx` | نعم |
| 14 | 139 | `[fiscalYears, setFiscalYears]` | `useState<any[]>([])` | TopBar / S06 / S07 / S13 / S14 / S17 | `App.tsx` | نعم |
| 15 | 140 | `[capitalOverview, setCapitalOverview]` | `useState<any>(null)` | S05 رأس المال | `App.tsx` | نعم (يُحدّث عند زيارة S05 أو إجراء عملية رأسمالية) |
| 16 | 141 | `[budgets, setBudgets]` | `useState<any[]>([])` | S06 / S09 | `App.tsx` | نعم (يُحدّث عند زيارة S06 أو S09/S10) |
| 17 | 142 | `[selectedBudget, setSelectedBudget]` | `useState<any>(null)` | S06 / S07 / S08 | `App.tsx` | نعم (يُصفّر `null` عند النقر بالقائمة الجانبية) |
| 18 | 143 | `[budgetDraftLines, setBudgetDraftLines]` | `useState<Record<string, string>>({})` | S07 محرر الميزانية | `App.tsx` | نعم |
| 19 | 144 | `[isBusyBudget, setIsBusyBudget]` | `useState<boolean>(false)` | S07 محرر الميزانية | `App.tsx` | نعم |
| 20 | 145 | `[reversePaymentTarget, setReversePaymentTarget]` | `useState<any>(null)` | S10 / P-Rev عكس دفعة | `App.tsx` | نعم |
| 21 | 146 | `[reversePaymentReason, setReversePaymentReason]` | `useState<string>("")` | S10 / P-Rev عكس دفعة | `App.tsx` | نعم |
| 22 | 147 | `[budgetFilterSubId, setBudgetFilterSubId]` | `useState<string>("")` | S06 قائمة الميزانيات | `App.tsx` | نعم |
| 23 | 148 | `[budgetFilterFy, setBudgetFilterFy]` | `useState<string>("")` | S06 قائمة الميزانيات | `App.tsx` | نعم |
| 24 | 149 | `[budgetFilterStatus, setBudgetFilterStatus]` | `useState<string>("")` | S06 قائمة الميزانيات | `App.tsx` | نعم |
| 25 | 150 | `[auditFilterObject, setAuditFilterObject]` | `useState<string>("")` | S15 سجل التدقيق | `App.tsx` | نعم |
| 26 | 151 | `[auditPage, setAuditPage]` | `useState<number>(1)` | S15 سجل التدقيق | `App.tsx` | نعم |
| 27 | 152 | `[mobileMenuOpen, setMobileMenuOpen]` | `useState<boolean>(false)` | Sidebar / TopBar | `App.tsx` | نعم (يُغلق `false` عند النقر بالقائمة الجانبية) |
| 28 | 153 | `[showConsistencyDetails, setShowConsistencyDetails]` | `useState<boolean>(false)` | S02 / P-Check | `App.tsx` | نعم |
| 29 | 154 | `[profitsSectionTab, setProfitsSectionTab]` | `useState<"distributions" \| "entitlements">("distributions")` | S09 / S10 | `App.tsx` | نعم |
| 30 | 155 | `[adminSectionTab, setAdminSectionTab]` | `useState<"settings" \| "import" \| "users">("settings")` | S16 / S17 / P3-03 | `App.tsx` | نعم |
| 31 | 156 | `[appUsers, setAppUsers]` | `useState<any[]>([])` | P3-03 حسابات شركاء الجهد | `App.tsx` | نعم |
| 32 | 157 | `[newUserUsername, setNewUserUsername]` | `useState<string>("")` | P3-03 حسابات شركاء الجهد | `App.tsx` | نعم |
| 33 | 158 | `[newUserPassword, setNewUserPassword]` | `useState<string>("")` | P3-03 حسابات شركاء الجهد | `App.tsx` | نعم |
| 34 | 159 | `[newUserPersonId, setNewUserPersonId]` | `useState<string>("")` | P3-03 حسابات شركاء الجهد | `App.tsx` | نعم |
| 35 | 160 | `[distributions, setDistributions]` | `useState<any[]>([])` | S09 التوزيعات | `App.tsx` | نعم |
| 36 | 161 | `[entitlements, setEntitlements]` | `useState<any[]>([])` | S10 الاستحقاقات | `App.tsx` | نعم |
| 37 | 162 | `[loans, setLoans]` | `useState<any[]>([])` | S11 السلف | `App.tsx` | نعم |
| 38 | 163 | `[assets, setAssets]` | `useState<any[]>([])` | S12 الأصول | `App.tsx` | نعم |
| 39 | 164 | `[selectedAssetSchedule, setSelectedAssetSchedule]` | `useState<any \| null>(null)` | S12 / P-Sched | `App.tsx` | نعم |
| 40 | 165 | `[zakatList, setZakatList]` | `useState<any[]>([])` | S13 الزكاة | `App.tsx` | نعم |
| 41 | 166 | `[selectedZakatCard, setSelectedZakatCard]` | `useState<any \| null>(null)` | S13 بطاقة وعاء الزكاة | `App.tsx` | نعم |
| 42 | 167 | `[reportData, setReportData]` | `useState<any>(null)` | S14 التقارير | `App.tsx` | نعم |
| 43 | 168 | `[selectedReportType, setSelectedReportType]` | `useState<string>("companies")` | S14 التقارير | `App.tsx` | نعم |
| 44 | 169 | `[auditLogs, setAuditLogs]` | `useState<any[]>([])` | S15 سجل التدقيق | `App.tsx` | نعم |
| 45 | 170 | `[selectedAuditDiff, setSelectedAuditDiff]` | `useState<any \| null>(null)` | S15 / P-Diff | `App.tsx` | نعم |
| 46 | 171 | `[settingsList, setSettingsList]` | `useState<any[]>([])` | S16 الإعدادات | `App.tsx` | نعم |
| 47 | 174 | `[stakeholderTab, setStakeholderTab]` | `useState<"capital" \| "sweat">("capital")` | S04 المشاركون | `App.tsx` | نعم |
| 48 | 175 | `[capitalActionTab, setCapitalActionTab]` | `useState<"add" \| "withdraw" \| "reallocate">("add")` | S05 رأس المال | `App.tsx` | نعم |
| 49 | 178 | `[pnlTab, setPnlTab]` | `useState<"all" \| "profit" \| "loss">("all")` | S09 التوزيعات | `App.tsx` | نعم |
| 50 | 179 | `[interCompanyTab, setInterCompanyTab]` | `useState<"loans" \| "reallocate">("loans")` | S11 السلف | `App.tsx` | نعم |
| 51 | 182 | `[compName, setCompName]` | `useState<string>("")` | S03 الشركات | `App.tsx` | نعم |
| 52 | 183 | `[compSector, setCompSector]` | `useState<string>("")` | S03 الشركات | `App.tsx` | نعم |
| 53 | 184 | `[compFounded, setCompFounded]` | `useState<string>("2026-01-01")` | S03 الشركات | `App.tsx` | نعم |
| 54 | 185 | `[compType, setCompType]` | `useState<string>("subsidiary")` | S03 الشركات | `App.tsx` | نعم |
| 55 | 186 | `[splitSubId, setSplitSubId]` | `useState<string>("")` | S03 تقسيم الجهد/المال | `App.tsx` | نعم |
| 56 | 187 | `[splitEffort, setSplitEffort]` | `useState<string>("0.65000000")` | S03 تقسيم الجهد/المال | `App.tsx` | نعم |
| 57 | 188 | `[splitMoney, setSplitMoney]` | `useState<string>("0.35000000")` | S03 تقسيم الجهد/المال | `App.tsx` | نعم |
| 58 | 189 | `[splitDate, setSplitDate]` | `useState<string>("2026-01-01")` | S03 تقسيم الجهد/المال | `App.tsx` | نعم |
| 59 | 190 | `[splitRef, setSplitRef]` | `useState<string>("قرار-تقسيم-1")` | S03 تقسيم الجهد/المال | `App.tsx` | نعم |
| 60 | 193 | `[partName, setPartName]` | `useState<string>("")` | S04 المشاركون | `App.tsx` | نعم |
| 61 | 194 | `[partKind, setPartKind]` | `useState<string>("money_only")` | S04 المشاركون | `App.tsx` | نعم |
| 62 | 195 | `[partStart, setPartStart]` | `useState<string>("2026-01-01")` | S04 المشاركون | `App.tsx` | نعم |
| 63 | 196 | `[rebalanceSubId, setRebalanceSubId]` | `useState<string>("")` | S04 إعادة موازنة الجهد | `App.tsx` | نعم |
| 64 | 197 | `[rebalanceRows, setRebalanceRows]` | `useState<{participation_id: string; effort_ratio: string}[]>([{...}])` | S04 إعادة موازنة الجهد | `App.tsx` | نعم |
| 65 | 200 | `[rebalanceDate, setRebalanceDate]` | `useState<string>("2026-01-01")` | S04 إعادة موازنة الجهد | `App.tsx` | نعم |
| 66 | 201 | `[rebalanceRef, setRebalanceRef]` | `useState<string>("قرار-جهد-1")` | S04 إعادة موازنة الجهد | `App.tsx` | نعم |
| 67 | 204 | `[capPartId, setCapPartId]` | `useState<string>("")` | S05 إيداع وسحب رأس المال | `App.tsx` | نعم |
| 68 | 205 | `[capAmount, setCapAmount]` | `useState<string>("100000.00")` | S05 إيداع وسحب رأس المال | `App.tsx` | نعم |
| 69 | 206 | `[capAllocSubId, setCapAllocSubId]` | `useState<string>("")` | S05 مصدر السحب الرأسمالي | `App.tsx` | نعم |
| 70 | 207 | `[capAllocAmount, setCapAllocAmount]` | `useState<string>("100000.00")` | S05 رأس المال | `App.tsx` | نعم |
| 71 | 208 | `[capDate, setCapDate]` | `useState<string>("2026-01-01")` | S05 إيداع وسحب رأس المال | `App.tsx` | نعم |
| 72 | 209 | `[capRef, setCapRef]` | `useState<string>("قرار-رأس-مال-1")` | S05 إيداع وسحب رأس المال | `App.tsx` | نعم |
| 73 | 210 | `[showAllocModal, setShowAllocModal]` | `useState<boolean>(false)` | S05 / P-Alloc | `App.tsx` | نعم |
| 74 | 211 | `[allocModalPartId, setAllocModalPartId]` | `useState<string>("")` | S05 / P-Alloc | `App.tsx` | نعم |
| 75 | 212 | `[allocModalPartName, setAllocModalPartName]` | `useState<string>("")` | S05 / P-Alloc | `App.tsx` | نعم |
| 76 | 213 | `[allocModalSourceCmId, setAllocModalSourceCmId]` | `useState<number \| null>(null)` | S05 / P-Alloc | `App.tsx` | نعم |
| 77 | 214 | `[allocModalAvail, setAllocModalAvail]` | `useState<number>(0)` | S05 / P-Alloc | `App.tsx` | نعم |
| 78 | 215 | `[allocModalMinDate, setAllocModalMinDate]` | `useState<string>("")` | S05 / P-Alloc | `App.tsx` | نعم |
| 79 | 216 | `[allocModalDate, setAllocModalDate]` | `useState<string>("2026-01-01")` | S05 / P-Alloc | `App.tsx` | نعم |
| 80 | 217 | `[allocModalRef, setAllocModalRef]` | `useState<string>("قرار-تخصيص-أم-1")` | S05 / P-Alloc | `App.tsx` | نعم |
| 81 | 218 | `[allocModalRows, setAllocModalRows]` | `useState<{subsidiary_id: string; amount: string}[]>([])` | S05 / P-Alloc | `App.tsx` | نعم |
| 82 | 221 | `[reallocFromSubId, setReallocFromSubId]` | `useState<string>("")` | S05 + S11 إعادة التخصيص | `App.tsx` | نعم |
| 83 | 222 | `[reallocToSubId, setReallocToSubId]` | `useState<string>("")` | S05 + S11 إعادة التخصيص | `App.tsx` | نعم |
| 84 | 223 | `[reallocAmount, setReallocAmount]` | `useState<string>("50000.00")` | S05 + S11 إعادة التخصيص | `App.tsx` | نعم |
| 85 | 224 | `[reallocDate, setReallocDate]` | `useState<string>("2026-02-01")` | S05 + S11 إعادة التخصيص | `App.tsx` | نعم |
| 86 | 225 | `[reallocRef, setReallocRef]` | `useState<string>("قرار-تخصيص-1")` | S05 + S11 إعادة التخصيص | `App.tsx` | نعم |
| 87 | 228 | `[newBudgetSubId, setNewBudgetSubId]` | `useState<string>("")` | S02 -> S06 إنشاء ميزانية | `App.tsx` | نعم |
| 88 | 229 | `[newBudgetFyId, setNewBudgetFyId]` | `useState<string>("")` | S06 إنشاء ميزانية | `App.tsx` | نعم |
| 89 | 230 | `[showCorrectionDialog, setShowCorrectionDialog]` | `useState<boolean>(false)` | S07 / P-Corr | `App.tsx` | نعم |
| 90 | 231 | `[correctionReason, setCorrectionReason]` | `useState<string>("")` | S07 / P-Corr | `App.tsx` | نعم |
| 91 | 234 | `[payEntId, setPayEntId]` | `useState<string>("")` | S10 تسجيل دفعة | `App.tsx` | نعم |
| 92 | 235 | `[payAmount, setPayAmount]` | `useState<string>("5000.00")` | S10 تسجيل دفعة | `App.tsx` | نعم |
| 93 | 236 | `[payDate, setPayDate]` | `useState<string>("2027-02-01")` | S10 تسجيل دفعة | `App.tsx` | نعم |
| 94 | 237 | `[choiceEntId, setChoiceEntId]` | `useState<string>("")` | S10 توجيه استحقاق | `App.tsx` | نعم |
| 95 | 238 | `[choiceWithdraw, setChoiceWithdraw]` | `useState<string>("0.00")` | S10 توجيه استحقاق | `App.tsx` | نعم |
| 96 | 239 | `[choiceReinvest, setChoiceReinvest]` | `useState<string>("0.00")` | S10 توجيه استحقاق | `App.tsx` | نعم |
| 97 | 242 | `[loanLenderId, setLoanLenderId]` | `useState<string>("")` | S11 السلف | `App.tsx` | نعم |
| 98 | 243 | `[loanBorrowerId, setLoanBorrowerId]` | `useState<string>("")` | S11 السلف | `App.tsx` | نعم |
| 99 | 244 | `[loanAmount, setLoanAmount]` | `useState<string>("50000.00")` | S11 السلف | `App.tsx` | نعم |
| 100 | 245 | `[loanReason, setLoanReason]` | `useState<string>("تمويل تشغيلي")` | S11 السلف | `App.tsx` | نعم |
| 101 | 246 | `[loanDate, setLoanDate]` | `useState<string>("2026-03-01")` | S11 السلف | `App.tsx` | نعم |
| 102 | 247 | `[repayLoanId, setRepayLoanId]` | `useState<string>("")` | S11 تسديد سلفة | `App.tsx` | نعم |
| 103 | 248 | `[repayAmount, setRepayAmount]` | `useState<string>("10000.00")` | S11 تسديد سلفة | `App.tsx` | نعم |
| 104 | 249 | `[repayDate, setRepayDate]` | `useState<string>("2026-06-01")` | S11 تسديد سلفة | `App.tsx` | نعم |
| 105 | 252 | `[assetSubId, setAssetSubId]` | `useState<string>("")` | S12 الأصول | `App.tsx` | نعم |
| 106 | 253 | `[assetCat, setAssetCat]` | `useState<string>("معدات النقل")` | S12 الأصول | `App.tsx` | نعم |
| 107 | 254 | `[assetName, setAssetName]` | `useState<string>("")` | S12 الأصول | `App.tsx` | نعم |
| 108 | 255 | `[assetValue, setAssetValue]` | `useState<string>("500000.00")` | S12 الأصول | `App.tsx` | نعم |
| 109 | 256 | `[assetDate, setAssetDate]` | `useState<string>("2026-01-01")` | S12 الأصول | `App.tsx` | نعم |
| 110 | 257 | `[assetLife, setAssetLife]` | `useState<string>("5")` | S12 الأصول | `App.tsx` | نعم |
| 111 | 260 | `[zakatFyId, setZakatFyId]` | `useState<string>("")` | S13 الزكاة | `App.tsx` | نعم |
| 112 | 261 | `[zakatAdvSubId, setZakatAdvSubId]` | `useState<string>("")` | S13 تسبيق الزكاة | `App.tsx` | نعم |
| 113 | 262 | `[zakatAdvAmount, setZakatAdvAmount]` | `useState<string>("25000.00")` | S13 تسبيق الزكاة | `App.tsx` | نعم |
| 114 | 263 | `[zakatAdvDate, setZakatAdvDate]` | `useState<string>("2026-06-15")` | S13 تسبيق الزكاة | `App.tsx` | نعم |
| 115 | 266 | `[repFilterCompany, setRepFilterCompany]` | `useState<string>("")` | S14 فلاتر التقارير | `App.tsx` | نعم |
| 116 | 267 | `[repFilterParticipant, setRepFilterParticipant]` | `useState<string>("")` | S14 فلاتر التقارير | `App.tsx` | نعم |
| 117 | 268 | `[repFilterMonth, setRepFilterMonth]` | `useState<string>("")` | S14 فلاتر التقارير | `App.tsx` | نعم |
| 118 | 269 | `[repFilterFy, setRepFilterFy]` | `useState<string>("")` | S14 فلاتر التقارير | `App.tsx` | نعم |
| 119 | 270 | `[repFilterKind, setRepFilterKind]` | `useState<string>("")` | S14 فلاتر التقارير | `App.tsx` | نعم |
| 120 | 271 | `[repFilterStatus, setRepFilterStatus]` | `useState<string>("")` | S14 فلاتر التقارير | `App.tsx` | نعم |
| 121 | 274 | `[auditFilterSearch, setAuditFilterSearch]` | `useState<string>("")` | S15 بحث التدقيق | `App.tsx` | نعم |
| 122 | 277 | `[ruleKey, setRuleKey]` | `useState<string>("nisab")` | S16 الإعدادات | `App.tsx` | نعم |
| 123 | 278 | `[ruleVal, setRuleVal]` | `useState<string>("600000.00")` | S16 الإعدادات | `App.tsx` | نعم |
| 124 | 279 | `[ruleDate, setRuleDate]` | `useState<string>("2026-01-01")` | S16 الإعدادات | `App.tsx` | نعم |
| 125 | 282 | `[newFyYear, setNewFyYear]` | `useState<string>("2027")` | S17 السنوات التجارية | `App.tsx` | نعم |
| 126 | 283 | `[importJsonText, setImportJsonText]` | `useState<string>("")` | S17 الاستيراد | `App.tsx` | نعم |

### 3.1 خطافات `useEffect` الأربعة ومواضع بقائها (Zero Impact on API Calls)
تبقى خطافات `useEffect` الأربعة في `App.tsx` في مواضعها وبنفس مصفوفات الاعتماد دون أي تغيير:
1. **الأسطر 328 – 337:** المستمع الأول للحدث `kds-auth-expired`.
2. **الأسطر 339 – 342:** استدعاء `loadCommonData(token)` عند تغير `[user, token]`.
3. **الأسطر 357 – 366:** المستمع الثاني (المكرر) للحدث `kds-auth-expired` — **يبقى كما هو تماماً دون حذف**.
4. **الأسطر 368 – 442:** دالة `fetchScreenData()` بمصفوفة الاعتمادات `[screen, user, token, globalFyLabel, globalSubId, selectedReportType, repFilterCompany, repFilterParticipant, repFilterMonth, repFilterFy, repFilterKind, repFilterStatus]`.

---

## 4. خريطة العمليات الحسابية والمشتقات وطريقة التعامل معها

تطبيقاً للشرط الحديدي: **«الحسابات المشتقة الموجودة في جسم App تبقى فيه، والموجودة داخل JSX تنتقل مع شاشتها حرفياً»**.

### 4.1 الحسابات المشتقة في جسم `App` (تبقى في `App.tsx` وتُمرَّر كـ Props)

| م | الأسطر في `App.tsx` | الكود الحالي في جسم `App` | الشاشات المستفيدة | القرار |
|:---:|:---:|:---|:---:|:---|
| 1 | 508 – 510 | `const isAdmin = user.is_admin;`<br>`const parentCompany = companies.find((c) => c.type === "parent");`<br>`const subsidiaries = companies.filter((c) => c.type === "subsidiary");` | عام / كافة الشاشات | **يبقى في جسم `App.tsx`** ويُمرر كـ Props |
| 2 | 532 – 533 | `const effortSum = rebalanceRows.reduce((acc, r) => acc + Number(r.effort_ratio \|\| 0), 0);`<br>`const isEffortSum100 = Math.abs(effortSum - 1) < 0.000001;` | S04 | **يبقى في جسم `App.tsx`** ويُمرر كـ Props لـ `ParticipantsScreen` |
| 3 | 536 – 544 | `const currentPoolNum = Number(capitalOverview?.pool_balance \|\| 0);`<br>`const currentAllocNum = Number(capitalOverview?.allocated_balance \|\| 0);`<br>`const currentUnallocNum = Number(capitalOverview?.unallocated_balance ?? Math.max(0, currentPoolNum - currentAllocNum));`<br>`const newPoolNum = currentPoolNum + Number(capAmount \|\| 0);`<br>`const newAllocNum = currentAllocNum;`<br>`const allocModalSum = allocModalRows.reduce((acc, r) => acc + Number(r.amount \|\| 0), 0);`<br>`const allocModalRemaining = Math.max(0, allocModalAvail - allocModalSum);` | S05 + P-Alloc | **يبقى في جسم `App.tsx`** ويُمرر كـ Props لـ `CapitalScreen` و `AllocationModal` |
| 4 | 572 – 574 | `const pendingApprovals: any[] = dashboard?.pending_approvals ?? [];`<br>`const pendingCount = dashboard?.cards?.pending_approvals_count ?? pendingApprovals.length;` | TopBar + P-Notif | **يبقى في جسم `App.tsx`** ويُمرر كـ Props |

### 4.2 الحسابات الموجودة داخل JSX (تنتقل مع شاشتها حرفياً دون أي تعديل)

| م | الأسطر في `App.tsx` | الكود داخل JSX | الشاشة | القرار |
|:---:|:---:|:---|:---:|:---|
| 1 | 1012 – 1020 | `const checks = dashboard?.consistency_checks ?? [];`<br>`const passed = checks.filter((c: any) => c.status === "approved" \|\| c.ok).length;` | S02 | **ينتقل حرفياً داخل JSX** في `DashboardScreen.tsx` |
| 2 | 1210 – 1214 | `const rem = Math.max(0, 1 - Number(val));`<br>`setSplitMoney(rem.toFixed(8));` | S03 | **ينتقل حرفياً داخل JSX** في `CompaniesScreen.tsx` |
| 3 | 1412 – 1436 | `const ratioNum = Number(sub.effort_ratio_sum ?? 1);`<br>`const isOk = Math.abs(ratioNum - 1) < 0.0001;`<br>`style={{ width: `${Math.min(100, ratioNum * 100)}%` }}` | S04 | **ينتقل حرفياً داخل JSX** في `ParticipantsScreen.tsx` |
| 4 | 1898 – 1909 | `const rem = Math.max(0, allocModalAvail - allocModalSum);`<br>`amount: rem.toFixed(2)` | P-Alloc | **ينتقل حرفياً داخل JSX** في `AllocationModal.tsx` |
| 5 | 3395 – 3400 | `const daysLeft = e.deadline ? Math.ceil((new Date(`${e.deadline}T00:00:00`).getTime() - Date.now()) / 86400000) : null;` | S10 | **ينتقل حرفياً داخل JSX** في `EntitlementsScreen.tsx` |
| 6 | 3889 – 3909 | `assets.reduce((acc, a) => acc + Number(a.original_value \|\| 0), 0)`<br>`assets.reduce((acc, a) => acc + Number(a.accumulated_depreciation \|\| 0), 0)`<br>`assets.reduce((acc, a) => acc + Number(a.net_value \|\| 0), 0)` | S12 | **ينتقل حرفياً داخل JSX** في `AssetsScreen.tsx` |
| 7 | **4008 – 4026** | **حساب معاينة الاهتلاك اليومي الفعلي المباشر داخل JSX:**<br>`const start = new Date(`${assetDate}T00:00:00Z`);`<br>`const years = Math.max(1, Math.floor(Number(assetLife)));`<br>`const end = new Date(Date.UTC(start.getUTCFullYear() + years, start.getUTCMonth(), start.getUTCDate()));`<br>`const totalDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000));`<br>`const daily = Number(assetValue) / totalDays;`<br>`const yrStart = new Date(Date.UTC(start.getUTCFullYear(), 0, 1));`<br>`const yrEnd = new Date(Date.UTC(start.getUTCFullYear() + 1, 0, 1));`<br>`const firstYearDays = Math.max(0, Math.round((yrEnd.getTime() - Math.max(start.getTime(), yrStart.getTime())) / 86400000));`<br>`const firstYearDep = daily * firstYearDays;` | S12 | **حساب مختلط مع الواجهة: ينتقل حرفياً ويبقى داخل JSX** في `AssetsScreen.tsx` دون استخراج لدالة خارجية |
| 8 | 4384 – 4388 | `Number(selectedZakatCard.advances_share \|\| 0) + Number(selectedZakatCard.carried_in \|\| 0)` | S13 | **ينتقل حرفياً داخل JSX** في `ZakatScreen.tsx` |
| 9 | 4814 – 4828 + 4871 | فلترة وتقسيم صفحات سجل التدقيق (`pageSize = 25`, `filtered.slice(...)`) وشرط تعطيل زر «التالي» | S15 | **ينتقل حرفياً داخل JSX** في `AuditLogScreen.tsx` |

---

## 5. التبعيات الخفية والفحص الدقيق للتداخلات

1. **حدث انتهاء الجلسة المكرر (`kds-auth-expired` Event):**
   - مسجّل مرتين (أسطر 328–337 وأسطر 357–366). سيبقى كلا المستمعين داخل `App.tsx` دون حذف.
2. **ترتيب التحميل الافتراضي (Initialization & Fallback Defaults):**
   - دالة `loadCommonData` تسند تلقائياً أول شركة فرعية إلى 8 حقول مختلفة، وتسند ثاني شركة فرعية إلى `reallocToSubId`. ببقاء الدالة والحالات في `App.tsx` يتطابق توقيت الإسناد بنسبة 100%.
3. **فحص معرّفات عناصر HTML المكررة (HTML IDs):**
   - جميع المعرفات `id="..."` داخل `App.tsx` فريدة بالكامل ولا يوجد أي تكرار بينها.
4. **تداخل فئات وتنسيقات CSS:**
   - ملف `styles.css` عام، وتحتفظ الشاشات المنقولة بجميع أسماء الفئات والهيكلة الشجرية للـ DOM كما هي حرفياً.

---

## 6. هيكل المجلدات والملفات المعتمد

```
frontend/src/
├── api.ts                               # عميل الـ API (لا تعديل)
├── styles.css                           # التنسيقات العامة (لا تعديل)
├── main.tsx                             # نقطة دخول التطبيق (لا تعديل)
├── setupTests.ts                        # إعدادات Vitest (لا تعديل)
├── types/
│   └── index.ts                         # واجهات الأنواع المشتركة (ScreenKey, NavGroup, NAV_GROUPS) ~65 سطراً
├── components/
│   ├── SharedComponents.tsx             # المكونات المشتركة الثمانية المعتمدة (لا تعديل)
│   └── layout/
│       ├── Sidebar.tsx                  # الشريط الجانبي والتنقل وزر الخروج ~70 سطراً
│       ├── TopBar.tsx                   # الشريط العلوي وفلاتر السنة والشركة وملف المستخدم ~85 سطراً
│       └── NotificationsPopover.tsx     # قائمة المعاملات بانتظار الاعتماد (Maker-Checker) ~60 سطراً
├── screens/
│   ├── auth/
│   │   └── LoginScreen.tsx              # S01 تسجيل الدخول ~60 سطراً
│   ├── dashboard/
│   │   └── DashboardScreen.tsx          # S02 لوحة المتابعة + فحوصات الاتساق ~300 سطراً
│   ├── companies/
│   │   └── CompaniesScreen.tsx          # S03 الشركات + حصص الجهد والمال + الخط الزمني ~340 سطراً
│   ├── participants/
│   │   └── ParticipantsScreen.tsx       # S04 المستثمرون + شركاء الجهد + موازنة 100% ~360 سطراً
│   ├── capital/
│   │   ├── CapitalScreen.tsx            # S05 الحركات الرأسمالية + الإيداع والسحب والتحويل ~540 سطراً
│   │   └── AllocationModal.tsx          # P-Alloc نافذة تخصيص رأس المال للفرعيات من الأم ~210 سطراً
│   ├── budgets/
│   │   ├── BudgetsScreen.tsx            # S06 قائمة الميزانيات وفلاترها وإنشاء ميزانية ~170 سطراً
│   │   └── BudgetDetailScreen.tsx       # S07/S08 محرر العمودين المتوازيين + شاشة المطابقة ~380 سطراً
│   ├── profits/
│   │   ├── DistributionsScreen.tsx      # S09 النتائج والتوزيعات ومقاطع الحساب اليومي ~190 سطراً
│   │   └── EntitlementsScreen.tsx       # S10 الاستحقاقات والمدفوعات وعكس الدفعات ~320 سطراً
│   ├── loans/
│   │   └── LoansScreen.tsx              # S11 السلف التجارية بين الفرعيات وإعادة التخصيص ~360 سطراً
│   ├── assets/
│   │   └── AssetsScreen.tsx             # S12 الأصول الثابتة + جدول الاهتلاك + المعاينة المباشرة ~320 سطراً
│   ├── zakat/
│   │   └── ZakatScreen.tsx              # S13 حساب الزكاة + بطاقة الوعاء + التسبيقات ~320 سطراً
│   ├── reports/
│   │   └── ReportsScreen.tsx            # S14 مركز التقارير الـ 13 والتصدير ~230 سطراً
│   ├── audit/
│   │   └── AuditLogScreen.tsx           # S15 سجل التدقيق + مقارنة الفروق جنباً إلى جنب ~240 سطراً
│   └── admin/
│       ├── AdminSettingsScreen.tsx      # S16 إعدادات القواعد الحسابية المعتمدة ~140 سطراً
│       ├── AdminImportScreen.tsx        # S17 السنوات التجارية واستيراد دفعة الترحيل 2025 ~150 سطراً
│       └── AdminUsersScreen.tsx         # P3-03 إدارة حسابات شركاء الجهد ~120 سطراً
└── App.tsx                              # المنسق العام (Shell): الحالات الـ 126 والـ useEffect والمشتقات وتمرير الـ Props ~800–850 سطراً
```

---

## 7. جدول توزيع الكود وإعادة تقدير حجم `App.tsx`

| نطاق الأسطر في `App.tsx` | المحتوى الحالي | الملف الجديد المقترح | الحجم التقريبي |
|:---:|:---|:---|:---:|
| 21 – 77 | تعريفات `ScreenKey`, `NavGroup`, `NAV_GROUPS` | `src/types/index.ts` | 65 سطراً |
| 79 – 113 | مصفوفة خيارات التقارير الـ 13 `REPORT_OPTIONS` | `src/screens/reports/ReportsScreen.tsx` | 40 سطراً |
| 460 – 506 | نموذج وشاشة تسجيل الدخول | `src/screens/auth/LoginScreen.tsx` | 60 سطراً |
| 586 – 639 | الشريط الجانبي والتنقل وزر تسجيل الخروج | `src/components/layout/Sidebar.tsx` | 70 سطراً |
| 644 – 716 | الشريط العلوي (السنة، نطاق العرض، شارة الإشعارات، المستخدم) | `src/components/layout/TopBar.tsx` | 85 سطراً |
| 718 – 767 | نافذة المعاملات المعلقة بانتظار الاعتماد | `src/components/layout/NotificationsPopover.tsx` | 60 سطراً |
| 781 – 1054 | لوحة المتابعة + فحوصات الاتساق الدورية الستة | `src/screens/dashboard/DashboardScreen.tsx` | 300 سطراً |
| 1056 – 1378 | شاشة الشركات وحصص الجهد والمال وسجل الحصص | `src/screens/companies/CompaniesScreen.tsx` | 340 سطراً |
| 1380 – 1721 | شاشة المشاركين وإعادة موازنة نسب الجهد (100%) | `src/screens/participants/ParticipantsScreen.tsx` | 360 سطراً |
| 1771 – 1965 | نافذة تخصيص رأس المال للفرعيات من صندوق الأم | `src/screens/capital/AllocationModal.tsx` | 210 سطراً |
| 1723 – 1770 + 1967 – 2430 | شاشة رأس المال والحركات الرأسمالية والوزن الزمني | `src/screens/capital/CapitalScreen.tsx` | 540 سطراً |
| 2447 – 2601 | قائمة الميزانيات وفلاترها وإنشاء ميزانية جديدة | `src/screens/budgets/BudgetsScreen.tsx` | 170 سطراً |
| 2602 – 3023 | محرر الميزانية (العمودان المتوازيان) وشاشة المطابقة وتصحيحها | `src/screens/budgets/BudgetDetailScreen.tsx` | 380 سطراً |
| 3049 – 3221 | شاشة النتائج والتوزيعات ومقاطع الحساب اليومي | `src/screens/profits/DistributionsScreen.tsx` | 190 سطراً |
| 3226 – 3522 | شاشة الاستحقاقات والمدفوعات وعكس الدفعات | `src/screens/profits/EntitlementsScreen.tsx` | 320 سطراً |
| 3524 – 3862 | شاشة السلف بين الفرعيات وإعادة التخصيص | `src/screens/loans/LoansScreen.tsx` | 360 سطراً |
| 3864 – 4153 | شاشة الأصول والاهتلاكات وجدول الاهتلاك السنوي | `src/screens/assets/AssetsScreen.tsx` | 320 سطراً |
| 4155 – 4455 | وحدة الزكاة وبطاقة وعاء الشريك والتسبيقات | `src/screens/zakat/ZakatScreen.tsx` | 320 سطراً |
| 4457 – 4669 | مركز التقارير الـ 13 والفلاتر الستة والمعاينة والتصدير | `src/screens/reports/ReportsScreen.tsx` | 230 سطراً |
| 4671 – 4879 | سجل التدقيق الإلحاقي وعارض مقارنة التغييرات | `src/screens/audit/AuditLogScreen.tsx` | 240 سطراً |
| 4910 – 5035 | إدارة إعدادات النظام وإصدارات القواعد المعتمدة | `src/screens/admin/AdminSettingsScreen.tsx` | 140 سطراً |
| 5038 – 5169 | إدارة السنوات التجارية واستيراد دفعة الترحيل 2025 | `src/screens/admin/AdminImportScreen.tsx` | 150 سطراً |
| 5171 – 5278 | إنشاء وإدارة حسابات شركاء الجهد | `src/screens/admin/AdminUsersScreen.tsx` | 120 سطراً |
| 1 – 459 + 507 – 585 | الحالات الـ 126، الدوال المساعدة، خطافات `useEffect` الأربعة، الحسابات المشتقة في جسم `App`، واستدعاء مكونات الشاشات | `src/App.tsx` | **~800 – 850 سطراً** |

---

## 8. مراحل التنفيذ الـ 16 الدقيقة وضوابط Git الصارمة

### ضوابط Git الإلزامية:
1. **التأكد أولاً من نظافة `git status`:** التحقق من عدم وجود أي تعديلات غير ملتزم بها على الملفات المتتبعة (`git diff` و `git diff --cached` فارغان).
2. **التراجع عبر `git revert` فقط:** يُمنع استخدام `git reset --hard` منعاً باتاً؛ وعند الحاجة للتراجع عن أي مرحلة يُستعمل حصراً:
   ```bash
   git revert <commit-hash> --no-edit
   ```

### المراحل المصغرة:

- **المرحلة 0: التحقق من نظافة `git status` وتسجيل المرجع الفعلي الكامل (القسم 9.1)**
  1. فحص `git status` والتأكد من نظافة كافة الملفات البرمجية المتتبعة.
  2. إنشاء/تهيئة قاعدة بيانات PostgreSQL منفصلة للاختبار فقط باسم `kds_group_split_test`، والتحقق البرمجي الصارم (`SELECT current_database()`) من أن الاتصال موجّه إلى `kds_group_split_test` وليس `kds_group` قبل أي `flush` أو تحميل بيانات.
  3. شحن البيانات التجريبية الثابتة (`backups/pre_ux_impl_backup.json`) في قاعدة `kds_group_split_test`، وإعادة ضبط القاعدة مرتين متتاليتين ومقارنة المخرجات للتأكد من التطابق الحتمي (`0 فروق`). (ملاحظة مرجعية: فحص `check_effort_ratios` على هذه النسخة يعيد خطأً متوقعاً وموثقاً مسبقاً للسجلين التجريبيين `'royal sit'` و`''` دون تعديل البيانات لإخفائه).
  4. تثبيت تاريخ اليوم (`2026-11-27T12:00:00Z`) أثناء الاختبار في الخادم والواجهة دون تعديل كود النظام.
  5. تسجيل المرجع الكامل وحفظه في ملفات مرجعية موثقة:
     - ردود الـ API الحسابية لجميع نقاط النهاية (`/api/dashboard/`, `/api/companies/`, `/api/participants/`, `/api/fiscal-years/`, `/api/capital/`, `/api/budgets/`, `/api/budgets/<id>/`, `/api/distributions/`, `/api/entitlements/`, `/api/loans/`, `/api/assets/`, `/api/zakat/`, `/api/reports/<key>/`, `/api/audit-logs/`, `/api/settings/`, `/api/users/`).
     - الأرقام والنصوص الظاهرة في كل شاشة (`S01` إلى `S17`).
     - الحمولات (Payloads) المرسلة عند كل عملية حفظ.
  6. تشغيل حزم الاختبارات المرجعية:
     - `cd backend; python -m pytest`
     - `cd frontend; npm test` (Vitest)
     - `cd frontend; npm run build` (`tsc -b && vite build`)
     - `cd frontend; npm run test:e2e` (Playwright)
  7. في حال نجاح جميع الفحوصات، وضع الوسم المرجعي: `git tag baseline-before-split`. وفي حال فشل أي اختبار أو تعذر تسجيل جزء من المرجع: **التوقف الفوري وإبلاغ المالك دون إصلاح أي شيء ذاتياً**.

- **المرحلة 1: استخراج الأنواع المشتركة** (`src/types/index.ts`)
  - نقل `ScreenKey`, `NavGroup`, `NAV_GROUPS` إلى `frontend/src/types/index.ts` مع إعادة تصدير `ScreenKey` من `App.tsx` للحفاظ على التوافق التام.
  - التحقق بعد المرحلة: الاختبارات + البناء + Playwright + الفحص بـ skill browser.
  - Commit: `refactor(core): extract shared navigation and screen types`

- **المرحلة 2: استخراج مكونات الإطار العام** (`Sidebar.tsx`, `TopBar.tsx`, `NotificationsPopover.tsx`)
  - Commit: `refactor(layout): extract Sidebar, TopBar, and NotificationsPopover`
- **المرحلة 3: استخراج شاشة تسجيل الدخول** (`src/screens/auth/LoginScreen.tsx`)
  - Commit: `refactor(screens): extract S01 LoginScreen`
- **المرحلة 4: استخراج شاشة لوحة المتابعة التنفيذية** (`src/screens/dashboard/DashboardScreen.tsx`)
  - Commit: `refactor(screens): extract S02 DashboardScreen`
- **المرحلة 5: استخراج شاشة الشركات** (`src/screens/companies/CompaniesScreen.tsx`)
  - Commit: `refactor(screens): extract S03 CompaniesScreen`
- **المرحلة 6: استخراج شاشة المشاركين وإعادة موازنة الجهد** (`src/screens/participants/ParticipantsScreen.tsx`)
  - Commit: `refactor(screens): extract S04 ParticipantsScreen`
- **المرحلة 7: استخراج شاشة رأس المال ونافذة التخصيص** (`CapitalScreen.tsx` و `AllocationModal.tsx`)
  - Commit: `refactor(screens): extract S05 CapitalScreen and AllocationModal`
- **المرحلة 8: استخراج شاشات الميزانيات الختامية** (`BudgetsScreen.tsx` و `BudgetDetailScreen.tsx`)
  - Commit: `refactor(screens): extract S06, S07, S08 Budgets screens`
- **المرحلة 9: استخراج شاشات الأرباح والاستحقاقات** (`DistributionsScreen.tsx` و `EntitlementsScreen.tsx`)
  - Commit: `refactor(screens): extract S09 and S10 Profits and Entitlements screens`
- **المرحلة 10: استخراج شاشة السلف وإعادة التخصيص** (`src/screens/loans/LoansScreen.tsx`)
  - Commit: `refactor(screens): extract S11 LoansScreen`
- **المرحلة 11: استخراج شاشة الأصول والاهتلاكات** (`src/screens/assets/AssetsScreen.tsx`)
  - Commit: `refactor(screens): extract S12 AssetsScreen`
- **المرحلة 12: استخراج وحدة الزكاة الشرعية** (`src/screens/zakat/ZakatScreen.tsx`)
  - Commit: `refactor(screens): extract S13 ZakatScreen`
- **المرحلة 13: استخراج مركز التقارير الـ 13 والتصدير** (`src/screens/reports/ReportsScreen.tsx`)
  - Commit: `refactor(screens): extract S14 ReportsScreen`
- **المرحلة 14: استخراج سجل التدقيق ومقارنة التغييرات** (`src/screens/audit/AuditLogScreen.tsx`)
  - Commit: `refactor(screens): extract S15 AuditLogScreen`
- **المرحلة 15: استخراج شاشات إدارة النظام** (`AdminSettingsScreen.tsx`, `AdminImportScreen.tsx`, `AdminUsersScreen.tsx`)
  - Commit: `refactor(screens): extract S16, S17, and Admin Users screens`
- **المرحلة 16: التحقق الشامل النهائي (دون أي تنظيف يغيّر السلوك)**
  - **ممنوع حذف مستمع الأحداث المكرر `kds-auth-expired` أو إجراء أي تنظيف يمس السلوك.**
  - إعادة ضبط قاعدة الاختبار `kds_group_split_test` إلى الحالة المرجعية، وتثبيت التاريخ، ومطابقة كافة المخرجات مع مرجع المرحلة 0 حرفياً.
  - تشغيل الاختبارات والبناء و Playwright وفحص جميع الشاشات والأزرار بـ skill browser بحساب المدير وبحساب شريك الجهد.
  - وضع الوسم: `git tag refactor-split-completed`.

---

## 9. خطة التحقق والمقارنة المرجعية الصارمة (Rigorous Verification Plan)

### 9.1 تسجيل المرجع الكامل (ضمن المرحلة 0 وقبل أي تعديل):
1. **قاعدة PostgreSQL منفصلة للاختبار فقط (`kds_group_split_test`):**
   - يتم توجيه أوامر الاختبار والتسجيل المرجعي عبر متغير البيئة `POSTGRES_DB=kds_group_split_test`.
   - قبل تنفيذ أي عملية `flush` أو `loaddata`، يتحقق السكربت برمجياً من شرط الأمان:
     ```python
     assert connection.settings_dict["NAME"] == "kds_group_split_test"
     with connection.cursor() as cur:
         cur.execute("SELECT current_database();")
         db_name = cur.fetchone()[0]
     assert db_name == "kds_group_split_test", f"ABORT: connected to {db_name}!"
     ```
   - قاعدة التطوير `kds_group` لا تُلمس ولا تُمسح تحت أي ظرف.
2. **تثبيت تاريخ اليوم أثناء الاختبار دون تعديل كود النظام:**
   - التاريخ المرجعي المثبت: **`2026-11-27T12:00:00Z`** (`2026-11-27`).
   - في الخادم (Backend): يتم تثبيت الوقت خارجياً في سكربت الفحص عبر `unittest.mock.patch("django.utils.timezone.now", return_value=datetime(2026, 11, 27, 12, 0, 0, tzinfo=timezone.utc))`.
   - في الواجهة (Frontend / Browser / Vitest): يتم تثبيت `Date.now` وساعة المتصفح على `2026-11-27T12:00:00Z` دون لمس أي سطر في ملفات `src/`.
3. **محتويات المرجع المحفوظ وبصماته ومكانه خارج المشروع:**
   - **الأرقام الظاهرة في كل شاشة:** البطاقات، الجداول، المجاميع، شارات الحالة، وعداد الأيام المتبقية (`daysLeft`) لكل استحقاق في التاريخ المثبت (`backups/phase0_ui_screens_and_payloads_reference.json`).
   - **ردود الـ API الحسابية الخام (JSON):** لجميع نقاط النهاية المحاسبية والتقارير الـ 13 (`backups/phase0_api_reference.json`).
   - **البيانات المرسلة (Request Payloads) عند كل عملية حفظ:** الحمولات الـ 29 الفعلية خالية من أي كلمات مرور أو توكنات (`password_redacted: true`)، مع توثيق الفرق الوحيد المقبول بعد إصلاح الملاحظة 9 (`c673040`) وهو طلب الجلب الإضافي `GET /api/entitlements/` وتحديث `entitlements` و `payEntId` و `choiceEntId` فور نجاح اعتماد التوزيع في `S09`.
   - **الحفظ في Git وخارج المشروع:** مجلد `backups/` مضاف إلى `.gitignore`، ويُحفظ ملف البصمات الرقمية (`SHA-256`) المتتبع في Git داخل `docs/phase0_reference_checksums.json`، بينما تُحفظ نسخة كاملة من ملف البيانات (`pre_ux_impl_backup.json`) وملفي المرجع خارج المشروع في المسار:
     `C:\Users\Admin\.gemini\antigravity\brain\b229c983-78ac-45d8-bb67-6e5439861bcc\phase0_reference_backup\`

### 9.2 التحقق الإلزامي بعد كل مرحلة:
1. إعادة قاعدة الاختبار المنفصلة `kds_group_split_test` إلى نفس الحالة الابتدائية مع تثبيت التاريخ.
2. تشغيل الاختبارات (`npm test` و `python -m pytest`) والبناء (`npm run build`) و Playwright (`npm run test:e2e`).
3. فحص الشاشة المنقولة والشاشات المرتبطة بها بـ **skill browser** بحساب المدير (`admin`) وبباقي الأدوار (`effort_partner`).
4. مقارنة الأرقام الظاهرة وردود الـ API والـ Payloads المرسلة مع المرجع المسجل في المرحلة 0 (يجب أن تتطابق 100%).

---

## 10. سجل الأخطاء والملاحظات المكتشفة في الكود الحالي بعد تجربتها وإثباتها

تطبيقاً للشرط الصارم: **«لا تصلح أي خطأ تكتشفه، بل سجّله في قسم منفصل، وراجع قائمة الأخطاء وأثبت كل واحد منها، وصحح الملاحظات 4 و6 و7 و8 بعد تجربتها»**:

### الملاحظة 1: تكرار مستمع حدث انتهاء الجلسة (`kds-auth-expired` Duplicate Listener)
- **الموضع في `App.tsx`:** الأسطر 328–337 والأسطر 357–366.
- **الإثبات البرمجي:** وجود كتلتين متطابقتين حرفياً من `useEffect` تسجلان `window.addEventListener("kds-auth-expired", onExpired)`، مما يؤدي لاستدعاء معالج انتهاء الجلسة مرتين عند إطلاق الحدث.

### الملاحظة 2: تثبيت `"2026"` كبديل افتراضي في مرجع قرار التخصيص
- **الموضع في `App.tsx`:** السطر 561:
  ```ts
  setAllocModalRef(`قرار-تخصيص-${opts.defaultDate || "2026"}`);
  ```
- **الإثبات:** عند تمرير `opts.defaultDate` فارغاً يعود إلى النص الثابت `"2026"` بدلاً من `globalFyLabel`.

### الملاحظة 3: تثبيت تواريخ ابتدائية لسنة 2026 في حالات النماذج
- **الموضع في `App.tsx`:** السطر 224 (`reallocDate = "2026-02-01"`) والأسطر 184، 189، 195، 200، 208، 216، 246، 249، 256، 263، 279.
- **الإثبات:** القيم الابتدائية لحقول التاريخ في `useState` مكتوبة كنصوص ثابتة في سنة 2026 ولا تتحدث تلقائياً عند تغيير فلتر السنة التجارية `globalFyLabel` إلى 2027.

### الملاحظة 4 (مصححة بعد التجربة والفحص): سلوك جلب `/api/budgets/` في `S09` والتبديل مع `S10`
- **تصحيح الملاحظة السابقة:** في المسودة السابقة ذُكر خطأً أن التبديل بين تبويبي التوزيعات (`S09`) والاستحقاقات (`S10`) يعيد طلب `/api/budgets/` دون حاجة.
- **النتيجة الفعلية بعد التجربة:**
  1. الشريط الجانبي (`NAV_GROUPS` أسطر 60–67) يحتوي على عنصر واحد فقط هو `{ key: "S09", label: "الأرباح والاستحقاقات" }` ولا يوجد زر جانبي يضبط `screen` على `"S10"`.
  2. التبديل في الواجهة بين «أ. النتائج والتوزيعات» و«ب. الاستحقاقات والمدفوعات» (الأسطر 3030–3047) يغيّر الحالة `profitsSectionTab` فقط (`setProfitsSectionTab`) ولا يغيّر `screen`؛ وبما أن `profitsSectionTab` غير مدرجة في مصفوفة اعتمادات `useEffect` (الأسطر 429–442)، فإن التبديل بين التبويبين **لا يُطلق أي طلب شبكة على الإطلاق**.
  3. جلب `/api/budgets/` عند الدخول إلى `S09` (السطر 385) **ضروري وظيفياً وليس زائداً**، لأن لوحة «اعتماد توزيع نتيجة ميزانية معتمدة» في `S09` (السطر 3101) تعرض أزرار الاعتماد عبر `budgets.filter((b) => b.status === "approved")`؛ فلو دخل المدير إلى `S09` مباشرة بعد تسجيل الدخول دون زيارة `S06` أولاً لكانت مصفوفة `budgets` فارغة لولا هذا الطلب.
  4. **الملاحظة الفعلية في السطر 3101 – 3133:** لوحة «اعتماد توزيع نتيجة ميزانية معتمدة» في `S09` تعرض زر `اعتماد توزيع ...` لكل ميزانية حالتها `approved` حتى لو كان توزيعها قد اعتُمد بالفعل وأصبح في `distributions` بحالة `approved` (لا تستبعد الميزانيات التي لها توزيع معتمد في الواجهة، وإن كان الخادم يعامل الطلب كـ idempotent).

### الملاحظة 5: غياب فحص منع القيم السالبة أو الكسرية في حقل مدة اهتلاك الأصل
- **الموضع في `App.tsx`:** السطر 3968–3975 والسطر 4010.
- **الإثبات:** حقل `asset-life` يمرر `e.target.value` مباشرة إلى `setAssetLife` دون فحص برمجي يمنع السالب كما في `MoneyInput`؛ وفي معاينة الـ JSX (السطر 4010) يتم جبر القيمة بـ `Math.max(1, Math.floor(Number(assetLife)))` فتظهر المعاينة لسنة واحدة بينما يُرسل الرقم الأصلي `Number(assetLife)` للخادم عند الحفظ.

### الملاحظة 6 (مصححة ومثبتة بالتجربة): إرسال المعرف `0` عند إنشاء ميزانية جديدة قبل تهيئة المعرفات
- **الموضع في `App.tsx`:** السطر 2486–2496 (`subsidiary_id: Number(newBudgetSubId), fiscal_year_id: Number(newBudgetFyId)`).
- **الإثبات بالتجربة في Node.js:** التعبير `Number("")` يعيد الرقم `0` (وليس `NaN`). عند استدعاء الحفظ والحقل فارغ `""`، تُرسل الحمولة `{"subsidiary_id": 0, "fiscal_year_id": 0}` فيرفضها الخادم بخطأ `400 Bad Request` لعدم وجود سجل بمعرّف `0`.

### الملاحظة 7 (مصححة بعد التجربة والفحص): شرط تعطيل زر «التالي» في ترقيم سجل التدقيق S15 يتجاهل البحث النصي
- **تصحيح الملاحظة السابقة:** في المسودة السابقة ذُكر أن `Array.from(new Set(auditLogs.map((l) => l.object_type)))` قد ينشئ `<option value="undefined">`. وبعد فحص نموذج `AuditLog` (`backend/apps/core/models.py` السطر 139) تبيّن أن `object_type` حقل `NOT NULL` في قاعدة البيانات، كما أن React يحذف خاصية `value` تماماً إذا مرّت له `undefined` ولا يطبع `"undefined"`.
- **الخطأ الفعلي المثبت بالتجربة في شاشة S15 (السطر 4815 مقابل السطر 4871):**
  - جدول العرض يصفي السجلات بفلترين معاً (`auditFilterObject` **و** `auditFilterSearch` في الأسطر 4815–4825).
  - بينما زر «التالي» في السطر 4871 يحسب شرط التعطيل من `auditFilterObject` وحده ويتجاهل `auditFilterSearch`:
    ```tsx
    disabled={auditPage * 25 >= auditLogs.filter((log) => !auditFilterObject || log.object_type === auditFilterObject).length}
    ```
  - **النتيجة المثبتة:** إذا كان إجمالي سجلات التدقيق أكثر من 25 سجلاً، وكتب المستخدم كلمة بحث في `auditFilterSearch` قلّصت النتائج المعروضة إلى سجل واحد فقط، يبقى زر «التالي» مفعّلاً وعند النقر عليه ينقل المستخدم إلى صفحة 2 الفارغة تماماً.

### الملاحظة 8 (مصححة بعد التجربة والفحص): سلوك حساب `daysLeft` في S10 وعدم تزامن اختبار Playwright `e2e/flow.spec.ts`
- **تصحيح الملاحظة السابقة حول `daysLeft`:**
  - عند تجربة المعادلة `Math.ceil((new Date(`${e.deadline}T00:00:00`).getTime() - Date.now()) / 86400000)` في Node.js ومقارنتها بمنطق الخادم (`backend/apps/distributions/services.py` السطر 639: `if as_of < deadline: continue`)، تبيّن أن صياغة `YYYY-MM-DDT00:00:00` بدون `Z` تُفسَّر وفق مواصفة ECMAScript كمنتصف الليل `00:00:00` بالتوقيت المحلي (`Africa/Algiers`)، وهو ما يجعل المهلة تنتهي محلياً عند حلول بداية يوم `deadline` (`2027-08-01T00:00:00` ← `daysLeft = 0` ← `انتهت المهلة`) وطوال اليوم السابق `2027-07-31` تعطي `daysLeft = 1` (`متبقي 1 يوماً`)، وهو متفق مع منطق الخادم. فقط لأنها تعتمد على `Date.now()` يجب تثبيت ساعة النظام أثناء الاختبارات المرجعية.
- **الخطأ الفعلي المكتشف بالتجربة في حزمة الاختبارات الحالية (`frontend/e2e/flow.spec.ts`):**
  - عند تشغيل `npx playwright test` على الكود الحالي (قبل أي تعديل)، يفشل الاختبار في السطر 356 (`expect(page.getByTestId("budget-net-result")).toContainText("150,000.00 د.ج")`) للأسباب الثلاثة التالية في `e2e/flow.spec.ts`:
    1. في `App.tsx` (السطر 2922)، تعديل حقل بند الميزانية يحدّث الحالة المحلية `budgetDraftLines` فقط ولا يرسل طلب `PATCH` للخادم إلا عند النقر على «حفظ المسودة» أو «تقديم للاعتماد»، بينما `flow.spec.ts` (السطر 356) يفحص `budget-net-result` (المقروء من `selectedBudget.totals.net_result`) مباشرة بعد `bankInput.fill("750000.00")` وقبل النقر على الحفظ أو التقديم.
    2. معترض الطلبات الوهمي في `flow.spec.ts` (السطر 149) يقرأ `payload.amount` مباشرة، بينما `App.tsx` (السطر 2659 و 2699) يرسل الحمولة بالصيغة `{ lines: [{ item_code, amount }] }`.
    3. في `flow.spec.ts` (السطر 365 والسطر 372)، يبحث الاختبار عن أزرار بالأسماء القديمة `"النتائج والتوزيعات"` و `"الاستحقاقات والمدفوعات"` التي تغيرت في التعديل السابق (`32b2d23`) إلى `"الأرباح والاستحقاقات"` و `"ب. الاستحقاقات والمدفوعات"`.

### الملاحظة 9 (تم إصلاحها باستثناء معتمد من المالك في Commit `c673040`): تحديث حالة `entitlements` بعد اعتماد التوزيع في `S09`
- **الموضع في `App.tsx`:** السطر 3108–3135.
- **المشكلة التي وُجدت:** بعد نجاح `POST /api/distributions/approve/` في `S09`، كان الكود يحدّث `distributions` فقط دون إعادة جلب `/api/entitlements/`، وعند الانتقال مباشرة لتبويب «ب. الاستحقاقات والمدفوعات» (`profitsSectionTab = "entitlements"`) لا يُعاد تشغيل `useEffect` لأن `screen` ما زالت `"S09"`، فكان جدول الاستحقاقات يبقى فارغاً.
- **الإصلاح المنفذ في أصغر نطاق (`c673040`):** إضافة إعادة جلب `/api/entitlements/` وتعيين `setEntitlements(ents)` و `setPayEntId` و `setChoiceEntId` بنفس المعالجة المستعملة عند فتح الشاشة (6 أسطر فقط).
- **الفرق الموثق مقارنة بالمرجع الأولي:** الفرق الوحيد بعد هذا الإصلاح هو طلب الجلب الإضافي `GET /api/entitlements/` وتحديث حالة الاستحقاقات والقيمتين الافتراضيتين `payEntId` و `choiceEntId` فور نجاح اعتماد التوزيع في `S09`؛ بينما تتطابق جميع الحسابات والأرصدة وردود الـ API الـ 28 وحمولات الحفظ الـ 29 بنسبة 100%.

### الملاحظة 10 (عمليات أخرى في `App.tsx` لها سلوك مشابه في عدم تحديث قوائم نفس الشاشة — مسجلة فقط دون إصلاح):
1. **عدم تحديث مصفوفة قائمة الميزانيات `budgets` بعد التقديم أو الاعتماد أو إصدار نسخة تصحيحية في `S07/S08` (الأسطر 2708، 2737، 2860):**
   - يستدعي الكود `openBudgetDetail(...)` لتحديث `selectedBudget` ويحدّث `dashboard`، لكنه لا يعيد جلب `setBudgets(await apiFetch("/api/budgets/", {}, token))`؛ فعند النقر على «العودة إلى قائمة الميزانيات» (السطر 2608: `setSelectedBudget(null)` دون تغير `screen === "S06"`)، يظهر السطر في جدول قائمة الميزانيات بحالته القديمة قبل التقديم/الاعتماد إلى أن يغادر المستخدم الشاشة ويعود.
2. **عدم استدعاء `loadCommonData(token)` بعد إعادة تخصيص رأس المال بين الفرعيتين (`POST /api/capital/reallocate/` في `S05` السطر 2233 وفي `S11` السطر 3850):**
   - في `S05` يحدّث الكود `capitalOverview` فقط وفي `S11` لا يحدّث `capitalOverview` ولا `loadCommonData(token)`، مما يبقي حقل `allocated_capital` داخل مصفوفة `companies` على قيمته السابقة حتى يُعاد تحميل البيانات المشتركة.
3. **عدم تهيئة `repayLoanId` عند تسجيل أول سلفة في `S11` (السطر 3641):**
   - إذا كانت قائمة `loans` فارغة عند فتح `S11` ثم أُنشئت أول سلفة، يتم تحديث `setLoans(...)` دون تعيين `setRepayLoanId(String(lns[0].id))` (الذي لا يُضبط إلا داخل `useEffect` عند فتح الشاشة في السطر 397).
4. **عدم تحديث `zakatList` و `selectedZakatCard` بعد تسجيل تسبيق زكاة في `S13` (السطر 4301):**
   - بعد نجاح `POST /api/zakat/advances/` يعرض رسالة النجاح دون إعادة جلب `/api/zakat/` لتحديث القائمة المعروضة في نفس الشاشة.

### ملاحظات مؤجلة للمالك والتنقيح

- **أولوية عالية — إعادة التخصيص المجمع:** مسار `reallocate` المجمع قد ينشئ حركات تخصيص دون `participation_id`؛ عندها لا تدخل هذه الحركات في رأس المال المخصص حسب المستثمر الذي تستخدمه الزكاة وتوزيعات المستثمرين. هذه ملاحظة مؤجلة فقط، ولم تُصلح ضمن المرحلة 12.
- **سؤال مؤجل للمالك:** هل تدخل الفرعيات غير النشطة في شرط اكتمال ميزانيات الزكاة؟ التنفيذ الحالي يفحص الفرعيات التي تأسست قبل نهاية السنة دون قيد `is_active`؛ لم يتغير هذا السلوك أو حالة أي شركة.

---
*(انتهت الخطة المحدّثة والمعتمدة)*
