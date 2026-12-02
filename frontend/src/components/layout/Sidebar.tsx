import React from "react";
import { AuthUser } from "../../api";
import { NAV_GROUPS, ScreenKey } from "../../types";

export interface SidebarProps {
  mobileMenuOpen: boolean;
  setMobileMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isAdmin: boolean;
  screen: ScreenKey;
  setScreen: React.Dispatch<React.SetStateAction<ScreenKey>>;
  clearMessages: () => void;
  setSelectedBudget: React.Dispatch<React.SetStateAction<any>>;
  setShowNotifPanel: React.Dispatch<React.SetStateAction<boolean>>;
  onLogout: () => void | Promise<void>;
}

export const Sidebar: React.FC<SidebarProps> = ({
  mobileMenuOpen,
  setMobileMenuOpen,
  isAdmin,
  screen,
  setScreen,
  clearMessages,
  setSelectedBudget,
  setShowNotifPanel,
  onLogout,
}) => {
  return (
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
        <button
          type="button"
          className="sidebar-close-btn"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="إغلاق القائمة"
        >
          ✕
        </button>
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
      </nav>

      <div className="sidebar-footer">
        <button
          type="button"
          className="nav-btn nav-btn-logout"
          onClick={() => {
            void onLogout();
          }}
        >
          تسجيل الخروج
        </button>
      </div>
    </aside>
  );
};
