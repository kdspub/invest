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
    const { rerender } = render(<BalanceCheck poolTotal={100000} allocatedTotal={100000} />);
    expect(
      screen.getByText(/التوازن متحقق \(مجموع التخصيصات يساوي رأس المال المجمّع تماماً\)/)
    ).toBeInTheDocument();

    rerender(<BalanceCheck poolTotal={100000} allocatedTotal={80000} />);
    expect(
      screen.getByText(/تحذير: التخصيصات لا تساوي رأس المال المجمّع — العملية مرفوضة/)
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

  it("S05 Capital screen blocks unbalanced capital addition and succeeds when balanced", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input: RequestInfo | URL, init) => {
      const url = String(input);
      if (url.includes("/api/capital/add/") && init?.method === "POST") {
        return new Response(JSON.stringify({ operation_id: 1 }), { status: 201 });
      }
      if (url.includes("/api/capital/")) {
        return new Response(
          JSON.stringify({
            pool_balance: "500000.00",
            allocated_balance: "500000.00",
            subsidiary_allocations: [],
            movements: [],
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
      expect(screen.getByText("إضافة رأس مال مع التخصيص المقابل")).toBeInTheDocument()
    );

    const allocInput = screen.getByLabelText("مبلغ التخصيص للفرعية (د.ج)");
    const execBtn = screen.getByText("تنفيذ العملية المتوازنة");

    // Unbalanced: pool addition 100,000 vs allocation 50,000 -> disabled
    fireEvent.change(allocInput, { target: { value: "50000.00" } });
    expect(execBtn).toBeDisabled();

    // Balanced: 100,000 == 100,000 -> enabled -> click succeeds
    fireEvent.change(allocInput, { target: { value: "100000.00" } });
    expect(execBtn).not.toBeDisabled();
    fireEvent.click(execBtn);
    await waitFor(() =>
      expect(
        screen.getByText("تم تسجيل الإضافة الرأسمالية والتخصيص المقابل بنجاح.")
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
});
