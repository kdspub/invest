/**
 * Arabic display labels for technical keys stored in audit_log and rule_set.
 * These helpers are display-only: the stored/submitted keys and values stay raw.
 */

const ACTION_LABELS: Record<string, string> = {
  create_company: "إنشاء شركة",
  archive_company: "أرشفة شركة",
  set_company_split: "تحديد تقسيم الشركة",
  create_person: "إنشاء شخص",
  create_participation: "إضافة مشاركة",
  rebalance_effort_assignments: "إعادة موازنة توزيع الجهد",
  create_fiscal_year: "إنشاء سنة تجارية",
  set_rule: "إصدار قاعدة جديدة",
  create_app_user: "إنشاء حساب مستخدم",
  create_budget: "إنشاء ميزانية",
  update_budget_line: "تعديل بند ميزانية",
  submit_budget: "تقديم ميزانية",
  approve_budget: "اعتماد ميزانية",
  create_asset: "إنشاء أصل",
  approve_asset: "اعتماد أصل",
  create_depreciation_entry: "تسجيل إهلاك",
  create_intercompany_loan: "إنشاء سلفة بين الشركات",
  approve_intercompany_loan: "اعتماد سلفة بين الشركات",
  record_loan_repayment: "تسجيل تسديد سلفة",
  prepare_distribution: "تحضير توزيع",
  review_distribution: "مراجعة توزيع",
  approve_distribution: "اعتماد توزيع",
  record_entitlement_choice: "تسجيل اختيار الاستحقاق",
  record_payment: "تسجيل دفعة",
  reverse_payment: "عكس دفعة",
  record_zakat_advance: "تسجيل تسبيق زكاة",
  compute_fiscal_year_zakat: "حساب زكاة السنة",
  approve_fiscal_year_zakat: "اعتماد زكاة السنة",
  import_migration_2025: "استيراد ترحيل 2025",
  capital_initial: "رأس مال أصلي",
  capital_addition: "إضافة رأسمالية",
  capital_withdrawal: "سحب رأس مال",
  capital_reduction: "تخفيض رأس مال",
  capital_loss_reduction: "تخفيض رأس مال بسبب خسارة",
  capital_profit_reinvest: "إعادة ضخ أرباح",
  capital_allocation: "تخصيص رأس مال",
  capital_reallocation: "إعادة تخصيص رأس مال",
  capital_opening_balance: "رصيد افتتاحي",
  "capital profit reinvest": "إعادة ضخ أرباح رأس المال",
  profit_reinvest: "إعادة ضخ أرباح رأس المال",
};

const OBJECT_TYPE_LABELS: Record<string, string> = {
  Budget: "ميزانية",
  BudgetLine: "بند ميزانية",
  BudgetLineEdit: "سجل تعديل بند ميزانية",
  Company: "شركة",
  CompanySplit: "تقسيم شركة",
  Person: "شخص",
  Participation: "مشاركة",
  EffortAssignment: "توزيع جهد",
  CapitalOperation: "عملية رأس المال",
  CapitalMovement: "حركة رأس المال",
  AllocationMovement: "حركة تخصيص",
  Asset: "أصل",
  DepreciationEntry: "إهلاك",
  Distribution: "توزيع",
  DistributionLine: "بند توزيع",
  Entitlement: "استحقاق",
  EntitlementChoice: "اختيار استحقاق",
  Payment: "دفعة",
  IntercompanyLoan: "سلفة بين الشركات",
  LoanRepayment: "تسديد سلفة",
  ZakatCalculation: "حساب زكاة",
  ZakatAdvance: "تسبيق زكاة",
  ZakatCarryover: "مرحّل زكاة",
  FiscalYear: "سنة تجارية",
  RuleSet: "إعداد",
  AppUser: "حساب مستخدم",
  ImportBatch: "دفعة استيراد",
  AuditLog: "سجل تدقيق",
};

const RULE_KEY_LABELS: Record<string, string> = {
  nisab: "نصاب الزكاة للسنة",
  zakat_rate: "نسبة الزكاة الشرعية",
  grant_rate_staff: "نسبة منح الموظفين",
  grant_rate_charity: "نسبة المشاريع الخيرية",
  grant_rate_sadaqa: "نسبة صدقة جارية",
  withdraw_deadline: "آخر موعد لسحب الأرباح (شهر-يوم)",
  withdraw_grace_days: "مهلة السحب بعد الاعتماد المتأخر (أيام)",
  asset_categories: "تصنيفات الأصول",
  reconciliation_threshold: "حد تنبيه مطابقة النتيجة",
  reconciliation_diff_threshold: "حد تنبيه مطابقة النتيجة مع السنة السابقة",
  reconciliation_threshold_pct: "حد تنبيه المطابقة",
  fiscal_year_start: "بداية السنة التجارية (شهر-يوم)",
};

export function translateAction(action: unknown): string {
  return ACTION_LABELS[String(action ?? "")] ?? "عملية غير معرفة";
}

export function translateObjectType(objectType: unknown): string {
  return OBJECT_TYPE_LABELS[String(objectType ?? "")] ?? "كائن غير معروف";
}

export function translateRuleKey(key: unknown): string {
  return RULE_KEY_LABELS[String(key ?? "")] ?? "إعداد غير معروف";
}

/** Matches Arabic labels and raw stored keys without changing either one. */
export function auditSearchHaystack(log: any): string {
  return [
    log?.actor,
    log?.reason,
    log?.decision_ref,
    log?.action,
    translateAction(log?.action),
    log?.object_type,
    translateObjectType(log?.object_type),
  ]
    .map((value) => String(value ?? "").toLowerCase())
    .join(" ");
}

/** Formats JSON rule values for display while preserving numeric text as stored. */
export function formatRuleValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string") return value;
  if (typeof value === "boolean") return value ? "نعم" : "لا";
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(formatRuleValue).join("، ");
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    if ("month" in record && "day" in record) {
      return `شهر ${String(record.month)} / يوم ${String(record.day)}`;
    }
    return "قيمة غير قابلة للعرض";
  }
  return "قيمة غير قابلة للعرض";
}
