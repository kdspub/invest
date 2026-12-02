import React from "react";
import { apiFetch } from "../../api";
import { SubmitGuard } from "../../hooks/useSubmitGuard";
import { formatRuleValue, translateRuleKey } from "../../i18n/technicalLabels";
import { DateField } from "../../components/DateField";
import { formatDate } from "../../utils/format";
import { DataTable } from "../../components/DataTable";
import { SubmitReason } from "../../components/SharedComponents";

export interface AdminSettingsScreenProps {
  guard: SubmitGuard;
  token: string | null;
  settingsList: any[];
  setSettingsList: React.Dispatch<React.SetStateAction<any[]>>;
  ruleKey: string;
  setRuleKey: React.Dispatch<React.SetStateAction<string>>;
  ruleVal: string;
  setRuleVal: React.Dispatch<React.SetStateAction<string>>;
  ruleDate: string;
  setRuleDate: React.Dispatch<React.SetStateAction<string>>;
  clearMessages: () => void;
  setSuccessMsg: React.Dispatch<React.SetStateAction<string>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string>>;
}

export const AdminSettingsScreen: React.FC<AdminSettingsScreenProps> = ({
  guard,
  token,
  settingsList,
  setSettingsList,
  ruleKey,
  setRuleKey,
  ruleVal,
  setRuleVal,
  ruleDate,
  setRuleDate,
  clearMessages,
  setSuccessMsg,
  setErrorMsg,
}) => {
  return (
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
                  <DateField
                    id="rule-date"
                    label="تاريخ السريان"
                    value={ruleDate}
                    onChange={setRuleDate}
                  />
                  <button
                    type="button"
                    className="btn"
                    disabled={!ruleDate || guard.isBusy("settings-create")}
                    aria-describedby="settings-save-reason"
                    onClick={() =>
                      guard.run("settings-create", async () => {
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
                      })
                    }
                  >
                    إصدار جديد
                  </button>
                </div>
                <SubmitReason
                  id="settings-save-reason"
                  reasons={ruleDate ? [] : ["أدخل تاريخ السريان."]}
                />
              </div>

              <div className="panel">
                <h3>سجل إصدارات الإعدادات</h3>
                <DataTable caption="إصدارات قواعد الإعدادات" head={<>
                      <th>المفتاح</th>
                      <th>القيمة</th>
                      <th>الإصدار</th>
                      <th>تاريخ السريان</th>

                  </>} colSpan={4}>
                    {settingsList.map((s) => (
                      <tr key={s.id}>
                        <td>
                          <strong>{translateRuleKey(s.key)}</strong>
                        </td>
                        <td>{formatRuleValue(s.value)}</td>
                        <td>{s.version}</td>
                        <td>{formatDate(s.effective_from)}</td>
                      </tr>
                    ))}

                </DataTable>
              </div>
            </div>
  );
};
