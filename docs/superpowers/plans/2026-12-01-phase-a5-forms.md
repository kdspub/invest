# A5 — النماذج Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** كل زر إرسال معطّل يشرح سبب تعطيله بنص عربي مرئي، وكل خطأ تحقق يظهر تحت حقله، وزرّا الزكاة يمتنعان عن إرسال محكوم بالفشل (M-10).

**Architecture:** مكوّنان مشتركان صغيران (`FieldError`, `SubmitReason`) يعيدان استعمال أنماط A1/A2 القائمة، ثم استعمالهما في 12 شاشة/نافذة دون تغيير منطق الإرسال. زرّا الزكاة يحسبان أسباب التعطيل من `fiscalYears` و`zakatList` في `ZakatScreen`.

**Tech Stack:** React 18 + TypeScript، Vite، Vitest + Testing Library (jsdom)، CSS tokens.

**Spec:** `docs/superpowers/specs/2026-12-01-phase-a5-forms-design.md`

## Global Constraints

- المسار: `C:\Users\Admin\.freebuff\worktrees\678a6394\invest`، الفرع `feat/ui-phase-a5` (أو الفرع الحالي `feat/ui-phase-a`)، git عبر `cmd /c "cd /d <path> && git ..."`.
- عربية فقط RTL؛ لا نص إنجليزي ظاهر للمستخدم.
- ألوان/أحجام من `frontend/src/styles/tokens.css`؛ لا hex جديد في الملفات المعدّلة.
- المال `string` (Decimal من الخادم)؛ لا `float` ولا `Number` على مبالغ تُكتب أو تُحفظ.
- لا تعديل في `backend/` أو `calc/` ولا في `App.tsx` خارج رسائل الدخول وربط الخصائص.
- لا شروط تعطيل جديدة خارج الزكاة؛ الأسباب للشروط القائمة فقط.
- لا تُعدَّل المراحل المنجزة (A1–A4، C1، D3) إلا في `App.test.tsx` حيث ينص هذا المستند.
- الاختبارات: `npx vitest run` كامل قبل الإيداع؛ لا تحذيرات `act` جديدة.
- commit واحد في نهاية المرحلة: `phase-A5: أخطاء أسفل الحقل وأسباب تعطيل الإرسال وM-10`.
- لا يُودَع: `audit/`, `prototype/`, `frontend/.diag.cjs`, `frontend/.diag2.cjs`, `frontend/.shot1.cjs`, `frontend/.stage1.cjs`, `frontend/.stage2.cjs`, `frontend/.stage2b.cjs`, `frontend/tsconfig.tsbuildinfo`, `HANDOFF_D3_SESSION_EXPIRY.md`.

## Review Focus

- قائمة السنوات التجارية فارغة على S13: يجب أن يبقى الزرّان معطّلين برسالة واضحة، بلا استثناء من `fiscalYears[0]`.
- `zakatList` يحمل صفوفاً لعدة سنوات: قاعدة الاعتماد تطابق سنة `zakatFyId` المختارة بـ`label`، لا أي صف.
- مزيج صفوف `approved` و`draft_incomplete` لنفس السنة: الاعتماد ممنوع بسبب الاكتمال.
- إرسال الدخول ونافذة انتهاء الجلسة فارغاً: لا طلب شبكة، ورسالتان تحت الحقلين، وتُمسحان عند الكتابة.
- نص السبب الطويل داخل `.form-row` على عرض 390px: ينزل سطراً مستقلاً بلا تمرير أفقي.

---

### Task 1: مكوّنا `FieldError` و`SubmitReason`

**Files:**
- Modify: `frontend/src/components/SharedComponents.tsx` (بعد `StatusBadge`، وقبل `MoneyInput`؛ وتعديل `MoneyInput` سطور 41–75)
- Modify: `frontend/src/styles.css` (بعد `.field-error` سطر 807)
- Create: `frontend/src/components/SubmitFeedback.test.tsx`

**Interfaces:**
- Produces: `FieldError: React.FC<{ id: string; children: React.ReactNode }>` — `<span className="field-error" id={id} role="alert">`.
- Produces: `SubmitReason: React.FC<{ id?: string; reasons: string[] }>` — `null` إذا `reasons.length === 0`، وإلا `<span className="submit-reason" id={id}>{reasons.join(" ")}</span>`.

- [ ] **Step 1: اكتب الاختبار الفاشل**

```tsx
// frontend/src/components/SubmitFeedback.test.tsx
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { FieldError, MoneyInput, SubmitReason } from "./SharedComponents";

describe("A5 — تغذية راجعة تحت الحقل وبجانب الزر", () => {
  it("SubmitReason لا يعرض شيئاً بلا أسباب", () => {
    const { container } = render(<SubmitReason reasons={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("SubmitReason يجمع الأسباب في نص واحد مرتبط بالزر", () => {
    render(<SubmitReason id="r" reasons={["أدخل التاريخ.", "اختر الشركة."]} />);
    expect(screen.getByText("أدخل التاريخ. اختر الشركة.")).toHaveAttribute("id", "r");
  });

  it("FieldError يحمل الدور والصنف والمعرّف", () => {
    render(<FieldError id="e">رسالة</FieldError>);
    const el = screen.getByRole("alert");
    expect(el).toHaveTextContent("رسالة");
    expect(el).toHaveAttribute("id", "e");
    expect(el).toHaveClass("field-error");
  });

  it("MoneyInput يربط خطأه بالحقل", () => {
    const { container } = render(<MoneyInput label="المبلغ" value="" onChange={() => {}} />);
    const input = screen.getByLabelText(/المبلغ/);
    fireEvent.change(input, { target: { value: "-5" } });
    const error = screen.getByRole("alert");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input.getAttribute("aria-describedby")).toBe(error.id);
    expect(input).toHaveClass("input-invalid");
    expect(error).toHaveTextContent("لا يجوز إدخال مبلغ سالب في هذا الحقل.");
    expect(container.querySelector(".form-field")).toContainElement(error);
  });
});
```

