import React from "react";
import { apiFetch } from "../../api";
import { SubmitGuard } from "../../hooks/useSubmitGuard";
import { formatDzd, StatusBadge } from "../../components/SharedComponents";
import { DataTable } from "../../components/DataTable";

export interface DistributionsScreenProps {
  guard: SubmitGuard;
  pnlTab: "all" | "profit" | "loss";
  setPnlTab: React.Dispatch<React.SetStateAction<"all" | "profit" | "loss">>;
  isAdmin: boolean;
  budgets: any[];
  clearMessages: () => void;
  token: string | null;
  setSuccessMsg: React.Dispatch<React.SetStateAction<string>>;
  setDistributions: React.Dispatch<React.SetStateAction<any[]>>;
  setEntitlements: React.Dispatch<React.SetStateAction<any[]>>;
  setPayEntId: React.Dispatch<React.SetStateAction<string>>;
  setChoiceEntId: React.Dispatch<React.SetStateAction<string>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string>>;
  distributions: any[];
}

export const DistributionsScreen: React.FC<DistributionsScreenProps> = ({
  guard,
  pnlTab,
  setPnlTab,
  isAdmin,
  budgets,
  clearMessages,
  token,
  setSuccessMsg,
  setDistributions,
  setEntitlements,
  setPayEntId,
  setChoiceEntId,
  setErrorMsg,
  distributions,
}) => {
  const approvedBudgets = budgets.filter((b) => b.status === "approved");
  const hasApprovedBudget = approvedBudgets.length > 0;
  const hasAnyDist = distributions.length > 0;
  const hasApprovedDist = distributions.some((d) => d.status === "approved");

  const step1 = hasApprovedBudget || hasApprovedDist ? "done" : "current";
  const step2 = hasAnyDist ? "done" : hasApprovedBudget ? "current" : "";
  const step3 = hasApprovedDist ? "done" : hasAnyDist ? "current" : "";
  const step4 = hasApprovedDist ? "done" : hasAnyDist ? "current" : "";
  const step5 = hasApprovedDist ? "done" : "";
  const step6 = hasApprovedDist ? "current" : "";

  const stepIcon = (st: string) =>
    st === "done" ? "✓" : st === "current" ? "●" : "○";

  return (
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
          <li className={`stepper-item ${step1}`}>{stepIcon(step1)} 1. اعتماد النتيجة</li>
          <li className={`stepper-item ${step2}`}>{stepIcon(step2)} 2. إعداد التوزيع</li>
          <li className={`stepper-item ${step3}`}>{stepIcon(step3)} 3. مراجعة الحساب</li>
          <li className={`stepper-item ${step4}`}>{stepIcon(step4)} 4. اعتماد التوزيع</li>
          <li className={`stepper-item ${step5}`}>{stepIcon(step5)} 5. إنشاء الاستحقاق</li>
          <li className={`stepper-item ${step6}`}>{stepIcon(step6)} 6. المدفوعات والتسويات</li>
        </ol>
      </div>

      {isAdmin && (
        <div className="panel">
          <h3>اعتماد توزيع نتيجة ميزانية معتمدة</h3>
          {approvedBudgets.length === 0 ? (
            <div className="alert-info" style={{ marginBottom: 0 }}>
              لا توجد ميزانيات معتمدة بانتظار التوزيع حالياً — اعتمد ميزانية من شاشة الميزانيات أولاً.
            </div>
          ) : (
            <div className="form-row">
              {approvedBudgets.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className="btn btn-success"
                  disabled={guard.isBusy(`distribution-approve-${b.id}`)}
                  onClick={() =>
                    guard.run(`distribution-approve-${b.id}`, async () => {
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
                    })
                  }
                >
                  اعتماد توزيع {b.subsidiary_name} ({b.fiscal_year})
                </button>
              ))}
            </div>
          )}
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

              <DataTable caption="بنود التوزيع" head={<>
                    <th>الشريك</th>
                    <th>العنصر</th>
                    <th>النصيب (د.ج)</th>

                </>} colSpan={3}>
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

              </DataTable>
            </div>
          );
        })}
    </div>
  );
};
