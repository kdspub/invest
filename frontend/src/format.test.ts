import { describe, expect, it } from "vitest";

import {
  daysInMonth,
  formatDate,
  formatDzd,
  formatNumber,
  isValidCalendarDate,
  parseDateText,
} from "./utils/format";

describe("A1 — تنسيق المبالغ والتواريخ", () => {
  it("يعرض التاريخ يوماً/شهراً/سنة مهما كان ترتيب الحقول في ISO", () => {
    expect(formatDate("2026-03-02")).toBe("02/03/2026");
    expect(formatDate("2031-12-09")).toBe("09/12/2031");
    expect(formatDate("")).toBe("—");
    expect(formatDate(null)).toBe("—");
  });

  it("يقرأ 02/03 كالثاني من مارس لا كالثالث من فبراير", () => {
    const parsed = parseDateText("02/03/2026");
    expect(parsed.iso).toBe("2026-03-02");
    expect(parsed.invalid).toBe(false);
  });

  it("يرفض 31/02 ولا يحوّله إلى 03/03", () => {
    const parsed = parseDateText("31/02/2026");
    expect(parsed.invalid).toBe(true);
    expect(parsed.iso).toBe("");
    expect(parsed.complete).toBe(true);
  });

  it("يقبل 29/02 فقط في السنة الكبيسة", () => {
    expect(parseDateText("29/02/2028").iso).toBe("2028-02-29");
    expect(parseDateText("29/02/2027").invalid).toBe(true);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(isValidCalendarDate(2026, 13, 1)).toBe(false);
    expect(isValidCalendarDate(2026, 3, 31)).toBe(true);
  });

  it("يقبل القيمة اللصق بصيغة ISO ويحوّلها للعرض", () => {
    const parsed = parseDateText("2026-03-02");
    expect(parsed.iso).toBe("2026-03-02");
    expect(parsed.display).toBe("02/03/2026");
  });

  it("لا يعتبر الكتابة الناقصة تاريخاً", () => {
    expect(parseDateText("02/0").complete).toBe(false);
    expect(parseDateText("").iso).toBe("");
  });

  it("يستخدم فاصلة الآلاف ورقمين عشريين في المبالغ", () => {
    expect(formatNumber("1234567.5")).toBe("1,234,567.50");
    expect(formatDzd(0)).toBe("0.00 د.ج");
    expect(formatDzd("20280.00")).toBe("20,280.00 د.ج");
  });
});
