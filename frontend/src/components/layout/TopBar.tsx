import React from "react";
import { AuthUser } from "../../api";
import { FiltersPanel } from "./FiltersPanel";

export interface TopBarProps {
  setMobileMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  mobileMenuOpen: boolean;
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
  mobileMenuOpen,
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
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const anchorRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    if (mobileMenuOpen) setFiltersOpen(false);
  }, [mobileMenuOpen]);

  const selectedFy = fiscalYears.find((fy) => fy.label === globalFyLabel);
  const selectedSub = subsidiaries.find((s) => String(s.id) === globalSubId);
  const summary = `${selectedFy?.label ?? "بلا سنة"} · ${
    selectedSub?.name ?? "عرض المجموعة كاملة"
  }`;

  return (
    <header className="topbar">
      <div className="topbar-start">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-label="فتح القائمة"
        >
          <span aria-hidden="true">☰</span>
          <span className="menu-btn-label">القائمة</span>
        </button>

        <div className="filters-anchor" ref={anchorRef}>
          <button
            ref={triggerRef}
            type="button"
            className="filters-btn"
            aria-expanded={filtersOpen}
            aria-controls="global-filters-panel"
            aria-haspopup="dialog"
            onClick={() => setFiltersOpen((v) => !v)}
          >
            <span className="filters-btn-label">الفلاتر</span>
            <span className="filters-btn-summary">{summary}</span>
            {!globalFyLabel && (
              <span className="filters-warning-dot" aria-hidden="true" />
            )}
          </button>

          <FiltersPanel
            open={filtersOpen}
            onClose={() => setFiltersOpen(false)}
            anchorRef={anchorRef}
            triggerRef={triggerRef}
            fiscalYearLabel={globalFyLabel}
            onFiscalYearChange={setGlobalFyLabel}
            fiscalYears={fiscalYears}
            scopeId={globalSubId}
            onScopeChange={setGlobalSubId}
            subsidiaries={subsidiaries}
          />
        </div>
      </div>

      <div className="topbar-actions">
        <button
          type="button"
          className="notif-trigger-btn"
          onClick={() => {
            setFiltersOpen(false);
            setShowNotifPanel((prev) => !prev);
          }}
          aria-label="معاملات بانتظار الاعتماد"
        >
          <span className="notif-label">بانتظار الاعتماد</span>
          <span className="notif-count-badge">{pendingCount}</span>
        </button>

        <div className="topbar-divider" />

        <div className="user-profile-pill">
          <div className="user-avatar" aria-hidden="true">
            {user.username.slice(0, 1)}
          </div>
          <div className="user-meta">
            <div style={{ fontSize: "0.85rem", fontWeight: 700 }}>
              {user.username}
            </div>
            <div
              style={{
                fontSize: "0.75rem",
                color: "var(--color-on-surface-variant)",
              }}
            >
              {isAdmin ? "مدير النظام" : "شريك جهد"}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
