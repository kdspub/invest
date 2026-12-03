import React, { useState } from "react";
import { apiFetch } from "../../api";
import { SubmitGuard } from "../../hooks/useSubmitGuard";
import { formatDate } from "../../utils/format";
import { DataTable } from "../../components/DataTable";
import { FieldError } from "../../components/SharedComponents";

export interface AdminImportScreenProps {
  guard: SubmitGuard;
  token: string | null;
  fiscalYears: any[];
  newFyYear: string;
  setNewFyYear: React.Dispatch<React.SetStateAction<string>>;
  importJsonText: string;
  setImportJsonText: React.Dispatch<React.SetStateAction<string>>;
  clearMessages: () => void;
  setSuccessMsg: React.Dispatch<React.SetStateAction<string>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string>>;
  loadCommonData: (activeToken: string | null) => Promise<void>;
}

export const AdminImportScreen: React.FC<AdminImportScreenProps> = ({
  guard,
  token,
  fiscalYears,
  newFyYear,
  setNewFyYear,
  importJsonText,
  setImportJsonText,
  clearMessages,
  setSuccessMsg,
  setErrorMsg,
  loadCommonData,
}) => {
  const [jsonError, setJsonError] = useState("");
  return (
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
                    disabled={guard.isBusy("fiscal-year-create")}
                    onClick={() =>
                      guard.run("fiscal-year-create", async () => {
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
                      })
                    }
                  >
                    فتح سنة تجارية
                  </button>
                </div>

                <DataTable
                  caption="السنوات التجارية"
                  isEmpty={fiscalYears.length === 0}
                  emptyMessage="لا توجد سنوات تجارية مسجلة بعد."
                  head={<>
                      <th>السنة التجارية</th>
                      <th>تاريخ البداية</th>
                      <th>تاريخ النهاية</th>
                      <th>عدد أيام السنة</th>

                  </>} colSpan={4}>
                    {fiscalYears.map((fy) => (
                      <tr key={fy.id}>
                        <td>
                          <strong>{fy.label}</strong>
                        </td>
                        <td>{formatDate(fy.start_date)}</td>
                        <td>{formatDate(fy.end_date)}</td>
                        <td>{fy.days_count} يوم</td>
                      </tr>
                    ))}

                </DataTable>
              </div>

              {/* Migration Import Batch */}
              <div className="panel">
                <h3>استيراد دفعة الترحيل الافتتاحية (1 جانفي 2026)</h3>
                <div className="form-field" style={{ marginBottom: "0.75rem" }}>
                  <label htmlFor="import-file">رفع ملف JSON من الجهاز (اختياري)</label>
                  <input
                    id="import-file"
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === "string") {
                          setImportJsonText(reader.result);
                          setJsonError("");
                        }
                      };
                      reader.readAsText(file);
                    }}
                  />
                </div>
                <div className="form-field" style={{ marginBottom: "0.75rem" }}>
                  <label htmlFor="import-json">بيانات دفعة الترحيل (JSON)</label>
                  <textarea
                    id="import-json"
                    dir="ltr"
                    rows={6}
                    placeholder="أدخل بيانات الدفعة بصيغة JSON أو ارفع ملفاً أعلاه..."
                    value={importJsonText}
                    aria-invalid={jsonError ? true : undefined}
                    aria-describedby={jsonError ? "import-json-error" : undefined}
                    className={jsonError ? "input-invalid" : undefined}
                    onChange={(e) => {
                      setImportJsonText(e.target.value);
                      setJsonError("");
                    }}
                  />
                  {jsonError && <FieldError id="import-json-error">{jsonError}</FieldError>}
                </div>
                {importJsonText.trim() && (() => {
                  try {
                    const preview = JSON.parse(importJsonText);
                    const keysCount = typeof preview === "object" && preview !== null ? Object.keys(preview).length : 0;
                    return (
                      <div className="alert-info" style={{ marginBottom: "0.75rem" }}>
                        معاينة الدفعة: ملف JSON صالح ({keysCount} أقسام رئيسية
                        {Array.isArray(preview?.subsidiaries) ? ` · ${preview.subsidiaries.length} فرعيات` : ""}
                        {Array.isArray(preview?.participants) ? ` · ${preview.participants.length} مشاركين` : ""}
                        {Array.isArray(preview?.capital_movements) ? ` · ${preview.capital_movements.length} حركات رأسمالية` : ""}
                        ).
                      </div>
                    );
                  } catch {
                    return null;
                  }
                })()}
                <button
                  type="button"
                  className="btn"
                  disabled={guard.isBusy("import-run")}
                  onClick={() =>
                    guard.run("import-run", async () => {
                    clearMessages();
                    let parsed: any;
                    try {
                      parsed = JSON.parse(importJsonText);
                    } catch {
                      setJsonError("صيغة ملف JSON غير صالحة. يرجى التحقق من الأقواس والفواصل.");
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
                    })
                  }
                >
                  تنفيذ الاستيراد المتوازن
                </button>
              </div>
            </div>
  );
};