- [ ] **Step 2: شغّل الاختبار وتأكد من الفشل**

Run: `npx vitest run src/components/SubmitFeedback.test.tsx`
Expected: FAIL — `SubmitReason` / `FieldError` غير معرّفين.

- [ ] **Step 3: نفّذ المكوّنين وعدّل `MoneyInput`**

في `SharedComponents.tsx` أضف بعد `StatusBadge`:

```tsx
export const FieldError: React.FC<{ id: string; children: React.ReactNode }> = ({
  id,
  children,
}) => (
  <span className="field-error" id={id} role="alert">
    {children}
  </span>
);

export const SubmitReason: React.FC<{ id?: string; reasons: string[] }> = ({ id, reasons }) =>
  reasons.length === 0 ? null : (
    <span className="submit-reason" id={id}>
      {reasons.join(" ")}
    </span>
  );
```

وفي `MoneyInput`: استورد `useId` من React، `const errorId = useId();`، واستبدل `<span style={{ color: "#991b1b", ... }}>` بـ`<FieldError id={errorId}>{error}</FieldError>`، وأضف على `<input>`:

```tsx
aria-invalid={error ? true : undefined}
aria-describedby={error ? errorId : undefined}
className={error ? "input-invalid" : undefined}
```

وفي `styles.css` بعد `.field-error`:

```css
/* A5 — سبب تعطيل زر الإرسال: سطر مستقل تحت صف الزر. */
.submit-reason {
  display: block;
  flex-basis: 100%;
  font-size: var(--text-xs);
  color: var(--color-warning);
  margin-top: var(--space-1);
}
```

- [ ] **Step 4: شغّل الاختبار والتحقق**

Run: `npx vitest run src/components/SubmitFeedback.test.tsx`
Expected: PASS (4 اختبارات).

- [ ] **Step 5: تحقق من عدم الانحدار في اختبارات المكوّنات**

Run: `npx vitest run src/components`
Expected: PASS، والسطر القديم `#991b1b` لم يبق في `SharedComponents.tsx`.

---

### Task 2: رسائل حقل الدخول ونافذة انتهاء الجلسة

**Files:**
- Modify: `frontend/src/screens/auth/LoginScreen.tsx` (كامل المكوّن)
- Modify: `frontend/src/components/SessionExpiryDialog.tsx` (سطور 39–100)
- Test: `frontend/src/App.test.tsx` (describe جديدة داخل `describe("Task 21 - no prefilled financial defaults")` قبل إغلاقه سطر 1145)

**Interfaces:**
- Consumes: `FieldError` من Task 1.
- Produces: لا واجهة جديدة؛ الشاشتان تمنعان نداء `handleLogin`/`onSubmit` عند حقل فارغ.

- [ ] **Step 1: اكتب الاختبار الفاشل**

داخل `describe("Task 21 - no prefilled financial defaults")` أضف:

```tsx
  describe("A5 — الدخول والجلسة", () => {
    it("login empty submit shows a message under each field and sends nothing", async () => {
      const calls = installFetch(makeFixture("draft"));
      render(<App initialUser={null} initialToken={null} />);
      fireEvent.click(await screen.findByRole("button", { name: "دخول إلى النظام" }));
      expect(screen.getByText("أدخل اسم المستخدم.")).toBeInTheDocument();
      expect(screen.getByText("أدخل كلمة المرور.")).toBeInTheDocument();
      expect(screen.getByLabelText("اسم المستخدم")).toHaveAttribute("aria-invalid", "true");
      expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
    });

    it("typing clears the login field message", async () => {
      installFetch(makeFixture("draft"));
      render(<App initialUser={null} initialToken={null} />);
      fireEvent.click(await screen.findByRole("button", { name: "دخول إلى النظام" }));
      fireEvent.change(screen.getByLabelText("اسم المستخدم"), { target: { value: "مدير" } });
      expect(screen.queryByText("أدخل اسم المستخدم.")).toBeNull();
      expect(screen.getByText("أدخل كلمة المرور.")).toBeInTheDocument();
    });
  });
```

- [ ] **Step 2: شغّل الاختبار وتأكد من الفشل**

Run: `npx vitest run src/App.test.tsx -t "A5 — الدخول والجلسة"`
Expected: FAIL — لا رسالة تحت الحقل.

- [ ] **Step 3: نفّذ التحقق المحلي**

`LoginScreen.tsx`: أضف `useState` إلى استيراد React واستورد `FieldError` من `"../../components/SharedComponents"`، ثم أضف خطأين و`onSubmit` داخلي:

```tsx
const [errors, setErrors] = useState({ username: "", password: "" });
const submit = (event: React.FormEvent) => {
  event.preventDefault();
  const next = {
    username: usernameInput.trim() ? "" : "أدخل اسم المستخدم.",
    password: passwordInput ? "" : "أدخل كلمة المرور.",
  };
  setErrors(next);
  if (next.username || next.password) return;
  void handleLogin(event);
};
```

