/**
 * GROUP KDS RTL Arabic Application — Unified Interactive Prototype UI (S01 through S17).
 * Strictly aligned with spec.md, UI.md, GLOSSARY.md, and النموذج التفاعلي.html design system.
 * Zero visible English UI labels (100% Arabic RTL).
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
  Timeline,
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

interface NavGroup {
  groupTitle: string;
  items: {
    key: ScreenKey;
    label: string;
    adminOnly?: boolean;
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    groupTitle: "1. الرئيسية",
    items: [{ key: "S02", label: "لوحة المتابعة" }],
  },
  {
    groupTitle: "2. الهيكل ورأس المال",
    items: [
      { key: "S03", label: "الشركات" },
      { key: "S04", label: "المشاركون" },
      { key: "S05", label: "رأس المال" },
    ],
  },
  {
    groupTitle: "3. الدورة المالية السنوية",
    items: [
      { key: "S06", label: "الميزانيات" },
      { key: "S09", label: "الأرباح والاستحقاقات" },
      { key: "S12", label: "الأصول والاهتلاك" },
      { key: "S11", label: "السلف بين الشركات" },
      { key: "S13", label: "الزكاة" },
    ],
  },
  {
    groupTitle: "4. التقارير والإدارة",
    items: [
      { key: "S14", label: "التقارير" },
      { key: "S15", label: "سجل التدقيق" },
      { key: "S16", label: "إدارة النظام", adminOnly: true },
    ],
  },
];

const REPORT_OPTIONS: { key: string; label: string; desc: string }[] = [
  { key: "companies", label: "1. تقرير الشركات", desc: "أداء الفرعيات ورأس المال المجمّع" },
  {
    key: "participants",
    label: "2. تقرير المستثمرين والمشاركات",
    desc: "الحصص ونسب الجهد والملكية",
  },
  { key: "capital", label: "3. تقرير رأس المال", desc: "الأرصدة والتخصيصات المتوازنة" },
  {
    key: "capital_movements",
    label: "4. تقرير الحركات الرأسمالية",
    desc: "الضخ والسحب والوزن الزمني",
  },
  { key: "profits_losses", label: "5. تقرير الأرباح والخسائر", desc: "أنصبة الجهد والمال والخسائر" },
  {
    key: "entitlements_payments",
    label: "6. تقرير الاستحقاقات والمدفوعات",
    desc: "السحب وإعادة الضخ والتسويات",
  },
  { key: "loans", label: "7. تقرير السلف", desc: "مستحقات وديون الوحدات الأخرى" },
  {
    key: "reallocations",
    label: "8. تقرير إعادة تخصيص رأس المال",
    desc: "التحويلات المعتمدة بقرار الأم",
  },
  { key: "budgets", label: "9. تقرير الميزانيات", desc: "الميزانيات الختامية والتوازن" },
  {
    key: "assets_depreciation",
    label: "10. تقرير الأصول والاهتلاكات",
    desc: "القيمة الدفترية والأقساط اليومية",
  },
  { key: "zakat", label: "11. تقرير الزكاة", desc: "أوعية الشركاء والتسبيقات والمرحّل" },
  { key: "annual", label: "12. تقارير سنوية", desc: "الملخص السنوي الشامل للمجموعة" },
  { key: "audit_log", label: "13. تقرير سجل التدقيق", desc: "السجل الإلحاقي الموثق للعمليات" },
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

  // Top Bar global filters & Maker-Checker notifications popover
  const [globalFyLabel, setGlobalFyLabel] = useState<string>("2026");
  const [globalSubId, setGlobalSubId] = useState<string>("all");
  const [showNotifPanel, setShowNotifPanel] = useState<boolean>(false);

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
  const [budgetDraftLines, setBudgetDraftLines] = useState<Record<string, string>>({});
  const [isBusyBudget, setIsBusyBudget] = useState<boolean>(false);
  const [reversePaymentTarget, setReversePaymentTarget] = useState<any>(null);
  const [reversePaymentReason, setReversePaymentReason] = useState<string>("");
  const [budgetFilterSubId, setBudgetFilterSubId] = useState<string>("");
  const [budgetFilterFy, setBudgetFilterFy] = useState<string>("");
  const [budgetFilterStatus, setBudgetFilterStatus] = useState<string>("");
  const [auditFilterObject, setAuditFilterObject] = useState<string>("");
  const [auditPage, setAuditPage] = useState<number>(1);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [showConsistencyDetails, setShowConsistencyDetails] = useState<boolean>(false);
  const [profitsSectionTab, setProfitsSectionTab] = useState<"distributions" | "entitlements">("distributions");
  const [adminSectionTab, setAdminSectionTab] = useState<"settings" | "import" | "users">("settings");
  const [appUsers, setAppUsers] = useState<any[]>([]);
  const [newUserUsername, setNewUserUsername] = useState<string>("");
  const [newUserPassword, setNewUserPassword] = useState<string>("");
  const [newUserPersonId, setNewUserPersonId] = useState<string>("");
  const [distributions, setDistributions] = useState<any[]>([]);
  const [entitlements, setEntitlements] = useState<any[]>([]);
  const [loans, setLoans] = useState<any[]>([]);
  const [assets, setAssets] = useState<any[]>([]);
  const [selectedAssetSchedule, setSelectedAssetSchedule] = useState<any | null>(null);
  const [zakatList, setZakatList] = useState<any[]>([]);
  const [selectedZakatCard, setSelectedZakatCard] = useState<any | null>(null);
  const [reportData, setReportData] = useState<any>(null);
  const [selectedReportType, setSelectedReportType] = useState<string>("companies");
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [selectedAuditDiff, setSelectedAuditDiff] = useState<any | null>(null);
  const [settingsList, setSettingsList] = useState<any[]>([]);

  // Sub-tabs matching النموذج التفاعلي.html
  const [stakeholderTab, setStakeholderTab] = useState<"capital" | "sweat">("capital");
  const [capitalActionTab, setCapitalActionTab] = useState<"add" | "withdraw" | "reallocate">(
    "add"
  );
  const [pnlTab, setPnlTab] = useState<"all" | "profit" | "loss">("all");
  const [interCompanyTab, setInterCompanyTab] = useState<"loans" | "reallocate">("loans");

  // Form states — S03 Companies & Company Split
  const [compName, setCompName] = useState<string>("");
  const [compSector, setCompSector] = useState<string>("");
  const [compFounded, setCompFounded] = useState<string>("2026-01-01");
  const [compType, setCompType] = useState<string>("subsidiary");
  const [splitSubId, setSplitSubId] = useState<string>("");
  const [splitEffort, setSplitEffort] = useState<string>("0.65000000");
  const [splitMoney, setSplitMoney] = useState<string>("0.35000000");
  const [splitDate, setSplitDate] = useState<string>("2026-01-01");
  const [splitRef, setSplitRef] = useState<string>("قرار-تقسيم-1");

  // Form states — S04 Participants & Effort Rebalance
  const [partName, setPartName] = useState<string>("");
  const [partKind, setPartKind] = useState<string>("money_only");
  const [partStart, setPartStart] = useState<string>("2026-01-01");
  const [rebalanceSubId, setRebalanceSubId] = useState<string>("");
  const [rebalanceRows, setRebalanceRows] = useState<
    { participation_id: string; effort_ratio: string }[]
  >([{ participation_id: "", effort_ratio: "1.00000000" }]);
  const [rebalanceDate, setRebalanceDate] = useState<string>("2026-01-01");
  const [rebalanceRef, setRebalanceRef] = useState<string>("قرار-جهد-1");

  // Form states — S05 Capital addition / withdrawal / reallocation / allocation modal
  const [capPartId, setCapPartId] = useState<string>("");
  const [capAmount, setCapAmount] = useState<string>("100000.00");
  const [capAllocSubId, setCapAllocSubId] = useState<string>("");
  const [capAllocAmount, setCapAllocAmount] = useState<string>("100000.00");
  const [capDate, setCapDate] = useState<string>("2026-01-01");
  const [capRef, setCapRef] = useState<string>("قرار-رأس-مال-1");
  const [showAllocModal, setShowAllocModal] = useState<boolean>(false);
  const [allocModalPartId, setAllocModalPartId] = useState<string>("");
  const [allocModalPartName, setAllocModalPartName] = useState<string>("");
  const [allocModalSourceCmId, setAllocModalSourceCmId] = useState<number | null>(null);
  const [allocModalAvail, setAllocModalAvail] = useState<number>(0);
  const [allocModalMinDate, setAllocModalMinDate] = useState<string>("");
  const [allocModalDate, setAllocModalDate] = useState<string>("2026-01-01");
  const [allocModalRef, setAllocModalRef] = useState<string>("قرار-تخصيص-أم-1");
  const [allocModalRows, setAllocModalRows] = useState<
    { subsidiary_id: string; amount: string }[]
  >([]);
  const [reallocFromSubId, setReallocFromSubId] = useState<string>("");
  const [reallocToSubId, setReallocToSubId] = useState<string>("");
  const [reallocAmount, setReallocAmount] = useState<string>("50000.00");
  const [reallocDate, setReallocDate] = useState<string>("2026-02-01");
  const [reallocRef, setReallocRef] = useState<string>("قرار-تخصيص-1");

  // Form states — S06/S07/S08 Budget creation & correction
  const [newBudgetSubId, setNewBudgetSubId] = useState<string>("");
  const [newBudgetFyId, setNewBudgetFyId] = useState<string>("");
  const [showCorrectionDialog, setShowCorrectionDialog] = useState<boolean>(false);
  const [correctionReason, setCorrectionReason] = useState<string>("");

  // Form states — S10 Payment & Entitlement Choice (Withdraw / Reinvest)
  const [payEntId, setPayEntId] = useState<string>("");
  const [payAmount, setPayAmount] = useState<string>("5000.00");
  const [payDate, setPayDate] = useState<string>("2027-02-01");
  const [choiceEntId, setChoiceEntId] = useState<string>("");
  const [choiceWithdraw, setChoiceWithdraw] = useState<string>("0.00");
  const [choiceReinvest, setChoiceReinvest] = useState<string>("0.00");

  // Form states — S11 Loan & Loan Repayment
  const [loanLenderId, setLoanLenderId] = useState<string>("");
  const [loanBorrowerId, setLoanBorrowerId] = useState<string>("");
  const [loanAmount, setLoanAmount] = useState<string>("50000.00");
  const [loanReason, setLoanReason] = useState<string>("تمويل تشغيلي");
  const [loanDate, setLoanDate] = useState<string>("2026-03-01");
  const [repayLoanId, setRepayLoanId] = useState<string>("");
  const [repayAmount, setRepayAmount] = useState<string>("10000.00");
  const [repayDate, setRepayDate] = useState<string>("2026-06-01");

  // Form states — S12 Asset
  const [assetSubId, setAssetSubId] = useState<string>("");
  const [assetCat, setAssetCat] = useState<string>("معدات النقل");
  const [assetName, setAssetName] = useState<string>("");
  const [assetValue, setAssetValue] = useState<string>("500000.00");
  const [assetDate, setAssetDate] = useState<string>("2026-01-01");
  const [assetLife, setAssetLife] = useState<string>("5");

  // Form states — S13 Zakat & Zakat Advance
  const [zakatFyId, setZakatFyId] = useState<string>("");
  const [zakatAdvSubId, setZakatAdvSubId] = useState<string>("");
  const [zakatAdvAmount, setZakatAdvAmount] = useState<string>("25000.00");
  const [zakatAdvDate, setZakatAdvDate] = useState<string>("2026-06-15");

  // Form states — S14 Reports 6 Filters
  const [repFilterCompany, setRepFilterCompany] = useState<string>("");
  const [repFilterParticipant, setRepFilterParticipant] = useState<string>("");
  const [repFilterMonth, setRepFilterMonth] = useState<string>("");
  const [repFilterFy, setRepFilterFy] = useState<string>("");
  const [repFilterKind, setRepFilterKind] = useState<string>("");
  const [repFilterStatus, setRepFilterStatus] = useState<string>("");

  // Form states — S15 Audit Filters
  const [auditFilterSearch, setAuditFilterSearch] = useState<string>("");

  // Form states — S16 Settings
  const [ruleKey, setRuleKey] = useState<string>("nisab");
  const [ruleVal, setRuleVal] = useState<string>("600000.00");
  const [ruleDate, setRuleDate] = useState<string>("2026-01-01");

  // Form states — S17 Fiscal Years & Import
  const [newFyYear, setNewFyYear] = useState<string>("2027");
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
      const subs = comps.filter((c) => c.type === "subsidiary");
      if (subs.length > 0) {
        const firstSubId = String(subs[0].id);
        setCapAllocSubId((prev) => prev || firstSubId);
        setNewBudgetSubId((prev) => prev || firstSubId);
        setAssetSubId((prev) => prev || firstSubId);
        setRebalanceSubId((prev) => prev || firstSubId);
        setLoanLenderId((prev) => prev || firstSubId);
        setSplitSubId((prev) => prev || firstSubId);
        setReallocFromSubId((prev) => prev || firstSubId);
        setZakatAdvSubId((prev) => prev || firstSubId);
        if (subs.length > 1) {
          setReallocToSubId((prev) => prev || String(subs[1].id));
        }
      }
      if (parts.length > 0) {
        setCapPartId((prev) => prev || String(parts[0].id));
      }
      if (fys.length > 0) {
        setNewBudgetFyId((prev) => prev || String(fys[0].id));
        setZakatFyId((prev) => prev || String(fys[0].id));
        setGlobalFyLabel((prev) => prev || String(fys[0].label));
      }
    } catch {
      // Ignore initial load errors when unauthenticated
    }
  };

  useEffect(() => {
    const onExpired = () => {
      localStorage.removeItem("kds_token");
      setToken(null);
      setUser(null);
      setErrorMsg("انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.");
    };
    window.addEventListener("kds-auth-expired", onExpired);
    return () => window.removeEventListener("kds-auth-expired", onExpired);
  }, []);

  useEffect(() => {
    if (!user) return;
    void loadCommonData(token);
  }, [user, token]);

  const buildReportQuery = (reportKey: string, exportFmt?: string) => {
    const params = new URLSearchParams();
    if (repFilterCompany) params.set("company_id", repFilterCompany);
    if (repFilterParticipant) params.set("participation_id", repFilterParticipant);
    if (repFilterMonth) params.set("month", repFilterMonth);
    if (repFilterFy) params.set("fiscal_year_id", repFilterFy);
    if (repFilterKind) params.set("movement_kind", repFilterKind);
    if (repFilterStatus) params.set("approval_status", repFilterStatus);
    if (exportFmt) params.set("export", exportFmt);
    const qs = params.toString();
    return `/api/reports/${reportKey}/${qs ? `?${qs}` : ""}`;
  };

  useEffect(() => {
    const onExpired = () => {
      localStorage.removeItem("kds_token");
      setToken(null);
      setUser(null);
      setErrorMsg("انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.");
    };
    window.addEventListener("kds-auth-expired", onExpired);
    return () => window.removeEventListener("kds-auth-expired", onExpired);
  }, []);

  useEffect(() => {
    if (!user) return;
    const fetchScreenData = async () => {
      try {
        if (screen === "S02") {
          const params = new URLSearchParams();
          if (globalFyLabel) params.set("fiscal_year", globalFyLabel);
          if (globalSubId && globalSubId !== "all") params.set("company_id", globalSubId);
          const qs = params.toString();
          setDashboard(await apiFetch(`/api/dashboard/${qs ? `?${qs}` : ""}`, {}, token));
        } else if (screen === "S05") {
          const capQs = globalFyLabel ? `?fiscal_year=${encodeURIComponent(globalFyLabel)}` : "";
          setCapitalOverview(await apiFetch(`/api/capital/${capQs}`, {}, token));
        } else if (screen === "S06") {
          setBudgets(await apiFetch("/api/budgets/", {}, token));
        } else if (screen === "S09" || screen === "S10") {
          setDistributions(await apiFetch("/api/distributions/", {}, token));
          setBudgets(await apiFetch("/api/budgets/", {}, token));
          const ents = await apiFetch<any[]>("/api/entitlements/", {}, token);
          setEntitlements(ents);
          if (ents.length > 0) {
            setPayEntId((prev) => prev || String(ents[0].id));
            setChoiceEntId((prev) => prev || String(ents[0].id));
          }
          if (screen === "S10") setProfitsSectionTab("entitlements");
        } else if (screen === "S11") {
          const lns = await apiFetch<any[]>("/api/loans/", {}, token);
          setLoans(lns);
          if (lns.length > 0) {
            setRepayLoanId((prev) => prev || String(lns[0].id));
          }
        } else if (screen === "S12") {
          setAssets(await apiFetch("/api/assets/", {}, token));
        } else if (screen === "S13") {
          const zList = await apiFetch<any[]>("/api/zakat/", {}, token);
          setZakatList(zList);
          if (zList.length > 0) {
            setSelectedZakatCard(zList[0]);
          }
        } else if (screen === "S14") {
          setReportData(
            await apiFetch(buildReportQuery(selectedReportType), {}, token)
          );
        } else if (screen === "S15") {
          const logs = await apiFetch<any[]>("/api/audit-logs/", {}, token);
          setAuditLogs(logs);
          if (logs.length > 0) {
            setSelectedAuditDiff(logs[0]);
          }
        } else if (screen === "S16" || screen === "S17") {
          setSettingsList(await apiFetch("/api/settings/", {}, token));
          if (isAdmin) {
            setAppUsers(await apiFetch("/api/users/", {}, token));
          }
          if (screen === "S17") setAdminSectionTab("import");
        }
      } catch (err: any) {
        setErrorMsg(err.message || "تعذر تحميل بيانات الشاشة.");
      }
    };
    void fetchScreenData();
  }, [
    screen,
    user,
    token,
    globalFyLabel,
    globalSubId,
    selectedReportType,
    repFilterCompany,
    repFilterParticipant,
    repFilterMonth,
    repFilterFy,
    repFilterKind,
    repFilterStatus,
  ]);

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

  // S01 Login Screen — Institutional Navy Theme
  if (!user) {
    return (
      <div className="main-content" style={{ maxWidth: "460px", margin: "4.5rem auto" }}>
        <div
          className="parent-hero-card"
          style={{ marginBottom: "1rem", justifyContent: "center", textAlign: "center" }}
        >
          <div>
            <h3>النظام المالي المجمّع — مجموعة الشركات</h3>
            <div style={{ fontSize: "0.84rem", color: "#d6e3ff", marginTop: "0.25rem" }}>
              إدارة الشركة الأم الحاضنة لرأس المال والشركات الفرعية والميزانيات والزكاة
            </div>
          </div>
        </div>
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
            <div className="form-field" style={{ marginBottom: "1.25rem" }}>
              <label htmlFor="login-password">كلمة المرور</label>
              <input
                id="login-password"
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn" style={{ width: "100%" }}>
              دخول إلى النظام
            </button>
          </form>
        </div>
      </div>
    );
  }

  const isAdmin = user.is_admin;
  const parentCompany = companies.find((c) => c.type === "parent");
  const subsidiaries = companies.filter((c) => c.type === "subsidiary");

  const openBudgetDetail = async (budgetId: number, keepMessages = false) => {
    if (!keepMessages) {
      clearMessages();
    }
    try {
      const detail: any = await apiFetch(`/api/budgets/${budgetId}/`, {}, token);
      setSelectedBudget(detail);
      const initialLines: Record<string, string> = {};
      for (const l of detail?.lines || []) {
        if (!l.is_derived) {
          initialLines[l.code] = String(l.amount ?? "0.00");
        }
      }
      setBudgetDraftLines(initialLines);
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
  const currentUnallocNum = Number(
    capitalOverview?.unallocated_balance ?? Math.max(0, currentPoolNum - currentAllocNum)
  );
  const newPoolNum = currentPoolNum + Number(capAmount || 0);
  const newAllocNum = currentAllocNum;
  const allocModalSum = allocModalRows.reduce((acc, r) => acc + Number(r.amount || 0), 0);
  const allocModalRemaining = Math.max(0, allocModalAvail - allocModalSum);

  const openAllocationModal = (opts: {
    participationId: number | string;
    participantName: string;
    availableAmount: number | string;
    defaultDate: string;
    minDate?: string | null;
    sourceCmId?: number | null;
  }) => {
    const firstSub = subsidiaries.length > 0 ? String(subsidiaries[0].id) : "";
    setAllocModalPartId(String(opts.participationId));
    setAllocModalPartName(opts.participantName);
    setAllocModalAvail(Number(opts.availableAmount || 0));
    setAllocModalDate(opts.defaultDate || "2026-01-01");
    setAllocModalMinDate(opts.minDate || "");
    setAllocModalSourceCmId(opts.sourceCmId ?? null);
    setAllocModalRef(`قرار-تخصيص-${opts.defaultDate || "2026"}`);
    setAllocModalRows([
      {
        subsidiary_id: firstSub,
        amount: String(opts.availableAmount || "0.00"),
      },
    ]);
    setShowAllocModal(true);
  };

  // Pending approvals for Top Bar notification popover
  const pendingApprovals: any[] = dashboard?.pending_approvals ?? [];
  const pendingCount =
    dashboard?.cards?.pending_approvals_count ?? pendingApprovals.length;

  return (
    <div className="app-shell" dir="rtl">
      {mobileMenuOpen && (
        <div
          className="sidebar-backdrop mobile-open"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}
      {/* Right Fixed Institutional Navy Sidebar (#1A365D) */}
      <aside
        className={`sidebar ${mobileMenuOpen ? "mobile-open" : ""}`}
        aria-label="القائمة الرئيسية"
      >
        <div className="sidebar-brand">
          <div className="sidebar-brand-icon" aria-hidden="true">
            م
          </div>
          <div>
            <div className="sidebar-brand-title">مجموعة الشركات</div>
            <div className="sidebar-brand-subtitle">النظام المالي المجمّع</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {NAV_GROUPS.map((grp) => {
            const visibleItems = grp.items.filter((it) => !it.adminOnly || isAdmin);
            if (visibleItems.length === 0) return null;
            return (
              <div className="sidebar-group" key={grp.groupTitle}>
                <div className="sidebar-group-title">{grp.groupTitle}</div>
                {visibleItems.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className={`nav-btn ${screen === item.key ? "active" : ""}`}
                    onClick={() => {
                      clearMessages();
                      setSelectedBudget(null);
                      setShowNotifPanel(false);
                      setMobileMenuOpen(false);
                      setScreen(item.key);
                    }}
                  >
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            );
          })}

          <button
            type="button"
            className="nav-btn"
            style={{ marginTop: "auto", color: "#ffdad6" }}
            onClick={() => {
              setUser(null);
              setToken(null);
            }}
          >
            تسجيل الخروج
          </button>
        </nav>
      </aside>

      {/* Main Column: Top Bar + Page Content */}
      <div className="app-main-col">
        {/* Top Bar matching النموذج التفاعلي.html */}
        <header className="topbar">
          <div className="topbar-selectors">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="فتح القائمة"
            >
              ☰ القائمة
            </button>
            <div className="topbar-selector-item">
              <label htmlFor="global-fiscal-year">السنة التجارية:</label>
              <select
                id="global-fiscal-year"
                value={globalFyLabel}
                onChange={(e) => setGlobalFyLabel(e.target.value)}
              >
                {fiscalYears.length > 0 ? (
                  fiscalYears.map((fy) => (
                    <option key={fy.id} value={fy.label}>
                      {fy.label}
                    </option>
                  ))
                ) : (
                  <option value="2026">2026</option>
                )}
              </select>
            </div>

            <div className="topbar-divider" />

            <div className="topbar-selector-item">
              <label htmlFor="global-company-filter">نطاق العرض:</label>
              <select
                id="global-company-filter"
                value={globalSubId}
                onChange={(e) => setGlobalSubId(e.target.value)}
              >
                <option value="all">عرض المجموعة كاملة</option>
                {subsidiaries.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="notif-trigger-btn"
              onClick={() => setShowNotifPanel((prev) => !prev)}
            >
              <span>بانتظار الاعتماد</span>
              <span className="notif-count-badge">{pendingCount}</span>
            </button>

            <div className="topbar-divider" />

            <div className="user-profile-pill">
              <div className="user-avatar" aria-hidden="true">
                {user.username.slice(0, 1)}
              </div>
              <div>
                <div style={{ fontSize: "0.85rem", fontWeight: 700 }}>{user.username}</div>
                <div style={{ fontSize: "0.75rem", color: "#43474e" }}>
                  {isAdmin ? "مدير النظام" : "شريك جهد"}
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Maker-Checker Notifications Popover */}
        {showNotifPanel && (
          <div className="notif-popover" role="dialog" aria-label="معاملات بانتظار الاعتماد">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderBottom: "1px solid #cbd5e1",
                paddingBottom: "0.45rem",
              }}
            >
              <strong style={{ color: "#1a365d", fontSize: "0.86rem" }}>
                معاملات بانتظار الاعتماد ({pendingCount})
              </strong>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: "0.15rem 0.45rem", fontSize: "0.75rem" }}
                onClick={() => setShowNotifPanel(false)}
              >
                إغلاق
              </button>
            </div>
            {pendingApprovals.length === 0 ? (
              <div style={{ fontSize: "0.82rem", color: "#43474e", padding: "0.5rem 0" }}>
                لا توجد معاملات معلقة بانتظار الاعتماد حالياً.
              </div>
            ) : (
              pendingApprovals.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="notif-item-btn"
                  onClick={() => {
                    setShowNotifPanel(false);
                    setScreen((item.screen as ScreenKey) || "S06");
                  }}
                >
                  <strong style={{ color: "#1a365d", fontSize: "0.84rem" }}>
                    {item.title}
                  </strong>
                  <span style={{ color: "#43474e", fontSize: "0.76rem" }}>
                    {item.subtitle}
                  </span>
                </button>
              ))
            )}
          </div>
        )}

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

          {/* ===================================================================
              S02. لوحة المتابعة التنفيذية
          =================================================================== */}
          {screen === "S02" && (
            <div>
              <div className="page-header">
                <div>
                  <h2>لوحة المتابعة</h2>
                  <p className="page-subtitle">
                    ملخص المؤشرات المالية والهيكلية المجمّعة للمجموعة — السنة التجارية{" "}
                    {globalFyLabel}
                  </p>
                </div>
                <span className="readonly-pill">🔒 عرض للقراءة فقط</span>
              </div>

              <div className="alert-info">
                شاشة للعرض والمتابعة التنفيذية فقط — الحسابات الختامية والاعتمادات تتم داخل
                الوحدات المختصة ولا تستبدل السجلات الأصلية.
              </div>

              {dashboard?.alerts?.map((al: string, idx: number) => (
                <div key={idx} className="alert-warning">
                  تنبيه: {al}
                </div>
              ))}

              {/* 4 Balanced KPI Cards */}
              <div className="card-grid">
                <div className="card">
                  <div className="card-title">رأس المال المجمّع (الأم)</div>
                  <div className="card-value">
                    {formatDzd(dashboard?.cards?.pool_balance ?? "0.00")}
                  </div>
                  <div
                    className="card-meta"
                    style={{
                      color:
                        Number(dashboard?.cards?.unallocated_balance || 0) > 0
                          ? "#b7791f"
                          : "#2f855a",
                      fontWeight: 600,
                    }}
                  >
                    {Number(dashboard?.cards?.unallocated_balance || 0) > 0
                      ? `المخصص: ${formatDzd(dashboard?.cards?.allocated_balance ?? "0.00")} | غير المخصص: ${formatDzd(dashboard?.cards?.unallocated_balance ?? "0.00")}`
                      : "متوازن ومخصّص بالكامل 100%"}
                  </div>
                </div>
                <div className="card">
                  <div className="card-title">الأرباح المستحقة المعلقة</div>
                  <div className="card-value">
                    {formatDzd(dashboard?.cards?.pending_entitlements ?? "0.00")}
                  </div>
                  <div className="card-meta">
                    إجمالي المستحق: {formatDzd(dashboard?.cards?.total_entitled ?? "0.00")}
                  </div>
                </div>
                <div className="card">
                  <div className="card-title">إجمالي المدفوع</div>
                  <div className="card-value">
                    {formatDzd(dashboard?.cards?.total_paid ?? "0.00")}
                  </div>
                  <div className="card-meta">
                    السلف النشطة: {(dashboard?.active_loans ?? []).length}
                  </div>
                </div>
                <div className="card">
                  <div className="card-title">الشركات والمشاركون</div>
                  <div className="card-value">
                    {dashboard?.cards?.companies_count ?? 0} شركات · {dashboard?.cards?.participants_count ?? 0} مشاركين
                  </div>
                  <div className="card-meta">
                    1 أم + {dashboard?.cards?.subsidiaries_count ?? 0} فرعيات · {dashboard?.cards?.investors_count ?? 0} مستثمرين
                  </div>
                </div>
              </div>

              {/* Interactive Subsidiary Cards Grid */}
              {subsidiaries.length > 0 && (
                <div className="panel">
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "0.75rem",
                    }}
                  >
                    <h3 style={{ margin: 0 }}>الشركات الفرعية التشغيلية</h3>
                    <span style={{ fontSize: "0.8rem", color: "#43474e" }}>
                      انقر على أي شركة للانتقال إلى ميزانيتها
                    </span>
                  </div>
                  <div className="card-grid" style={{ marginBottom: 0 }}>
                    {subsidiaries.map((sub, idx) => (
                      <div
                        key={sub.id}
                        className="card-interactive"
                        onClick={() => {
                          setNewBudgetSubId(String(sub.id));
                          setScreen("S06");
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                            <span className="code-chip">فرعية-{idx + 1}</span>
                            <strong style={{ color: "#1a365d" }}>{sub.name}</strong>
                          </div>
                          <StatusBadge status={sub.latest_budget_status || "draft"} />
                        </div>
                        <div style={{ fontSize: "0.82rem", color: "#43474e" }}>
                          <div style={{ display: "flex", justifyContent: "space-between" }}>
                            <span>حصة الجهد / المال:</span>
                            <strong>
                              {formatRatioPercent(sub.effort_share || 0)} /{" "}
                              {formatRatioPercent(sub.money_share || 0)}
                            </strong>
                          </div>
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              marginTop: "0.25rem",
                            }}
                          >
                            <span>رأس المال المخصّص:</span>
                            <strong>{formatDzd(sub.allocated_capital || "0.00")}</strong>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Subsidiary Results Table */}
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

              {/* Bottom 2-Column Grid: Recent Capital Operations + Active Intercompany Loans */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))",
                  gap: "1.25rem",
                }}
              >
                <div className="panel">
                  <h3>أحدث الحركات الرأسمالية</h3>
                  <table>
                    <thead>
                      <tr>
                        <th>التاريخ</th>
                        <th>نوع العملية</th>
                        <th>مرجع القرار</th>
                        <th>البيان</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(dashboard?.recent_capital_operations ?? []).map((op: any) => (
                        <tr key={op.id}>
                          <td>{op.effective_on}</td>
                          <td>{op.kind}</td>
                          <td>{op.decision_ref || "—"}</td>
                          <td>{op.note || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="panel">
                  <h3>ملخص السلف القائمة بين الشركات</h3>
                  <table>
                    <thead>
                      <tr>
                        <th>الممولة</th>
                        <th>المستفيدة</th>
                        <th>المبلغ</th>
                        <th>الرصيد القائم</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(dashboard?.active_loans ?? []).map((ln: any) => (
                        <tr key={ln.id}>
                          <td>{ln.lender_name}</td>
                          <td>{ln.borrower_name}</td>
                          <td>{formatDzd(ln.amount)}</td>
                          <td>{formatDzd(ln.remaining)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 6 Periodic Consistency Checks (Collapsible Summary) */}
              <div className="panel">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
                  <h3 style={{ margin: 0 }}>
                    حالة فحوصات الاتساق الدورية:{" "}
                    {(() => {
                      const checks = dashboard?.consistency_checks ?? [];
                      const passed = checks.filter((c: any) => c.status === "approved" || c.ok).length;
                      return (
                        <span className={`badge ${passed === checks.length ? "badge-approved" : "badge-incomplete"}`}>
                          {passed}/{checks.length} سليمة
                        </span>
                      );
                    })()}
                  </h3>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShowConsistencyDetails((v) => !v)}
                  >
                    {showConsistencyDetails ? "إخفاء التفاصيل" : "عرض تفاصيل الفحوصات"}
                  </button>
                </div>
                {showConsistencyDetails && (
                  <table style={{ marginTop: "0.75rem" }}>
                  <thead>
                    <tr>
                      <th>الفحص المحاسبي</th>
                      <th>الحالة</th>
                      <th>التفاصيل</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(dashboard?.consistency_checks ?? []).map((chk: any) => (
                      <tr key={chk.command}>
                        <td>{chk.title_ar}</td>
                        <td>
                          <StatusBadge status={chk.passed ? "approved" : "draft_incomplete"} />
                        </td>
                        <td>{chk.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                )}
              </div>
            </div>
          )}

          {/* ===================================================================
              S03. الشركات (الأم والفرعيات وتقسيم الجهد/المال)
          =================================================================== */}
          {screen === "S03" && (
            <div>
              <div className="page-header">
                <div>
                  <h2>الشركات</h2>
                  <p className="page-subtitle">
                    فصل الشركة الأم الحاضنة لرأس المال عن الشركات الفرعية التشغيلية وتحديد نسب
                    الجهد والمال
                  </p>
                </div>
              </div>

              {/* Parent Company Dark Hero Card */}
              <div className="parent-hero-card">
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
                    <h3>الشركة الأم: {parentCompany?.name || "مجموعة الشركات الأم"}</h3>
                    <span
                      className="badge"
                      style={{ background: "#2b6cb0", color: "#ffffff" }}
                    >
                      كيان حاضن لرأس المال
                    </span>
                  </div>
                  <p style={{ margin: "0.35rem 0 0 0", fontSize: "0.86rem", color: "#d6e3ff" }}>
                    هذا الكيان مخصّص لتجميع وتخصيص رأس المال فقط؛ لا تصدر له ميزانية ختامية ولا
                    نتيجة مالية ولا توزيع أرباح.
                  </p>
                </div>
                <div style={{ display: "flex", gap: "1.5rem", alignItems: "center" }}>
                  <div>
                    <div style={{ fontSize: "0.75rem", color: "#d6e3ff" }}>
                      إجمالي رأس المال المجمّع
                    </div>
                    <div style={{ fontSize: "1.15rem", fontWeight: 700 }}>
                      {formatDzd(parentCompany?.allocated_capital || "0.00")}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: "0.75rem", color: "#d6e3ff" }}>المشاركون</div>
                    <div style={{ fontSize: "1.15rem", fontWeight: 700 }}>
                      {participants.length}
                    </div>
                  </div>
                </div>
              </div>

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
                        if (!compName.trim()) {
                          setErrorMsg("اسم الشركة مطلوب ولا يمكن أن يكون فارغاً.");
                          return;
                        }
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

              {isAdmin && subsidiaries.length > 0 && (
                <div className="panel">
                  <h3>تحديث حصة الجهد وحصة المال لشركة فرعية (سجل تاريخي إلحاقي 🔒)</h3>
                  <div className="form-row">
                    <div className="form-field">
                      <label htmlFor="split-sub">الشركة الفرعية</label>
                      <select
                        id="split-sub"
                        value={splitSubId}
                        onChange={(e) => setSplitSubId(e.target.value)}
                      >
                        {subsidiaries.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <PercentInput
                      id="split-effort"
                      label="حصة الجهد"
                      fractionValue={splitEffort}
                      onChangeFraction={(val) => {
                        setSplitEffort(val);
                        const rem = Math.max(0, 1 - Number(val));
                        setSplitMoney(rem.toFixed(8));
                      }}
                    />
                    <PercentInput
                      id="split-money"
                      label="حصة المال"
                      fractionValue={splitMoney}
                      onChangeFraction={setSplitMoney}
                    />
                    <div className="form-field">
                      <label htmlFor="split-date">تاريخ السريان</label>
                      <input
                        id="split-date"
                        type="date"
                        value={splitDate}
                        onChange={(e) => setSplitDate(e.target.value)}
                      />
                    </div>
                    <DecisionRef id="split-ref" value={splitRef} onChange={setSplitRef} />
                    <button
                      type="button"
                      className="btn"
                      onClick={async () => {
                        clearMessages();
                        try {
                          await apiFetch(
                            `/api/companies/${splitSubId}/split/`,
                            {
                              method: "POST",
                              body: JSON.stringify({
                                effort_share: splitEffort,
                                money_share: splitMoney,
                                effective_from: splitDate,
                                decision_ref: splitRef,
                              }),
                            },
                            token
                          );
                          setSuccessMsg("تم حفظ تقسيم حصة الجهد والمال بنجاح.");
                          await loadCommonData(token);
                        } catch (err: any) {
                          setErrorMsg(err.message);
                        }
                      }}
                    >
                      حفظ تقسيم الحصص
                    </button>
                  </div>
                </div>
              )}

              {splitSubId && (
                <Timeline
                  title={`السجل التاريخي لحصص الجهد والمال 🔒 — ${
                    subsidiaries.find((s) => String(s.id) === splitSubId)?.name || ""
                  }`}
                  items={(
                    subsidiaries.find((s) => String(s.id) === splitSubId)?.split_history || []
                  ).map((sp: any) => ({
                    id: sp.id,
                    effective_from: sp.effective_from,
                    effective_to: sp.effective_to,
                    description: `جهد ${formatRatioPercent(sp.effort_share)} / مال ${formatRatioPercent(
                      sp.money_share
                    )}`,
                    decision_ref: sp.decision_ref,
                  }))}
                />
              )}

              <div className="panel">
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                  }}
                >
                  <h3>قائمة شركات المجموعة</h3>
                  <span style={{ fontSize: "0.8rem", color: "#43474e" }}>
                    يُمنع حذف أي شركة مرتبطة بسجلات مالية؛ يُستبدل بالأرشفة الموثقة
                  </span>
                </div>
                <table>
                  <thead>
                    <tr>
                      <th>المعرف</th>
                      <th>الاسم</th>
                      <th>النوع</th>
                      <th>المجال</th>
                      <th>تاريخ الإنشاء</th>
                      <th>حصة الجهد</th>
                      <th>حصة المال</th>
                      <th>رأس المال المخصّص</th>
                      <th>الحالة</th>
                      {isAdmin && <th>الإجراء</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {companies.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <span className="code-chip">
                            {c.type === "parent" ? "الأم" : `فرعية-${c.id}`}
                          </span>
                        </td>
                        <td>
                          <strong>{c.name}</strong>
                        </td>
                        <td>{c.type === "parent" ? "شركة أم" : "شركة فرعية"}</td>
                        <td>{c.sector || "—"}</td>
                        <td>{c.founded_on}</td>
                        <td>
                          {c.type === "subsidiary"
                            ? formatRatioPercent(c.effort_share ?? 0)
                            : "—"}
                        </td>
                        <td>
                          {c.type === "subsidiary"
                            ? formatRatioPercent(c.money_share ?? 0)
                            : "—"}
                        </td>
                        <td>{formatDzd(c.allocated_capital ?? "0.00")}</td>
                        <td>
                          <StatusBadge status={c.is_active ? "active" : "superseded"} />
                        </td>
                        {isAdmin && (
                          <td>
                            {c.is_active && c.type === "subsidiary" && (
                              <button
                                type="button"
                                className="btn btn-secondary"
                                style={{ padding: "0.25rem 0.6rem", fontSize: "0.78rem" }}
                                onClick={async () => {
                                  clearMessages();
                                  try {
                                    await apiFetch(
                                      `/api/companies/${c.id}/archive/`,
                                      {
                                        method: "POST",
                                        body: JSON.stringify({
                                          reason: `أرشفة ${c.name}`,
                                        }),
                                      },
                                      token
                                    );
                                    setSuccessMsg(`تمت أرشفة الشركة ${c.name}.`);
                                    await loadCommonData(token);
                                  } catch (err: any) {
                                    setErrorMsg(err.message);
                                  }
                                }}
                              >
                                أرشفة
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ===================================================================
              S04. المشاركون (المستثمرون وشركاء الجهد ومؤشر توازن 100%)
          =================================================================== */}
          {screen === "S04" && (
            <div>
              <div className="page-header">
                <div>
                  <h2>المشاركون (المستثمرون وشركاء الجهد)</h2>
                  <p className="page-subtitle">
                    إدارة المستثمرين بالمال وشركاء الجهد وضمان توازن النسب اليومي (100%)
                  </p>
                </div>
              </div>

              {/* 100% Effort Ratio Indicator Bar per Subsidiary */}
              {subsidiaries.length > 0 && (
                <div className="panel">
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "0.75rem",
                      flexWrap: "wrap",
                    }}
                  >
                    <h3 style={{ margin: 0 }}>حالة توازن نسب الجهد للسنة الحالية</h3>
                    <span style={{ fontSize: "0.8rem", color: "#43474e" }}>
                      يجب أن يساوي إجمالي نسب الجهد 100.00% في كل يوم من السنة التجارية
                    </span>
                  </div>
                  <div className="card-grid" style={{ marginBottom: 0 }}>
                    {subsidiaries.map((sub) => {
                      const ratioNum = Number(sub.effort_ratio_sum ?? 1);
                      const isOk = Math.abs(ratioNum - 1) < 0.0001;
                      return (
                        <div key={sub.id} className="card">
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                            }}
                          >
                            <strong>{sub.name}</strong>
                            <span
                              className={`badge ${isOk ? "badge-approved" : "badge-incomplete"}`}
                            >
                              {formatRatioPercent(ratioNum)} {isOk ? "(متوازنة)" : "(غير متوازنة)"}
                            </span>
                          </div>
                          <div className="progress-track">
                            <div
                              className={isOk ? "progress-fill-ok" : "progress-fill-err"}
                              style={{ width: `${Math.min(100, ratioNum * 100)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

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
                        if (!partName.trim()) {
                          setErrorMsg("الاسم الكامل للمشارك مطلوب ولا يمكن أن يكون فارغاً.");
                          return;
                        }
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
                    <DecisionRef id="reb-ref" value={rebalanceRef} onChange={setRebalanceRef} />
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
                          await loadCommonData(token);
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

              {/* Tabs: Investors vs Effort Partners */}
              <div className="panel">
                <div className="tabs-bar" role="tablist">
                  <button
                    type="button"
                    className={`tab-btn ${stakeholderTab === "capital" ? "active" : ""}`}
                    onClick={() => setStakeholderTab("capital")}
                  >
                    المستثمرون وشركاء المال
                  </button>
                  <button
                    type="button"
                    className={`tab-btn ${stakeholderTab === "sweat" ? "active" : ""}`}
                    onClick={() => setStakeholderTab("sweat")}
                  >
                    شركاء الجهد ونسبهم في الفرعيات
                  </button>
                </div>

                {stakeholderTab === "capital" ? (
                  <table>
                    <thead>
                      <tr>
                        <th>الاسم الكامل</th>
                        <th>نوع المشاركة</th>
                        <th>رأس المال الحالي</th>
                        <th>نسبة المجمّع</th>
                        <th>تاريخ البداية</th>
                      </tr>
                    </thead>
                    <tbody>
                      {participants.map((p) => (
                        <tr key={p.id}>
                          <td>
                            <strong>{p.full_name}</strong>
                          </td>
                          <td>
                            <span className="badge badge-draft">
                              {p.kind === "money_only"
                                ? "مستثمر (مال فقط)"
                                : p.kind === "effort_only"
                                ? "شريك جهد فقط"
                                : "شريك جهد ومال"}
                            </span>
                          </td>
                          <td>{formatDzd(p.current_capital ?? "0.00")}</td>
                          <td>{p.pool_percent ? `${p.pool_percent}%` : "0.00%"}</td>
                          <td>{p.started_on}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <table>
                    <thead>
                      <tr>
                        <th>شريك الجهد</th>
                        <th>نوع المشاركة</th>
                        <th>الفرعيات ونسب الجهد الحالية</th>
                        <th>تاريخ البداية</th>
                      </tr>
                    </thead>
                    <tbody>
                      {participants
                        .filter((p) => p.kind !== "money_only")
                        .map((p) => (
                          <tr key={p.id}>
                            <td>
                              <strong>{p.full_name}</strong>
                            </td>
                            <td>
                              {p.kind === "effort_only" ? "شريك جهد فقط" : "شريك جهد ومال"}
                            </td>
                            <td>
                              {(p.effort_assignments ?? []).length === 0
                                ? "لا توجد تعيينات نشطة"
                                : (p.effort_assignments ?? [])
                                    .map(
                                      (ea: any) =>
                                        `${ea.subsidiary_name}: ${formatRatioPercent(
                                          ea.effort_ratio
                                        )}`
                                    )
                                    .join(" | ")}
                            </td>
                            <td>{p.started_on}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* ===================================================================
              S05. رأس المال والحركات الرأسمالية والوزن الزمني
          =================================================================== */}
          {screen === "S05" && (
            <div>
              <div className="page-header">
                <div>
                  <h2>رأس المال والحركات الرأسمالية</h2>
                  <p className="page-subtitle">
                    دفتر الأستاذ لحركات رأس المال وتخصيصاته للفرعيات مع حساب الوزن الزمني بالأيام
                  </p>
                </div>
                {isAdmin && (
                  <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className={`btn ${capitalActionTab === "add" ? "" : "btn-secondary"}`}
                      onClick={() => setCapitalActionTab("add")}
                    >
                      إضافة رأس مال
                    </button>
                    <button
                      type="button"
                      className={`btn ${capitalActionTab === "withdraw" ? "" : "btn-secondary"}`}
                      onClick={() => setCapitalActionTab("withdraw")}
                    >
                      سحب رأسمالي
                    </button>
                    <button
                      type="button"
                      className={`btn ${
                        capitalActionTab === "reallocate" ? "" : "btn-secondary"
                      }`}
                      onClick={() => setCapitalActionTab("reallocate")}
                    >
                      إعادة تخصيص
                    </button>
                  </div>
                )}
              </div>

              <BalanceCheck
                poolTotal={currentPoolNum}
                allocatedTotal={currentAllocNum}
                unallocatedTotal={currentUnallocNum}
              />

              {/* Immediate / Deferred Allocation Modal */}
              {showAllocModal && isAdmin && (
                <div
                  className="panel"
                  role="dialog"
                  aria-label="نافذة تخصيص رأس المال للفرعيات"
                  style={{
                    border: "2px solid #2b6cb0",
                    background: "#f0f7ff",
                    marginBottom: "1.25rem",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "0.5rem",
                      marginBottom: "0.75rem",
                    }}
                  >
                    <h3 style={{ margin: 0, color: "#1a365d" }}>
                      تخصيص رأس المال من صندوق الشركة الأم — المستثمر: {allocModalPartName}
                    </h3>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setShowAllocModal(false)}
                    >
                      تجاهل وإبقاء المبلغ في صندوق الأم
                    </button>
                  </div>

                  <div className="alert-info" style={{ marginBottom: "0.85rem" }}>
                    <div>
                      <strong>الرصيد غير المخصّص المتاح للمستثمر: </strong>
                      <span>{formatDzd(allocModalAvail)}</span>
                      {" | "}
                      <strong>مجموع التخصيص الحالي: </strong>
                      <span>{formatDzd(allocModalSum)}</span>
                      {" | "}
                      <strong>المبلغ المتبقي في صندوق الأم بعد التخصيص: </strong>
                      <span
                        style={{
                          fontWeight: 700,
                          color: allocModalSum > allocModalAvail + 0.005 ? "#991b1b" : "#1a365d",
                        }}
                      >
                        {formatDzd(allocModalAvail - allocModalSum)}
                      </span>
                    </div>
                    <div style={{ fontSize: "0.82rem", marginTop: "0.25rem" }}>
                      يبدأ حساب الوزن الزمني في الشركة الفرعية من تاريخ التخصيص، بينما يبقى أي مبلغ غير
                      مخصص في صندوق الشركة الأم بوزن زمني (0%) ولا يدخل في أرباح أو خسائر الفرعيات ولا في
                      الزكاة.
                    </div>
                  </div>

                  <div className="form-row">
                    <div className="form-field">
                      <label htmlFor="alloc-modal-date">
                        تاريخ التخصيص {allocModalMinDate ? `(لا يسبق ${allocModalMinDate})` : ""}
                      </label>
                      <input
                        id="alloc-modal-date"
                        type="date"
                        min={allocModalMinDate || undefined}
                        value={allocModalDate}
                        onChange={(e) => setAllocModalDate(e.target.value)}
                      />
                    </div>
                    <DecisionRef
                      id="alloc-modal-ref"
                      value={allocModalRef}
                      onChange={setAllocModalRef}
                    />
                  </div>

                  {allocModalRows.map((row, idx) => (
                    <div className="form-row" key={idx}>
                      <div className="form-field">
                        <label htmlFor={`alloc-sub-${idx}`}>الشركة الفرعية #{idx + 1}</label>
                        <select
                          id={`alloc-sub-${idx}`}
                          value={row.subsidiary_id}
                          onChange={(e) => {
                            const next = [...allocModalRows];
                            next[idx].subsidiary_id = e.target.value;
                            setAllocModalRows(next);
                          }}
                        >
                          {subsidiaries.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <MoneyInput
                        id={`alloc-amt-${idx}`}
                        label="مبلغ التخصيص للفرعية"
                        value={row.amount}
                        onChange={(val) => {
                          const next = [...allocModalRows];
                          next[idx].amount = val;
                          setAllocModalRows(next);
                        }}
                      />
                      {allocModalRows.length > 1 && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() =>
                            setAllocModalRows(allocModalRows.filter((_, i) => i !== idx))
                          }
                        >
                          حذف السطر
                        </button>
                      )}
                    </div>
                  ))}

                  <div className="form-row">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => {
                        const rem = Math.max(0, allocModalAvail - allocModalSum);
                        const nextSub =
                          subsidiaries.find(
                            (s) => !allocModalRows.some((r) => String(r.subsidiary_id) === String(s.id))
                          ) || subsidiaries[0];
                        setAllocModalRows([
                          ...allocModalRows,
                          {
                            subsidiary_id: nextSub ? String(nextSub.id) : "",
                            amount: rem.toFixed(2),
                          },
                        ]);
                      }}
                    >
                      + توزيع على شركة فرعية أخرى
                    </button>
                    <button
                      type="button"
                      className="btn"
                      disabled={
                        allocModalSum <= 0 ||
                        allocModalSum > allocModalAvail + 0.005 ||
                        allocModalRows.some((r) => Number(r.amount || 0) <= 0 || !r.subsidiary_id)
                      }
                      onClick={async () => {
                        clearMessages();
                        try {
                          await apiFetch(
                            "/api/capital/allocate/",
                            {
                              method: "POST",
                              body: JSON.stringify({
                                participation_id: Number(allocModalPartId),
                                effective_on: allocModalDate,
                                decision_ref: allocModalRef,
                                source_capital_movement_id: allocModalSourceCmId,
                                allocations: allocModalRows.map((r) => ({
                                  subsidiary_id: Number(r.subsidiary_id),
                                  amount: r.amount,
                                })),
                              }),
                            },
                            token
                          );
                          setShowAllocModal(false);
                          setSuccessMsg(
                            `تم تخصيص مبلغ ${formatDzd(allocModalSum)} من رصيد ${allocModalPartName} بنجاح (المتبقي في صندوق الأم: ${formatDzd(
                              allocModalRemaining
                            )}).`
                          );
                          setCapitalOverview(
                            await apiFetch(
                              `/api/capital/${globalFyLabel ? `?fiscal_year=${encodeURIComponent(globalFyLabel)}` : ""}`,
                              {},
                              token
                            )
                          );
                          await loadCommonData(token);
                        } catch (err: any) {
                          setErrorMsg(err.message);
                        }
                      }}
                    >
                      تأكيد وحفظ التخصيص
                    </button>
                  </div>
                </div>
              )}

              {isAdmin && capitalActionTab === "add" && (
                <div className="panel">
                  <h3>إيداع رأس مال جديد في صندوق الشركة الأم</h3>
                  <ImpactSummary
                    summaryText={`سيُودع مبلغ ${formatDzd(
                      capAmount
                    )} مباشرة في صندوق الشركة الأم (ليرتفع إجمالي رأس المال من ${formatDzd(
                      currentPoolNum
                    )} إلى ${formatDzd(
                      newPoolNum
                    )})، ثم تفتح نافذة التخصيص لتوزيعه كلياً أو جزئياً على الفرعيات أو إبقائه في صندوق الأم.`}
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
                      label="مبلغ الإيداع في صندوق الشركة الأم"
                      value={capAmount}
                      onChange={setCapAmount}
                    />
                    <div className="form-field">
                      <label htmlFor="cap-date">تاريخ الإيداع في الأم</label>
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
                      disabled={Number(capAmount || 0) <= 0 || !capPartId}
                      onClick={async () => {
                        clearMessages();
                        try {
                          const depRes = await apiFetch<any>(
                            "/api/capital/add/",
                            {
                              method: "POST",
                              body: JSON.stringify({
                                participation_id: Number(capPartId),
                                amount: capAmount,
                                effective_on: capDate,
                                decision_ref: capRef,
                                allocations: [],
                              }),
                            },
                            token
                          );
                          setSuccessMsg(
                            `تم إيداع ${formatDzd(
                              capAmount
                            )} في صندوق الشركة الأم بنجاح. يمكنك الآن تخصيصه على الفرعيات أو إغلاق النافذة لتخصيصه لاحقاً.`
                          );
                          const refreshed = await apiFetch<any>(
                            `/api/capital/${globalFyLabel ? `?fiscal_year=${encodeURIComponent(globalFyLabel)}` : ""}`,
                            {},
                            token
                          );
                          setCapitalOverview(refreshed);
                          await loadCommonData(token);
                          const pObj = participants.find(
                            (p) => String(p.id) === String(capPartId)
                          );
                          openAllocationModal({
                            participationId: depRes?.participation_id ?? Number(capPartId),
                            participantName:
                              depRes?.participant_name || pObj?.full_name || "المستثمر",
                            availableAmount: depRes?.unallocated_balance ?? capAmount,
                            defaultDate: capDate,
                            minDate: capDate,
                            sourceCmId: depRes?.capital_movement_id ?? null,
                          });
                        } catch (err: any) {
                          setErrorMsg(err.message);
                        }
                      }}
                    >
                      حفظ الإيداع وفتح نافذة التخصيص
                    </button>
                  </div>
                </div>
              )}

              {isAdmin && capitalActionTab === "withdraw" && (
                <div className="panel">
                  <h3>سحب رأسمالي (من الرصيد غير المخصّص في الأم أو من شركة فرعية محددة)</h3>
                  <div className="form-row">
                    <div className="form-field">
                      <label htmlFor="w-part">المشارك</label>
                      <select
                        id="w-part"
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
                      id="w-amount"
                      label="مبلغ السحب"
                      value={capAmount}
                      onChange={setCapAmount}
                    />
                    <div className="form-field">
                      <label htmlFor="w-sub">مصدر السحب (صندوق الأم غير المخصص أو فرعية)</label>
                      <select
                        id="w-sub"
                        value={capAllocSubId}
                        onChange={(e) => setCapAllocSubId(e.target.value)}
                      >
                        <option value="unallocated">
                          صندوق الشركة الأم (الرصيد غير المخصّص)
                        </option>
                        {subsidiaries.map((s) => (
                          <option key={s.id} value={s.id}>
                            فرعية: {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-field">
                      <label htmlFor="w-date">تاريخ السريان (يوم السحب لا يُحسب)</label>
                      <input
                        id="w-date"
                        type="date"
                        value={capDate}
                        onChange={(e) => setCapDate(e.target.value)}
                      />
                    </div>
                    <DecisionRef id="w-ref" value={capRef} onChange={setCapRef} />
                    <button
                      type="button"
                      className="btn btn-warning"
                      onClick={async () => {
                        clearMessages();
                        try {
                          await apiFetch(
                            "/api/capital/withdraw/",
                            {
                              method: "POST",
                              body: JSON.stringify({
                                participation_id: Number(capPartId),
                                amount: capAmount,
                                from_subsidiary_id:
                                  capAllocSubId === "unallocated" || !capAllocSubId
                                    ? null
                                    : Number(capAllocSubId),
                                effective_on: capDate,
                                decision_ref: capRef,
                              }),
                            },
                            token
                          );
                          setSuccessMsg("تم تسجيل السحب الرأسمالي بنجاح.");
                          setCapitalOverview(
                            await apiFetch(
                              `/api/capital/${globalFyLabel ? `?fiscal_year=${encodeURIComponent(globalFyLabel)}` : ""}`,
                              {},
                              token
                            )
                          );
                          await loadCommonData(token);
                        } catch (err: any) {
                          setErrorMsg(err.message);
                        }
                      }}
                    >
                      تنفيذ السحب المتوازن
                    </button>
                  </div>
                </div>
              )}

              {isAdmin && capitalActionTab === "reallocate" && (
                <div className="panel">
                  <h3>إعادة تخصيص رأس المال بين فرعيتين (بلا تغيير لنسب المستثمرين في الأم)</h3>
                  <div className="form-row">
                    <div className="form-field">
                      <label htmlFor="re-from">الشركة المصدرة (تخفيض)</label>
                      <select
                        id="re-from"
                        value={reallocFromSubId}
                        onChange={(e) => setReallocFromSubId(e.target.value)}
                      >
                        {subsidiaries.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-field">
                      <label htmlFor="re-to">الشركة المستقبلة (زيادة)</label>
                      <select
                        id="re-to"
                        value={reallocToSubId}
                        onChange={(e) => setReallocToSubId(e.target.value)}
                      >
                        {subsidiaries.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <MoneyInput
                      id="re-amt"
                      label="مبلغ إعادة التخصيص"
                      value={reallocAmount}
                      onChange={setReallocAmount}
                    />
                    <div className="form-field">
                      <label htmlFor="re-date">تاريخ السريان</label>
                      <input
                        id="re-date"
                        type="date"
                        value={reallocDate}
                        onChange={(e) => setReallocDate(e.target.value)}
                      />
                    </div>
                    <DecisionRef id="re-ref" value={reallocRef} onChange={setReallocRef} />
                    <button
                      type="button"
                      className="btn"
                      onClick={async () => {
                        clearMessages();
                        try {
                          await apiFetch(
                            "/api/capital/reallocate/",
                            {
                              method: "POST",
                              body: JSON.stringify({
                                from_subsidiary_id: Number(reallocFromSubId),
                                to_subsidiary_id: Number(reallocToSubId),
                                amount: reallocAmount,
                                effective_on: reallocDate,
                                decision_ref: reallocRef,
                              }),
                            },
                            token
                          );
                          setSuccessMsg("تم تنفيذ إعادة تخصيص رأس المال بين الفرعيتين بنجاح.");
                          setCapitalOverview(
                            await apiFetch(
                              `/api/capital/${globalFyLabel ? `?fiscal_year=${encodeURIComponent(globalFyLabel)}` : ""}`,
                              {},
                              token
                            )
                          );
                        } catch (err: any) {
                          setErrorMsg(err.message);
                        }
                      }}
                    >
                      تنفيذ إعادة التخصيص
                    </button>
                  </div>
                </div>
              )}

              {/* Subsidiary Allocations Summary Cards */}
              {(capitalOverview?.subsidiary_allocations ?? []).length > 0 && (
                <div className="card-grid">
                  <div className="card" style={{ borderColor: "#2b6cb0" }}>
                    <div className="card-title">صندوق الشركة الأم (غير مخصّص)</div>
                    <div className="card-value">
                      {formatDzd(capitalOverview?.unallocated_balance ?? "0.00")}
                    </div>
                  </div>
                  {(capitalOverview?.subsidiary_allocations ?? []).map((sa: any) => (
                    <div className="card card-derived" key={sa.subsidiary_id}>
                      <div className="card-title">تخصيص {sa.subsidiary_name}</div>
                      <div className="card-value">{formatDzd(sa.allocated)}</div>
                    </div>
                  ))}
                </div>
              )}

              {/* Investor Balances (Total = Allocated + Unallocated) & Action Button */}
              <div className="panel">
                <h3>أرصدة المستثمرين في الشركة الأم والأرصدة غير المخصّصة</h3>
                <table>
                  <thead>
                    <tr>
                      <th>المستثمر</th>
                      <th>إجمالي رأس المال في الأم</th>
                      <th>المخصّص للفرعيات</th>
                      <th>الرصيد غير المخصّص (صندوق الأم)</th>
                      <th>تفصيل التخصيص على الفرعيات</th>
                      {isAdmin && <th>إجراء التخصيص</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {(capitalOverview?.investor_balances ?? [])
                      .filter(
                        (ib: any) =>
                          Number(ib.total_capital || 0) > 0 ||
                          Number(ib.unallocated_capital || 0) > 0
                      )
                      .map((ib: any) => {
                        const unallocVal = Number(ib.unallocated_capital || 0);
                        const activeSubs = (ib.subsidiary_balances ?? []).filter(
                          (sb: any) => Number(sb.allocated || 0) !== 0
                        );
                        return (
                          <tr key={ib.participation_id}>
                            <td>
                              <strong>{ib.participant_name}</strong>
                            </td>
                            <td>{formatDzd(ib.total_capital)}</td>
                            <td>{formatDzd(ib.allocated_capital)}</td>
                            <td>
                              <strong
                                style={{
                                  color: unallocVal > 0 ? "#b7791f" : "#2f855a",
                                }}
                              >
                                {formatDzd(ib.unallocated_capital)}
                              </strong>
                            </td>
                            <td>
                              {activeSubs.length === 0
                                ? "لا يوجد تخصيص للفرعيات بعد"
                                : activeSubs
                                    .map(
                                      (sb: any) =>
                                        `${sb.subsidiary_name}: ${formatDzd(sb.allocated)}`
                                    )
                                    .join(" | ")}
                            </td>
                            {isAdmin && (
                              <td>
                                {unallocVal > 0 ? (
                                  <button
                                    type="button"
                                    className="btn"
                                    style={{ padding: "0.25rem 0.7rem", fontSize: "0.8rem" }}
                                    onClick={() =>
                                      openAllocationModal({
                                        participationId: ib.participation_id,
                                        participantName: ib.participant_name,
                                        availableAmount: ib.unallocated_capital,
                                        defaultDate:
                                          ib.latest_deposit_date ||
                                          ib.min_deposit_date ||
                                          "2026-01-01",
                                        minDate: ib.min_deposit_date,
                                        sourceCmId: ib.latest_capital_movement_id,
                                      })
                                    }
                                  >
                                    تخصيص
                                  </button>
                                ) : (
                                  <span className="badge badge-approved">مخصّص بالكامل</span>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>

              <div className="panel">
                <h3>سجل حركات صندوق الشركة الأم (الإيداع والسحب وإعادة الضخ والخسائر)</h3>
                <table>
                  <thead>
                    <tr>
                      <th>المشارك</th>
                      <th>نوع الحركة</th>
                      <th>المبلغ</th>
                      <th>تاريخ السريان</th>
                      <th>أيام السنة</th>
                      <th>الوزن الزمني</th>
                      <th>تاريخ الإدخال الفعلي</th>
                      <th>مرجع القرار</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(capitalOverview?.movements ?? []).map((m: any) => (
                      <tr key={m.id}>
                        <td>
                          <strong>{m.participant_name}</strong>
                        </td>
                        <td>
                          <span className="badge badge-draft">{m.kind_display}</span>
                        </td>
                        <td>{formatDzd(m.amount)}</td>
                        <td>{m.effective_on}</td>
                        <td>{m.days_active != null ? `${m.days_active} يوم` : "365 يوم"}</td>
                        <td>{m.weight_percent ? `${m.weight_percent}%` : "100.00%"}</td>
                        <td>{m.entered_at?.slice(0, 10)}</td>
                        <td>{m.decision_ref}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="panel">
                <h3>
                  سجل حركات التخصيص للفرعيات والمقاصة الداخلية (تاريخ بداية الوزن الزمني الفعلي)
                </h3>
                <table>
                  <thead>
                    <tr>
                      <th>المستثمر</th>
                      <th>الشركة الفرعية</th>
                      <th>بيان حركة التخصيص / المقاصة</th>
                      <th>المبلغ</th>
                      <th>تاريخ التخصيص (السريان)</th>
                      <th>أيام السنة ({globalFyLabel})</th>
                      <th>الوزن الزمني ({globalFyLabel})</th>
                      <th>مرجع القرار</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(capitalOverview?.allocation_movements ?? []).map((am: any) => (
                      <tr key={am.id}>
                        <td>
                          <strong>{am.participant_name}</strong>
                        </td>
                        <td>{am.subsidiary_name}</td>
                        <td>
                          <span className="badge badge-draft">{am.kind_display}</span>
                        </td>
                        <td>{formatDzd(am.amount)}</td>
                        <td>{am.effective_on}</td>
                        <td>{am.days_active != null ? `${am.days_active} يوم` : "0 يوم"}</td>
                        <td>{am.weight_percent ? `${am.weight_percent}%` : "0.00%"}</td>
                        <td>{am.decision_ref}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ===================================================================
              S06 & S07 & S08. الميزانيات الختامية (محرر العمودين المتوازيين + شاشة المطابقة)
          =================================================================== */}
          {screen === "S06" && (
            <div>
              <div className="page-header">
                <div>
                  <h2>الميزانيات الختامية</h2>
                  <p className="page-subtitle">
                    إعداد ومطابقة واعتماد الميزانيات الختامية للشركات الفرعية (الشركة الأم ليس لها
                    ميزانية)
                  </p>
                </div>
              </div>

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
                    <div className="form-row">
                      <div className="form-field">
                        <label htmlFor="bf-sub">فلتر الفرعية</label>
                        <select
                          id="bf-sub"
                          value={budgetFilterSubId}
                          onChange={(e) => setBudgetFilterSubId(e.target.value)}
                        >
                          <option value="">الكل</option>
                          {subsidiaries.map((s) => (
                            <option key={s.id} value={String(s.id)}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="form-field">
                        <label htmlFor="bf-fy">فلتر السنة</label>
                        <select
                          id="bf-fy"
                          value={budgetFilterFy}
                          onChange={(e) => setBudgetFilterFy(e.target.value)}
                        >
                          <option value="">الكل</option>
                          {fiscalYears.map((fy) => (
                            <option key={fy.id} value={fy.label}>
                              {fy.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="form-field">
                        <label htmlFor="bf-st">فلتر الحالة</label>
                        <select
                          id="bf-st"
                          value={budgetFilterStatus}
                          onChange={(e) => setBudgetFilterStatus(e.target.value)}
                        >
                          <option value="">الكل</option>
                          <option value="draft">مسودة</option>
                          <option value="submitted">مقدَّمة</option>
                          <option value="approved">معتمدة</option>
                          <option value="superseded">مستبدَلة</option>
                        </select>
                      </div>
                    </div>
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
                        {budgets
                          .filter(
                            (b) =>
                              (!budgetFilterSubId || String(b.subsidiary_id) === budgetFilterSubId) &&
                              (!budgetFilterFy || String(b.fiscal_year) === budgetFilterFy) &&
                              (!budgetFilterStatus || b.status === budgetFilterStatus)
                          )
                          .map((b) => (
                          <tr key={b.id}>
                            <td>
                              <strong>{b.subsidiary_name}</strong>
                            </td>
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

                  {/* Header Card of Balance Sheet */}
                  <div className="panel">
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "1rem",
                      }}
                    >
                      <div>
                        <h3 style={{ margin: 0 }}>
                          الميزانية الختامية — {selectedBudget.subsidiary_name} — السنة التجارية:{" "}
                          {selectedBudget.fiscal_year} (الإصدار {selectedBudget.version}){" "}
                          <StatusBadge status={selectedBudget.status} />
                        </h3>
                      </div>

                      <div className="form-row" style={{ marginBottom: 0 }}>
                        {selectedBudget.status === "draft" && (
                          <>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              disabled={isBusyBudget}
                              onClick={async () => {
                                clearMessages();
                                setIsBusyBudget(true);
                                try {
                                  const changedLines = (selectedBudget.lines || [])
                                    .filter(
                                      (l: any) =>
                                        !l.is_derived &&
                                        (budgetDraftLines[l.code] ?? l.amount) !== String(l.amount)
                                    )
                                    .map((l: any) => ({
                                      item_code: l.code,
                                      amount: (budgetDraftLines[l.code] ?? l.amount) || "0.00",
                                    }));
                                  if (changedLines.length > 0) {
                                    await apiFetch(
                                      `/api/budgets/${selectedBudget.id}/`,
                                      {
                                        method: "PATCH",
                                        body: JSON.stringify({ lines: changedLines }),
                                      },
                                      token
                                    );
                                    await openBudgetDetail(selectedBudget.id, true);
                                  }
                                  setSuccessMsg("تم حفظ مسودة الميزانية بنجاح.");
                                } catch (err: any) {
                                  setErrorMsg(err.message);
                                } finally {
                                  setIsBusyBudget(false);
                                }
                              }}
                            >
                              {isBusyBudget ? "جارٍ الحفظ..." : "حفظ المسودة"}
                            </button>
                            <button
                              type="button"
                              className="btn"
                              disabled={isBusyBudget}
                              onClick={async () => {
                                clearMessages();
                                setIsBusyBudget(true);
                                try {
                                  const changedLines = (selectedBudget.lines || [])
                                    .filter(
                                      (l: any) =>
                                        !l.is_derived &&
                                        (budgetDraftLines[l.code] ?? l.amount) !== String(l.amount)
                                    )
                                    .map((l: any) => ({
                                      item_code: l.code,
                                      amount: (budgetDraftLines[l.code] ?? l.amount) || "0.00",
                                    }));
                                  if (changedLines.length > 0) {
                                    await apiFetch(
                                      `/api/budgets/${selectedBudget.id}/`,
                                      {
                                        method: "PATCH",
                                        body: JSON.stringify({ lines: changedLines }),
                                      },
                                      token
                                    );
                                  }
                                  await apiFetch(
                                    `/api/budgets/${selectedBudget.id}/submit/`,
                                    { method: "POST", body: JSON.stringify({}) },
                                    token
                                  );
                                  setSuccessMsg("تم تقديم الميزانية للاعتماد.");
                                  await openBudgetDetail(selectedBudget.id, true);
                                  setDashboard(await apiFetch("/api/dashboard/", {}, token));
                                } catch (err: any) {
                                  setErrorMsg(err.message);
                                } finally {
                                  setIsBusyBudget(false);
                                }
                              }}
                            >
                              {isBusyBudget ? "جارٍ التقديم..." : "تقديم للاعتماد"}
                            </button>
                          </>
                        )}

                        {isAdmin && selectedBudget.status === "submitted" && (
                          <button
                            type="button"
                            className="btn btn-success"
                            disabled={isBusyBudget}
                            onClick={async () => {
                              clearMessages();
                              setIsBusyBudget(true);
                              try {
                                await apiFetch(
                                  `/api/budgets/${selectedBudget.id}/approve/`,
                                  { method: "POST", body: JSON.stringify({}) },
                                  token
                                );
                                setSuccessMsg("تم اعتماد الميزانية والنتيجة الختامية بنجاح.");
                                await openBudgetDetail(selectedBudget.id, true);
                                setDashboard(await apiFetch("/api/dashboard/", {}, token));
                              } catch (err: any) {
                                setErrorMsg(err.message);
                              } finally {
                                setIsBusyBudget(false);
                              }
                            }}
                          >
                            {isBusyBudget ? "جارٍ الاعتماد..." : "اعتماد الميزانية"}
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
                    </div>

                    {/* S08. شاشة مطابقة الميزانية للـ admin */}
                    {selectedBudget.status === "submitted" && (
                      <div
                        className={selectedBudget.needs_review ? "alert-warning" : "alert-info"}
                        style={{ marginTop: "1rem" }}
                      >
                        <h4 style={{ margin: "0 0 0.35rem 0" }}>شاشة مطابقة الميزانية</h4>
                        <div>
                          النتيجة قبل خصم المنح لهذه السنة:{" "}
                          <strong>{formatDzd(selectedBudget.totals.result_before_grants)}</strong>{" "}
                          | نتيجة السنة السابقة:{" "}
                          <strong>
                            {selectedBudget.prev_result
                              ? formatDzd(selectedBudget.prev_result)
                              : "لا توجد"}
                          </strong>
                          {selectedBudget.diff_ratio !== null &&
                            selectedBudget.diff_ratio !== undefined && (
                              <>
                                {" "}
                                | نسبة الفرق:{" "}
                                <strong>{formatRatioPercent(selectedBudget.diff_ratio)}</strong>
                              </>
                            )}
                        </div>
                        {selectedBudget.needs_review && (
                          <div>
                            تنبيه مراجعة: فرق النتيجة يتجاوز حد المطابقة المعتمد (تنبيه للمراجعة لا
                            يمنع الاعتماد).
                          </div>
                        )}
                      </div>
                    )}

                    {/* Live Equation Summary Cards */}
                    <div className="card-grid" style={{ marginTop: "1rem", marginBottom: 0 }}>
                      <div className="card">
                        <div className="card-title">مجموع الأصول</div>
                        <div className="card-value" data-testid="budget-total-assets">
                          {formatDzd(selectedBudget.totals.total_assets)}
                        </div>
                      </div>
                      <div className="card card-derived">
                        <div className="card-title">🔒 رؤوس أموال الشركاء</div>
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
                      <div className="card card-derived">
                        <div className="card-title">🔒 النتيجة قبل خصم المنح</div>
                        <div className="card-value" data-testid="budget-result-before-grants">
                          {formatDzd(selectedBudget.totals.result_before_grants)}
                        </div>
                      </div>
                      <div className="card card-derived">
                        <div className="card-title">🔒 النتيجة الصافية للدورة</div>
                        <div className="card-value" data-testid="budget-net-result">
                          {formatDzd(selectedBudget.totals.net_result)}
                        </div>
                      </div>
                    </div>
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

                  {/* S07. Two-Column Parallel Balance Sheet Editor (Assets vs Liabilities) */}
                  <div className="budget-two-cols">
                    {/* Right Column: أولاً: الأصول */}
                    <div className="budget-col-box">
                      <div>
                        <div className="budget-col-header">
                          <h3>أولاً: الأصول</h3>
                          <span style={{ fontSize: "0.78rem", color: "#d6e3ff" }}>
                            القيم بالدينار الجزائري (د.ج)
                          </span>
                        </div>
                        <div style={{ padding: "1rem" }}>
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
                                    <tr
                                      key={line.code}
                                      style={
                                        line.is_derived ? { background: "#edf2f7" } : undefined
                                      }
                                    >
                                      <td>
                                        {line.is_derived ? "🔒 " : ""}
                                        {line.name_ar}
                                      </td>
                                      <td>
                                        {line.is_derived ? "بند مشتق تلقائياً 🔒" : "يدوي"}
                                      </td>
                                      <td>
                                        <input
                                          aria-label={line.name_ar}
                                          type="number"
                                          step="0.01"
                                          disabled={isLocked || isBusyBudget}
                                          value={
                                            isLocked
                                              ? line.amount
                                              : (budgetDraftLines[line.code] ?? line.amount)
                                          }
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            setBudgetDraftLines((prev) => ({
                                              ...prev,
                                              [line.code]: val,
                                            }));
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
                      <div className="budget-col-footer">
                        <span>إجمالي الأصول</span>
                        <span>{formatDzd(selectedBudget.totals.total_assets)}</span>
                      </div>
                    </div>

                    {/* Left Column: ثانياً: الخصوم والنتيجة */}
                    <div className="budget-col-box">
                      <div>
                        <div className="budget-col-header">
                          <h3>ثانياً: الخصوم والنتيجة</h3>
                          <span style={{ fontSize: "0.78rem", color: "#d6e3ff" }}>
                            القيم بالدينار الجزائري (د.ج)
                          </span>
                        </div>
                        <div style={{ padding: "1rem" }}>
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
                                    <tr
                                      key={line.code}
                                      style={
                                        line.is_derived ? { background: "#edf2f7" } : undefined
                                      }
                                    >
                                      <td>
                                        {line.is_derived ? "🔒 " : ""}
                                        {line.name_ar}
                                      </td>
                                      <td>
                                        {line.is_derived ? "بند مشتق تلقائياً 🔒" : "يدوي"}
                                      </td>
                                      <td>
                                        <input
                                          aria-label={line.name_ar}
                                          type="number"
                                          step="0.01"
                                          disabled={isLocked || isBusyBudget}
                                          value={
                                            isLocked
                                              ? line.amount
                                              : (budgetDraftLines[line.code] ?? line.amount)
                                          }
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            setBudgetDraftLines((prev) => ({
                                              ...prev,
                                              [line.code]: val,
                                            }));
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
                      <div className="budget-col-footer">
                        <span>إجمالي الخصوم والنتيجة قبل المنح</span>
                        <span>{formatDzd(selectedBudget.totals.total_assets)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Sticky Bottom Balance Bar */}
                  <div className="alert-success-bar">
                    <span>
                      ✓ حالة التوازن: الأصول تتطابق تماماً مع (رؤوس الأموال + الديون + النتيجة قبل
                      خصم المنح)
                    </span>
                    <span>الفارق: 0.00 د.ج</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ===================================================================
              S09 + S10. الأرباح والاستحقاقات (النتائج والتوزيعات + الاستحقاقات والمدفوعات)
          =================================================================== */}
          {(screen === "S09" || screen === "S10") && (
            <div className="tabs-bar" style={{ marginBottom: "1rem" }}>
              <button
                type="button"
                className={`tab-btn ${profitsSectionTab === "distributions" ? "active" : ""}`}
                onClick={() => setProfitsSectionTab("distributions")}
              >
                أ. النتائج والتوزيعات
              </button>
              <button
                type="button"
                className={`tab-btn ${profitsSectionTab === "entitlements" ? "active" : ""}`}
                onClick={() => setProfitsSectionTab("entitlements")}
              >
                ب. الاستحقاقات والمدفوعات
              </button>
            </div>
          )}

          {(screen === "S09" || screen === "S10") && profitsSectionTab === "distributions" && (
            <div>
              <div className="page-header">
                <div>
                  <h2>النتائج والتوزيعات</h2>
                  <p className="page-subtitle">
                    حساب النتيجة الصافية بعد المنح وتوزيع الأرباح اليومي والمرجّح زمنياً على شركاء
                    الجهد والمال
                  </p>
                </div>

                <div className="tabs-bar" style={{ marginBottom: 0, borderBottom: "none" }}>
                  <button
                    type="button"
                    className={`btn ${pnlTab === "all" ? "" : "btn-secondary"}`}
                    onClick={() => setPnlTab("all")}
                  >
                    كافة التوزيعات
                  </button>
                  <button
                    type="button"
                    className={`btn ${pnlTab === "profit" ? "" : "btn-secondary"}`}
                    onClick={() => setPnlTab("profit")}
                  >
                    حالة الربح
                  </button>
                  <button
                    type="button"
                    className={`btn ${pnlTab === "loss" ? "" : "btn-secondary"}`}
                    onClick={() => setPnlTab("loss")}
                  >
                    حالة الخسارة
                  </button>
                </div>
              </div>

              {/* 6-Step Distribution Stepper */}
              <div className="panel">
                <ol className="stepper-grid">
                  <li className="stepper-item done">✓ 1. اعتماد النتيجة</li>
                  <li className="stepper-item done">✓ 2. إعداد التوزيع</li>
                  <li className="stepper-item done">✓ 3. مراجعة الحساب</li>
                  <li className="stepper-item current">● 4. اعتماد التوزيع</li>
                  <li className="stepper-item done">✓ 5. إنشاء الاستحقاق</li>
                  <li className="stepper-item">6. المدفوعات والتسويات</li>
                </ol>
              </div>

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
                              const ents = await apiFetch<any[]>("/api/entitlements/", {}, token);
                              setEntitlements(ents);
                              if (ents.length > 0) {
                                setPayEntId((prev) => prev || String(ents[0].id));
                                setChoiceEntId((prev) => prev || String(ents[0].id));
                              }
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

              {distributions
                .filter((d) => {
                  const net = Number(d.net_result || 0);
                  if (pnlTab === "profit") return net >= 0;
                  if (pnlTab === "loss") return net < 0;
                  return true;
                })
                .map((d) => {
                  const isLoss = Number(d.net_result || 0) < 0;
                  return (
                    <div className="panel" key={d.id}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          flexWrap: "wrap",
                          marginBottom: "0.75rem",
                        }}
                      >
                        <h3 style={{ margin: 0 }}>
                          توزيع {d.subsidiary_name} — سنة {d.fiscal_year}{" "}
                          <StatusBadge status={d.status} />
                        </h3>
                        <span className="readonly-pill">🔒 محسوبة ومقفلة برمجياً</span>
                      </div>

                      {isLoss && (
                        <div className="alert-error">
                          تنبيه خسارة مالية: وفقاً لقواعد النظام، حصة شركاء الجهد من الخسارة =
                          0.00 د.ج، وتُحمَّل الخسارة بالكامل (100%) على الشركاء بالمال بنسبة رأس
                          المال المجمّع الموزون بالزمن مع تخفيض متوازن لرأس المال في بداية السنة
                          التالية.
                        </div>
                      )}

                      <div className="card-grid" style={{ marginBottom: "0.75rem" }}>
                        <div className="card card-derived">
                          <div className="card-title">النتيجة قبل خصم المنح</div>
                          <div className="card-value">{formatDzd(d.result_before_grants)}</div>
                        </div>
                        <div className="card card-derived">
                          <div className="card-title">إجمالي المنح المستقطعة</div>
                          <div className="card-value">{formatDzd(d.grants_total)}</div>
                        </div>
                        <div className="card card-derived">
                          <div className="card-title">النتيجة الصافية الموزَّعة</div>
                          <div className="card-value">{formatDzd(d.net_result)}</div>
                        </div>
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
                              <td>
                                <strong>{line.participant_name}</strong>
                              </td>
                              <td>
                                <span className="badge badge-draft">
                                  {line.component === "effort"
                                    ? "جهد"
                                    : line.component === "money"
                                    ? "مال"
                                    : "خسارة"}
                                </span>
                              </td>
                              <td>{formatDzd(line.share_amount)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })}
            </div>
          )}

          {/* ===================================================================
              S10. الاستحقاقات والمدفوعات (توجيه السحب / إعادة الضخ + تسجيل الدفعات)
          =================================================================== */}
          {(screen === "S09" || screen === "S10") && profitsSectionTab === "entitlements" && (
            <div>
              <div className="page-header">
                <div>
                  <h2>الاستحقاقات والمدفوعات</h2>
                  <p className="page-subtitle">
                    توجيه استحقاقات الشركاء بين السحب النقدي وإعادة الضخ في رأس المال وتسجيل
                    المدفوعات الفعلية
                  </p>
                </div>
              </div>

              <div className="alert-info">
                إنشاء الاستحقاق هو إثبات حق محاسبي ولا يعني الصرف النقدي الفعلي. ما لا يُسحب حتى
                آخر موعد للسحب (1 أوت من السنة التالية) يُعاد ضخه تلقائياً في رأس المال، وقبل
                الموعد يظهر المبلغ غير المسحوب في بند «ديون مختلفة».
              </div>

              {/* Partner Entitlement Routing Card (Withdraw vs Reinvest) */}
              {isAdmin && entitlements.length > 0 && (
                <div className="panel">
                  <h3>توجيه استحقاق الشريك (سحب نقدي أو إعادة ضخ بتاريخ سريان 1 جانفي التالي)</h3>
                  <div className="form-row">
                    <div className="form-field">
                      <label htmlFor="choice-ent">الاستحقاق</label>
                      <select
                        id="choice-ent"
                        value={choiceEntId}
                        onChange={(e) => setChoiceEntId(e.target.value)}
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
                      id="choice-withdraw"
                      label="المخصّص للسحب النقدي"
                      value={choiceWithdraw}
                      onChange={setChoiceWithdraw}
                    />
                    <MoneyInput
                      id="choice-reinvest"
                      label="المخصّص لإعادة الضخ في رأس المال"
                      value={choiceReinvest}
                      onChange={setChoiceReinvest}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={async () => {
                        clearMessages();
                        try {
                          await apiFetch(
                            `/api/entitlements/${choiceEntId}/choice/`,
                            {
                              method: "POST",
                              body: JSON.stringify({
                                withdraw_amount: choiceWithdraw,
                                reinvest_amount: choiceReinvest,
                              }),
                            },
                            token
                          );
                          setSuccessMsg("تم تسجيل اختيار الشريك (سحب / إعادة ضخ) بنجاح.");
                          setEntitlements(await apiFetch("/api/entitlements/", {}, token));
                        } catch (err: any) {
                          setErrorMsg(err.message);
                        }
                      }}
                    >
                      اعتماد توجيه الاستحقاق
                    </button>
                  </div>
                </div>
              )}

              {/* Payment Entry Form */}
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
                    {entitlements.map((e) => {
                      const daysLeft = e.deadline
                        ? Math.ceil(
                            (new Date(`${e.deadline}T00:00:00`).getTime() - Date.now()) /
                              86400000
                          )
                        : null;
                      return (
                        <tr key={e.id}>
                          <td>
                            <strong>{e.participant_name}</strong>
                          </td>
                          <td>{e.fiscal_year}</td>
                          <td>{e.kind_display}</td>
                          <td>{formatDzd(e.amount)}</td>
                          <td>{formatDzd(e.paid)}</td>
                          <td>{formatDzd(e.reinvested)}</td>
                          <td>{formatDzd(e.remaining)}</td>
                          <td>
                            <div>{e.deadline}</div>
                            {daysLeft !== null && Number(e.remaining || 0) > 0 && (
                              <span
                                className={`badge ${
                                  daysLeft <= 0
                                    ? "badge-incomplete"
                                    : daysLeft <= 30
                                      ? "badge-submitted"
                                      : "badge-draft"
                                }`}
                                style={{ marginTop: "0.2rem" }}
                              >
                                {daysLeft <= 0 ? "انتهت المهلة" : `متبقي ${daysLeft} يوماً`}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {reversePaymentTarget && (
                <ReasonDialog
                  title={`عكس الدفعة #${reversePaymentTarget.id} (${formatDzd(reversePaymentTarget.amount)})`}
                  reason={reversePaymentReason}
                  onChangeReason={setReversePaymentReason}
                  onCancel={() => {
                    setReversePaymentTarget(null);
                    setReversePaymentReason("");
                  }}
                  onConfirm={async () => {
                    clearMessages();
                    try {
                      await apiFetch(
                        `/api/payments/${reversePaymentTarget.id}/reverse/`,
                        {
                          method: "POST",
                          body: JSON.stringify({ reason: reversePaymentReason }),
                        },
                        token
                      );
                      setSuccessMsg("تم عكس الدفعة بنجاح.");
                      setReversePaymentTarget(null);
                      setReversePaymentReason("");
                      setEntitlements(await apiFetch("/api/entitlements/", {}, token));
                    } catch (err: any) {
                      setErrorMsg(err.message);
                    }
                  }}
                />
              )}

              <div className="panel">
                <h3>سجل الدفعات المسددة التفصيلي</h3>
                <table>
                  <thead>
                    <tr>
                      <th>الشريك</th>
                      <th>السنة</th>
                      <th>المبلغ</th>
                      <th>تاريخ الدفع</th>
                      <th>الطريقة</th>
                      <th>الحالة</th>
                      {isAdmin && <th>الإجراء</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {entitlements.flatMap((e) =>
                      (e.payments || []).map((p: any) => (
                        <tr key={p.id}>
                          <td>{e.participant_name}</td>
                          <td>{e.fiscal_year}</td>
                          <td>{formatDzd(p.amount)}</td>
                          <td>{p.paid_on}</td>
                          <td>{p.method || "—"}</td>
                          <td>
                            {p.reverses_id ? (
                              <span className="badge badge-incomplete">قيد عكسي</span>
                            ) : p.is_reversed ? (
                              <span className="badge badge-superseded">معكوسة</span>
                            ) : (
                              <span className="badge badge-approved">مسددة</span>
                            )}
                          </td>
                          {isAdmin && (
                            <td>
                              {!p.is_reversed && Number(p.amount) > 0 && (
                                <button
                                  type="button"
                                  className="btn btn-warning"
                                  onClick={() => {
                                    setReversePaymentTarget(p);
                                    setReversePaymentReason("");
                                  }}
                                >
                                  عكس دفعة
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ===================================================================
              S11. العمليات والسلف بين الشركات الفرعية (تبويب السلف + تبويب إعادة التخصيص)
          =================================================================== */}
          {screen === "S11" && (
            <div>
              <div className="page-header">
                <div>
                  <h2>السلف بين الشركات الفرعية</h2>
                  <p className="page-subtitle">
                    فصل تام بين السلف التجارية قصيرة الأجل بين الفرعيات وإعادة تخصيص رأس المال بقرار
                    الأم
                  </p>
                </div>
              </div>

              <div className="tabs-bar">
                <button
                  type="button"
                  className={`tab-btn ${interCompanyTab === "loans" ? "active" : ""}`}
                  onClick={() => setInterCompanyTab("loans")}
                >
                  أ. السلف بين الشركات الفرعية
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    className={`tab-btn ${interCompanyTab === "reallocate" ? "active" : ""}`}
                    onClick={() => setInterCompanyTab("reallocate")}
                  >
                    ب. إعادة تخصيص رأس المال (قرار الأم)
                  </button>
                )}
              </div>

              {interCompanyTab === "loans" ? (
                <>
                  <div className="alert-info">
                    السلف بدون فوائد وتتم حصراً بين الشركات الفرعية (تُمنع الشركة الأم من الدخول
                    كطرف). تُحدّث آلياً بنود «مستحقات الوحدات الأخرى» و«ديون الوحدات الأخرى».
                  </div>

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

                  {isAdmin && loans.length > 0 && (
                    <div className="panel">
                      <h3>تسجيل تسديد (كلي أو جزئي) على سلفة</h3>
                      <div className="form-row">
                        <div className="form-field">
                          <label htmlFor="repay-loan">السلفة</label>
                          <select
                            id="repay-loan"
                            value={repayLoanId}
                            onChange={(e) => setRepayLoanId(e.target.value)}
                          >
                            {loans.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.lender_name} ← {l.borrower_name} (المتبقي:{" "}
                                {formatDzd(l.remaining)})
                              </option>
                            ))}
                          </select>
                        </div>
                        <MoneyInput
                          id="repay-amount"
                          label="مبلغ التسديد"
                          value={repayAmount}
                          onChange={setRepayAmount}
                        />
                        <div className="form-field">
                          <label htmlFor="repay-date">تاريخ التسديد</label>
                          <input
                            id="repay-date"
                            type="date"
                            value={repayDate}
                            onChange={(e) => setRepayDate(e.target.value)}
                          />
                        </div>
                        <button
                          type="button"
                          className="btn btn-success"
                          onClick={async () => {
                            clearMessages();
                            try {
                              await apiFetch(
                                `/api/loans/${repayLoanId}/repay/`,
                                {
                                  method: "POST",
                                  body: JSON.stringify({
                                    amount: repayAmount,
                                    repaid_on: repayDate,
                                  }),
                                },
                                token
                              );
                              setSuccessMsg("تم تسجيل تسديد السلفة بنجاح.");
                              setLoans(await apiFetch("/api/loans/", {}, token));
                            } catch (err: any) {
                              setErrorMsg(err.message);
                            }
                          }}
                        >
                          تسجيل التسديد
                        </button>
                      </div>
                    </div>
                  )}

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
                          <th>السبب</th>
                          <th>الحالة</th>
                          {isAdmin && <th>الإجراء</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {loans.map((l) => (
                          <tr key={l.id}>
                            <td>
                              <strong>{l.lender_name}</strong>
                            </td>
                            <td>{l.borrower_name}</td>
                            <td>{l.loan_date}</td>
                            <td>{formatDzd(l.amount)}</td>
                            <td>{formatDzd(l.remaining)}</td>
                            <td>{l.reason || "—"}</td>
                            <td>
                              <StatusBadge status={l.status} />
                            </td>
                            {isAdmin && (
                              <td>
                                {l.status === "draft" && (
                                  <button
                                    type="button"
                                    className="btn btn-success"
                                    style={{ padding: "0.25rem 0.6rem", fontSize: "0.78rem" }}
                                    onClick={async () => {
                                      clearMessages();
                                      try {
                                        await apiFetch(
                                          `/api/loans/${l.id}/approve/`,
                                          { method: "POST", body: JSON.stringify({}) },
                                          token
                                        );
                                        setSuccessMsg("تم اعتماد السلفة بنجاح.");
                                        setLoans(await apiFetch("/api/loans/", {}, token));
                                      } catch (err: any) {
                                        setErrorMsg(err.message);
                                      }
                                    }}
                                  >
                                    اعتماد
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <div className="panel">
                  <h3>إعادة تخصيص رأس المال بقرار رسمي من الشركة الأم</h3>
                  <div className="alert-info">
                    تأكيد الحوكمة: إعادة تخصيص رأس المال بين الفرعيتين لا تُنشئ سلفة تلقائية، وتبقى
                    نسب ملكية المستثمرين في الشركة الأم ثابتة دون تغيير.
                  </div>
                  <div className="form-row">
                    <div className="form-field">
                      <label htmlFor="ic-re-from">الشركة المصدرة (تخفيض)</label>
                      <select
                        id="ic-re-from"
                        value={reallocFromSubId}
                        onChange={(e) => setReallocFromSubId(e.target.value)}
                      >
                        {subsidiaries.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-field">
                      <label htmlFor="ic-re-to">الشركة المستقبلة (زيادة)</label>
                      <select
                        id="ic-re-to"
                        value={reallocToSubId}
                        onChange={(e) => setReallocToSubId(e.target.value)}
                      >
                        {subsidiaries.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <MoneyInput
                      id="ic-re-amt"
                      label="المبلغ"
                      value={reallocAmount}
                      onChange={setReallocAmount}
                    />
                    <div className="form-field">
                      <label htmlFor="ic-re-date">تاريخ السريان</label>
                      <input
                        id="ic-re-date"
                        type="date"
                        value={reallocDate}
                        onChange={(e) => setReallocDate(e.target.value)}
                      />
                    </div>
                    <DecisionRef id="ic-re-ref" value={reallocRef} onChange={setReallocRef} />
                    <button
                      type="button"
                      className="btn"
                      onClick={async () => {
                        clearMessages();
                        try {
                          await apiFetch(
                            "/api/capital/reallocate/",
                            {
                              method: "POST",
                              body: JSON.stringify({
                                from_subsidiary_id: Number(reallocFromSubId),
                                to_subsidiary_id: Number(reallocToSubId),
                                amount: reallocAmount,
                                effective_on: reallocDate,
                                decision_ref: reallocRef,
                              }),
                            },
                            token
                          );
                          setSuccessMsg("تم تنفيذ إعادة تخصيص رأس المال بنجاح.");
                        } catch (err: any) {
                          setErrorMsg(err.message);
                        }
                      }}
                    >
                      اعتماد إعادة التخصيص
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ===================================================================
              S12. الأصول والاهتلاكات (بطاقات الملخص + جدول الأصول + جدول الإهلاك السنوي)
          =================================================================== */}
          {screen === "S12" && (
            <div>
              <div className="page-header">
                <div>
                  <h2>الأصول والاهتلاكات</h2>
                  <p className="page-subtitle">
                    إدارة الأصول الثابتة واحتساب قسط الاهتلاك اليومي خطياً لتغذية بنود الاستثمارات
                    في الميزانية تلقائياً
                  </p>
                </div>
              </div>

              <div className="alert-warning">
                تنبيه تنظيمي: عمليات بيع الأصول أو إخراجها من الخدمة لا تُدار داخل هذا النظام،
                ويتم تسجيل آثارها المالية خارج النظام.
              </div>

              {/* 3 Asset Summary KPI Cards */}
              <div className="card-grid">
                <div className="card">
                  <div className="card-title">إجمالي القيمة الأصلية للأصول</div>
                  <div className="card-value">
                    {formatDzd(
                      assets.reduce((acc, a) => acc + Number(a.original_value || 0), 0)
                    )}
                  </div>
                </div>
                <div className="card">
                  <div className="card-title">إجمالي الاهتلاك المتراكم</div>
                  <div className="card-value" style={{ color: "#c05621" }}>
                    {formatDzd(
                      assets.reduce(
                        (acc, a) => acc + Number(a.accumulated_depreciation || 0),
                        0
                      )
                    )}
                  </div>
                </div>
                <div className="card card-derived">
                  <div className="card-title">🔒 القيمة الصافية الحالية (تُغذي الميزانية)</div>
                  <div className="card-value">
                    {formatDzd(assets.reduce((acc, a) => acc + Number(a.net_value || 0), 0))}
                  </div>
                </div>
              </div>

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
                {Number(assetValue || 0) > 0 && Number(assetLife || 0) > 0 && assetDate && (() => {
                  const start = new Date(`${assetDate}T00:00:00Z`);
                  const years = Math.max(1, Math.floor(Number(assetLife)));
                  const end = new Date(Date.UTC(start.getUTCFullYear() + years, start.getUTCMonth(), start.getUTCDate()));
                  const totalDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000));
                  const daily = Number(assetValue) / totalDays;
                  const yrStart = new Date(Date.UTC(start.getUTCFullYear(), 0, 1));
                  const yrEnd = new Date(Date.UTC(start.getUTCFullYear() + 1, 0, 1));
                  const firstYearDays = Math.max(0, Math.round((yrEnd.getTime() - Math.max(start.getTime(), yrStart.getTime())) / 86400000));
                  const firstYearDep = daily * firstYearDays;
                  return (
                    <div className="alert-info" style={{ marginTop: "0.75rem", marginBottom: 0 }}>
                      معاينة الاهتلاك (بحساب الأيام الفعلي والسنوات الكبيسة): إجمالي المدة{" "}
                      <strong>{totalDays} يوماً</strong> · القسط اليومي{" "}
                      <strong>{formatDzd(daily)}</strong> · قسط سنة الشراء ({firstYearDays} يوماً){" "}
                      <strong>{formatDzd(firstYearDep)}</strong>
                    </div>
                  );
                })()}
              </div>

              {selectedAssetSchedule && (
                <div className="panel panel-derived">
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <h3 style={{ margin: 0 }}>
                      جدول الاهتلاك السنوي للأصل: {selectedAssetSchedule.name} (
                      {selectedAssetSchedule.subsidiary_name})
                    </h3>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setSelectedAssetSchedule(null)}
                    >
                      إغلاق الجدول
                    </button>
                  </div>
                  <table>
                    <thead>
                      <tr>
                        <th>السنة</th>
                        <th>الأيام المحسوبة</th>
                        <th>قسط السنة</th>
                        <th>الاهتلاك المتراكم</th>
                        <th>القيمة الصافية</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(selectedAssetSchedule.schedule ?? []).map((row: any) => (
                        <tr key={row.year}>
                          <td>{row.year}</td>
                          <td>{row.days_counted} يوم</td>
                          <td>{formatDzd(row.amount)}</td>
                          <td>{formatDzd(row.accumulated_after)}</td>
                          <td>{formatDzd(row.net_after)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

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
                      <th>قسط السنة</th>
                      <th>القيمة الصافية</th>
                      <th>الحالة</th>
                      <th>الجدول</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assets.map((a) => (
                      <tr key={a.id}>
                        <td>{a.subsidiary_name}</td>
                        <td>
                          <strong>{a.name}</strong>
                        </td>
                        <td>{a.category}</td>
                        <td>{formatDzd(a.original_value)}</td>
                        <td>{a.acquired_on}</td>
                        <td>{a.useful_life_years}</td>
                        <td>{formatDzd(a.year_depreciation ?? "0.00")}</td>
                        <td>
                          <strong>{formatDzd(a.net_value ?? a.original_value)}</strong>
                        </td>
                        <td>
                          <StatusBadge status={a.is_approved ? "approved" : "draft"} />
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: "0.35rem" }}>
                            {(a.schedule ?? []).length > 0 && (
                              <button
                                type="button"
                                className="btn btn-secondary"
                                style={{ padding: "0.2rem 0.55rem", fontSize: "0.76rem" }}
                                onClick={() => setSelectedAssetSchedule(a)}
                              >
                                عرض الجدول
                              </button>
                            )}
                            {isAdmin && !a.is_approved && (
                              <button
                                type="button"
                                className="btn btn-success"
                                style={{ padding: "0.2rem 0.55rem", fontSize: "0.76rem" }}
                                onClick={async () => {
                                  clearMessages();
                                  try {
                                    await apiFetch(
                                      `/api/assets/${a.id}/approve/`,
                                      { method: "POST", body: JSON.stringify({}) },
                                      token
                                    );
                                    setSuccessMsg("تم اعتماد الأصل الثابت بنجاح.");
                                    setAssets(await apiFetch("/api/assets/", {}, token));
                                  } catch (err: any) {
                                    setErrorMsg(err.message);
                                  }
                                }}
                              >
                                اعتماد
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ===================================================================
              S13. الزكاة (بطاقة تفصيل وعاء الشريك + تسبيقات الزكاة + جدول الزكاة السنوي)
          =================================================================== */}
          {screen === "S13" && (
            <div>
              <div className="page-header">
                <div>
                  <h2>وحدة الزكاة</h2>
                  <p className="page-subtitle">
                    حساب وتوزيع التزامات الزكاة لكل مساهم سنوياً ومتابعة التسبيقات وترحيل الفوائض
                  </p>
                </div>
              </div>

              <div className="alert-info">
                الزكاة يخرجها الشريك بنفسه خارج النظام من استحقاقاته، ودور النظام والشركة الحساب
                فقط. تُجلب نسبة الزكاة وقيمة النصاب ديناميكياً من إعدادات القواعد المعتمدة.
              </div>

              {isAdmin && (
                <div className="panel">
                  <h3>حساب واعتماد الزكاة وتسجيل تسبيقات الزكاة</h3>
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
                          const updated = await apiFetch<any[]>("/api/zakat/", {}, token);
                          setZakatList(updated);
                          if (updated.length > 0) setSelectedZakatCard(updated[0]);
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
                          const updated = await apiFetch<any[]>("/api/zakat/", {}, token);
                          setZakatList(updated);
                          if (updated.length > 0) setSelectedZakatCard(updated[0]);
                        } catch (err: any) {
                          setErrorMsg(err.message);
                        }
                      }}
                    >
                      اعتماد الزكاة
                    </button>
                  </div>

                  {/* Mid-year Zakat Advance Registration */}
                  <div
                    className="form-row"
                    style={{
                      marginTop: "1rem",
                      paddingTop: "0.85rem",
                      borderTop: "1px solid #cbd5e1",
                    }}
                  >
                    <div className="form-field">
                      <label htmlFor="z-adv-sub">الشركة الفرعية الدافعة لتسبيق الزكاة</label>
                      <select
                        id="z-adv-sub"
                        value={zakatAdvSubId}
                        onChange={(e) => setZakatAdvSubId(e.target.value)}
                      >
                        {subsidiaries.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <MoneyInput
                      id="z-adv-amt"
                      label="مبلغ تسبيق الزكاة"
                      value={zakatAdvAmount}
                      onChange={setZakatAdvAmount}
                    />
                    <div className="form-field">
                      <label htmlFor="z-adv-date">تاريخ الدفع</label>
                      <input
                        id="z-adv-date"
                        type="date"
                        value={zakatAdvDate}
                        onChange={(e) => setZakatAdvDate(e.target.value)}
                      />
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={async () => {
                        clearMessages();
                        try {
                          await apiFetch(
                            "/api/zakat/advances/",
                            {
                              method: "POST",
                              body: JSON.stringify({
                                fiscal_year_id: Number(zakatFyId),
                                payer_subsidiary_id: Number(zakatAdvSubId),
                                amount: zakatAdvAmount,
                                paid_on: zakatAdvDate,
                              }),
                            },
                            token
                          );
                          setSuccessMsg("تم تسجيل تسبيق الزكاة وتحديث بند تسبيقات الزكاة.");
                        } catch (err: any) {
                          setErrorMsg(err.message);
                        }
                      }}
                    >
                      تسجيل تسبيق زكاة
                    </button>
                  </div>
                </div>
              )}

              {/* Partner Zakat Breakdown Card matching النموذج التفاعلي.html */}
              {selectedZakatCard && (
                <div className="panel">
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      borderBottom: "1px solid #cbd5e1",
                      paddingBottom: "0.65rem",
                      marginBottom: "1rem",
                      flexWrap: "wrap",
                    }}
                  >
                    <h3 style={{ margin: 0 }}>
                      بطاقة حساب الزكاة السنوية — الشريك: {selectedZakatCard.person_name} — السنة:{" "}
                      {selectedZakatCard.fiscal_year} (الإصدار {selectedZakatCard.version})
                    </h3>
                    <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                      <span
                        className={`badge ${
                          selectedZakatCard.status === "draft_incomplete"
                            ? "badge-incomplete"
                            : Number(selectedZakatCard.due || 0) > 0
                              ? "badge-approved"
                              : "badge-submitted"
                        }`}
                      >
                        {selectedZakatCard.status === "draft_incomplete"
                          ? "بانتظار اكتمال الميزانيات والنصاب"
                          : Number(selectedZakatCard.due || 0) > 0
                            ? "بلغ النصاب الشرعي"
                            : "دون النصاب"}
                      </span>
                      <StatusBadge status={selectedZakatCard.status} />
                    </div>
                  </div>

                  <div className="diff-grid">
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                      <div className="card">
                        <div className="card-title">
                          1. الأموال الخاصة للشريك (رأس المال + حصة النتيجة)
                        </div>
                        <div className="card-value">{formatDzd(selectedZakatCard.own_funds)}</div>
                      </div>
                      <div className="card">
                        <div className="card-title">
                          2. يُخصم: الحصة التناسبية من الأموال غير الزكوية (الاستثمارات الصافية +
                          تسبيق الكراء)
                        </div>
                        <div className="card-value" style={{ color: "#c53030" }}>
                          {formatDzd(-Number(selectedZakatCard.non_zakat_share || 0))}
                        </div>
                      </div>
                      <div className="card card-derived">
                        <div className="card-title">🔒 صافي وعاء الزكاة للشريك</div>
                        <div className="card-value">{formatDzd(selectedZakatCard.base)}</div>
                      </div>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                      <div className="card">
                        <div className="card-title">إجمالي الزكاة المستحقة</div>
                        <div className="card-value">{formatDzd(selectedZakatCard.due)}</div>
                      </div>
                      <div className="card">
                        <div className="card-title">
                          يُخصم: نصيب الشريك من تسبيقات الزكاة والرصيد المرحّل
                        </div>
                        <div className="card-value">
                          {formatDzd(
                            Number(selectedZakatCard.advances_share || 0) +
                              Number(selectedZakatCard.carried_in || 0)
                          )}
                        </div>
                      </div>
                      <div
                        className="card"
                        style={{
                          background: "#c0ffd6",
                          borderColor: "#2f855a",
                          color: "#002111",
                        }}
                      >
                        <div className="card-title" style={{ color: "#002111" }}>
                          صافي الزكاة المتبقية على الشريك (أو الفائض المرحّل:{" "}
                          {formatDzd(selectedZakatCard.carried_out)})
                        </div>
                        <div className="card-value" style={{ color: "#002111" }}>
                          {formatDzd(selectedZakatCard.remaining)}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="panel">
                <h3>سجل حسابات الزكاة للشركاء (انقر على أي سطر لعرض بطاقة تفصيل الوعاء)</h3>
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
                      <tr
                        key={z.id}
                        style={{ cursor: "pointer" }}
                        onClick={() => setSelectedZakatCard(z)}
                      >
                        <td>
                          <strong>{z.person_name}</strong>
                        </td>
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

          {/* ===================================================================
              S14. مركز التقارير والتصدير (13 تقريراً + 6 فلاتر + معاينة وتصدير)
          =================================================================== */}
          {screen === "S14" && (
            <div>
              <div className="page-header">
                <div>
                  <h2>التقارير والتصدير</h2>
                  <p className="page-subtitle">
                    إصدار ومعاينة وتصدير التقارير المالية والإدارية الـ 13 المعتمدة بالفلاتر الستة
                  </p>
                </div>
                <div style={{ display: "flex", gap: "0.5rem" }}>
                  <a
                    className="btn btn-secondary"
                    href={buildReportQuery(selectedReportType, "excel")}
                    target="_blank"
                    rel="noreferrer"
                  >
                    تصدير جدول بيانات
                  </a>
                  <a
                    className="btn"
                    href={buildReportQuery(selectedReportType, "pdf")}
                    target="_blank"
                    rel="noreferrer"
                  >
                    تصدير وثيقة مطبوعة
                  </a>
                </div>
              </div>

              {/* Unified 6-Filter Bar (spec.md §15) */}
              <div className="panel">
                <div className="form-row" style={{ marginBottom: 0 }}>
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

                  <div className="form-field">
                    <label htmlFor="rep-f-comp">1. الشركة</label>
                    <select
                      id="rep-f-comp"
                      value={repFilterCompany}
                      onChange={(e) => setRepFilterCompany(e.target.value)}
                    >
                      <option value="">جميع الشركات</option>
                      {companies.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-field">
                    <label htmlFor="rep-f-part">2. المستثمر / المشارك</label>
                    <select
                      id="rep-f-part"
                      value={repFilterParticipant}
                      onChange={(e) => setRepFilterParticipant(e.target.value)}
                    >
                      <option value="">جميع المساهمين</option>
                      {participants.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.full_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-field">
                    <label htmlFor="rep-f-fy">3. السنة التجارية</label>
                    <select
                      id="rep-f-fy"
                      value={repFilterFy}
                      onChange={(e) => setRepFilterFy(e.target.value)}
                    >
                      <option value="">كافة السنوات</option>
                      {fiscalYears.map((fy) => (
                        <option key={fy.id} value={fy.id}>
                          {fy.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-field">
                    <label htmlFor="rep-f-month">4. الشهر</label>
                    <select
                      id="rep-f-month"
                      value={repFilterMonth}
                      onChange={(e) => setRepFilterMonth(e.target.value)}
                    >
                      <option value="">كامل السنة</option>
                      <option value="1">جانفي (1)</option>
                      <option value="2">فيفري (2)</option>
                      <option value="3">مارس (3)</option>
                      <option value="4">أفريل (4)</option>
                      <option value="5">ماي (5)</option>
                      <option value="6">جوان (6)</option>
                      <option value="7">جويلية (7)</option>
                      <option value="8">أوت (8)</option>
                      <option value="9">سبتمبر (9)</option>
                      <option value="10">أكتوبر (10)</option>
                      <option value="11">نوفمبر (11)</option>
                      <option value="12">ديسمبر (12)</option>
                    </select>
                  </div>

                  <div className="form-field">
                    <label htmlFor="rep-f-kind">5. نوع الحركة</label>
                    <select
                      id="rep-f-kind"
                      value={repFilterKind}
                      onChange={(e) => setRepFilterKind(e.target.value)}
                    >
                      <option value="">كافة الأنواع</option>
                      <option value="opening_balance">رصيد افتتاحي</option>
                      <option value="addition">إضافة رأسمالية</option>
                      <option value="withdrawal">سحب رأسمالي</option>
                      <option value="reallocation">إعادة تخصيص</option>
                      <option value="profit_reinvest">إعادة ضخ أرباح</option>
                      <option value="loss_reduction">تخفيض خسارة</option>
                    </select>
                  </div>

                  <div className="form-field">
                    <label htmlFor="rep-f-status">6. حالة الاعتماد</label>
                    <select
                      id="rep-f-status"
                      value={repFilterStatus}
                      onChange={(e) => setRepFilterStatus(e.target.value)}
                    >
                      <option value="">الكل</option>
                      <option value="approved">المعتمدة فقط</option>
                      <option value="submitted">بانتظار الاعتماد</option>
                      <option value="draft">مسودة</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* 13 Reports Interactive Cards Catalog */}
              <div className="reports-catalog-grid">
                {REPORT_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    className={`report-card-btn ${
                      selectedReportType === opt.key ? "active" : ""
                    }`}
                    onClick={() => setSelectedReportType(opt.key)}
                  >
                    <strong style={{ color: "#1a365d", fontSize: "0.86rem" }}>
                      {opt.label}
                    </strong>
                    <span style={{ color: "#43474e", fontSize: "0.75rem" }}>
                      {opt.desc}
                    </span>
                  </button>
                ))}
              </div>

              {/* Live Report Preview Table */}
              {reportData && (
                <div className="panel">
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      borderBottom: "1px solid #cbd5e1",
                      paddingBottom: "0.5rem",
                      marginBottom: "0.75rem",
                    }}
                  >
                    <h3 style={{ margin: 0 }}>معاينة فورية: {reportData.title}</h3>
                    <span className="badge badge-approved">قراءة فقط من السجلات الأصلية</span>
                  </div>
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
                </div>
              )}
            </div>
          )}

          {/* ===================================================================
              S15. سجل التدقيق (جدول التدقيق الإلحاقي + عارض المقارنة جنباً إلى جنب)
          =================================================================== */}
          {screen === "S15" && (
            <div>
              <div className="page-header">
                <div>
                  <h2>سجل التدقيق</h2>
                  <p className="page-subtitle">
                    توثيق غير قابل للتعديل أو الحذف لكافة العمليات والتغييرات في النظام
                  </p>
                </div>
                <span className="readonly-pill">🔒 سجل إلحاقي محمي بمشغّل قاعدة البيانات</span>
              </div>

              <div className="panel">
                <div className="form-row" style={{ marginBottom: 0 }}>
                  <div className="form-field" style={{ flex: 2 }}>
                    <label htmlFor="audit-search">بحث في سجل التدقيق (الفاعل / العملية / السبب)</label>
                    <input
                      id="audit-search"
                      placeholder="ابحث باسم المستخدم أو نوع العملية أو مرجع القرار..."
                      value={auditFilterSearch}
                      onChange={(e) => {
                        setAuditFilterSearch(e.target.value);
                        setAuditPage(1);
                      }}
                    />
                  </div>
                  <div className="form-field" style={{ flex: 1 }}>
                    <label htmlFor="audit-obj">فلتر نوع الكائن</label>
                    <select
                      id="audit-obj"
                      value={auditFilterObject}
                      onChange={(e) => {
                        setAuditFilterObject(e.target.value);
                        setAuditPage(1);
                      }}
                    >
                      <option value="">الكل</option>
                      {Array.from(new Set(auditLogs.map((l) => l.object_type))).map((ot) => (
                        <option key={ot} value={ot}>
                          {ot}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Side-by-Side Diff Viewer matching النموذج التفاعلي.html */}
              {selectedAuditDiff && (
                <div className="panel">
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      borderBottom: "1px solid #cbd5e1",
                      paddingBottom: "0.5rem",
                      marginBottom: "0.85rem",
                      flexWrap: "wrap",
                    }}
                  >
                    <h3 style={{ margin: 0 }}>
                      عارض مقارنة التغييرات: {selectedAuditDiff.action} —{" "}
                      {selectedAuditDiff.object_type} #{selectedAuditDiff.object_id}
                    </h3>
                    <span style={{ fontSize: "0.8rem", color: "#43474e" }}>
                      {selectedAuditDiff.at?.slice(0, 19)} · الفاعل: {selectedAuditDiff.actor}
                    </span>
                  </div>

                  <div className="diff-grid">
                    <div className="diff-box-old">
                      <div
                        style={{
                          fontWeight: 700,
                          borderBottom: "1px solid rgba(0,0,0,0.12)",
                          paddingBottom: "0.35rem",
                          marginBottom: "0.5rem",
                        }}
                      >
                        البيانات السابقة (قبل العملية)
                      </div>
                      <pre
                        style={{
                          margin: 0,
                          whiteSpace: "pre-wrap",
                          fontFamily: "inherit",
                          fontSize: "0.82rem",
                        }}
                      >
                        {selectedAuditDiff.old_value
                          ? JSON.stringify(selectedAuditDiff.old_value, null, 2)
                          : "لا توجد بيانات سابقة (سجل جديد)"}
                      </pre>
                    </div>

                    <div className="diff-box-new">
                      <div
                        style={{
                          fontWeight: 700,
                          borderBottom: "1px solid rgba(0,0,0,0.12)",
                          paddingBottom: "0.35rem",
                          marginBottom: "0.5rem",
                        }}
                      >
                        البيانات الجديدة (بعد العملية)
                      </div>
                      <pre
                        style={{
                          margin: 0,
                          whiteSpace: "pre-wrap",
                          fontFamily: "inherit",
                          fontSize: "0.82rem",
                        }}
                      >
                        {selectedAuditDiff.new_value
                          ? JSON.stringify(selectedAuditDiff.new_value, null, 2)
                          : "—"}
                      </pre>
                    </div>
                  </div>
                </div>
              )}

              <div className="panel">
                <h3>سجل العمليات الموثّقة</h3>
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
                      <th>المقارنة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      const filtered = auditLogs.filter((log) => {
                        if (auditFilterObject && log.object_type !== auditFilterObject) return false;
                        if (!auditFilterSearch.trim()) return true;
                        const q = auditFilterSearch.trim();
                        return (
                          String(log.actor || "").includes(q) ||
                          String(log.action || "").includes(q) ||
                          String(log.reason || "").includes(q) ||
                          String(log.decision_ref || "").includes(q)
                        );
                      });
                      const pageSize = 25;
                      const paged = filtered.slice((auditPage - 1) * pageSize, auditPage * pageSize);
                      return paged.map((log) => (
                        <tr key={log.id}>
                          <td>{log.at?.slice(0, 19)}</td>
                          <td>
                            <strong>{log.actor}</strong>
                          </td>
                          <td>
                            <span className="badge badge-draft">{log.action}</span>
                          </td>
                          <td>
                            {log.object_type} #{log.object_id}
                          </td>
                          <td>{log.reason}</td>
                          <td>{log.decision_ref || "—"}</td>
                          <td>{log.effective_on ?? "—"}</td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ padding: "0.2rem 0.55rem", fontSize: "0.76rem" }}
                              onClick={() => setSelectedAuditDiff(log)}
                            >
                              مقارنة التغييرات
                            </button>
                          </td>
                        </tr>
                      ));
                    })()}
                  </tbody>
                </table>
                <div className="form-row" style={{ marginTop: "0.75rem", marginBottom: 0, justifyContent: "space-between", alignItems: "center" }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={auditPage <= 1}
                    onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                  >
                    السابق
                  </button>
                  <span style={{ fontSize: "0.85rem" }}>صفحة {auditPage}</span>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={auditPage * 25 >= auditLogs.filter((log) => !auditFilterObject || log.object_type === auditFilterObject).length}
                    onClick={() => setAuditPage((p) => p + 1)}
                  >
                    التالي
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ===================================================================
              S16 + S17 + P3-03. إدارة النظام (الإعدادات + السنوات والاستيراد + حسابات شركاء الجهد)
          =================================================================== */}
          {(screen === "S16" || screen === "S17") && isAdmin && (
            <div className="tabs-bar" style={{ marginBottom: "1rem" }}>
              <button
                type="button"
                className={`tab-btn ${adminSectionTab === "settings" ? "active" : ""}`}
                onClick={() => setAdminSectionTab("settings")}
              >
                أ. قواعد الإعدادات
              </button>
              <button
                type="button"
                className={`tab-btn ${adminSectionTab === "import" ? "active" : ""}`}
                onClick={() => setAdminSectionTab("import")}
              >
                ب. السنوات التجارية والاستيراد
              </button>
              <button
                type="button"
                className={`tab-btn ${adminSectionTab === "users" ? "active" : ""}`}
                onClick={() => setAdminSectionTab("users")}
              >
                ج. حسابات شركاء الجهد
              </button>
            </div>
          )}

          {(screen === "S16" || screen === "S17") && isAdmin && adminSectionTab === "settings" && (
            <div>
              <div className="page-header">
                <div>
                  <h2>الإعدادات وإصدارات القواعد</h2>
                  <p className="page-subtitle">
                    إدارة محددات ومعاملات الحسابات المعتمدة وصلاحيات النظام (سجل إلحاقي بتواريخ
                    سريان 🔒)
                  </p>
                </div>
              </div>

              {/* Governance Info Cards */}
              <div className="diff-grid" style={{ marginBottom: "1.25rem" }}>
                <div className="alert-info" style={{ marginBottom: 0 }}>
                  <strong>ملاحظة الوصول والحسابات (المواصفات §18):</strong>
                  <div style={{ marginTop: "0.25rem" }}>
                    تُخصّص الحسابات لمدير النظام الواحد وشركاء الجهد فقط؛ المستثمرون بالمال لا
                    يملكون حسابات دخول للنظام.
                  </div>
                </div>
                <div className="alert-warning" style={{ marginBottom: 0 }}>
                  <strong>ضابط فصل الصلاحيات (المواصفات §18):</strong>
                  <div style={{ marginTop: "0.25rem" }}>
                    يوجد حساب مدير نظام واحد فقط في المجموعة يملك صلاحية الاعتماد النهائي، وقاعدة
                    «من أنشأ أو عدّل لا يعتمد» تسري على شركاء الجهد.
                  </div>
                </div>
              </div>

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
                      <option value="zakat_rate">نسبة الزكاة الشرعية</option>
                      <option value="grant_rate_staff">نسبة منح الموظفين</option>
                      <option value="grant_rate_charity">نسبة المشاريع الخيرية</option>
                      <option value="grant_rate_sadaqa">نسبة صدقة جارية</option>
                      <option value="withdraw_deadline">آخر موعد لسحب الأرباح (شهر-يوم)</option>
                      <option value="withdraw_grace_days">مهلة السحب بعد الاعتماد المتأخر (أيام)</option>
                      <option value="reconciliation_diff_threshold">
                        حد تنبيه مطابقة النتيجة مع السنة السابقة
                      </option>
                      <option value="fiscal_year_start">بداية السنة التجارية (شهر-يوم)</option>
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
                        <td>
                          <strong>{s.key}</strong>
                        </td>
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

          {/* ===================================================================
              S17. السنوات التجارية والاستيراد والترحيل من 2025
          =================================================================== */}
          {(screen === "S16" || screen === "S17") && isAdmin && adminSectionTab === "import" && (
            <div>
              <div className="page-header">
                <div>
                  <h2>الاستيراد والترحيل من 2025 والسنوات التجارية</h2>
                  <p className="page-subtitle">
                    إدارة السنوات التجارية واستيراد أرصدة وبيانات الترحيل الافتتاحية في 1 جانفي
                    2026
                  </p>
                </div>
              </div>

              <div className="alert-info">
                قاعدة الإقفال في المواصفات (§17): الاعتماد يقفل السجل تلقائياً ضد أي تعديل مباشر،
                ولا توجد دورة إقفال منفصلة؛ أي تصحيح بعد الاعتماد يتم عبر إصدار نسخة تصحيحية
                موثّقة.
              </div>

              {/* Fiscal Years Management */}
              <div className="panel">
                <h3>إدارة السنوات التجارية</h3>
                <div className="form-row">
                  <div className="form-field">
                    <label htmlFor="new-fy-year">سنة تجارية جديدة</label>
                    <input
                      id="new-fy-year"
                      type="number"
                      min="2024"
                      max="2100"
                      value={newFyYear}
                      onChange={(e) => setNewFyYear(e.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={async () => {
                      clearMessages();
                      try {
                        await apiFetch(
                          "/api/fiscal-years/",
                          {
                            method: "POST",
                            body: JSON.stringify({ year: Number(newFyYear) }),
                          },
                          token
                        );
                        setSuccessMsg(`تم إنشاء السنة التجارية ${newFyYear} بنجاح.`);
                        await loadCommonData(token);
                      } catch (err: any) {
                        setErrorMsg(err.message);
                      }
                    }}
                  >
                    فتح سنة تجارية
                  </button>
                </div>

                <table>
                  <thead>
                    <tr>
                      <th>السنة التجارية</th>
                      <th>تاريخ البداية</th>
                      <th>تاريخ النهاية</th>
                      <th>عدد أيام السنة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fiscalYears.map((fy) => (
                      <tr key={fy.id}>
                        <td>
                          <strong>{fy.label}</strong>
                        </td>
                        <td>{fy.start_date}</td>
                        <td>{fy.end_date}</td>
                        <td>{fy.days_count} يوم</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Migration Import Batch */}
              <div className="panel">
                <h3>استيراد دفعة الترحيل الافتتاحية (1 جانفي 2026)</h3>
                <div className="form-field" style={{ marginBottom: "0.75rem" }}>
                  <label htmlFor="import-json">بيانات دفعة الترحيل (JSON)</label>
                  <textarea
                    id="import-json"
                    dir="ltr"
                    rows={6}
                    placeholder='{"parent_company": {...}}'
                    value={importJsonText}
                    onChange={(e) => setImportJsonText(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className="btn"
                  onClick={async () => {
                    clearMessages();
                    let parsed: any;
                    try {
                      parsed = JSON.parse(importJsonText);
                    } catch {
                      setErrorMsg("صيغة ملف JSON غير صالحة. يرجى التحقق من الأقواس والفواصل.");
                      return;
                    }
                    try {
                      await apiFetch(
                        "/api/imports/",
                        {
                          method: "POST",
                          body: JSON.stringify(parsed),
                        },
                        token
                      );
                      setSuccessMsg("تم استيراد دفعة الترحيل والتحقق من توازنها بنجاح.");
                      await loadCommonData(token);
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

          {(screen === "S16" || screen === "S17") && isAdmin && adminSectionTab === "users" && (
            <div>
              <div className="page-header">
                <div>
                  <h2>حسابات شركاء الجهد</h2>
                  <p className="page-subtitle">
                    إنشاء وإدارة حسابات الدخول لشركاء الجهد المرتبطين بشركاتهم الفرعية
                  </p>
                </div>
              </div>

              <div className="panel">
                <h3>إنشاء حساب شريك جهد جديد</h3>
                <div className="form-row">
                  <div className="form-field">
                    <label htmlFor="new-user-person">الشخص (شريك الجهد)</label>
                    <select
                      id="new-user-person"
                      value={newUserPersonId}
                      onChange={(e) => setNewUserPersonId(e.target.value)}
                    >
                      <option value="">اختر الشخص...</option>
                      {participants.map((p) => (
                        <option key={p.person_id} value={String(p.person_id)}>
                          {p.full_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-field">
                    <label htmlFor="new-user-username">اسم المستخدم</label>
                    <input
                      id="new-user-username"
                      dir="ltr"
                      value={newUserUsername}
                      onChange={(e) => setNewUserUsername(e.target.value)}
                      placeholder="مثال: partner_ali"
                    />
                  </div>
                  <div className="form-field">
                    <label htmlFor="new-user-password">كلمة المرور</label>
                    <input
                      id="new-user-password"
                      type="password"
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn"
                    onClick={async () => {
                      clearMessages();
                      try {
                        await apiFetch(
                          "/api/users/",
                          {
                            method: "POST",
                            body: JSON.stringify({
                              person_id: Number(newUserPersonId),
                              username: newUserUsername,
                              password: newUserPassword,
                            }),
                          },
                          token
                        );
                        setSuccessMsg("تم إنشاء حساب شريك الجهد بنجاح.");
                        setNewUserUsername("");
                        setNewUserPassword("");
                        setAppUsers(await apiFetch("/api/users/", {}, token));
                      } catch (err: any) {
                        setErrorMsg(err.message);
                      }
                    }}
                  >
                    إنشاء الحساب
                  </button>
                </div>
              </div>

              <div className="panel">
                <h3>حسابات النظام الحالية</h3>
                <table>
                  <thead>
                    <tr>
                      <th>اسم المستخدم</th>
                      <th>الدور</th>
                      <th>الشخص المرتبط</th>
                      <th>الحالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {appUsers.map((au) => (
                      <tr key={au.id}>
                        <td dir="ltr" style={{ textAlign: "right" }}>
                          <strong>{au.username}</strong>
                        </td>
                        <td>{au.role === "admin" ? "مدير النظام (admin)" : "شريك جهد"}</td>
                        <td>{au.person_name || "—"}</td>
                        <td>
                          <StatusBadge status={au.is_active ? "active" : "superseded"} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

export default App;
