import { describe, expect, it } from "vitest";

import {
  formatAuditValue,
  formatRuleValue,
  labelAuditField,
  translateAction,
  translateRuleKey,
} from "./technicalLabels";

/**
 * A2 — إخفاء التفاصيل التقنية.
 * كل ما يراه المستخدم عربي: لا مفاتيح إنجليزية، لا ISO، لا JSON.
 * الترجمة للعرض فقط؛ القيم المخزّنة والمرسلة تبقى كما هي.
 */
describe("labelAuditField — عناوين حقول سجل التدقيق", () => {
  it("يترجم حقول حركات رأس المال والتخصيص", () => {
    expect(labelAuditField("capital_movements")).toBe("حركات رأس المال");
    expect(labelAuditField("allocation_movements")).toBe("حركات التخصيص");
    expect(labelAuditField("source_capital_movement_id")).toBe("حركة رأس المال المصدر");
    expect(labelAuditField("subsidiary_id")).toBe("الشركة الفرعية");
  });

  it("يترجم حقول الكيانات (شخص، شركة، حساب)", () => {
    expect(labelAuditField("full_name")).toBe("الاسم الكامل");
    expect(labelAuditField("founded_on")).toBe("تاريخ الإنشاء");
    expect(labelAuditField("username")).toBe("اسم المستخدم");
    expect(labelAuditField("role")).toBe("الدور");
  });

  it("لا يُظهر أي مفتاح إنجليزي عند عدم وجود ترجمة", () => {
    expect(labelAuditField("weird_key_xyz")).toBe("حقل إضافي");
  });
});

describe("formatAuditValue — قيم سجل التدقيق", () => {
  it("يعرض المبالغ بالعملة وفواصل الآلاف", () => {
    expect(formatAuditValue("amount", "2000000.00")).toBe("2,000,000.00 د.ج");
  });

  it("يعرض التواريخ يوم/شهر/سنة والطوابع الزمنية بتوقيتها", () => {
    expect(formatAuditValue("effective_on", "2026-02-01")).toBe("01/02/2026");
    expect(formatAuditValue("entered_at", "2026-11-27T21:25:23.146198+00:00")).toBe(
      "27/11/2026 21:25"
    );
  });

  it("يعرض أنواع الحركات والأدوار بالعربية", () => {
    expect(formatAuditValue("kind", "allocation")).toBe("تخصيص رأس مال");
    expect(formatAuditValue("kind", "addition")).toBe("إيداع رأس مال");
    expect(formatAuditValue("role", "admin")).toBe("مدير النظام");
    expect(formatAuditValue("type", "subsidiary")).toBe("شركة فرعية");
  });

  it("يعرض النسب المئوية بالنسبة المئوية", () => {
    expect(formatAuditValue("effort_share", "0.60000000")).toBe("60.00%");
  });

  it("يعلّم المعرّفات برقم مرجعي واضح", () => {
    expect(formatAuditValue("subsidiary_id", 4)).toBe("#4");
  });

  it("يعرض الفراغ بشرطة والقيم المنطقية بنعم/لا", () => {
    expect(formatAuditValue("source_entitlement_id", null)).toBe("—");
    expect(formatAuditValue("is_active", true)).toBe("نعم");
    expect(formatAuditValue("is_active", false)).toBe("لا");
  });
});

describe("translateAction — أنواع الحركات الظاهرة في اللوحة", () => {
  it("يترجم أنواع الحركات الخام القادمة من الـAPI", () => {
    expect(translateAction("allocation")).toBe("تخصيص رأس مال");
    expect(translateAction("addition")).toBe("إيداع رأس مال");
    expect(translateAction("withdrawal")).toBe("سحب رأس مال");
  });

  it("يبقي ترجمة أسماء العمليات المركّبة", () => {
    expect(translateAction("capital_allocation")).toBe("تخصيص رأس مال");
    expect(translateAction("approve_budget")).toBe("اعتماد ميزانية");
  });
});

describe("الإعدادات — مفاتيح وقيم عربية", () => {
  it("يترجم مفاتيح القواعد المخزّنة فعلياً", () => {
    expect(translateRuleKey("zakat_rate")).toBe("نسبة الزكاة الشرعية");
    expect(translateRuleKey("fiscal_year_start")).toBe("بداية السنة التجارية (شهر-يوم)");
    expect(translateRuleKey("asset_categories")).toBe("تصنيفات الأصول");
    expect(translateRuleKey("reconciliation_threshold")).toBe("حد تنبيه مطابقة النتيجة");
  });

  it("يعرض تاريخ القاعدة المتكرر بأسماء الشهور العربية لا كأرقام خام", () => {
    expect(formatRuleValue({ day: 1, month: 1 })).toBe("1 جانفي");
    expect(formatRuleValue({ day: 1, month: 8 })).toBe("1 أوت");
    expect(formatRuleValue({ day: 31, month: 12 })).toBe("31 ديسمبر");
  });

  it("يعرض القوائم والنصوص والأرقام دون تغيير صيغتها", () => {
    expect(formatRuleValue(["تهيئة المحلات", "معدات النقل"])).toBe("تهيئة المحلات، معدات النقل");
    expect(formatRuleValue("0.026")).toBe("0.026");
    expect(formatRuleValue(30)).toBe("30");
  });
});