- `<form onSubmit={submit}>`
- حقل المستخدم: `onChange` يمسح خطأه، وأضف `aria-invalid={errors.username ? true : undefined}`, `aria-describedby={errors.username ? "login-username-error" : undefined}`, `className={errors.username ? "input-invalid" : undefined}`، وبعد `<input>`: `{errors.username && <FieldError id="login-username-error">{errors.username}</FieldError>}`. نفس الشيء لكلمة المرور بـ`login-password-error`.

`SessionExpiryDialog.tsx`: نفس النمط محلياً (`errors` + `submit`)، لكن عند النجاح `void onSubmit(event)`، والمعرّفان `session-username-error` و`session-password-error`. لا تغيّر نص D3 ولا سلوك الخروج.

- [ ] **Step 4: شغّل اختبارات الدخول والجلسة**

Run: `npx vitest run src/App.test.tsx -t "A5 — الدخول" && npx vitest run src/App.session.test.tsx src/App.expiry.test.tsx`
Expected: PASS، بما فيها اختبارات D3 القائمة.

---

### Task 3: S03 الشركات وS04 المشاركون

**Files:**
- Modify: `frontend/src/screens/companies/CompaniesScreen.tsx` (سطور 127–207 و209–270)
- Modify: `frontend/src/screens/participants/ParticipantsScreen.tsx` (سطور 136–200 و240–320)
- Test: `frontend/src/App.test.tsx` (أضف `describe("A5 — أسباب التعطيل")` كشقيق لـ`describe("A5 — الدخول والجلسة")` داخل `describe("Task 21 - no prefilled financial defaults")`)

**Interfaces:**
- Consumes: `SubmitReason`, `FieldError` من Task 1.
- Produces: helper اختبار `reasonFor(button: HTMLElement): string` داخل الـdescribe الجديدة، يُستعمل في Tasks 4–6.

- [ ] **Step 1: اكتب الاختبار الفاشل**

```tsx
  describe("A5 — أسباب التعطيل", () => {
    const reasonFor = (button: HTMLElement) => {
      const id = button.getAttribute("aria-describedby");
      return id ? (document.getElementById(id)?.textContent ?? "") : "";
    };

    const cases: {
      screen: ScreenKey;
      button: string;
      reason: RegExp;
      setup?: () => void;
      fixture?: (url: string) => unknown;
    }[] = [
      { screen: "S03", button: "حفظ الشركة", reason: /تاريخ الإنشاء/ },
      { screen: "S03", button: "حفظ تقسيم الحصص", reason: /تاريخ السريان/ },
      { screen: "S04", button: "تسجيل المشاركة", reason: /تاريخ البداية/ },
      { screen: "S04", button: "حفظ نسب الجهد (100%)", reason: /تاريخ السريان/ },
    ];

    it.each(cases)("$screen $button explains why it is disabled", async (testCase) => {
      installFetch(testCase.fixture ?? makeFixture("draft"));
      render(<App initialUser={adminUser} initialToken="tok" initialScreen={testCase.screen} />);
      testCase.setup?.();
      const el = await screen.findByRole("button", { name: testCase.button });
      expect(el).toBeDisabled();
      expect(reasonFor(el)).toMatch(testCase.reason);
    });

    it("S03 puts the empty company name message under its field", async () => {
      installFetch(makeFixture("draft"));
      render(<App initialUser={adminUser} initialToken="tok" initialScreen="S03" />);
      fireEvent.change(document.getElementById("comp-founded") as HTMLInputElement, {
        target: { value: "2026-06-15" },
      });
      fireEvent.click(screen.getByRole("button", { name: "حفظ الشركة" }));
      const input = screen.getByLabelText("اسم الشركة");
      expect(input).toHaveAttribute("aria-invalid", "true");
      expect(input.closest(".form-field")).toHaveTextContent(
        "اسم الشركة مطلوب ولا يمكن أن يكون فارغاً."
      );
    });

    it("S04 puts the empty participant name message under its field", async () => {
      installFetch(makeFixture("draft"));
      render(<App initialUser={adminUser} initialToken="tok" initialScreen="S04" />);
      fireEvent.change(document.getElementById("part-start") as HTMLInputElement, {
        target: { value: "2026-06-15" },
      });
      fireEvent.click(screen.getByRole("button", { name: "تسجيل المشاركة" }));
      const input = screen.getByLabelText("الاسم الكامل");
      expect(input).toHaveAttribute("aria-invalid", "true");
      expect(input.closest(".form-field")).toHaveTextContent(
        "الاسم الكامل للمشارك مطلوب ولا يمكن أن يكون فارغاً."
      );
    });

    it("S04 explains the 100% rule when the effort sum is off", async () => {
      installFetch(makeFixture("draft"));
      render(<App initialUser={adminUser} initialToken="tok" initialScreen="S04" />);
      fireEvent.change(await screen.findByLabelText("نسبة الشريك من الجهد"), {
        target: { value: "50" },
      });
      const save = screen.getByRole("button", { name: "حفظ نسب الجهد (100%)" });
      expect(save).toBeDisabled();
      expect(reasonFor(save)).toMatch(/مجموع نسب الجهد/);
    });
  });
```

