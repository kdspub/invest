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
    const { container } = render(
      <MoneyInput id="money" label="المبلغ" value="" onChange={() => {}} />
    );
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
