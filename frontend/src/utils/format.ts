/**
 * A1 — one place for how amounts and dates look and how dates are typed.
 *
 * Amounts are shown with Latin digits, a thousands separator and exactly two
 * decimals (UI.md/GLOSSARY.md), dates as day/month/year, and the API always
 * receives (and stores) ISO `yyyy-mm-dd` strings: formatting is display only.
 */

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2 && isLeapYear(year)) return 29;
  return MONTH_DAYS[month - 1] ?? 0;
}

/** Validates a calendar date, e.g. 31/02 is rejected. */
export function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (month < 1 || month > 12 || day < 1) return false;
  return day <= daysInMonth(year, month);
}

const pad2 = (value: number): string => String(value).padStart(2, "0");

/** `2026-03-02` → `02/03/2026` (day first, never month first). */
export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/** Same as `formatDate` but keeps an empty value empty (inputs, optional cells). */
export function formatDateOrEmpty(value: string | null | undefined): string {
  return value ? formatDate(value) : "";
}

export interface DateTextResult {
  /** ISO value to send to the API, or "" when the text is not a date yet. */
  iso: string;
  /** True once the text is a full date (valid or not). */
  complete: boolean;
  /** True when the text is a full but impossible date. */
  invalid: boolean;
  /** The text rendered back into the input (day/month/year). */
  display: string;
}

/**
 * Reads what the user typed. Day comes first: `02/03/2026` is 2 March, never
 * February 3, and `31/02/2026` is invalid instead of silently becoming 3 March.
 * An ISO value pasted into the field is accepted as-is.
 */
export function parseDateText(raw: string): DateTextResult {
  const text = raw.trim();
  if (!text) return { iso: "", complete: false, invalid: false, display: "" };

  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return { iso: "", complete: true, invalid: true, display: text };
    }
    const iso = `${year}-${pad2(month)}-${pad2(day)}`;
    return { iso, complete: true, invalid: false, display: formatDate(iso) };
  }

  const parts = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text);
  if (!parts) {
    return { iso: "", complete: false, invalid: false, display: text };
  }
  const day = Number(parts[1]);
  const month = Number(parts[2]);
  const year = Number(parts[3]);
  if (!isValidCalendarDate(year, month, day)) {
    return { iso: "", complete: true, invalid: true, display: text };
  }
  const iso = `${year}-${pad2(month)}-${pad2(day)}`;
  return { iso, complete: true, invalid: false, display: formatDate(iso) };
}

/** Amount without the currency, for compact table cells. */
export function formatNumber(value: string | number | null | undefined): string {
  const num = typeof value === "number" ? value : Number(value ?? 0);
  if (Number.isNaN(num)) return "0.00";
  return num.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Amount in Algerian dinars, the only currency the system reports. */
export function formatDzd(value: string | number | null | undefined): string {
  return `${formatNumber(value)} د.ج`;
}

/** A stored fraction (0.026) as a percentage (2.60%). */
export function formatFractionPercent(value: string | number | null | undefined): string {
  const num = typeof value === "number" ? value : Number(value ?? 0);
  if (Number.isNaN(num)) return "0.00%";
  return `${(num * 100).toFixed(2)}%`;
}
