/**
 * Phase 13 component tests: testing financial screens (success + rejection),
 * shared components, role-based button visibility, and Arabic-only RTL text.
 */
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import App from "./App";
import {
  BalanceCheck,
  MoneyInput,
  ReasonDialog,
  StatusBadge,
} from "./components/SharedComponents";

const adminUser = {
  id: 1,
  username: "مدير",
  role: "admin",
  is_admin: true,
  subsidiary_ids: [1],
};

const partnerUser = {
  id: 2,
  username: "شريك",
  role: "effort_partner",
  is_admin: false,
  subsidiary_ids: [1],
};

beforeEach(() => {
  vi.restoreAllMocks();
});

const assetFetchMock = () =>
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input: RequestInfo | URL, init) => {
    const url = String(input);
    if (url.includes("/api/assets/") && init?.method === "POST") {
      return new Response(JSON.stringify({ id: 1 }), { status: 201 });
    }
    if (url.includes("/api/assets/")) {
      return new Response(JSON.stringify([]), { status: 200 });
    }
    if (url.includes("/api/companies/")) {
      return new Response(
        JSON.stringify([
          {
            id: 1,
            name: "فرعية الأصول",
            type: "subsidiary",
            sector: "تقنية",
            founded_on: "2026-01-01",
            is_active: true,
          },
        ]),
        { status: 200 }
      );
    }
    return new Response(JSON.stringify([]), { status: 200 });
  });

describe("SharedComponents", () => {
  it("MoneyInput rejects negative numbers when allowNegative is false", () => {
    const onChange = vi.fn();
    render(<MoneyInput id="m1" label="مبلغ الإضافة" value="100.00" onChange={onChange} />);
    const input = screen.getByLabelText("مبلغ الإضافة (د.ج)");
    fireEvent.change(input, { target: { value: "-50" } });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText("لا يجوز إدخال مبلغ سالب في هذا الحقل.")).toBeInTheDocument();
  });

  it("BalanceCheck displays balanced and unbalanced states in Arabic", () => {
    const { rerender } = render(
      <BalanceCheck poolTotal={100000} allocatedTotal={100000} unallocatedTotal={0} />
    );
    expect(
      screen.getByText(/التوازن متحقق \(مجموع التخصيصات يساوي رأس المال المجمّع تماماً 100%\)/)
    ).toBeInTheDocument();

    rerender(<BalanceCheck poolTotal={100000} allocatedTotal={80000} unallocatedTotal={20000} />);
    expect(
      screen.getByText(/في صندوق الشركة الأم بانتظار التخصيص/)
    ).toBeInTheDocument();

    rerender(<BalanceCheck poolTotal={100000} allocatedTotal={120000} unallocatedTotal={-20000} />);
    expect(
      screen.getByText(/تحذير: معادلة توازن رأس المال غير متحققة — العملية مرفوضة/)
    ).toBeInTheDocument();
  });

  it("ReasonDialog disables confirm button until mandatory reason is entered", () => {
    const onConfirm = vi.fn();
    const { rerender } = render(
      <ReasonDialog
        title="إصدار نسخة تصحيحية"
        reason=""
        onChangeReason={() => {}}
        onConfirm={onConfirm}
        onCancel={() => {}}
      />
    );
    const btn = screen.getByText("تأكيد العملية الموثقة");
    expect(btn).toBeDisabled();

    rerender(
      <ReasonDialog
        title="إصدار نسخة تصحيحية"
        reason="تصحيح خطأ محاسبي موثق"
        onChangeReason={() => {}}
        onConfirm={onConfirm}
        onCancel={() => {}}
      />
    );
    expect(btn).not.toBeDisabled();
  });

  it("StatusBadge renders Arabic status labels", () => {
    render(<StatusBadge status="draft_incomplete" />);
    expect(screen.getByText("مسودة غير مكتملة")).toBeInTheDocument();
  });
});

