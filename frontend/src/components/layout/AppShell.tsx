import React from "react";
import { AuthUser } from "../../api";
import { ScreenKey } from "../../types";
import { FiltersProvider } from "../../context/FiltersContext";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { NotificationsPopover } from "./NotificationsPopover";
import { GlobalSearchModal } from "../GlobalSearchModal";
import { ErrorBoundary } from "../ErrorBoundary";

export interface AppShellProps {
  screen: ScreenKey;
  setScreen: React.Dispatch<React.SetStateAction<ScreenKey>>;
  mobileMenuOpen: boolean;
  setMobileMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isAdmin: boolean;
  setSelectedBudget: React.Dispatch<React.SetStateAction<any | null>>;
  setShowNotifPanel: React.Dispatch<React.SetStateAction<boolean>>;
  showNotifPanel: boolean;
  onLogout: () => void;
  globalFyLabel: string;
  setGlobalFyLabel: React.Dispatch<React.SetStateAction<string>>;
  fiscalYears: any[];
  globalSubId: string;
  setGlobalSubId: React.Dispatch<React.SetStateAction<string>>;
  subsidiaries: any[];
  pendingCount: number;
  pendingApprovals: any[];
  user: AuthUser;
  showGlobalSearch: boolean;
  setShowGlobalSearch: React.Dispatch<React.SetStateAction<boolean>>;
  companies: any[];
  participants: any[];
  budgets: any[];
  errorMsg: string;
  successMsg: string;
  clearMessages: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  screen,
  setScreen,
  mobileMenuOpen,
  setMobileMenuOpen,
  isAdmin,
  setSelectedBudget,
  setShowNotifPanel,
  showNotifPanel,
  onLogout,
  globalFyLabel,
  setGlobalFyLabel,
  fiscalYears,
  globalSubId,
  setGlobalSubId,
  subsidiaries,
  pendingCount,
  pendingApprovals,
  user,
  showGlobalSearch,
  setShowGlobalSearch,
  companies,
  participants,
  budgets,
  errorMsg,
  successMsg,
  clearMessages,
  children,
}) => {
  return (
    <FiltersProvider
      value={{
        globalFyLabel,
        setGlobalFyLabel,
        globalSubId,
        setGlobalSubId,
        fiscalYears,
        subsidiaries,
      }}
    >
      <div className="app-shell" dir="rtl">
        <Sidebar
          screen={screen}
          setScreen={setScreen}
          mobileMenuOpen={mobileMenuOpen}
          setMobileMenuOpen={setMobileMenuOpen}
          isAdmin={isAdmin}
          clearMessages={clearMessages}
          setSelectedBudget={setSelectedBudget}
          setShowNotifPanel={setShowNotifPanel}
          onLogout={onLogout}
        />

        <div className="app-main-col">
          <TopBar
            setMobileMenuOpen={setMobileMenuOpen}
            mobileMenuOpen={mobileMenuOpen}
            globalFyLabel={globalFyLabel}
            setGlobalFyLabel={setGlobalFyLabel}
            fiscalYears={fiscalYears}
            globalSubId={globalSubId}
            setGlobalSubId={setGlobalSubId}
            subsidiaries={subsidiaries}
            setShowNotifPanel={setShowNotifPanel}
            pendingCount={pendingCount}
            user={user}
            isAdmin={isAdmin}
            onOpenSearch={() => setShowGlobalSearch(true)}
          />

          <GlobalSearchModal
            open={showGlobalSearch}
            onClose={() => setShowGlobalSearch(false)}
            setScreen={setScreen}
            companies={companies}
            participants={participants}
            budgets={budgets}
          />

          <NotificationsPopover
            showNotifPanel={showNotifPanel}
            setShowNotifPanel={setShowNotifPanel}
            pendingCount={pendingCount}
            pendingApprovals={pendingApprovals}
            setScreen={setScreen}
          />

          <main className="main-content">
            {errorMsg && (
              <div className="alert-error" role="alert">
                <span>{errorMsg}</span>
                <button
                  type="button"
                  onClick={clearMessages}
                  style={{
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    color: "inherit",
                  }}
                >
                  ✕
                </button>
              </div>
            )}
            {successMsg && (
              <div className="alert-success" role="status">
                <span>{successMsg}</span>
                <button
                  type="button"
                  onClick={clearMessages}
                  style={{
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    color: "inherit",
                  }}
                >
                  ✕
                </button>
              </div>
            )}

            <ErrorBoundary>
              <React.Suspense
                fallback={
                  <div className="panel" aria-live="polite">
                    جارٍ تحميل الشاشة…
                  </div>
                }
              >
                {children}
              </React.Suspense>
            </ErrorBoundary>
          </main>
        </div>
      </div>
    </FiltersProvider>
  );
};
