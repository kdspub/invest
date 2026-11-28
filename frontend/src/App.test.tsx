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
});