ملاحظة: `ScreenKey` مستورد أصلاً في الملف؛ إن لم يكن، استعمل `string` مع `initialScreen={key as any}` — الأول أفضل.

- [ ] **Step 2: شغّل وتأكد من الفشل**

Run: `npx vitest run src/App.test.tsx -t "A5 — أسباب التعطيل"`
Expected: FAIL — `aria-describedby` غير موجود.

- [ ] **Step 3: نفّذ S03**

`CompaniesScreen.tsx` أعلى المكوّن: `const [nameError, setNameError] = useState("");` (أضف `useState` إلى استيراد React إن لزم).

- `onChange` للاسم: `setCompName(e.target.value); setNameError("");`
- `<input id="comp-name" aria-invalid={nameError ? true : undefined} aria-describedby={nameError ? "comp-name-error" : undefined} className={nameError ? "input-invalid" : undefined} />`
- بعد الحقل: `{nameError && <FieldError id="comp-name-error">{nameError}</FieldError>}`
- سبب الزر:
```tsx
const companyReasons = [
  ...(compName.trim() ? [] : ["أدخل اسم الشركة."]),
  ...(compFounded ? [] : ["أدخل تاريخ الإنشاء."]),
];
<button ... disabled={!compFounded || guard.isBusy("company-create")} aria-describedby="company-save-reason">
...
</button>
<SubmitReason id="company-save-reason" reasons={companyReasons} />
```
ضع `<SubmitReason>` **بعد** إغلاق `.form-row` (لا داخله) في كلا النموذجين.
- في `onClick` استبدل `if (!compName.trim()) { setErrorMsg(...); return; }` بـ`if (!compName.trim()) { setNameError("اسم الشركة مطلوب ولا يمكن أن يكون فارغاً."); return; }`.
- نفس النمط لنموذج التقسيم: `reasons={splitDate ? [] : ["أدخل تاريخ السريان."]}` و`id="company-split-reason"`.

- [ ] **Step 4: نفّذ S04**

`ParticipantsScreen.tsx`: `const [nameError, setNameError] = useState("");`، ونفس ربط `part-name` بـ`part-name-error`، والسبب:
```tsx
const participantReasons = [
  ...(partName.trim() ? [] : ["أدخل الاسم الكامل للمشارك."]),
  ...(partStart ? [] : ["أدخل تاريخ البداية."]),
];
```
`aria-describedby="participant-save-reason"`، `<SubmitReason id="participant-save-reason" ... />` بعد `.form-row`.
واستبدل `setErrorMsg("الاسم الكامل للمشارك مطلوب...")` بـ`setNameError(...)`.

لنموذج نسب الجهد:
```tsx
const effortReasons = [
  ...(isEffortSum100 ? [] : ["يجب أن يكون مجموع نسب الجهد 100.00% بالضبط."]),
  ...(rebalanceSubId ? [] : ["اختر الشركة الفرعية."]),
  ...(rebalanceDate ? [] : ["أدخل تاريخ السريان."]),
];
```
`aria-describedby="effort-save-reason"`، `<SubmitReason id="effort-save-reason" ... />` بعد صف الزر.

- [ ] **Step 5: شغّل والتحقق**

Run: `npx vitest run src/App.test.tsx -t "A5 — أسباب التعطيل"`
Expected: PASS (7 اختبارات: 4 جدول + 3 حقول).

---

### Task 4: S05 رأس المال ونافذة التخصيص

**Files:**
- Modify: `frontend/src/screens/capital/CapitalScreen.tsx` (سطور 253–311، 360–410، 457–496)
- Modify: `frontend/src/screens/capital/AllocationModal.tsx` (سطور 211–221)
- Test: `frontend/src/App.test.tsx` (أضف صفوفاً إلى `cases` في `describe("A5 — أسباب التعطيل")`، وسطرين إلى اختبار Task 22 سطر 2442)
- Test: `frontend/src/components/SharedComponents` غير مطلوب

**Interfaces:**
- Consumes: `SubmitReason` من Task 1، و`reasonFor`/`cases` من Task 3.
- Produces: لا واجهة جديدة.

- [ ] **Step 1: اكتب الاختبار الفاشل**

أضف إلى `cases`:

```tsx
      { screen: "S05", button: "حفظ الإيداع وفتح نافذة التخصيص", reason: /مبلغ إيداع/ },
      {
        screen: "S05",
        button: "تنفيذ السحب المتوازن",
        reason: /تاريخ السحب/,
        setup: () => fireEvent.click(screen.getByRole("button", { name: "سحب رأسمالي" })),
      },
      {
        screen: "S05",
        button: "تنفيذ إعادة التخصيص",
        reason: /تاريخ إعادة التخصيص/,
        setup: () => fireEvent.click(screen.getByRole("button", { name: "إعادة تخصيص" })),
      },
```

وفي حلقة `it.each` نفّذ `setup` بعد العثور على الشاشة وقبل العثور على الزر:

```tsx
      testCase.setup?.();
      const el = await screen.findByRole("button", { name: button });
```

وفي اختبار Task 22 (سطر 2461 بعد `expect(confirm).toBeDisabled();`) أضف:

```tsx
    const confirmId = screen.getByRole("button", { name: "تأكيد وحفظ التخصيص" }).getAttribute("aria-describedby");
    expect(document.getElementById(confirmId ?? "")?.textContent).toMatch(/تاريخ/);
```

- [ ] **Step 2: شغّل وتأكد من الفشل**

