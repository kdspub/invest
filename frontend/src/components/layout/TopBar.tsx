import React from "react";
import { AuthUser } from "../../api";

export interface TopBarProps {
  setMobileMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  globalFyLabel: string;
  setGlobalFyLabel: React.Dispatch<React.SetStateAction<string>>;
  fiscalYears: any[];
  globalSubId: string;
  setGlobalSubId: React.Dispatch<React.SetStateAction<string>>;
  subsidiaries: any[];
  setShowNotifPanel: React.Dispatch<React.SetStateAction<boolean>>;
  pendingCount: number;
  user: AuthUser;
  isAdmin: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  setMobileMenuOpen,
  globalFyLabel,
  setGlobalFyLabel,
  fiscalYears,
  globalSubId,
  setGlobalSubId,
  subsidiaries,
  setShowNotifPanel,
  pendingCount,
  user,
  isAdmin,
}) => {
  return (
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
            {fiscalYears.length === 0 ? (
              <option value="">لا توجد سنة تجارية</option>
            ) : (
              <>
                {!globalFyLabel && (
                  <option value="">السنة الحالية غير موجودة — اختر سنة</option>
                )}
                {fiscalYears.map((fy) => (
                  <option key={fy.id} value={fy.label}>
                    {fy.label}
                  </option>
                ))}
              </>
            )}
          </select>
          {!globalFyLabel && (
            <div className="alert-info" style={{ marginTop: "0.35rem" }}>
              {fiscalYears.length === 0
                ? "لا توجد سنوات تجارية؛ لن يُنشأ شيء تلقائياً. أضف سنة من إدارة النظام."
                : "السنة الحالية غير موجودة ضمن السنوات التجارية. اختر سنة يدوياً، ولن يُنشأ شيء تلقائياً."}
            </div>
          )}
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
  );
};
