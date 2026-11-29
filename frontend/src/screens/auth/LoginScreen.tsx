import React from "react";
import { SubmitGuard } from "../../hooks/useSubmitGuard";

export interface LoginScreenProps {
  guard: SubmitGuard;
  errorMsg: string;
  handleLogin: (e: React.FormEvent) => Promise<void>;
  usernameInput: string;
  setUsernameInput: React.Dispatch<React.SetStateAction<string>>;
  passwordInput: string;
  setPasswordInput: React.Dispatch<React.SetStateAction<string>>;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  guard,
  errorMsg,
  handleLogin,
  usernameInput,
  setUsernameInput,
  passwordInput,
  setPasswordInput,
}) => {
  return (
    <div className="main-content" style={{ maxWidth: "460px", margin: "4.5rem auto" }}>
      <div
        className="parent-hero-card"
        style={{ marginBottom: "1rem", justifyContent: "center", textAlign: "center" }}
      >
        <div>
          <h3>النظام المالي المجمّع — مجموعة الشركات</h3>
          <div style={{ fontSize: "0.84rem", color: "#d6e3ff", marginTop: "0.25rem" }}>
            إدارة الشركة الأم الحاضنة لرأس المال والشركات الفرعية والميزانيات والزكاة
          </div>
        </div>
      </div>
      <div className="panel">
        <h2>تسجيل الدخول — نظام مجموعة الشركات</h2>
        {errorMsg && <div className="alert-error">{errorMsg}</div>}
        <form onSubmit={handleLogin}>
          <div className="form-field" style={{ marginBottom: "1rem" }}>
            <label htmlFor="login-username">اسم المستخدم</label>
            <input
              id="login-username"
              type="text"
              dir="ltr"
              value={usernameInput}
              onChange={(e) => setUsernameInput(e.target.value)}
              required
            />
          </div>
          <div className="form-field" style={{ marginBottom: "1.25rem" }}>
            <label htmlFor="login-password">كلمة المرور</label>
            <input
              id="login-password"
              type="password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              required
            />
          </div>
          <button
            type="submit"
            className="btn"
            style={{ width: "100%" }}
            disabled={guard.isBusy("login")}
          >
            دخول إلى النظام
          </button>
        </form>
      </div>
    </div>
  );
};
