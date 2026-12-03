import { describe, expect, it } from "vitest";

import {
  daysInMonth,
  formatDate,
  formatDzd,
  formatNumber,
  isValidCalendarDate,
  parseDateText,
  sanitizeDateTyping,
  toInputDateText,
} from "./utils/format";

describe("تنسيق المبالغ والتواريخ", () => {
  it("يعرض التاريخ سنة/شهر/يوم ليقع اليوم على يمين الشاشة", () => {
    expect(formatDate("2026-03-02")).toBe("2026/03/02");
    expect(formatDate("2031-12-09")).toBe("2031/12/09");
    expect(formatDate("")).toBe("—");
    expect(formatDate(null)).toBe("—");
  });

  it("يعرض 8 أرقام متصلة بترتيب يوم/شهر/سنة كتاريخ كامل", () => {
    const parsed = parseDateText("02032026");
    expect(parsed.iso).toBe("2026-03-02");
    expect(parsed.display).toBe("2026/03/02");
    expect(parsed.invalid).toBe(false);
    expect(parsed.complete).toBe(true);
  });

  it("يقرأ 02/03 كالثاني من مارس لا كالثالث من فبراير", () => {
    expect(parseDateText("02/03/2026").iso).toBe("2026-03-02");
    expect(parseDateText("2-3-2026").iso).toBe("2026-03-02");
    expect(parseDateText("02.03.2026").iso).toBe("2026-03-02");
  });

  it("يقرأ ما يبدأ بأربعة أرقام سنةً/شهراً/يوماً فلا ينقلب اليوم والسنة", () => {
    expect(parseDateText("2026/03/02").iso).toBe("2026-03-02");
    expect(parseDateText("2026-03-02").iso).toBe("2026-03-02");
    expect(parseDateText("2026/03/02").display).toBe("2026/03/02");
  });

  it("يرفض 31022026 ولا يحوّله إلى 03/03", () => {
    const joined = parseDateText("31022026");
    expect(joined.invalid).toBe(true);
    expect(joined.iso).toBe("");
    expect(joined.complete).toBe(true);

    const separated = parseDateText("31/02/2026");
    expect(separated.invalid).toBe(true);
    expect(separated.iso).toBe("");
  });

  it("يقبل 29/02 فقط في السنة الكبيسة", () => {
    expect(parseDateText("29022028").iso).toBe("2028-02-29");
    expect(parseDateText("29022027").invalid).toBe(true);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(isValidCalendarDate(2026, 13, 1)).toBe(false);
    expect(isValidCalendarDate(2026, 3, 31)).toBe(true);
  });

  it("لا يعتبر الكتابة الناقصة تاريخاً", () => {
    expect(parseDateText("02/0").complete).toBe(false);
    expect(parseDateText("0203202").complete).toBe(false);
    expect(parseDateText("").iso).toBe("");
    expect(parseDateText("020320266").invalid).toBe(true);
  });

  it("يقبل الأرقام العربية من لوحة أرقام الهاتف", () => {
    expect(parseDateText("٠٢٠٣٢٠٢٦").iso).toBe("2026-03-02");
    expect(parseDateText("٠٢/٠٣/٢٠٢٦").iso).toBe("2026-03-02");
    expect(sanitizeDateTyping("٠٢٠٣٢٠٢٦")).toBe("02032026");
  });

  it("يعطي صيغة التعديل سنة/شهر/يوم", () => {
    expect(toInputDateText("2026-03-02")).toBe("2026/03/02");
    expect(toInputDateText("")).toBe("");
  });

  it("يقرأ 8 أرقام متصلة سنةً/شهراً/يوماً", () => {
    expect(parseDateText("20260302").iso).toBe("2026-03-02");
    expect(parseDateText("20260302").display).toBe("2026/03/02");
  });

  it("يستخدم فاصلة الآلاف ورقمين عشريين في المبالغ", () => {
    expect(formatNumber("1234567.5")).toBe("1,234,567.50");
    expect(formatDzd(0)).toBe("0.00 د.ج");
    expect(formatDzd("20280.00")).toBe("20,280.00 د.ج");
  });
});
