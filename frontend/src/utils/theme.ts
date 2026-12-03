export type ThemePreference = "auto" | "light" | "dark";

const THEME_STORAGE_KEY = "kds_theme";

export function getStoredTheme(): ThemePreference {
  try {
    const val = window.localStorage?.getItem(THEME_STORAGE_KEY);
    if (val === "light" || val === "dark" || val === "auto") return val;
  } catch {
    // ignore storage errors in restricted contexts
  }
  return "auto";
}

export function resolveEffectiveTheme(pref: ThemePreference): "light" | "dark" {
  if (pref === "light" || pref === "dark") return pref;
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return "light";
}

export function applyTheme(pref: ThemePreference, persist = false): void {
  if (typeof document === "undefined") return;
  const effective = resolveEffectiveTheme(pref);
  document.documentElement.dataset.theme = effective;
  if (!persist) return;
  try {
    window.localStorage?.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // ignore storage errors
  }
}

export function nextThemePreference(current: ThemePreference): ThemePreference {
  if (current === "auto") return "light";
  if (current === "light") return "dark";
  return "auto";
}

export function themeLabel(pref: ThemePreference): string {
  if (pref === "light") return "فاتح";
  if (pref === "dark") return "داكن";
  return "تلقائي";
}
