import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { DateField } from "./DateField";

const renderField = (value = "", onChange = vi.fn()) => {
  render(<DateField id="test-date" label="تاريخ السريان" value={value} onChange={onChange} />);
  return { input: document.getElementById("test-date") as HTMLInputElement, onChange };
};

describe("A1 — حقل التاريخ العربي", () => {
  it("يعرض القيمة المخزنة يوماً/شهراً/سنة", () => {
    const { input } = renderField("2026-03-02");
    expect(input.value).toBe("02/03/2026");
  });

  it("يرسل ISO عند كتابة يوم/شهر/سنة", () => {
    const { input, onChange } = renderField();
    fireEvent.change(input, { target: { value: "02/03/2026" } });
    expect(onChange).toHaveBeenCalledWith("2026-03-02");
    expect(input.value).toBe("02/03/2026");
  });

  it("يرفض 31/02 ويعرض رسالة عربية ولا يرسل قيمة", () => {
    const { input, onChange } = renderField();
    fireEvent.change(input, { target: { value: "31/02/2026" } });
    expect(onChange).not.toHaveBeenCalled();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert").textContent).toContain("تاريخ غير صحيح");
  });

  it("يقبل لصق ISO من الاختبارات أو من المستخدم", () => {
    const { input, onChange } = renderField();
    fireEvent.change(input, { target: { value: "2026-07-07" } });
    expect(onChange).toHaveBeenCalledWith("2026-07-07");
    expect(input.value).toBe("07/07/2026");
  });

  it("يفرغ القيمة عند حذف النص", () => {
    const { input, onChange } = renderField("2026-03-02");
    fireEvent.change(input, { target: { value: "" } });
    expect(onChange).toHaveBeenCalledWith("");
  });

  it("ينبّه إذا كان التاريخ أسبق من الحد الأدنى", () => {
    render(
      <DateField
        id="min-date"
        label="تاريخ"
        value=""
        min="2026-01-01"
        onChange={vi.fn()}
      />
    );
    const input = document.getElementById("min-date") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "31/12/2025" } });
    expect(screen.getByRole("alert").textContent).toContain("الحد الأدنى");
  });
});
