/**
 * Default values derived from the selected fiscal year.
 *
 * The owner ruling is: keep the existing month/day and swap only the year;
 * decision refs keep their Arabic base name and gain the selected year as a suffix.
 * No calendar year is written as a literal in these defaults.
 */

export const FISCAL_DATE_MONTH_DAY = {
  compFounded: "01-01",
  splitDate: "01-01",
  partStart: "01-01",
  rebalanceDate: "01-01",
  capDate: "01-01",
  allocModalDate: "01-01",
  reallocDate: "02-01",
  payDate: "02-01",
  loanDate: "03-01",
  repayDate: "06-01",
  assetDate: "01-01",
  zakatAdvDate: "06-15",
  ruleDate: "01-01",
} as const;

export const FISCAL_REF_BASES = {
  splitRef: "قرار-تقسيم",
  rebalanceRef: "قرار-جهد",
  capRef: "قرار-رأس-مال",
  allocModalRef: "قرار-تخصيص-أم",
  reallocRef: "قرار-تخصيص",
} as const;

export type FiscalDateField = keyof typeof FISCAL_DATE_MONTH_DAY;
export type FiscalRefField = keyof typeof FISCAL_REF_BASES;

export const fiscalYearFromLabel = (label: string): string =>
  label.match(/\d{4}/)?.[0] ?? "";

export const fiscalDateDefault = (year: string, field: FiscalDateField): string =>
  /^\d{4}$/.test(year) ? `${year}-${FISCAL_DATE_MONTH_DAY[field]}` : "";

export const fiscalRefDefault = (year: string, field: FiscalRefField): string =>
  /^\d{4}$/.test(year) ? `${FISCAL_REF_BASES[field]}-${year}` : "";

export const nextFiscalYear = (year: string): string =>
  /^\d{4}$/.test(year) ? String(Number(year) + 1) : "";
