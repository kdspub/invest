import React from "react";
import { AuthUser } from "../../api";
import { FiltersPanel } from "./FiltersPanel";
import {
  applyTheme,
  nextThemePreference,
  themeLabel,
  ThemePreference,
} from "../../utils/theme";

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
  onOpenSearch?: () => void;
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
  onOpenSearch,
}) => {
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [themePref, setThemePref] = React.useState<ThemePreference>("auto");
  const anchorRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    if (mobileMenuOpen) setFiltersOpen(false);
  }, [mobileMenuOpen]);

  const selectedFy = fiscalYears.find((fy) => fy.label === globalFyLabel);
  const selectedSub = subsidiaries.find((s) => String(s.id) === globalSubId);
  const summary = `${selectedFy?.label ?? "اختر السنة"} · ${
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
        {onOpenSearch && (
          <button
            type="button"
            className="topbar-search-box"
            onClick={onOpenSearch}
            aria-label="البحث الشامل (Ctrl+K)"
            title="البحث الشامل (Ctrl+K)"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <span className="topbar-search-placeholder">بحث شامل…</span>
            <kbd className="topbar-search-kbd">Ctrl K</kbd>
          </button>
        )}

        <button
          type="button"
          className="theme-toggle-btn"
          onClick={() =>
            setThemePref((prev) => {
              const next = nextThemePreference(prev);
              applyTheme(next, true);
              return next;
            })
          }
          aria-label={`تبديل المظهر (الحالي: ${themeLabel(themePref)})`}
          title={`المظهر: ${themeLabel(themePref)}`}
        >
          {themePref === "dark" ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          ) : themePref === "light" ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 3v18" />
            </svg>
          )}
          <span className="theme-toggle-label">{themeLabel(themePref)}</span>
        </button>

        <button
          type="button"
          className="notif-trigger-btn"
          onClick={() => {
            setFiltersOpen(false);
            setShowNotifPanel((prev) => !prev);
          }}
          aria-label="معاملات بانتظار الاعتماد"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.73 21a2 2 0 0 1-3.46 0" />
          </svg>
          <span className="notif-label">بانتظار الاعتماد</span>
          <span className={`notif-count-badge ${pendingCount > 0 ? "has-pending" : ""}`}>
            {pendingCount}
          </span>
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