Run: `npx vitest run src/App.test.tsx -t "S05|allocation modal"`
Expected: FAIL على أسباب S05 وعلى سطر الوصف الجديد.

- [ ] **Step 3: نفّذ S05**

`CapitalScreen.tsx` — الأسباب والحالات:

```tsx
const depositReasons = [
  ...(Number(capAmount || 0) > 0 ? [] : ["أدخل مبلغ إيداع أكبر من صفر."]),
  ...(capPartId ? [] : ["اختر المشارك."]),
  ...(capDate ? [] : ["أدخل تاريخ الإيداع في الأم."]),
];
const withdrawReasons = capDate ? [] : ["أدخل تاريخ السحب."];
const capitalReallocReasons = reallocDate ? [] : ["أدخل تاريخ إعادة التخصيص."];
```

- زر الإيداع: `aria-describedby="capital-deposit-reason"` و`<SubmitReason id="capital-deposit-reason" reasons={depositReasons} />` بعد `.form-row`.
- زر السحب: `aria-describedby="capital-withdraw-reason"` + `<SubmitReason id="capital-withdraw-reason" reasons={withdrawReasons} />`.
- زر إعادة التخصيص: `aria-describedby="capital-realloc-reason"` + `<SubmitReason id="capital-realloc-reason" reasons={capitalReallocReasons} />`.

`AllocationModal.tsx`:

```tsx
const allocationReasons = [
  ...(allocModalDate ? [] : ["أدخل تاريخ السريان."]),
  ...(allocModalSum > 0 ? [] : ["أدخل مبالغ أكبر من صفر."]),
  ...(allocModalSum > allocModalAvail + 0.005
    ? [`مجموع التخصيص يتجاوز المتاح (${formatDzd(allocModalAvail)}).`]
    : []),
  ...(allocModalRows.some((r) => Number(r.amount || 0) <= 0 || !r.subsidiary_id)
    ? ["اختر شركة فرعية وأدخل مبلغاً لكل سطر."]
    : []),
];
```
(استورد `formatDzd` إن لم يكن مستورداً.) الزر: `aria-describedby="allocation-save-reason"`، و`<SubmitReason id="allocation-save-reason" reasons={allocationReasons} />` بعد صف الزر.

- [ ] **Step 4: شغّل والتحقق**

Run: `npx vitest run src/App.test.tsx -t "S05|allocation modal" && npx vitest run src/App.test.tsx -t "A5 — أسباب التعطيل"`
Expected: PASS.

---

### Task 5: S06 وS09 وS10 وS12 وS16

**Files:**
- Modify: `frontend/src/screens/budgets/BudgetsScreen.tsx` (سطور 86–94)
- Modify: `frontend/src/screens/loans/LoansScreen.tsx` (سطور 185–219، 254–281، 404–435)
- Modify: `frontend/src/screens/profits/EntitlementsScreen.tsx` (سطور 187–217)
- Modify: `frontend/src/screens/assets/AssetsScreen.tsx` (سطور 168–186)
- Modify: `frontend/src/screens/admin/AdminSettingsScreen.tsx` (سطور 107–134)
- Test: `frontend/src/App.test.tsx` (صفوف في `cases` + اختبار مدة الأصل)

**Interfaces:**
- Consumes: `SubmitReason`, `FieldError` من Task 1 و`cases` من Task 3.
- Produces: لا واجهة جديدة.

- [ ] **Step 1: اكتب الاختبار الفاشل**

أضف إلى `cases`:

```tsx
      {
        screen: "S06",
        button: "ميزانية جديدة",
        reason: /اختر الفرعية والسنة التجارية أولاً/,
        fixture: (url) =>
          /\/api\/(companies|fiscal-years)\//.test(url) ? [] : makeFixture("draft")(url),
      },
      { screen: "S09", button: "حفظ السلفة", reason: /تاريخ السلفة/ },
      {
        screen: "S09",
        button: "تسجيل التسديد",
        reason: /تاريخ التسديد/,
      },
      {
        screen: "S09",
        button: "اعتماد إعادة التخصيص",
        reason: /تاريخ إعادة التخصيص/,
        setup: () =>
          fireEvent.click(
            screen.getByRole("button", { name: "ب. إعادة تخصيص رأس المال (قرار الأم)" })
          ),
      },
      { screen: "S10", button: "تسجيل الدفعة", reason: /تاريخ الدفع/ },
      { screen: "S12", button: "حفظ الأصل", reason: /تاريخ الشراء/ },
      { screen: "S16", button: "إصدار جديد", reason: /تاريخ السريان/ },
```

وأضف اختبار الحقل:

```tsx
    it("S12 puts the asset life message under its field", async () => {
      installFetch(makeFixture("draft"));
      render(<App initialUser={adminUser} initialToken="tok" initialScreen="S12" />);
      const life = await screen.findByLabelText(/مدة الاهتلاك/);
      fireEvent.change(life, { target: { value: "-2.5" } });
      expect(life).toHaveAttribute("aria-invalid", "true");
      expect(life.closest(".form-field")).toHaveTextContent(
        "مدة الاهتلاك يجب أن تكون عدداً صحيحاً لا يقل عن سنة واحدة."
      );
    });
```

- [ ] **Step 2: شغّل وتأكد من الفشل**

Run: `npx vitest run src/App.test.tsx -t "A5 — أسباب التعطيل"`
Expected: FAIL — الصفوف الجديدة بلا أسباب.

