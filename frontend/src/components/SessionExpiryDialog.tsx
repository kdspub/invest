/**
 * Session-expiry sign-in dialog.
 *
 * It sits above the page without unmounting it, so whatever the user was
 * writing stays exactly where it is. Nothing is stored on the device and the
 * failed request is never replayed: after signing in again the user decides
 * when to press the button.
 */
import React, { useEffect, useRef } from "react";
import { SubmitGuard } from "../hooks/useSubmitGuard";

export interface SessionExpiryDialogProps {
  guard: SubmitGuard;
  usernameInput: string;
  setUsernameInput: React.Dispatch<React.SetStateAction<string>>;
  passwordInput: string;
  setPasswordInput: React.Dispatch<React.SetStateAction<string>>;
  onSubmit: (event: React.FormEvent) => void | Promise<void>;
  errorMsg: string;
  onLogout: () => void | Promise<void>;
}

export const SessionExpiryDialog: React.FC<SessionExpiryDialogProps> = ({
  guard,
  usernameInput,
  setUsernameInput,
  passwordInput,
  setPasswordInput,
  onSubmit,
  errorMsg,
  onLogout,
}) => {
  const passwordRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    passwordRef.current?.focus();
  }, []);

  return (
    <div className="session-overlay" data-testid="session-expiry-overlay">
      <div
        className="session-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="session-expiry-title"
      >
        <h2 id="session-expiry-title" className="session-dialog-title">
          انتهت جلسة العمل
        </h2>
        <p className="session-dialog-text">
          لم يُرسل ما كتبته إلى الخادم ولم يُحفظ على هذا الجهاز. أدخل كلمة المرور لمواصلة
          العمل، وسيبقى كل ما كتبته في هذه الصفحة كما هو.
        </p>
        {errorMsg && (
          <div className="alert-error" role="alert">
            {errorMsg}
          </div>
        )}
        <form onSubmit={(event) => void onSubmit(event)}>
          <div className="form-field">
            <label htmlFor="session-username">اسم المستخدم</label>
            <input
              id="session-username"
              type="text"
              autoComplete="username"
              value={usernameInput}
              onChange={(event) => setUsernameInput(event.target.value)}
              disabled={guard.isBusy("re-login")}
            />
          </div>
          <div className="form-field">
            <label htmlFor="session-password">كلمة المرور</label>
            <input
              id="session-password"
              ref={passwordRef}
              type="password"
              autoComplete="current-password"
              value={passwordInput}
              onChange={(event) => setPasswordInput(event.target.value)}
              disabled={guard.isBusy("re-login")}
            />
          </div>
          <p className="session-dialog-note">
            لمتابعة العمل بنفس المستخدم تبقى البيانات كما هي، وإذا دخل مستخدم آخر تُمسح بيانات
            الصفحة كلها.
          </p>
          <div className="form-row">
            <button type="submit" className="btn btn-primary" disabled={guard.isBusy("re-login")}>
              متابعة العمل
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void onLogout()}
              disabled={guard.isBusy("re-login")}
            >
              الخروج من الدخول
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
