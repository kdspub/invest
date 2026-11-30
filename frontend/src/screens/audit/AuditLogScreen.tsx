import React from "react";
import {
  auditSearchHaystack,
  translateAction,
  translateObjectType,
} from "../../i18n/technicalLabels";
import { formatDate } from "../../utils/format";
import { DataTable } from "../../components/DataTable";

export interface AuditLogScreenProps {
  auditFilterSearch: string;
  setAuditFilterSearch: React.Dispatch<React.SetStateAction<string>>;
  auditFilterObject: string;
  setAuditFilterObject: React.Dispatch<React.SetStateAction<string>>;
  auditLogs: any[];
  selectedAuditDiff: any | null;
  setSelectedAuditDiff: React.Dispatch<React.SetStateAction<any | null>>;
  auditPage: number;
  setAuditPage: React.Dispatch<React.SetStateAction<number>>;
}

export const AuditLogScreen: React.FC<AuditLogScreenProps> = ({
  auditFilterSearch,
  setAuditFilterSearch,
  auditFilterObject,
  setAuditFilterObject,
  auditLogs,
  selectedAuditDiff,
  setSelectedAuditDiff,
  auditPage,
  setAuditPage,
}) => {
  const pageSize = 25;
  const visibleLogs = auditLogs.filter((log) => {
    if (auditFilterObject && log.object_type !== auditFilterObject) return false;
    if (!auditFilterSearch.trim()) return true;
    const q = auditFilterSearch.trim().toLowerCase();
    return auditSearchHaystack(log).includes(q);
  });

  return (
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
                          {translateObjectType(ot)}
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
                      عارض مقارنة التغييرات: {translateAction(selectedAuditDiff.action)} —{" "}
                      {translateObjectType(selectedAuditDiff.object_type)} #{selectedAuditDiff.object_id}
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
                <DataTable
                  caption="سجل العمليات الموثّقة"
                  colSpan={8}
                  isEmpty={visibleLogs.length === 0}
                  emptyMessage="لا توجد عمليات مطابقة للفلاتر المحددة."
                  head={
                    <>
                      <th>التوقيت</th>
                      <th>الفاعل</th>
                      <th>العملية</th>
                      <th>الكائن</th>
                      <th>السبب</th>
                      <th>مرجع القرار</th>
                      <th>تاريخ السريان</th>
                      <th>المقارنة</th>
                    </>
                  }
                >
                    {(() => {
                      const paged = visibleLogs.slice(
                        (auditPage - 1) * pageSize,
                        auditPage * pageSize
                      );
                      return paged.map((log) => (
                        <tr key={log.id}>
                          <td>{log.at?.slice(0, 19)}</td>
                          <td>
                            <strong>{log.actor}</strong>
                          </td>
                          <td>
                            <span className="badge badge-draft">{translateAction(log.action)}</span>
                          </td>
                          <td>
                            {translateObjectType(log.object_type)} #{log.object_id}
                          </td>
                          <td>{log.reason}</td>
                          <td>{log.decision_ref || "—"}</td>
                          <td>{formatDate(log.effective_on)}</td>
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
                </DataTable>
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
                    disabled={auditPage * pageSize >= visibleLogs.length}
                    onClick={() => setAuditPage((p) => p + 1)}
                  >
                    التالي
                  </button>
                </div>
              </div>
            </div>
  );
};
