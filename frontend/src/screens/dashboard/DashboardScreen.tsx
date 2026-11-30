import React from "react";
import {
  formatDzd,
  formatRatioPercent,
  StatusBadge,
} from "../../components/SharedComponents";
import { ScreenKey } from "../../types";
import { DataTable } from "../../components/DataTable";
import { formatDate } from "../../utils/format";

export interface DashboardScreenProps {
  loading?: boolean;
  globalFyLabel: string;
  dashboard: any;
  subsidiaries: any[];
  setNewBudgetSubId: React.Dispatch<React.SetStateAction<string>>;
  setScreen: React.Dispatch<React.SetStateAction<ScreenKey>>;
  showConsistencyDetails: boolean;
  setShowConsistencyDetails: React.Dispatch<React.SetStateAction<boolean>>;
}

export const DashboardScreen: React.FC<DashboardScreenProps> = ({
  loading = false,
  globalFyLabel,
  dashboard,
  subsidiaries,
  setNewBudgetSubId,
  setScreen,
  showConsistencyDetails,
  setShowConsistencyDetails,
}) => {
  return (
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
        <DataTable
          caption="نتائج الشركات الفرعية"
          colSpan={5}
          loading={loading}
          isEmpty={(dashboard?.company_results ?? []).length === 0}
          emptyMessage="لا توجد نتائج معتمدة بعد."
          head={
            <>
              <th>الشركة الفرعية</th>
              <th>السنة التجارية</th>
              <th>النتيجة قبل خصم المنح</th>
              <th>المنح</th>
              <th>النتيجة الصافية</th>
            </>
          }
        >
            {(dashboard?.company_results ?? []).map((r: any) => (
              <tr key={r.id}>
                <td>{r.subsidiary_name}</td>
                <td>{r.fiscal_year}</td>
                <td>{formatDzd(r.result_before_grants)}</td>
                <td>{formatDzd(r.grants_total)}</td>
                <td>{formatDzd(r.net_result)}</td>
              </tr>
            ))}
        </DataTable>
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
          <DataTable
            caption="أحدث الحركات الرأسمالية"
            colSpan={4}
            loading={loading}
            isEmpty={(dashboard?.recent_capital_operations ?? []).length === 0}
            emptyMessage="لا توجد حركات رأسمالية بعد."
            head={
              <>
                <th>التاريخ</th>
                <th>نوع العملية</th>
                <th>مرجع القرار</th>
                <th>البيان</th>
              </>
            }
          >
              {(dashboard?.recent_capital_operations ?? []).map((op: any) => (
                <tr key={op.id}>
                  <td>{formatDate(op.effective_on)}</td>
                  <td>{op.kind}</td>
                  <td>{op.decision_ref || "—"}</td>
                  <td>{op.note || "—"}</td>
                </tr>
              ))}
          </DataTable>
        </div>

        <div className="panel">
          <h3>ملخص السلف القائمة بين الشركات</h3>
          <DataTable
            caption="ملخص السلف القائمة بين الشركات"
            colSpan={4}
            loading={loading}
            isEmpty={(dashboard?.active_loans ?? []).length === 0}
            emptyMessage="لا توجد سلف قائمة."
            head={
              <>
                <th>الممولة</th>
                <th>المستفيدة</th>
                <th>المبلغ</th>
                <th>الرصيد القائم</th>
              </>
            }
          >
              {(dashboard?.active_loans ?? []).map((ln: any) => (
                <tr key={ln.id}>
                  <td>{ln.lender_name}</td>
                  <td>{ln.borrower_name}</td>
                  <td>{formatDzd(ln.amount)}</td>
                  <td>{formatDzd(ln.remaining)}</td>
                </tr>
              ))}
          </DataTable>
        </div>
      </div>

      {/* 6 Periodic Consistency Checks (Collapsible Summary) */}
      <div className="panel">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
          <h3 style={{ margin: 0 }}>
            حالة فحوصات الاتساق الدورية:{" "}
            {(() => {
              const checks = dashboard?.consistency_checks ?? [];
              const passed = checks.filter((c: any) => c.passed === true).length;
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
          <DataTable
            caption="تفاصيل فحوصات الاتساق"
            colSpan={3}
            isEmpty={(dashboard?.consistency_checks ?? []).length === 0}
            emptyMessage="لا تتوفر تفاصيل الفحوصات."
            head={
              <>
                <th>الفحص المحاسبي</th>
                <th>الحالة</th>
                <th>التفاصيل</th>
              </>
            }
          >
            {(dashboard?.consistency_checks ?? []).map((chk: any) => (
              <tr key={chk.command}>
                <td>{chk.title_ar}</td>
                <td>
                  <StatusBadge status={chk.passed ? "approved" : "draft_incomplete"} />
                </td>
                <td>{chk.message}</td>
              </tr>
            ))}
          </DataTable>
        )}
      </div>
    </div>
  );
};
