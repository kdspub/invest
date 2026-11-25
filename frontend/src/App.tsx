/**
 * GROUP KDS RTL Arabic Application covering screens S01 through S17 (UI.md & GLOSSARY.md).
 * Strictly Arabic-only UI with zero English text visible to the user.
 */
import React, { useEffect, useState } from "react";
import { apiFetch, AuthUser } from "./api";
import {
  BalanceCheck,
  DecisionRef,
  formatDzd,
  formatRatioPercent,
  ImpactSummary,
  MoneyInput,
  PercentInput,
  ReasonDialog,
  StatusBadge,
} from "./components/SharedComponents";

export type ScreenKey =
  | "S02"
  | "S03"
  | "S04"
  | "S05"
  | "S06"
  | "S09"
  | "S10"
  | "S11"
  | "S12"
  | "S13"
  | "S14"
  | "S15"
  | "S16"
  | "S17";

interface NavItem {
  key: ScreenKey;
  label: string;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { key: "S02", label: "لوحة المتابعة" },
  { key: "S03", label: "الشركات" },
  { key: "S04", label: "المشاركون" },
  { key: "S05", label: "رأس المال" },
  { key: "S06", label: "الميزانيات" },
  { key: "S12", label: "الأصول والاهتلاك" },
  { key: "S09", label: "النتائج والتوزيعات" },
  { key: "S10", label: "الاستحقاقات والمدفوعات" },
  { key: "S11", label: "السلف بين الشركات" },
  { key: "S13", label: "الزكاة" },
  { key: "S14", label: "التقارير" },
  { key: "S15", label: "سجل التدقيق" },
  { key: "S16", label: "الإعدادات", adminOnly: true },
  { key: "S17", label: "الاستيراد والترحيل", adminOnly: true },
];

const REPORT_OPTIONS: { key: string; label: string }[] = [
  { key: "companies", label: "تقرير الشركات" },
  { key: "participants", label: "تقرير المستثمرين والمشاركات" },
  { key: "capital", label: "تقرير رأس المال" },
  { key: "capital_movements", label: "تقرير الحركات الرأسمالية" },
  { key: "profits_losses", label: "تقرير الأرباح والخسائر" },
  { key: "entitlements_payments", label: "تقرير الاستحقاقات والمدفوعات" },
  { key: "loans", label: "تقرير السلف" },
  { key: "reallocations", label: "تقرير إعادة تخصيص رأس المال" },
  { key: "budgets", label: "تقرير الميزانيات" },
  { key: "assets_depreciation", label: "تقرير الأصول والاهتلاكات" },
  { key: "zakat", label: "تقرير الزكاة" },
  { key: "annual", label: "تقارير سنوية" },
];

