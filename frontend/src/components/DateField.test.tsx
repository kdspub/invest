import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { DateField } from "./DateField";

const renderField = (value = "", onChange = vi.fn()) => {
  render(<DateField id="test-date" label="تاريخ السريان" value={value} onChange={onChange} />);
  return { input: document.getElementById("test-date") as HTMLInputElement, onChange };
};

const type = (input: HTMLInputElement, value: string) =>
  fireEvent.change(input, { target: { value } });

describe("حقل التاريخ العربي", () => {
  it("يعرض القيمة المخزنة سنة/شهر/يوم خارج التعديل", () => {
    const { input } = renderField("2026-03-02");
    expect(input.value).toBe("2026/03/02");
  });

  it("يرسل ISO عند كتابة يوم/شهر/سنة بالفواصل", () => {
    const { input, onChange } = renderField();
    type(input, "02/03/2026");
    expect(onChange).toHaveBeenCalledWith("2026-03-02");
    expect(input.value).toBe("2026/03/02");
  });

  it("لا يغيّر شكل التاريخ ولا يقفز المؤشر عند تعديل يومه من وسطه", () => {
    const { input, onChange } = renderField("2026-03-02");
    fireEvent.focus(input);
    expect(input.value).toBe("2026/03/02");

    // Edit the day in place: the caret stays where it is, nothing is reshaped.
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!
      .set!;
    setValue.call(input, "2026/03/01");
    input.setSelectionRange(9, 9);
    fireEvent.input(input);

    expect(input.value).toBe("2026/03/01");
    expect(input.selectionStart).toBe(9);
    expect(onChange).toHaveBeenCalledWith("2026-03-01");
  });

  it("يقبل ثمانية أرقام متصلة ويحولها للعرض بعد اكتمالها", () => {
    const { input, onChange } = renderField();
    type(input, "0203");
    expect(input.value).toBe("0203");
    expect(onChange).not.toHaveBeenCalled();
    type(input, "0203202");
    expect(input.value).toBe("0203202");
    type(input, "02032026");
    expect(onChange).toHaveBeenCalledWith("2026-03-02");
    expect(input.value).toBe("2026/03/02");
  });

  it("لا يعيد ترتيب الأرقام أثناء الكتابة", () => {
    const { input } = renderField();
    ["0", "02", "020", "0203", "02032", "020320", "0203202"].forEach((typed) => {
      type(input, typed);
      expect(input.value).toBe(typed);
    });
  });

  it("يرفض 31022026 ويعرض رسالة عربية ولا يرسل قيمة", () => {
    const { input, onChange } = renderField();
    type(input, "31022026");
    expect(onChange).not.toHaveBeenCalled();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert").textContent).toContain("تاريخ غير صحيح");
  });

  it("يتحقق عند مغادرة الحقل ويؤكد التاريخ بالتنسيق المعروض", () => {
    const { input, onChange } = renderField();
    type(input, "02032026");
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith("2026-03-02");
    expect(input.value).toBe("2026/03/02");
  });

  it("ينبّه على التاريخ الناقص عند مغادرة الحقل ولا يرسل قيمة", () => {
    const { input, onChange } = renderField();
    type(input, "0203");
    fireEvent.blur(input);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toContain("غير مكتمل");
  });

  it("يعود للتعديل بسنة/شهر/يوم فلا ينقلب اليوم والسنة", () => {
    const { input, onChange } = renderField("2026-03-02");
    fireEvent.focus(input);
    expect(input.value).toBe("2026/03/02");
    type(input, "2026/03/05");
    expect(onChange).toHaveBeenCalledWith("2026-03-05");
  });

  it("يقبل لصق ISO", () => {
    const { input, onChange } = renderField();
    type(input, "2026-07-07");
    expect(onChange).toHaveBeenCalledWith("2026-07-07");
    fireEvent.blur(input);
    expect(input.value).toBe("2026/07/07");
  });

  it("يقبل الأرقام العربية", () => {
    const { input, onChange } = renderField();
    type(input, "٠٢٠٣٢٠٢٦");
    expect(onChange).toHaveBeenCalledWith("2026-03-02");
  });

  it("يفرغ القيمة عند حذف النص", () => {
    const { input, onChange } = renderField("2026-03-02");
    fireEvent.focus(input);
    type(input, "");
    expect(onChange).toHaveBeenCalledWith("");
  });

  it("ينبّه إذا كان التاريخ أسبق من الحد الأدنى", () => {
    render(
      <DateField id="min-date" label="تاريخ" value="" min="2026-01-01" onChange={vi.fn()} />
    );
    const input = document.getElementById("min-date") as HTMLInputElement;
    type(input, "31/12/2025");
    expect(screen.getByRole("alert").textContent).toContain("الحد الأدنى");
  });
});