- [ ] **Step 3: نفّذ S06 وS09 وS10 وS16**

- `BudgetsScreen.tsx`: استبدل `<div style={{ color: "#c53030", ... }}>اختر الفرعية والسنة التجارية أولاً</div>` بـ`<SubmitReason id="budget-create-reason" reasons={missingIds ? ["اختر الفرعية والسنة التجارية أولاً"] : []} />` (احذف الـdiv من داخل `.form-row`، وضع `<SubmitReason>` بعده)، وأضف على الزر `aria-describedby="budget-create-reason"`.
- `LoansScreen.tsx`: أسباب مثل S05:
  - حفظ السلفة: `loanDate ? [] : ["أدخل تاريخ السلفة."]`، id `loan-save-reason`.
  - تسجيل التسديد: `repayDate ? [] : ["أدخل تاريخ التسديد."]`، id `loan-repay-reason`.
  - اعتماد إعادة التخصيص: `reallocDate ? [] : ["أدخل تاريخ إعادة التخصيص."]`، id `loan-realloc-reason`.
  ضع كل `<SubmitReason>` بعد صف الزر.
- `EntitlementsScreen.tsx`: `payDate ? [] : ["أدخل تاريخ الدفع."]`، id `payment-save-reason`.
- `AdminSettingsScreen.tsx`: `ruleDate ? [] : ["أدخل تاريخ السريان."]`، id `settings-save-reason`.

- [ ] **Step 4: نفّذ S12**

`AssetsScreen.tsx`:
- أضف `const [assetLifeError, setAssetLifeError] = useState("");` أعلى المكوّن.
- في `onChange` لمدة الاهتلاك: استبدل `setErrorMsg(ASSET_LIFE_ERROR)` بـ`setAssetLifeError(ASSET_LIFE_ERROR)`، وأضف `else` يمسحها عند صحة القيمة.
- في `onClick` استبدل `setErrorMsg(ASSET_LIFE_ERROR)` بـ`setAssetLifeError(ASSET_LIFE_ERROR)` ثم `return`.
- على الحقل: `aria-invalid={assetLifeError ? true : undefined}`, `aria-describedby={assetLifeError ? "asset-life-error" : undefined}`, `className={assetLifeError ? "input-invalid" : undefined}`، وبعده `{assetLifeError && <FieldError id="asset-life-error">{assetLifeError}</FieldError>}`.
- زر الأصل: `aria-describedby="asset-save-reason"` + `<SubmitReason id="asset-save-reason" reasons={assetDate ? [] : ["أدخل تاريخ الشراء."]} />` بعد `.form-row`.

- [ ] **Step 5: شغّل والتحقق**

Run: `npx vitest run src/App.test.tsx -t "A5 — أسباب التعطيل" && npx vitest run src/App.test.tsx -t "Task 14|S12"`
Expected: PASS، بما فيه اختبار «اختر الفرعية والسنة التجارية أولاً» القائم.

---

### Task 6: S13 الزكاة — M-10

**Files:**
- Modify: `frontend/src/screens/zakat/ZakatScreen.tsx` (سطور 69–214)
- Test: `frontend/src/App.test.tsx` (fixture: `makeFixture` سطور 562–650؛ اختبارات M-10 جديدة)
- Test: صف واحد في `cases` لزر التسبيق

**Interfaces:**
- Consumes: `SubmitReason` من Task 1.
- Produces: `selectedFy`, `zakatRowsForFy`, `calcReasons`, `approveReasons` داخل `ZakatScreen` (أسماء محلية، لا تصدير).

- [ ] **Step 1: حدّث الـfixture وحافظ على اختبار الحارس**

في `makeFixture` قبل `if (url.includes("/api/capital/"))` أضف:

```tsx
    if (url === "/api/zakat/") {
      return [
        {
          id: 1,
          person_name: "شريك الجهد",
          fiscal_year: "2026",
          version: 1,
          status: "approved",
          own_funds: "100.00",
          non_zakat_share: "0.00",
          base: "100.00",
          due: "10.00",
          advances_share: "0.00",
          carried_in: "0.00",
          carried_out: "0.00",
          remaining: "10.00",
        },
      ];
    }
```

- [ ] **Step 2: اكتب الاختبارات الفاشلة**

أضف صفاً إلى `cases`:

```tsx
      { screen: "S13", button: "تسجيل تسبيق زكاة", reason: /تاريخ الدفع/ },
```

وأضف describe جديداً **بعد** والد `Task 21` (مستقل، بمخزن fetch محلي):