describe("Financial Screens (Success + Rejection + Role Visibility)", () => {
  it("S04 Effort Rebalance disables save when sum != 100% and succeeds when sum == 100%", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/companies/") && url.includes("/effort/")) {
        return new Response(JSON.stringify({ assignment_ids: [1] }), { status: 201 });
      }
      if (url.includes("/api/companies/")) {
        return new Response(
          JSON.stringify([
            {
              id: 1,
              name: "فرعية الاختبار",
              type: "subsidiary",
              sector: "تقنية",
              founded_on: "2026-01-01",
              is_active: true,
            },
          ]),
          { status: 200 }
        );
      }
      if (url.includes("/api/participants/")) {
        return new Response(
          JSON.stringify([
            {
              id: 10,
              person_id: 10,
              full_name: "أحمد شريك الجهد",
              kind: "effort_only",
              started_on: "2026-01-01",
            },
          ]),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    });

    render(<App initialUser={adminUser} initialToken="tok" initialScreen="S04" />);
    await waitFor(() =>
      expect(screen.getAllByText("أحمد شريك الجهد").length).toBeGreaterThan(0)
    );

    const ratioInput = screen.getByLabelText("نسبة الشريك من الجهد (%)");
    // Change to 80% -> sum != 100% -> save button disabled (rejection state)
    fireEvent.change(ratioInput, { target: { value: "80" } });
    const saveBtn = screen.getByText("حفظ نسب الجهد (100%)");
    expect(saveBtn).toBeDisabled();

    // Change back to 100% -> enabled -> click succeeds
    fireEvent.change(ratioInput, { target: { value: "100" } });
    expect(saveBtn).not.toBeDisabled();
    fireEvent.click(saveBtn);
    await waitFor(() =>
      expect(screen.getByText("تم تحديث وموازنة نسب الجهد بنجاح.")).toBeInTheDocument()
    );
  });

  it("S05 Capital screen deposits into parent pool and opens allocation modal", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input: RequestInfo | URL, init) => {
      const url = String(input);
      if (url.includes("/api/capital/add/") && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            operation_id: 1,
            capital_movement_id: 10,
            participation_id: 1,
            participant_name: "مستثمر أ",
            deposited_amount: "100000.00",
            unallocated_balance: "100000.00",
            effective_on: "2026-01-01",
          }),
          { status: 201 }
        );
      }
      if (url.includes("/api/capital/allocate/") && init?.method === "POST") {
        return new Response(
          JSON.stringify({ operation_id: 2, unallocated_balance: "0.00" }),
          { status: 201 }
        );
      }
      if (url.includes("/api/capital/")) {
        return new Response(
          JSON.stringify({
            pool_balance: "500000.00",
            allocated_balance: "500000.00",
            unallocated_balance: "0.00",
            subsidiary_allocations: [],
            investor_balances: [],
            movements: [],
            allocation_movements: [],
          }),
          { status: 200 }
        );
      }
      if (url.includes("/api/companies/")) {
        return new Response(
          JSON.stringify([
            {
              id: 1,
              name: "فرعية أ",
              type: "subsidiary",
              sector: "تجارة",
              founded_on: "2026-01-01",
              is_active: true,
            },
          ]),
          { status: 200 }
        );
      }
      if (url.includes("/api/participants/")) {
        return new Response(
          JSON.stringify([
            {
              id: 1,
              person_id: 1,
              full_name: "مستثمر أ",
              kind: "money_only",
              started_on: "2026-01-01",
            },
          ]),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    });

    render(<App initialUser={adminUser} initialToken="tok" initialScreen="S05" />);
    await waitFor(() =>
      expect(screen.getByText("إيداع رأس مال جديد في صندوق الشركة الأم")).toBeInTheDocument()
    );

    const execBtn = screen.getByText("حفظ الإيداع وفتح نافذة التخصيص");
    fireEvent.click(execBtn);
    await waitFor(() =>
      expect(
        screen.getByText(/تخصيص رأس المال من صندوق الشركة الأم — المستثمر: مستثمر أ/)
      ).toBeInTheDocument()
    );

    const allocInput = screen.getByLabelText("مبلغ التخصيص للفرعية (د.ج)");
    const confirmAllocBtn = screen.getByText("تأكيد وحفظ التخصيص");

    // Exceeding available unallocated balance (150,000 > 100,000) -> disabled
    fireEvent.change(allocInput, { target: { value: "150000.00" } });
    expect(confirmAllocBtn).toBeDisabled();

    // Valid allocation (100,000 <= 100,000) -> enabled -> click succeeds
    fireEvent.change(allocInput, { target: { value: "100000.00" } });
    expect(confirmAllocBtn).not.toBeDisabled();
    fireEvent.click(confirmAllocBtn);
    await waitFor(() =>
      expect(
        screen.getByText(/تم تخصيص مبلغ 100,000.00 د.ج من رصيد مستثمر أ بنجاح/)
      ).toBeInTheDocument()
    );
  });

  it("Hides sensitive admin buttons and navigation items from non-admin effort_partner", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      return new Response(JSON.stringify([]), { status: 200 });
    });

    render(<App initialUser={partnerUser} initialToken="tok" initialScreen="S03" />);
    // Admin-only nav items (الإعدادات، الاستيراد والترحيل) are hidden
    expect(screen.queryByText("الإعدادات")).not.toBeInTheDocument();
    expect(screen.queryByText("الاستيراد والترحيل")).not.toBeInTheDocument();
    // Admin-only company creation form is hidden
    expect(screen.queryByText("إضافة شركة جديدة")).not.toBeInTheDocument();
  });

  it("S12 rejects invalid asset life before sending the asset", async () => {
    const fetchMock = assetFetchMock();
    render(<App initialUser={adminUser} initialToken="tok" initialScreen="S12" />);
    await waitFor(() =>
      expect(screen.getByLabelText(/مدة الاهتلاك/)).toBeInTheDocument()
    );

    fireEvent.change(screen.getByLabelText(/مدة الاهتلاك/), { target: { value: "-2.5" } });
    fireEvent.click(screen.getByRole("button", { name: /حفظ الأصل/ }));

    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining("/api/assets/"),
      expect.objectContaining({ method: "POST" })
    );
    expect(
      screen.getByText(/مدة الاهتلاك يجب أن تكون عدداً صحيحاً لا يقل عن سنة واحدة/)
    ).toBeInTheDocument();
  });

  it("S12 sends the validated 4-year life and previews 4 full years", async () => {
    const fetchMock = assetFetchMock();
    render(<App initialUser={adminUser} initialToken="tok" initialScreen="S12" />);
    await waitFor(() =>
      expect(screen.getByLabelText(/مدة الاهتلاك/)).toBeInTheDocument()
    );

    fireEvent.change(screen.getByLabelText(/مدة الاهتلاك/), { target: { value: "4" } });
    expect(screen.getByText(/1461 يوماً/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /حفظ الأصل/ }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/api/assets/"),
        expect.objectContaining({
          method: "POST",
          body: expect.stringContaining('"useful_life_years":4'),
        })
      )
    );
  });

  it("S08 correction button disabled while saving", async () => {
    let finishCorrection: ((value: Response) => void) | undefined;
    const correctionRequest = new Promise<Response>((resolve) => {
      finishCorrection = resolve;
    });
    const budgetDetail = {
      id: 1,
      subsidiary_id: 1,
      subsidiary_name: "فرعية الاختبار",
      fiscal_year: "2026",
      version: 1,
      kind: "original",
      status: "approved",
      needs_review: false,
      prev_result: "0.00",
      diff_ratio: null,
      lines: [],
      totals: {
        total_assets: "0.00",
        total_capital: "0.00",
        total_debts: "0.00",
        result_before_grants: "0.00",
        net_result: "0.00",
      },
    };

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input: RequestInfo | URL, init) => {
      const url = String(input);
      if (url === "/api/budgets/" && init?.method === "POST") {
        return correctionRequest;
      }
      if (url === "/api/budgets/") {
        return new Response(
          JSON.stringify([
            {
              id: 1,
              subsidiary_name: "فرعية الاختبار",
              fiscal_year: "2026",
              version: 1,
              kind: "original",
              status: "approved",
            },
          ]),
          { status: 200 }
        );
      }
      if (url === "/api/budgets/1/") {
        return new Response(JSON.stringify(budgetDetail), { status: 200 });
      }
      if (url === "/api/budgets/2/") {
        return new Response(
          JSON.stringify({ ...budgetDetail, id: 2, version: 2, status: "draft" }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    });

    render(<App initialUser={adminUser} initialToken="tok" initialScreen="S06" />);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "فتح الميزانية" })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole("button", { name: "فتح الميزانية" }));

    const correctionBtn = await screen.findByRole("button", { name: /إصدار نسخة تصحيحية/ });
    await waitFor(() => expect(correctionBtn).not.toBeDisabled());
    fireEvent.click(correctionBtn);
    fireEvent.change(screen.getByLabelText("السبب الإلزامي للتصحيح أو العكس"), {
      target: { value: "تصحيح موثق" },
    });
    fireEvent.click(screen.getByRole("button", { name: "تأكيد العملية الموثقة" }));

    await waitFor(() => expect(correctionBtn).toBeDisabled());

    finishCorrection?.(new Response(JSON.stringify({ id: 2 }), { status: 201 }));
    await waitFor(() =>
      expect(screen.getByText("تم إنشاء مسودة النسخة التصحيحية.")).toBeInTheDocument()
    );
  });

  it("S09 hides approve after distribution is approved", async () => {
    let distributionApproved = false;
    let approveCalls = 0;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input: RequestInfo | URL, init) => {
      const url = String(input);
      if (url === "/api/distributions/approve/" && init?.method === "POST") {
        approveCalls += 1;
        distributionApproved = true;
        return new Response(
          JSON.stringify({ distribution_id: 501, status: "approved", entitlement_ids: [901] }),
          { status: 200 }
        );
      }
      if (url === "/api/distributions/") {
        return new Response(
          JSON.stringify(
            distributionApproved
              ? [
                  {
                    id: 501,
                    budget_id: 101,
                    subsidiary_name: "فرعية التوزيع",
                    fiscal_year: "2026",
                    result_before_grants: "150000.00",
                    grants_total: "0.00",
                    net_result: "150000.00",
                    status: "approved",
                    lines: [],
                  },
                ]
              : []
          ),
          { status: 200 }
        );
      }
      if (url === "/api/budgets/") {
        return new Response(
          JSON.stringify([
            {
              id: 101,
              subsidiary_id: 1,
              subsidiary_name: "فرعية التوزيع",
              fiscal_year: "2026",
              version: 1,
              kind: "original",
              status: "approved",
            },
          ]),
          { status: 200 }
        );
      }
      if (url === "/api/entitlements/") {
        return new Response(
          JSON.stringify(
            distributionApproved
              ? [{ id: 901, participant_name: "أمين شريك الجهد والمال", amount: "150000.00" }]
              : []
          ),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    });

    render(<App initialUser={adminUser} initialToken="tok" initialScreen="S09" />);
    const approveBtn = await screen.findByRole("button", {
      name: "اعتماد توزيع فرعية التوزيع (2026)",
    });
    fireEvent.click(approveBtn);

    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "اعتماد توزيع فرعية التوزيع (2026)" })
      ).not.toBeInTheDocument()
    );
    expect(approveCalls).toBe(1);
  });
});
