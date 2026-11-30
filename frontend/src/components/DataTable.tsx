/**
 * A4 — one data table for the whole app.
 *
 * It owns the scroll container (so a wide table never breaks the page on a
 * phone), the header row, and the three states every list needs: loading,
 * error with retry, and empty. The body rows stay plain `<tr>` markup owned by
 * the screen, so existing cells, badges and test ids keep working.
 */
import React from "react";

export interface DataTableProps {
  /** Arabic table caption, also used as the accessible name of the region. */
  caption: string;
  /** Header cells (`<th>` elements). */
  head: React.ReactNode;
  /** Body rows (`<tr>` elements). */
  children: React.ReactNode;
  /** Number of columns, used by the state rows. */
  colSpan: number;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  isEmpty?: boolean;
  emptyMessage?: string;
  testId?: string;
}

export const DataTable: React.FC<DataTableProps> = ({
  caption,
  head,
  children,
  colSpan,
  loading = false,
  error = "",
  onRetry,
  isEmpty = false,
  emptyMessage = "لا توجد بيانات لعرضها.",
  testId,
}) => {
  const state = loading ? "loading" : error ? "error" : isEmpty ? "empty" : "";

  return (
    <div
      className="table-scroll"
      role="region"
      aria-label={caption}
      tabIndex={0}
      data-testid={testId}
    >
      <table className="data-table">
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr>{head}</tr>
        </thead>
        <tbody>
          {state === "loading" && (
            <tr>
              <td className="table-state-cell" colSpan={colSpan} aria-live="polite">
                <span className="table-spinner" aria-hidden="true" />
                جارٍ تحميل البيانات…
              </td>
            </tr>
          )}
          {state === "error" && (
            <tr>
              <td className="table-state-cell table-state-error" colSpan={colSpan} role="alert">
                <span>تعذر تحميل البيانات: {error}</span>
                {onRetry && (
                  <button type="button" className="btn btn-secondary btn-small" onClick={onRetry}>
                    إعادة المحاولة
                  </button>
                )}
              </td>
            </tr>
          )}
          {state === "empty" && (
            <tr>
              <td className="table-state-cell" colSpan={colSpan}>
                {emptyMessage}
              </td>
            </tr>
          )}
          {state === "" && children}
        </tbody>
      </table>
    </div>
  );
};
