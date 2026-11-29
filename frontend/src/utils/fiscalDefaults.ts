/**
 * Fiscal-year helpers for the Arabic UI.
 *
 * The owner ruling is: open on the fiscal year containing today (when it exists),
 * leave every operation date empty until the user types it, and keep decision refs
 * automatic but editable. Automatic refs follow the year of the typed date; when
 * no date has been typed they follow the selected fiscal year.
 */

export const FISCAL_REF_BASES = {
  splitRef: "قرار-تقسيم",
  rebalanceRef: "قرار-جهد",
  capRef: "قرار-رأس-مال",
  allocModalRef: "قرار-تخصيص-أم",
  reallocRef: "قرار-تخصيص",
} as const;

export const FISCAL_DATE_FIELDS = [
  "compFounded",
  "splitDate",
  "partStart",
  "rebalanceDate",
  "capDate",
  "allocModalDate",
  "reallocDate",
  "payDate",
  "loanDate",
  "repayDate",
  "assetDate",
  "zakatAdvDate",
  "ruleDate",
] as const;

export type FiscalRefField = keyof typeof FISCAL_REF_BASES;
export type FiscalDateField = (typeof FISCAL_DATE_FIELDS)[number];

export interface FiscalYearOption {
  id?: number | string;
  label?: number | string;
  start_date?: string;
  end_date?: string;
}

export const fiscalYearFromLabel = (label: string): string =>
  label.match(/\d{4}/)?.[0] ?? "";

export const yearFromDate = (date: string): string =>
  /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.slice(0, 4) : "";

export const fiscalRefDefault = (year: string, field: FiscalRefField): string =>
  /^\d{4}$/.test(year) ? `${FISCAL_REF_BASES[field]}-${year}` : "";

export const nextFiscalYear = (year: string): string =>
  /^\d{4}$/.test(year) ? String(Number(year) + 1) : "";

const localToday = (): string => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
};

/**
 * Selects the fiscal year that contains `today`. If the API only supplies labels,
 * the label matching today's year is used. Missing years stay unselected; nothing
 * is created here.
 */
export const currentFiscalYearLabel = (
  years: FiscalYearOption[],
  today: string = localToday()
): string => {
  const datedMatch = years.find(
    (year) =>
      Boolean(year.start_date) &&
      Boolean(year.end_date) &&
      today >= year.start_date! &&
      today <= year.end_date!
  );
  if (datedMatch) return String(datedMatch.label ?? "");

  const todayYear = yearFromDate(today);
  if (!todayYear) return "";
  const labelMatch = years.find(
    (year) => fiscalYearFromLabel(String(year.label ?? "")) === todayYear
  );
  return labelMatch ? String(labelMatch.label ?? "") : "";
};