```tsx
describe("A5 — M-10 الزكاة", () => {
  const renderZakat = (fixture: (url: string) => unknown) => {
    const calls: { url: string; method: string }[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      calls.push({ url, method: init?.method ?? "GET" });
      return new Response(JSON.stringify(fixture(url) ?? []), { status: 200 });
    });
    render(<App initialUser={adminUser} initialToken="tok" initialScreen="S13" />);
    return calls;
  };
  const base = (url: string) => {
    if (url.includes("/api/fiscal-years/")) return [{ id: 1, label: "2026" }];
    if (url === "/api/zakat/") return [];
    return [];
  };

  const zakatRow = (overrides: Record<string, unknown>) => ({
    id: 1,
    person_name: "شريك الجهد",
    fiscal_year: "2026",
    version: 1,
    status: "approved",
    own_funds: "100.00",
    non_zakat_share: "0.00",
    base: "100.00",
    due: "10.00",
    advances_share: "0.00",
    carried_in: "0.00",
    carried_out: "0.00",
    remaining: "10.00",
    ...overrides,
  });

  it("with no fiscal year both buttons are disabled and say so", async () => {
    const calls = renderZakat(() => []);
    const calc = await screen.findByRole("button", { name: "حساب الزكاة" });
    const approve = screen.getByRole("button", { name: "اعتماد الزكاة" });
    expect(calc).toBeDisabled();
    expect(approve).toBeDisabled();
    expect(
      document.getElementById(calc.getAttribute("aria-describedby") as string)?.textContent
    ).toMatch(/لا توجد سنة تجارية/);
    fireEvent.click(calc);
    fireEvent.click(approve);
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });

  it("with a fiscal year but no calculations, approve stays disabled", async () => {
    renderZakat(base);
    const calc = await screen.findByRole("button", { name: "حساب الزكاة" });
    await waitFor(() => expect(calc).toBeEnabled());
    const approve = screen.getByRole("button", { name: "اعتماد الزكاة" });
    expect(approve).toBeDisabled();
    expect(
      document.getElementById(approve.getAttribute("aria-describedby") as string)?.textContent
    ).toMatch(/لا توجد حسابات زكاة لهذه السنة/);
  });

  it("rows for another year do not enable approve", async () => {
    renderZakat((url) => {
      if (url.includes("/api/fiscal-years/")) return [{ id: 1, label: "2026" }];
      if (url === "/api/zakat/") return [zakatRow({ fiscal_year: "2027" })];
      return [];
    });
    const approve = await screen.findByRole("button", { name: "اعتماد الزكاة" });
    await waitFor(() => expect(approve).toBeDisabled());
    expect(
      document.getElementById(approve.getAttribute("aria-describedby") as string)?.textContent
    ).toMatch(/لا توجد حسابات زكاة لهذه السنة/);
  });

  it("an incomplete draft blocks approve even beside an approved row", async () => {
    renderZakat((url) => {
      if (url.includes("/api/fiscal-years/")) return [{ id: 1, label: "2026" }];
      if (url === "/api/zakat/")
        return [
          zakatRow({ id: 1, person_name: "شريك معتمد" }),
          zakatRow({ id: 2, person_name: "شريك ناقص", status: "draft_incomplete" }),
        ];
      return [];
    });
    const approve = await screen.findByRole("button", { name: "اعتماد الزكاة" });
    await waitFor(() => expect(approve).toBeDisabled());
    expect(
      document.getElementById(approve.getAttribute("aria-describedby") as string)?.textContent
    ).toMatch(/مسودة غير مكتملة/);
  });
});
```

- [ ] **Step 3: شغّل وتأكد من الفشل**

Run: `npx vitest run src/App.test.tsx -t "A5 — M-10"`
Expected: FAIL — الزرّان مفعّلان أو بلا وصف.

- [ ] **Step 4: نفّذ منطق ZakatScreen**

قبل `return` في `ZakatScreen`:

```tsx
const noFiscalYears = fiscalYears.length === 0;
const selectedFy = fiscalYears.find((fy) => String(fy.id) === zakatFyId);
const zakatRowsForFy = selectedFy
  ? zakatList.filter((z) => z.fiscal_year === selectedFy.label)
  : [];
const calcReasons = noFiscalYears
  ? ["لا توجد سنة تجارية معرّفة؛ أنشئها من «الاستيراد والترحيل»."]
  : zakatFyId
    ? []
    : ["اختر السنة التجارية."];
const approveReasons = [
  ...calcReasons,
  ...(!noFiscalYears && zakatFyId && zakatRowsForFy.length === 0
    ? ["لا توجد حسابات زكاة لهذه السنة؛ احسب الزكاة أولاً."]
    : []),
  ...(zakatRowsForFy.some((z) => z.status === "draft_incomplete")
    ? ["أكمل حسابات الزكاة (مسودة غير مكتملة) قبل الاعتماد."]
    : []),
];
const advanceReasons = zakatAdvDate ? [] : ["أدخل تاريخ الدفع."];
```

- زر الحساب: `disabled={calcReasons.length > 0 || guard.isBusy("zakat-calculate")}` + `aria-describedby="zakat-calc-reason"`.
- زر الاعتماد: `disabled={approveReasons.length > 0 || guard.isBusy("zakat-approve")}` + `aria-describedby="zakat-approve-reason"`.
- زر التسبيق: `aria-describedby="zakat-advance-reason"`.
- بعد `.form-row` الأول: `<SubmitReason id="zakat-calc-reason" reasons={calcReasons} />` و`<SubmitReason id="zakat-approve-reason" reasons={approveReasons} />` (كل واحد بعد الصف أو معاً بعده).
- بعد صف التسبيق: `<SubmitReason id="zakat-advance-reason" reasons={advanceReasons} />`.

- [ ] **Step 5: شغّل والتحقق**

Run: `npx vitest run src/App.test.tsx -t "A5 — M-10|A5 — أسباب التعطيل|zakat"`
Expected: PASS، بما فيه اختبار الحارس `S13 zakat approve` وTask 7 (`zakat advance refresh`).

---

### Task 7: S17 الاستيراد ونافذة السبب

