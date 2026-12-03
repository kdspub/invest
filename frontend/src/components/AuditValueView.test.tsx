import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AuditValueView } from "./AuditValueView";

/**
 * A2 — عارض مقارنة التغييرات يجب أن يعرض جدولاً عربياً،
 * لا JSON إنجليزياً خاماً ولا طوابع ISO.
 */
describe("AuditValueView", () => {
  const allocationPayload = {
    kind: "allocation",
    entered_at: "2026-11-27T21:25:23.146198+00:00",
    effective_on: "2026-02-01",
    capital_movements: [],
    allocation_movements: [
      {
        id: 9,
        amount: "2000000.00",
        subsidiary_id: 4,
        participation_id: 2,
        source_capital_movement_id: 6,
      },
    ],
  };

  it("يعرض الحقول بعناوين عربية بدل المفاتيح التقنية", () => {
    render(<AuditValueView value={allocationPayload} />);
    expect(screen.getByText("نوع الحركة")).toBeInTheDocument();
    expect(screen.getByText("تاريخ السريان")).toBeInTheDocument();
    expect(screen.getByText("وقت الإدخال")).toBeInTheDocument();
    expect(screen.getByText("حركات التخصيص")).toBeInTheDocument();
  });

  it("ينسّق المبالغ والتواريخ والأنواع داخل الجدول", () => {
    render(<AuditValueView value={allocationPayload} />);
    expect(screen.getByText("2,000,000.00 د.ج")).toBeInTheDocument();
    expect(screen.getByText("2026/02/01")).toBeInTheDocument();
    expect(screen.getByText("2026/11/27 21:25")).toBeInTheDocument();
    expect(screen.getByText("تخصيص رأس مال")).toBeInTheDocument();
  });

  it("لا يترك أي مفتاح إنجليزي أو تاريخ ISO أو JSON خام", () => {
    const { container } = render(<AuditValueView value={allocationPayload} />);
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/allocation_movements|capital_movements|entered_at|effective_on/);
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(text).not.toContain("{");
    expect(container.querySelector("pre")).toBeNull();
  });

  it("يعرض القائمة الفارغة نصاً عربياً واضحاً", () => {
    render(<AuditValueView value={[]} />);
    expect(screen.getByText("لا يوجد")).toBeInTheDocument();
  });

  it("يعرض سجلاً جديداً بلا بيانات سابقة كرسالة عربية", () => {
    render(<AuditValueView value={null} />);
    expect(screen.getByText("لا توجد بيانات سابقة")).toBeInTheDocument();
  });
});