export const App: React.FC<{
  initialUser?: AuthUser | null;
  initialToken?: string | null;
  initialScreen?: ScreenKey;
}> = ({ initialUser = null, initialToken = null, initialScreen = "S02" }) => {
  const [user, setUser] = useState<AuthUser | null>(initialUser);
  const [token, setToken] = useState<string | null>(initialToken);
  const [screen, setScreen] = useState<ScreenKey>(initialScreen);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [successMsg, setSuccessMsg] = useState<string>("");

  // Login state (S01)
  const [usernameInput, setUsernameInput] = useState<string>("");
  const [passwordInput, setPasswordInput] = useState<string>("");

  // Data state
  const [dashboard, setDashboard] = useState<any>(null);
  const [companies, setCompanies] = useState<any[]>([]);
  const [participants, setParticipants] = useState<any[]>([]);
  const [fiscalYears, setFiscalYears] = useState<any[]>([]);
  const [capitalOverview, setCapitalOverview] = useState<any>(null);
  const [budgets, setBudgets] = useState<any[]>([]);
  const [selectedBudget, setSelectedBudget] = useState<any>(null);
  const [distributions, setDistributions] = useState<any[]>([]);
  const [entitlements, setEntitlements] = useState<any[]>([]);
  const [loans, setLoans] = useState<any[]>([]);
  const [assets, setAssets] = useState<any[]>([]);
  const [zakatList, setZakatList] = useState<any[]>([]);
  const [reportData, setReportData] = useState<any>(null);
  const [selectedReportType, setSelectedReportType] = useState<string>("companies");
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [settingsList, setSettingsList] = useState<any[]>([]);

  // Form states
  const [compName, setCompName] = useState<string>("");
  const [compSector, setCompSector] = useState<string>("");
  const [compFounded, setCompFounded] = useState<string>("2026-01-01");
  const [compType, setCompType] = useState<string>("subsidiary");

  const [partName, setPartName] = useState<string>("");
  const [partKind, setPartKind] = useState<string>("money_only");
  const [partStart, setPartStart] = useState<string>("2026-01-01");

  // S04 Effort Rebalance live check
  const [rebalanceSubId, setRebalanceSubId] = useState<string>("");
  const [rebalanceRows, setRebalanceRows] = useState<
    { participation_id: string; effort_ratio: string }[]
  >([{ participation_id: "", effort_ratio: "1.00000000" }]);
  const [rebalanceDate, setRebalanceDate] = useState<string>("2026-01-01");
  const [rebalanceRef, setRebalanceRef] = useState<string>("قرار-جهد-1");

  // S05 Capital addition form
  const [capPartId, setCapPartId] = useState<string>("");
  const [capAmount, setCapAmount] = useState<string>("100000.00");
  const [capAllocSubId, setCapAllocSubId] = useState<string>("");
  const [capAllocAmount, setCapAllocAmount] = useState<string>("100000.00");
  const [capDate, setCapDate] = useState<string>("2026-01-01");
  const [capRef, setCapRef] = useState<string>("قرار-رأس-مال-1");

  // S06/S07/S08 Budget creation & correction
  const [newBudgetSubId, setNewBudgetSubId] = useState<string>("");
  const [newBudgetFyId, setNewBudgetFyId] = useState<string>("");
  const [showCorrectionDialog, setShowCorrectionDialog] = useState<boolean>(false);
  const [correctionReason, setCorrectionReason] = useState<string>("");

  // S10 Payment form
  const [payEntId, setPayEntId] = useState<string>("");
  const [payAmount, setPayAmount] = useState<string>("5000.00");
  const [payDate, setPayDate] = useState<string>("2027-02-01");

  // S11 Loan form
  const [loanLenderId, setLoanLenderId] = useState<string>("");
  const [loanBorrowerId, setLoanBorrowerId] = useState<string>("");
  const [loanAmount, setLoanAmount] = useState<string>("50000.00");
  const [loanReason, setLoanReason] = useState<string>("تمويل تشغيلي");
  const [loanDate, setLoanDate] = useState<string>("2026-03-01");

  // S12 Asset form
  const [assetSubId, setAssetSubId] = useState<string>("");
  const [assetCat, setAssetCat] = useState<string>("معدات النقل");
  const [assetName, setAssetName] = useState<string>("");
  const [assetValue, setAssetValue] = useState<string>("500000.00");
  const [assetDate, setAssetDate] = useState<string>("2026-01-01");
  const [assetLife, setAssetLife] = useState<string>("5");

  // S13 Zakat form
  const [zakatFyId, setZakatFyId] = useState<string>("");

  // S16 Settings form
  const [ruleKey, setRuleKey] = useState<string>("nisab");
  const [ruleVal, setRuleVal] = useState<string>("600000.00");
  const [ruleDate, setRuleDate] = useState<string>("2026-01-01");

  // S17 Import JSON payload
  const [importJsonText, setImportJsonText] = useState<string>("");

  const clearMessages = () => {
    setErrorMsg("");
    setSuccessMsg("");
  };

  const loadCommonData = async (activeToken: string | null) => {
    try {
      const [comps, parts, fys] = await Promise.all([
        apiFetch<any[]>("/api/companies/", {}, activeToken),
        apiFetch<any[]>("/api/participants/", {}, activeToken),
        apiFetch<any[]>("/api/fiscal-years/", {}, activeToken),
      ]);
      setCompanies(comps);
      setParticipants(parts);
      setFiscalYears(fys);
      const firstSub = comps.find((c) => c.type === "subsidiary");
      if (firstSub) {
        setCapAllocSubId(String(firstSub.id));
        setNewBudgetSubId(String(firstSub.id));
        setAssetSubId(String(firstSub.id));
        setRebalanceSubId(String(firstSub.id));
        setLoanLenderId(String(firstSub.id));
      }
      if (parts.length > 0) {
        setCapPartId(String(parts[0].id));
      }
      if (fys.length > 0) {
        setNewBudgetFyId(String(fys[0].id));
        setZakatFyId(String(fys[0].id));
      }
    } catch {
      // Ignore initial load errors when unauthenticated
    }
  };

  useEffect(() => {
    if (!user) return;
    void loadCommonData(token);
  }, [user, token]);

  useEffect(() => {
    if (!user) return;
    const fetchScreenData = async () => {
      try {
        if (screen === "S02") {
          setDashboard(await apiFetch("/api/dashboard/", {}, token));
        } else if (screen === "S05") {
          setCapitalOverview(await apiFetch("/api/capital/", {}, token));
        } else if (screen === "S06") {
          setBudgets(await apiFetch("/api/budgets/", {}, token));
        } else if (screen === "S09") {
          setDistributions(await apiFetch("/api/distributions/", {}, token));
          setBudgets(await apiFetch("/api/budgets/", {}, token));
        } else if (screen === "S10") {
          const ents = await apiFetch<any[]>("/api/entitlements/", {}, token);
          setEntitlements(ents);
          if (ents.length > 0 && !payEntId) {
            setPayEntId(String(ents[0].id));
          }
        } else if (screen === "S11") {
          setLoans(await apiFetch("/api/loans/", {}, token));
        } else if (screen === "S12") {
          setAssets(await apiFetch("/api/assets/", {}, token));
        } else if (screen === "S13") {
          setZakatList(await apiFetch("/api/zakat/", {}, token));
        } else if (screen === "S14") {
          setReportData(await apiFetch(`/api/reports/${selectedReportType}/`, {}, token));
        } else if (screen === "S15") {
          setAuditLogs(await apiFetch("/api/audit-logs/", {}, token));
        } else if (screen === "S16") {
          setSettingsList(await apiFetch("/api/settings/", {}, token));
        }
      } catch (err: any) {
        setErrorMsg(err.message || "تعذر تحميل بيانات الشاشة.");
      }
    };
    void fetchScreenData();
  }, [screen, user, token, selectedReportType]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();
    try {
      const res = await apiFetch<{ access: string; user: AuthUser }>("/api/auth/login/", {
        method: "POST",
        body: JSON.stringify({ username: usernameInput, password: passwordInput }),
      });
      setToken(res.access);
      setUser(res.user);
      setScreen("S02");
    } catch (err: any) {
      setErrorMsg(err.message || "فشل تسجيل الدخول.");
    }
  };

  // S01 Login Screen
  if (!user) {
    return (
      <div className="main-content" style={{ maxWidth: "440px", margin: "4rem auto" }}>
        <div className="panel">
          <h2>تسجيل الدخول — نظام مجموعة الشركات</h2>
          {errorMsg && <div className="alert-error">{errorMsg}</div>}
          <form onSubmit={handleLogin}>
            <div className="form-field" style={{ marginBottom: "1rem" }}>
              <label htmlFor="login-username">اسم المستخدم</label>
              <input
                id="login-username"
                type="text"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                required
              />
            </div>
            <div className="form-field" style={{ marginBottom: "1rem" }}>
              <label htmlFor="login-password">كلمة المرور</label>
              <input
                id="login-password"
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn">
              دخول إلى النظام
            </button>
          </form>
        </div>
      </div>
    );
  }

  const isAdmin = user.is_admin;
  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  const subsidiaries = companies.filter((c) => c.type === "subsidiary");

  const openBudgetDetail = async (budgetId: number, keepMessages = false) => {
    if (!keepMessages) {
      clearMessages();
    }
    try {
      const detail = await apiFetch(`/api/budgets/${budgetId}/`, {}, token);
      setSelectedBudget(detail);
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  // Effort ratios sum check (S04)
  const effortSum = rebalanceRows.reduce((acc, r) => acc + Number(r.effort_ratio || 0), 0);
  const isEffortSum100 = Math.abs(effortSum - 1) < 0.000001;

  // Capital addition balance check (S05)
  const currentPoolNum = Number(capitalOverview?.pool_balance || 0);
  const currentAllocNum = Number(capitalOverview?.allocated_balance || 0);
  const newPoolNum = currentPoolNum + Number(capAmount || 0);
  const newAllocNum = currentAllocNum + Number(capAllocAmount || 0);
  const isCapAdditionBalanced = Math.abs(newPoolNum - newAllocNum) < 0.005;

  return (
    <div className="app-shell" dir="rtl">
      <aside className="sidebar" aria-label="القائمة الرئيسية">
        <h1>مجموعة الشركات</h1>
        <div style={{ fontSize: "0.82rem", color: "#94a3b8", marginBottom: "0.75rem" }}>
          المستخدم الحالي: {user.username} ({isAdmin ? "مدير النظام" : "شريك جهد"})
        </div>
        {visibleNav.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`nav-btn ${screen === item.key ? "active" : ""}`}
            onClick={() => {
              clearMessages();
              setSelectedBudget(null);
              setScreen(item.key);
            }}
          >
            {item.label}
          </button>
        ))}
        <button
          type="button"
          className="nav-btn"
          style={{ marginTop: "auto", color: "#fca5a5" }}
          onClick={() => {
            setUser(null);
            setToken(null);
          }}
        >
          تسجيل الخروج
        </button>
      </aside>

      <main className="main-content">
        {errorMsg && (
          <div className="alert-error" role="alert">
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div className="alert-info" role="status">
            {successMsg}
          </div>
        )}

        {/* S02. لوحة المتابعة */}
        {screen === "S02" && (
          <div>
            <h2>لوحة المتابعة</h2>
            {dashboard?.alerts?.map((al: string, idx: number) => (
              <div key={idx} className="alert-warning">
                تنبيه: {al}
              </div>
            ))}
            <div className="card-grid">
              <div className="card">
                <div className="card-title">عدد الشركات</div>
                <div className="card-value">{dashboard?.cards?.companies_count ?? 0}</div>
              </div>
              <div className="card">
                <div className="card-title">المستثمرون والمشاركون</div>
                <div className="card-value">
                  {dashboard?.cards?.investors_count ?? 0} /{" "}
                  {dashboard?.cards?.participants_count ?? 0}
                </div>
              </div>
              <div className="card">
                <div className="card-title">رأس المال المجمّع</div>
                <div className="card-value">
                  {formatDzd(dashboard?.cards?.pool_balance ?? "0.00")}
                </div>
              </div>
              <div className="card">
                <div className="card-title">الأرباح المستحقة المعلقة</div>
                <div className="card-value">
                  {formatDzd(dashboard?.cards?.pending_entitlements ?? "0.00")}
                </div>
              </div>
              <div className="card">
                <div className="card-title">إجمالي المدفوع</div>
                <div className="card-value">
                  {formatDzd(dashboard?.cards?.total_paid ?? "0.00")}
                </div>
              </div>
            </div>

            <div className="panel">
              <h3>نتائج الشركات الفرعية</h3>
              <table>
                <thead>
                  <tr>
                    <th>الشركة الفرعية</th>
                    <th>السنة التجارية</th>
                    <th>النتيجة قبل خصم المنح</th>
                    <th>المنح</th>
                    <th>النتيجة الصافية</th>
                  </tr>
                </thead>
                <tbody>
                  {(dashboard?.company_results ?? []).map((r: any) => (
                    <tr key={r.id}>
                      <td>{r.subsidiary_name}</td>
                      <td>{r.fiscal_year}</td>
                      <td>{formatDzd(r.result_before_grants)}</td>
                      <td>{formatDzd(r.grants_total)}</td>
                      <td>{formatDzd(r.net_result)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="panel">
              <h3>حالة فحوصات الاتساق الدورية</h3>
              <table>
                <thead>
                  <tr>
                    <th>الفحص</th>
                    <th>الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {(dashboard?.consistency_checks ?? []).map((chk: any) => (
                    <tr key={chk.command}>
                      <td>{chk.title_ar}</td>
                      <td>
                        <StatusBadge status={chk.passed ? "approved" : "draft_incomplete"} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* S03. الشركات */}
        {screen === "S03" && (
          <div>
            <h2>الشركات</h2>
            {isAdmin && (
              <div className="panel">
                <h3>إضافة شركة جديدة</h3>
                <ImpactSummary
                  summaryText={`سيتم تسجيل الشركة "${compName || "..."}" كـ${
                    compType === "parent" ? "شركة أم" : "شركة فرعية"
                  } بتاريخ إنشاء ${compFounded}.`}
                />
                <div className="form-row">
                  <div className="form-field">
                    <label htmlFor="comp-name">اسم الشركة</label>
                    <input
                      id="comp-name"
                      value={compName}
                      onChange={(e) => setCompName(e.target.value)}
                    />
                  </div>
                  <div className="form-field">
                    <label htmlFor="comp-type">النوع</label>
                    <select
                      id="comp-type"
                      value={compType}
                      onChange={(e) => setCompType(e.target.value)}
                    >
                      <option value="subsidiary">شركة فرعية</option>
                      <option value="parent">شركة أم</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label htmlFor="comp-sector">المجال</label>
                    <input
                      id="comp-sector"
                      value={compSector}
                      onChange={(e) => setCompSector(e.target.value)}
                    />
                  </div>
                  <div className="form-field">
                    <label htmlFor="comp-founded">تاريخ الإنشاء</label>
                    <input
                      id="comp-founded"
                      type="date"
                      value={compFounded}
                      onChange={(e) => setCompFounded(e.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn"
                    onClick={async () => {
                      clearMessages();
                      try {
                        await apiFetch(
                          "/api/companies/",
                          {
                            method: "POST",
                            body: JSON.stringify({
                              name: compName,
                              type: compType,
                              sector: compSector,
                              founded_on: compFounded,
                            }),
                          },
                          token
                        );
                        setSuccessMsg("تم إنشاء الشركة بنجاح.");
                        setCompName("");
                        await loadCommonData(token);
                      } catch (err: any) {
                        setErrorMsg(err.message);
                      }
                    }}
                  >
                    حفظ الشركة
                  </button>
                </div>
              </div>
            )}

            <div className="panel">
              <h3>قائمة شركات المجموعة</h3>
              <table>
                <thead>
                  <tr>
                    <th>الاسم</th>
                    <th>النوع</th>
                    <th>المجال</th>
                    <th>تاريخ الإنشاء</th>
                    <th>الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {companies.map((c) => (
                    <tr key={c.id}>
                      <td>{c.name}</td>
                      <td>{c.type === "parent" ? "شركة أم" : "شركة فرعية"}</td>
                      <td>{c.sector}</td>
                      <td>{c.founded_on}</td>
                      <td>
                        <StatusBadge status={c.is_active ? "active" : "superseded"} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* S04. المشاركون */}
        {screen === "S04" && (
          <div>
            <h2>المشاركون (المستثمرون وشركاء الجهد)</h2>
            {isAdmin && (
              <div className="panel">
                <h3>تسجيل مشارك جديد في الشركة الأم</h3>
                <div className="form-row">
                  <div className="form-field">
                    <label htmlFor="part-name">الاسم الكامل</label>
                    <input
                      id="part-name"
                      value={partName}
                      onChange={(e) => setPartName(e.target.value)}
                    />
                  </div>
                  <div className="form-field">
                    <label htmlFor="part-kind">نوع المشاركة</label>
                    <select
                      id="part-kind"
                      value={partKind}
                      onChange={(e) => setPartKind(e.target.value)}
                    >
                      <option value="money_only">مستثمر (مال فقط)</option>
                      <option value="effort_only">شريك جهد فقط</option>
                      <option value="effort_and_money">شريك جهد ومال معاً</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label htmlFor="part-start">تاريخ البداية</label>
                    <input
                      id="part-start"
                      type="date"
                      value={partStart}
                      onChange={(e) => setPartStart(e.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn"
                    onClick={async () => {
                      clearMessages();
                      try {
                        await apiFetch(
                          "/api/participants/",
                          {
                            method: "POST",
                            body: JSON.stringify({
                              full_name: partName,
                              kind: partKind,
                              started_on: partStart,
                            }),
                          },
                          token
                        );
                        setSuccessMsg("تم تسجيل المشارك بنجاح.");
                        setPartName("");
                        await loadCommonData(token);
                      } catch (err: any) {
                        setErrorMsg(err.message);
                      }
                    }}
                  >
                    تسجيل المشاركة
                  </button>
                </div>
              </div>
            )}

            {isAdmin && (
              <div className="panel">
                <h3>إعادة موازنة نسب شركاء الجهد في شركة فرعية</h3>
                <div className={isEffortSum100 ? "alert-info" : "alert-error"}>
                  مجموع نسب شركاء الجهد الحالي: {formatRatioPercent(effortSum)}{" "}
                  {isEffortSum100
                    ? "(المجموع يساوي 100% تماماً)"
                    : "— يجب أن يساوي المجموع 100% ليُسمح بالحفظ"}
                </div>
                <div className="form-row">
                  <div className="form-field">
                    <label htmlFor="reb-sub">الشركة الفرعية</label>
                    <select
                      id="reb-sub"
                      value={rebalanceSubId}
                      onChange={(e) => setRebalanceSubId(e.target.value)}
                    >
                      {subsidiaries.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-field">
                    <label htmlFor="reb-date">تاريخ السريان</label>
                    <input
                      id="reb-date"
                      type="date"
                      value={rebalanceDate}
                      onChange={(e) => setRebalanceDate(e.target.value)}
                    />
                  </div>
                  <DecisionRef
                    id="reb-ref"
                    value={rebalanceRef}
                    onChange={setRebalanceRef}
                  />
                </div>
                {rebalanceRows.map((row, idx) => (
                  <div className="form-row" key={idx}>
                    <div className="form-field">
                      <label htmlFor={`reb-part-${idx}`}>شريك الجهد</label>
                      <select
                        id={`reb-part-${idx}`}
                        value={row.participation_id}
                        onChange={(e) => {
                          const next = [...rebalanceRows];
                          next[idx].participation_id = e.target.value;
                          setRebalanceRows(next);
                        }}
                      >
                        <option value="">اختر شريك جهد</option>
                        {participants
                          .filter((p) => p.kind !== "money_only")
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.full_name}
                            </option>
                          ))}
                      </select>
                    </div>
                    <PercentInput
                      id={`reb-ratio-${idx}`}
                      label="نسبة الشريك من الجهد"
                      fractionValue={row.effort_ratio}
                      onChangeFraction={(val) => {
                        const next = [...rebalanceRows];
                        next[idx].effort_ratio = val;
                        setRebalanceRows(next);
                      }}
                    />
                  </div>
                ))}
                <div className="form-row">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() =>
                      setRebalanceRows([
                        ...rebalanceRows,
                        { participation_id: "", effort_ratio: "0.00000000" },
                      ])
                    }
                  >
                    إضافة سطر شريك جهد
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={!isEffortSum100 || !rebalanceSubId}
                    onClick={async () => {
                      clearMessages();
                      try {
                        await apiFetch(
                          `/api/companies/${rebalanceSubId}/effort/`,
                          {
                            method: "POST",
                            body: JSON.stringify({
                              effective_from: rebalanceDate,
                              decision_ref: rebalanceRef,
                              assignments: rebalanceRows,
                            }),
                          },
                          token
                        );
                        setSuccessMsg("تم تحديث وموازنة نسب الجهد بنجاح.");
                      } catch (err: any) {
                        setErrorMsg(err.message);
                      }
                    }}
                  >
                    حفظ نسب الجهد (100%)
                  </button>
                </div>
              </div>
            )}

            <div className="panel">
              <h3>قائمة المشاركين</h3>
              <table>
                <thead>
                  <tr>
                    <th>الاسم الكامل</th>
                    <th>نوع المشاركة</th>
                    <th>تاريخ البداية</th>
                  </tr>
                </thead>
                <tbody>
                  {participants.map((p) => (
                    <tr key={p.id}>
                      <td>{p.full_name}</td>
                      <td>
                        {p.kind === "money_only"
                          ? "مستثمر (مال فقط)"
                          : p.kind === "effort_only"
                          ? "شريك جهد فقط"
                          : "شريك جهد ومال"}
                      </td>
                      <td>{p.started_on}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* S05. رأس المال */}
        {screen === "S05" && (
          <div>
            <h2>رأس المال والحركات الرأسمالية</h2>
            <BalanceCheck
              poolTotal={newPoolNum}
              allocatedTotal={newAllocNum}
            />
            {isAdmin && (
              <div className="panel">
                <h3>إضافة رأس مال مع التخصيص المقابل</h3>
                <ImpactSummary
                  summaryText={`سيتغير رأس المال المجمّع من ${formatDzd(
                    currentPoolNum
                  )} إلى ${formatDzd(newPoolNum)} مع تخصيص مقابل بقيمة ${formatDzd(
                    capAllocAmount
                  )}.`}
                />
                <div className="form-row">
                  <div className="form-field">
                    <label htmlFor="cap-part">المشارك (صاحب المال)</label>
                    <select
                      id="cap-part"
                      value={capPartId}
                      onChange={(e) => setCapPartId(e.target.value)}
                    >
                      {participants
                        .filter((p) => p.kind !== "effort_only")
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.full_name}
                          </option>
                        ))}
                    </select>
                  </div>
                  <MoneyInput
                    id="cap-amount"
                    label="مبلغ الإضافة في الأم"
                    value={capAmount}
                    onChange={setCapAmount}
                  />
                  <div className="form-field">
                    <label htmlFor="cap-sub">الشركة الفرعية المخصَّص لها</label>
                    <select
                      id="cap-sub"
                      value={capAllocSubId}
                      onChange={(e) => setCapAllocSubId(e.target.value)}
                    >
                      {subsidiaries.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <MoneyInput
                    id="cap-alloc-amount"
                    label="مبلغ التخصيص للفرعية"
                    value={capAllocAmount}
                    onChange={setCapAllocAmount}
                  />
                  <div className="form-field">
                    <label htmlFor="cap-date">تاريخ السريان</label>
                    <input
                      id="cap-date"
                      type="date"
                      value={capDate}
                      onChange={(e) => setCapDate(e.target.value)}
                    />
                  </div>
                  <DecisionRef id="cap-ref" value={capRef} onChange={setCapRef} />
                  <button
                    type="button"
                    className="btn"
                    disabled={!isCapAdditionBalanced}
                    onClick={async () => {
                      clearMessages();
                      try {
                        await apiFetch(
                          "/api/capital/add/",
                          {
                            method: "POST",
                            body: JSON.stringify({
                              participation_id: Number(capPartId),
                              amount: capAmount,
                              effective_on: capDate,
                              decision_ref: capRef,
                              allocations: [
                                {
                                  subsidiary_id: Number(capAllocSubId),
                                  amount: capAllocAmount,
                                },
                              ],
                            }),
                          },
                          token
                        );
                        setSuccessMsg("تم تسجيل الإضافة الرأسمالية والتخصيص المقابل بنجاح.");
                        setCapitalOverview(await apiFetch("/api/capital/", {}, token));
                      } catch (err: any) {
                        setErrorMsg(err.message);
                      }
                    }}
                  >
                    تنفيذ العملية المتوازنة
                  </button>
                </div>
              </div>
            )}

            <div className="panel">
              <h3>سجل الحركات الرأسمالية في الشركة الأم</h3>
              <table>
                <thead>
                  <tr>
                    <th>المشارك</th>
                    <th>نوع الحركة</th>
                    <th>المبلغ</th>
                    <th>تاريخ السريان</th>
                    <th>تاريخ الإدخال الفعلي</th>
                    <th>مرجع القرار</th>
                  </tr>
                </thead>
                <tbody>
                  {(capitalOverview?.movements ?? []).map((m: any) => (
                    <tr key={m.id}>
                      <td>{m.participant_name}</td>
                      <td>{m.kind_display}</td>
                      <td>{formatDzd(m.amount)}</td>
                      <td>{m.effective_on}</td>
                      <td>{m.entered_at?.slice(0, 10)}</td>
                      <td>{m.decision_ref}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* S06 & S07 & S08. الميزانيات، إدخال الميزانية، وشاشة المطابقة */}
        {screen === "S06" && (
          <div>
            <h2>الميزانيات الختامية</h2>
            {!selectedBudget ? (
              <>
                <div className="panel">
                  <h3>ميزانية جديدة</h3>
                  <div className="form-row">
                    <div className="form-field">
                      <label htmlFor="new-b-sub">الشركة الفرعية</label>
                      <select
                        id="new-b-sub"
                        value={newBudgetSubId}
                        onChange={(e) => setNewBudgetSubId(e.target.value)}
                      >
                        {subsidiaries.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-field">
                      <label htmlFor="new-b-fy">السنة التجارية</label>
                      <select
                        id="new-b-fy"
                        value={newBudgetFyId}
                        onChange={(e) => setNewBudgetFyId(e.target.value)}
                      >
                        {fiscalYears.map((fy) => (
                          <option key={fy.id} value={fy.id}>
                            {fy.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      className="btn"
                      onClick={async () => {
                        clearMessages();
                        try {
                          const created = await apiFetch<{ id: number }>(
                            "/api/budgets/",
                            {
                              method: "POST",
                              body: JSON.stringify({
                                subsidiary_id: Number(newBudgetSubId),
                                fiscal_year_id: Number(newBudgetFyId),
                              }),
                            },
                            token
                          );
                          setBudgets(await apiFetch("/api/budgets/", {}, token));
                          await openBudgetDetail(created.id);
                        } catch (err: any) {
                          setErrorMsg(err.message);
                        }
                      }}
                    >
                      ميزانية جديدة
                    </button>
                  </div>
                </div>

                <div className="panel">
                  <h3>قائمة الميزانيات</h3>
                  <table>
                    <thead>
                      <tr>
                        <th>الشركة الفرعية</th>
                        <th>السنة</th>
                        <th>الإصدار</th>
                        <th>النوع</th>
                        <th>الحالة</th>
                        <th>الإجراء</th>
                      </tr>
                    </thead>
                    <tbody>
                      {budgets.map((b) => (
                        <tr key={b.id}>
                          <td>{b.subsidiary_name}</td>
                          <td>{b.fiscal_year}</td>
                          <td>{b.version}</td>
                          <td>{b.kind === "original" ? "أصلية" : "تصحيحية"}</td>
                          <td>
                            <StatusBadge status={b.status} />
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              onClick={() => openBudgetDetail(b.id)}
                            >
                              فتح الميزانية
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div>
                <div className="form-row">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setSelectedBudget(null)}
                  >
                    العودة إلى قائمة الميزانيات
                  </button>
                </div>

                <div className="panel">
                  <h3>
                    ميزانية {selectedBudget.subsidiary_name} — سنة{" "}
                    {selectedBudget.fiscal_year} (الإصدار {selectedBudget.version}){" "}
                    <StatusBadge status={selectedBudget.status} />
                  </h3>

                  {/* S08. شاشة مطابقة الميزانية للـ admin */}
                  {selectedBudget.status === "submitted" && (
                    <div
                      className={
                        selectedBudget.needs_review ? "alert-warning" : "alert-info"
                      }
                    >
                      <h4>شاشة مطابقة الميزانية</h4>
                      <div>
                        النتيجة قبل خصم المنح لهذه السنة:{" "}
                        <strong>
                          {formatDzd(selectedBudget.totals.result_before_grants)}
                        </strong>{" "}
                        | نتيجة السنة السابقة:{" "}
                        <strong>
                          {selectedBudget.prev_result
                            ? formatDzd(selectedBudget.prev_result)
                            : "لا توجد"}
                        </strong>
                      </div>
                      {selectedBudget.needs_review && (
                        <div>
                          تنبيه مراجعة: فرق النتيجة يتجاوز حد المطابقة المعتمد (تنبيه للمراجعة لا
                          يمنع الاعتماد).
                        </div>
                      )}
                    </div>
                  )}

                  <div className="card-grid">
                    <div className="card">
                      <div className="card-title">مجموع الأصول</div>
                      <div className="card-value" data-testid="budget-total-assets">
                        {formatDzd(selectedBudget.totals.total_assets)}
                      </div>
                    </div>
                    <div className="card">
                      <div className="card-title">رؤوس الأموال</div>
                      <div className="card-value">
                        {formatDzd(selectedBudget.totals.total_capital)}
                      </div>
                    </div>
                    <div className="card">
                      <div className="card-title">مجموع الديون</div>
                      <div className="card-value">
                        {formatDzd(selectedBudget.totals.total_debts)}
                      </div>
                    </div>
                    <div className="card">
                      <div className="card-title">النتيجة قبل خصم المنح</div>
                      <div className="card-value" data-testid="budget-result-before-grants">
                        {formatDzd(selectedBudget.totals.result_before_grants)}
                      </div>
                    </div>
                    <div className="card">
                      <div className="card-title">النتيجة الصافية للدورة</div>
                      <div className="card-value" data-testid="budget-net-result">
                        {formatDzd(selectedBudget.totals.net_result)}
                      </div>
                    </div>
                  </div>

                  {/* Action buttons */}
                  <div className="form-row">
                    {selectedBudget.status === "draft" && (
                      <button
                        type="button"
                        className="btn"
                        onClick={async () => {
                          clearMessages();
                          try {
                            await apiFetch(
                              `/api/budgets/${selectedBudget.id}/submit/`,
                              { method: "POST", body: JSON.stringify({}) },
                              token
                            );
                            setSuccessMsg("تم تقديم الميزانية للاعتماد.");
                            await openBudgetDetail(selectedBudget.id, true);
                          } catch (err: any) {
                            setErrorMsg(err.message);
                          }
                        }}
                      >
                        تقديم للاعتماد
                      </button>
                    )}

                    {isAdmin && selectedBudget.status === "submitted" && (
                      <button
                        type="button"
                        className="btn btn-success"
                        onClick={async () => {
                          clearMessages();
                          try {
                            await apiFetch(
                              `/api/budgets/${selectedBudget.id}/approve/`,
                              { method: "POST", body: JSON.stringify({}) },
                              token
                            );
                            setSuccessMsg("تم اعتماد الميزانية والنتيجة الختامية بنجاح.");
                            await openBudgetDetail(selectedBudget.id, true);
                          } catch (err: any) {
                            setErrorMsg(err.message);
                          }
                        }}
                      >
                        اعتماد الميزانية
                      </button>
                    )}

                    {isAdmin && selectedBudget.status === "approved" && (
                      <button
                        type="button"
                        className="btn btn-warning"
                        onClick={() => setShowCorrectionDialog(true)}
                      >
                        إصدار نسخة تصحيحية
                      </button>
                    )}
                  </div>

                  {showCorrectionDialog && (
                    <ReasonDialog
                      title="إصدار نسخة تصحيحية للميزانية المعتمدة"
                      reason={correctionReason}
                      onChangeReason={setCorrectionReason}
                      onCancel={() => setShowCorrectionDialog(false)}
                      onConfirm={async () => {
                        clearMessages();
                        try {
                          const fyObj = fiscalYears.find(
                            (f) => f.label === selectedBudget.fiscal_year
                          );
                          const created = await apiFetch<{ id: number }>(
                            "/api/budgets/",
                            {
                              method: "POST",
                              body: JSON.stringify({
                                subsidiary_id: selectedBudget.subsidiary_id,
                                fiscal_year_id: fyObj?.id,
                                kind: "correction",
                                supersedes_id: selectedBudget.id,
                                correction_reason: correctionReason,
                              }),
                            },
                            token
                          );
                          setShowCorrectionDialog(false);
                          setCorrectionReason("");
                          setSuccessMsg("تم إنشاء مسودة النسخة التصحيحية.");
                          await openBudgetDetail(created.id, true);
                        } catch (err: any) {
                          setErrorMsg(err.message);
                        }
                      }}
                    />
                  )}

                  {/* S07. جدولا الأصول والخصوم */}
                  <h4>أولاً: الأصول</h4>
                  <table>
                    <thead>
                      <tr>
                        <th>البند</th>
                        <th>المصدر</th>
                        <th>المبلغ (د.ج)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedBudget.lines
                        .filter((l: any) => l.section === "asset")
                        .map((line: any) => {
                          const isLocked =
                            line.is_derived || selectedBudget.status !== "draft";
                          return (
                            <tr key={line.code}>
                              <td>{line.name_ar}</td>
                              <td>{line.is_derived ? "بند مشتق تلقائياً 🔒" : "يدوي"}</td>
                              <td>
                                <input
                                  aria-label={line.name_ar}
                                  type="number"
                                  step="0.01"
                                  disabled={isLocked}
                                  value={line.amount}
                                  onChange={async (e) => {
                                    const val = e.target.value;
                                    try {
                                      await apiFetch(
                                        `/api/budgets/${selectedBudget.id}/`,
                                        {
                                          method: "PATCH",
                                          body: JSON.stringify({
                                            item_code: line.code,
                                            amount: val || "0.00",
                                          }),
                                        },
                                        token
                                      );
                                      await openBudgetDetail(selectedBudget.id);
                                    } catch (err: any) {
                                      setErrorMsg(err.message);
                                    }
                                  }}
                                />
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>

                  <h4 style={{ marginTop: "1.5rem" }}>ثانياً: الخصوم والنتيجة</h4>
                  <table>
                    <thead>
                      <tr>
                        <th>البند</th>
                        <th>المصدر</th>
                        <th>المبلغ (د.ج)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedBudget.lines
                        .filter((l: any) => l.section === "liability")
                        .map((line: any) => {
                          const isLocked =
                            line.is_derived || selectedBudget.status !== "draft";
                          return (
                            <tr key={line.code}>
                              <td>{line.name_ar}</td>
                              <td>{line.is_derived ? "بند مشتق تلقائياً 🔒" : "يدوي"}</td>
                              <td>
                                <input
                                  aria-label={line.name_ar}
                                  type="number"
                                  step="0.01"
                                  disabled={isLocked}
                                  value={line.amount}
                                  onChange={async (e) => {
                                    const val = e.target.value;
                                    try {
                                      await apiFetch(
                                        `/api/budgets/${selectedBudget.id}/`,
                                        {
                                          method: "PATCH",
                                          body: JSON.stringify({
                                            item_code: line.code,
                                            amount: val || "0.00",
                                          }),
                                        },
                                        token
                                      );
                                      await openBudgetDetail(selectedBudget.id);
                                    } catch (err: any) {
                                      setErrorMsg(err.message);
                                    }
                                  }}
                                />
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* S09. النتائج والتوزيعات */}
        {screen === "S09" && (
          <div>
            <h2>النتائج والتوزيعات</h2>
            {isAdmin && (
              <div className="panel">
                <h3>اعتماد توزيع نتيجة ميزانية معتمدة</h3>
                <div className="form-row">
                  {budgets
                    .filter((b) => b.status === "approved")
                    .map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        className="btn btn-success"
                        onClick={async () => {
                          clearMessages();
                          try {
                            await apiFetch(
                              "/api/distributions/approve/",
                              {
                                method: "POST",
                                body: JSON.stringify({
                                  budget_id: b.id,
                                  idempotency_key: `UI-DIST-${b.id}`,
                                }),
                              },
                              token
                            );
                            setSuccessMsg(
                              `تم اعتماد التوزيع وإنشاء الاستحقاقات لـ ${b.subsidiary_name} (${b.fiscal_year}).`
                            );
                            setDistributions(await apiFetch("/api/distributions/", {}, token));
                          } catch (err: any) {
                            setErrorMsg(err.message);
                          }
                        }}
                      >
                        اعتماد توزيع {b.subsidiary_name} ({b.fiscal_year})
                      </button>
                    ))}
                </div>
              </div>
            )}

            {distributions.map((d) => (
              <div className="panel" key={d.id}>
                <h3>
                  توزيع {d.subsidiary_name} — سنة {d.fiscal_year}{" "}
                  <StatusBadge status={d.status} />
                </h3>
                <div>
                  النتيجة قبل المنح: {formatDzd(d.result_before_grants)} | المنح:{" "}
                  {formatDzd(d.grants_total)} | النتيجة الصافية الموزَّعة:{" "}
                  <strong>{formatDzd(d.net_result)}</strong>
                </div>
                <table>
                  <thead>
                    <tr>
                      <th>الشريك</th>
                      <th>العنصر</th>
                      <th>النصيب (د.ج)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(d.lines ?? []).map((line: any) => (
                      <tr key={line.id}>
                        <td>{line.participant_name}</td>
                        <td>
                          {line.component === "effort"
                            ? "جهد"
                            : line.component === "money"
                            ? "مال"
                            : "خسارة"}
                        </td>
                        <td>{formatDzd(line.share_amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        )}

        {/* S10. الاستحقاقات والمدفوعات */}
        {screen === "S10" && (
          <div>
            <h2>الاستحقاقات والمدفوعات</h2>
            {isAdmin && entitlements.length > 0 && (
              <div className="panel">
                <h3>تسجيل دفعة على استحقاق</h3>
                <ImpactSummary
                  summaryText={`سيتم تسجيل دفعة فعلية بقيمة ${formatDzd(
                    payAmount
                  )} بتاريخ ${payDate}.`}
                />
                <div className="form-row">
                  <div className="form-field">
                    <label htmlFor="pay-ent">الاستحقاق</label>
                    <select
                      id="pay-ent"
                      value={payEntId}
                      onChange={(e) => setPayEntId(e.target.value)}
                    >
                      {entitlements.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.participant_name} ({e.fiscal_year}) — المتبقي:{" "}
                          {formatDzd(e.remaining)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <MoneyInput
                    id="pay-amount"
                    label="مبلغ الدفعة"
                    value={payAmount}
                    onChange={setPayAmount}
                  />
                  <div className="form-field">
                    <label htmlFor="pay-date">تاريخ الدفع</label>
                    <input
                      id="pay-date"
                      type="date"
                      value={payDate}
                      onChange={(e) => setPayDate(e.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn"
                    onClick={async () => {
                      clearMessages();
                      try {
                        await apiFetch(
                          "/api/payments/",
                          {
                            method: "POST",
                            body: JSON.stringify({
                              entitlement_id: Number(payEntId),
                              amount: payAmount,
                              paid_on: payDate,
                              method: "تحويل بنكي",
                            }),
                          },
                          token
                        );
                        setSuccessMsg("تم تسجيل الدفعة بنجاح.");
                        setEntitlements(await apiFetch("/api/entitlements/", {}, token));
                      } catch (err: any) {
                        setErrorMsg(err.message);
                      }
                    }}
                  >
                    تسجيل الدفعة
                  </button>
                </div>
              </div>
            )}

            <div className="panel">
              <h3>جدول الاستحقاقات</h3>
              <table>
                <thead>
                  <tr>
                    <th>الشريك</th>
                    <th>السنة</th>
                    <th>النوع</th>
                    <th>المستحق</th>
                    <th>المدفوع</th>
                    <th>المُعاد ضخه</th>
                    <th>المتبقي</th>
                    <th>موعد السحب</th>
                  </tr>
                </thead>
                <tbody>
                  {entitlements.map((e) => (
                    <tr key={e.id}>
                      <td>{e.participant_name}</td>
                      <td>{e.fiscal_year}</td>
                      <td>{e.kind_display}</td>
                      <td>{formatDzd(e.amount)}</td>
                      <td>{formatDzd(e.paid)}</td>
                      <td>{formatDzd(e.reinvested)}</td>
                      <td>{formatDzd(e.remaining)}</td>
                      <td>{e.deadline}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* S11. السلف بين الشركات */}
        {screen === "S11" && (
          <div>
            <h2>السلف بين الشركات الفرعية</h2>
            <div className="panel">
              <h3>تسجيل سلفة جديدة (بلا فوائد)</h3>
              <div className="form-row">
                <div className="form-field">
                  <label htmlFor="loan-lender">الشركة الممولة</label>
                  <select
                    id="loan-lender"
                    value={loanLenderId}
                    onChange={(e) => setLoanLenderId(e.target.value)}
                  >
                    {subsidiaries.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="loan-borrower">الشركة المستفيدة</label>
                  <select
                    id="loan-borrower"
                    value={loanBorrowerId}
                    onChange={(e) => setLoanBorrowerId(e.target.value)}
                  >
                    <option value="">اختر الشركة المستفيدة</option>
                    {subsidiaries.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <MoneyInput
                  id="loan-amount"
                  label="مبلغ السلفة"
                  value={loanAmount}
                  onChange={setLoanAmount}
                />
                <div className="form-field">
                  <label htmlFor="loan-reason">السبب</label>
                  <input
                    id="loan-reason"
                    value={loanReason}
                    onChange={(e) => setLoanReason(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="loan-date">التاريخ</label>
                  <input
                    id="loan-date"
                    type="date"
                    value={loanDate}
                    onChange={(e) => setLoanDate(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className="btn"
                  onClick={async () => {
                    clearMessages();
                    try {
                      await apiFetch(
                        "/api/loans/",
                        {
                          method: "POST",
                          body: JSON.stringify({
                            lender_id: Number(loanLenderId),
                            borrower_id: Number(loanBorrowerId),
                            amount: loanAmount,
                            reason: loanReason,
                            loan_date: loanDate,
                          }),
                        },
                        token
                      );
                      setSuccessMsg("تم تسجيل السلفة بنجاح.");
                      setLoans(await apiFetch("/api/loans/", {}, token));
                    } catch (err: any) {
                      setErrorMsg(err.message);
                    }
                  }}
                >
                  حفظ السلفة
                </button>
              </div>
            </div>

            <div className="panel">
              <h3>قائمة السلف بين الشركات الفرعية</h3>
              <table>
                <thead>
                  <tr>
                    <th>الشركة الممولة</th>
                    <th>الشركة المستفيدة</th>
                    <th>التاريخ</th>
                    <th>المبلغ</th>
                    <th>الرصيد المتبقي</th>
                    <th>الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {loans.map((l) => (
                    <tr key={l.id}>
                      <td>{l.lender_name}</td>
                      <td>{l.borrower_name}</td>
                      <td>{l.loan_date}</td>
                      <td>{formatDzd(l.amount)}</td>
                      <td>{formatDzd(l.remaining)}</td>
                      <td>
                        <StatusBadge status={l.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* S12. الأصول والاهتلاك */}
        {screen === "S12" && (
          <div>
            <h2>الأصول والاهتلاكات</h2>
            <div className="panel">
              <h3>إدخال أصل جديد</h3>
              <div className="form-row">
                <div className="form-field">
                  <label htmlFor="asset-sub">الشركة المالكة</label>
                  <select
                    id="asset-sub"
                    value={assetSubId}
                    onChange={(e) => setAssetSubId(e.target.value)}
                  >
                    {subsidiaries.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="asset-cat">تصنيف الأصل</label>
                  <select
                    id="asset-cat"
                    value={assetCat}
                    onChange={(e) => setAssetCat(e.target.value)}
                  >
                    <option value="تهيئة المحلات">تهيئة المحلات</option>
                    <option value="معدات النقل">معدات النقل</option>
                    <option value="العتاد والتجهيزات">العتاد والتجهيزات</option>
                    <option value="التجهيزات الاجتماعية">التجهيزات الاجتماعية</option>
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="asset-name">اسم الأصل</label>
                  <input
                    id="asset-name"
                    value={assetName}
                    onChange={(e) => setAssetName(e.target.value)}
                  />
                </div>
                <MoneyInput
                  id="asset-val"
                  label="القيمة الأصلية"
                  value={assetValue}
                  onChange={setAssetValue}
                />
                <div className="form-field">
                  <label htmlFor="asset-date">تاريخ الشراء</label>
                  <input
                    id="asset-date"
                    type="date"
                    value={assetDate}
                    onChange={(e) => setAssetDate(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="asset-life">مدة الاهتلاك (بالسنوات)</label>
                  <input
                    id="asset-life"
                    type="number"
                    min="1"
                    value={assetLife}
                    onChange={(e) => setAssetLife(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className="btn"
                  onClick={async () => {
                    clearMessages();
                    try {
                      await apiFetch(
                        "/api/assets/",
                        {
                          method: "POST",
                          body: JSON.stringify({
                            subsidiary_id: Number(assetSubId),
                            category: assetCat,
                            name: assetName,
                            original_value: assetValue,
                            acquired_on: assetDate,
                            useful_life_years: Number(assetLife),
                          }),
                        },
                        token
                      );
                      setSuccessMsg("تم إدخال الأصل بنجاح.");
                      setAssetName("");
                      setAssets(await apiFetch("/api/assets/", {}, token));
                    } catch (err: any) {
                      setErrorMsg(err.message);
                    }
                  }}
                >
                  حفظ الأصل
                </button>
              </div>
            </div>

            <div className="panel">
              <h3>سجل الأصول</h3>
              <table>
                <thead>
                  <tr>
                    <th>الشركة المالكة</th>
                    <th>الأصل</th>
                    <th>التصنيف</th>
                    <th>القيمة الأصلية</th>
                    <th>تاريخ الشراء</th>
                    <th>مدة الاهتلاك (سنوات)</th>
                    <th>الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {assets.map((a) => (
                    <tr key={a.id}>
                      <td>{a.subsidiary_name}</td>
                      <td>{a.name}</td>
                      <td>{a.category}</td>
                      <td>{formatDzd(a.original_value)}</td>
                      <td>{a.acquired_on}</td>
                      <td>{a.useful_life_years}</td>
                      <td>
                        <StatusBadge status={a.is_approved ? "approved" : "draft"} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* S13. الزكاة */}
        {screen === "S13" && (
          <div>
            <h2>وحدة الزكاة</h2>
            <div className="alert-info">
              الزكاة يخرجها الشريك بنفسه خارج النظام من استحقاقاته، ودور النظام والشركة الحساب فقط.
            </div>
            {isAdmin && (
              <div className="panel">
                <h3>حساب واعتماد الزكاة للسنة التجارية</h3>
                <div className="form-row">
                  <div className="form-field">
                    <label htmlFor="zakat-fy">السنة التجارية</label>
                    <select
                      id="zakat-fy"
                      value={zakatFyId}
                      onChange={(e) => setZakatFyId(e.target.value)}
                    >
                      {fiscalYears.map((fy) => (
                        <option key={fy.id} value={fy.id}>
                          {fy.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    className="btn"
                    onClick={async () => {
                      clearMessages();
                      try {
                        await apiFetch(
                          "/api/zakat/",
                          {
                            method: "POST",
                            body: JSON.stringify({ fiscal_year_id: Number(zakatFyId) }),
                          },
                          token
                        );
                        setSuccessMsg("تم حساب الزكاة للسنة المحددة.");
                        setZakatList(await apiFetch("/api/zakat/", {}, token));
                      } catch (err: any) {
                        setErrorMsg(err.message);
                      }
                    }}
                  >
                    حساب الزكاة
                  </button>
                  <button
                    type="button"
                    className="btn btn-success"
                    onClick={async () => {
                      clearMessages();
                      try {
                        await apiFetch(
                          "/api/zakat/approve/",
                          {
                            method: "POST",
                            body: JSON.stringify({ fiscal_year_id: Number(zakatFyId) }),
                          },
                          token
                        );
                        setSuccessMsg("تم اعتماد حساب الزكاة وتسوية التسبيقات.");
                        setZakatList(await apiFetch("/api/zakat/", {}, token));
                      } catch (err: any) {
                        setErrorMsg(err.message);
                      }
                    }}
                  >
                    اعتماد الزكاة
                  </button>
                </div>
              </div>
            )}

            <div className="panel">
              <h3>سجل حسابات الزكاة للشركاء</h3>
              <table>
                <thead>
                  <tr>
                    <th>الشريك</th>
                    <th>السنة</th>
                    <th>الحالة</th>
                    <th>الأموال الخاصة</th>
                    <th>غير الزكوية</th>
                    <th>وعاء الزكاة</th>
                    <th>الزكاة المستحقة</th>
                    <th>التسبيقات</th>
                    <th>المتبقي (للعرض)</th>
                    <th>المرحَّل</th>
                  </tr>
                </thead>
                <tbody>
                  {zakatList.map((z) => (
                    <tr key={z.id}>
                      <td>{z.person_name}</td>
                      <td>{z.fiscal_year}</td>
                      <td>
                        <StatusBadge status={z.status} />
                      </td>
                      <td>{formatDzd(z.own_funds)}</td>
                      <td>{formatDzd(z.non_zakat_share)}</td>
                      <td>{formatDzd(z.base)}</td>
                      <td>{formatDzd(z.due)}</td>
                      <td>{formatDzd(z.advances_share)}</td>
                      <td>{formatDzd(z.remaining)}</td>
                      <td>{formatDzd(z.carried_out)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* S14. التقارير */}
        {screen === "S14" && (
          <div>
            <h2>التقارير والتصدير</h2>
            <div className="panel">
              <div className="form-row">
                <div className="form-field">
                  <label htmlFor="report-select">اختر التقرير</label>
                  <select
                    id="report-select"
                    value={selectedReportType}
                    onChange={(e) => setSelectedReportType(e.target.value)}
                  >
                    {REPORT_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <a
                  className="btn"
                  href={`/api/reports/${selectedReportType}/?export=excel`}
                  target="_blank"
                  rel="noreferrer"
                >
                  تصدير جدول بيانات
                </a>
                <a
                  className="btn btn-secondary"
                  href={`/api/reports/${selectedReportType}/?export=pdf`}
                  target="_blank"
                  rel="noreferrer"
                >
                  تصدير وثيقة مطبوعة
                </a>
              </div>

              {reportData && (
                <>
                  <h3>{reportData.title}</h3>
                  <table>
                    <thead>
                      <tr>
                        {(reportData.columns ?? []).map((col: any) => (
                          <th key={col.key}>{col.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(reportData.rows ?? []).map((row: any, rIdx: number) => (
                        <tr key={rIdx}>
                          {(reportData.columns ?? []).map((col: any) => (
                            <td key={col.key}>{row[col.key]}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </div>
          </div>
        )}

        {/* S15. سجل التدقيق */}
        {screen === "S15" && (
          <div>
            <h2>سجل التدقيق</h2>
            <div className="panel">
              <table>
                <thead>
                  <tr>
                    <th>التوقيت</th>
                    <th>الفاعل</th>
                    <th>العملية</th>
                    <th>الكائن</th>
                    <th>السبب</th>
                    <th>مرجع القرار</th>
                    <th>تاريخ السريان</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td>{log.at?.slice(0, 19)}</td>
                      <td>{log.actor}</td>
                      <td>{log.action}</td>
                      <td>
                        {log.object_type} #{log.object_id}
                      </td>
                      <td>{log.reason}</td>
                      <td>{log.decision_ref}</td>
                      <td>{log.effective_on ?? "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* S16. الإعدادات */}
        {screen === "S16" && isAdmin && (
          <div>
            <h2>الإعدادات وإصدارات القواعد</h2>
            <div className="panel">
              <h3>إصدار قاعدة جديدة (إلحاقي 🔒)</h3>
              <div className="form-row">
                <div className="form-field">
                  <label htmlFor="rule-key">الإعداد</label>
                  <select
                    id="rule-key"
                    value={ruleKey}
                    onChange={(e) => setRuleKey(e.target.value)}
                  >
                    <option value="nisab">نصاب الزكاة للسنة</option>
                    <option value="zakat_rate">نسبة الزكاة</option>
                    <option value="grant_rate_staff">نسبة منح الموظفين</option>
                    <option value="grant_rate_charity">نسبة المشاريع الخيرية</option>
                    <option value="grant_rate_sadaqa">نسبة صدقة جارية</option>
                    <option value="reconciliation_threshold">حد تنبيه مطابقة النتيجة</option>
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="rule-val">القيمة الجديدة</label>
                  <input
                    id="rule-val"
                    value={ruleVal}
                    onChange={(e) => setRuleVal(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="rule-date">تاريخ السريان</label>
                  <input
                    id="rule-date"
                    type="date"
                    value={ruleDate}
                    onChange={(e) => setRuleDate(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className="btn"
                  onClick={async () => {
                    clearMessages();
                    try {
                      await apiFetch(
                        "/api/settings/",
                        {
                          method: "POST",
                          body: JSON.stringify({
                            key: ruleKey,
                            value: ruleVal,
                            effective_from: ruleDate,
                          }),
                        },
                        token
                      );
                      setSuccessMsg("تم حفظ الإصدار الجديد للإعداد بنجاح.");
                      setSettingsList(await apiFetch("/api/settings/", {}, token));
                    } catch (err: any) {
                      setErrorMsg(err.message);
                    }
                  }}
                >
                  إصدار جديد
                </button>
              </div>
            </div>

            <div className="panel">
              <h3>سجل إصدارات الإعدادات</h3>
              <table>
                <thead>
                  <tr>
                    <th>المفتاح</th>
                    <th>القيمة</th>
                    <th>الإصدار</th>
                    <th>تاريخ السريان</th>
                  </tr>
                </thead>
                <tbody>
                  {settingsList.map((s) => (
                    <tr key={s.id}>
                      <td>{s.key}</td>
                      <td>{JSON.stringify(s.value)}</td>
                      <td>{s.version}</td>
                      <td>{s.effective_from}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* S17. الاستيراد والترحيل */}
        {screen === "S17" && isAdmin && (
          <div>
            <h2>الاستيراد والترحيل من 2025</h2>
            <div className="panel">
              <h3>استيراد دفعة الترحيل الافتتاحية (1 جانفي 2026)</h3>
              <div className="form-field" style={{ marginBottom: "0.75rem" }}>
                <label htmlFor="import-json">بيانات دفعة الترحيل</label>
                <textarea
                  id="import-json"
                  rows={6}
                  value={importJsonText}
                  onChange={(e) => setImportJsonText(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="btn"
                onClick={async () => {
                  clearMessages();
                  try {
                    const parsed = JSON.parse(importJsonText);
                    await apiFetch(
                      "/api/imports/",
                      {
                        method: "POST",
                        body: JSON.stringify(parsed),
                      },
                      token
                    );
                    setSuccessMsg("تم استيراد دفعة الترحيل والتحقق من توازنها بنجاح.");
                  } catch (err: any) {
                    setErrorMsg(err.message || "بيانات الاستيراد غير صالحة.");
                  }
                }}
              >
                تنفيذ الاستيراد المتوازن
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default App;