**Files:**
- Modify: `frontend/src/screens/admin/AdminImportScreen.tsx` (سطور 116–162)
- Modify: `frontend/src/components/SharedComponents.tsx` (`ReasonDialog` سطور 190–223)
- Test: `frontend/src/App.test.tsx` (اختبار استيراد + توسيع اختبار ReasonDialog سطر 100)
- Create: لا

**Interfaces:**
- Consumes: `FieldError`, `SubmitReason` من Task 1.
- Produces: لا واجهة جديدة.

- [ ] **Step 1: اكتب الاختبار الفاشل**

أضف داخل `describe("A5 — أسباب التعطيل")`:

```tsx
    it("S17 puts the JSON message under the textarea and sends nothing", async () => {
      const calls = installFetch(makeFixture("draft"));
      render(<App initialUser={adminUser} initialToken="tok" initialScreen="S17" />);
      const box = await screen.findByLabelText(/بيانات دفعة الترحيل/);
      fireEvent.click(screen.getByRole("button", { name: "تنفيذ الاستيراد المتوازن" }));
      expect(box).toHaveAttribute("aria-invalid", "true");
      expect(box.closest(".form-field")).toHaveTextContent(/صيغة ملف JSON غير صالحة/);
      expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
    });
```

وفي اختبار `ReasonDialog disables confirm button until mandatory reason is entered` أضف بعد `expect(confirm).toBeDisabled();`:

```tsx
    expect(
      document.getElementById(confirm.getAttribute("aria-describedby") as string)?.textContent
    ).toMatch(/اكتب سبب العملية/);
```

- [ ] **Step 2: شغّل وتأكد من الفشل**

Run: `npx vitest run src/App.test.tsx -t "S17 puts the JSON|ReasonDialog"`
Expected: FAIL.

- [ ] **Step 3: نفّذ S17**

`AdminImportScreen.tsx`: `const [jsonError, setJsonError] = useState("");`

- `onChange` للـtextarea: `setImportJsonText(e.target.value); setJsonError("");`
- `<textarea ... aria-invalid={jsonError ? true : undefined} aria-describedby={jsonError ? "import-json-error" : undefined} className={jsonError ? "input-invalid" : undefined} />`
- بعد الحاوية: `{jsonError && <FieldError id="import-json-error">{jsonError}</FieldError>}` — ليظهر داخل `.form-field` إن أمكن، وإلا مباشرة تحت الtextarea.
- في `catch` الخاص بـ`JSON.parse`: `setJsonError("صيغة ملف JSON غير صالحة. يرجى التحقق من الأقواس والفواصل."); return;` بدل `setErrorMsg`.

- [ ] **Step 4: نفّذ ReasonDialog**

في `SharedComponents.tsx` زر التأكيد: `aria-describedby="reason-dialog-hint"`، وبعد `.form-row`:

```tsx
<SubmitReason
  id="reason-dialog-hint"
  reasons={reason.trim() ? [] : ["اكتب سبب العملية أولاً."]}
/>
```

- [ ] **Step 5: شغّل والتحقق**

Run: `npx vitest run src/App.test.tsx -t "SharedComponents|S17|ReasonDialog"`
Expected: PASS.

---

### Task 8: التحقق الكامل والحصر البصري والإيداع

**Files:**
- Modify: لا ملفات منتج جديدة؛ إصلاح أي كسر يظهر.
- Test: `frontend/src/**`

- [ ] **Step 1: شغّل كل الاختبارات**

Run: `npx vitest run`
Expected: كل الملفات ناجحة (146 + الجديدة)، وعدد تحذيرات `act` لا يزيد عن 28 كلها من `App.test.tsx`.

- [ ] **Step 2: ابنِ**

Run: `npm run build`
Expected: نجاح. ثم: `git checkout -- frontend/tsconfig.tsbuildinfo`.

- [ ] **Step 3: تحقق من القيود**

Run: `git status --porcelain`
Expected: فقط ملفات `frontend/src/**` و`docs/superpowers/specs/**` و`docs/superpowers/plans/**`.
Run: `Select-String -Path frontend/src/components/SharedComponents.tsx,frontend/src/screens/budgets/BudgetsScreen.tsx -Pattern "#991b1b|#c53030"`
Expected: لا نتائج في الأسطر المعدّلة.

- [ ] **Step 4: الفحص البصري**

شغّل Django على `kds_group` وVite (`:5173`) مؤقتاً، ثم افتح S03/S04/S05/S13 على 1280×800 و390×844 وتحقق: السبب ظاهر بجانب الزر، لا تمرير أفقي، لا تزاحم، والرسائل تحت الحقول. احفظ اللقطات في `audit/a5-*.png` (غير متتبعة)، وأوقف الخادمين المؤقتين بالـPID بعد الانتهاء.

- [ ] **Step 5: الإيداع**

```bash
cmd /c "cd /d C:\Users\Admin\.freebuff\worktrees\678a6394\invest && git add frontend/src/components/SharedComponents.tsx frontend/src/components/SessionExpiryDialog.tsx frontend/src/components/SubmitFeedback.test.tsx frontend/src/styles.css frontend/src/screens frontend/src/App.tsx frontend/src/App.test.tsx docs/superpowers/specs docs/superpowers/plans && git commit -m \"phase-A5: أخطاء أسفل الحقل وأسباب تعطيل الإرسال وM-10\""
```

Expected: commit واحد، بلا `audit/` أو `prototype/` أو `*.cjs` أو `tsbuildinfo`.
