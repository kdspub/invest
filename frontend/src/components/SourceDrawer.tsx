import React from "react";

export interface SourceInfo {
  title: string;
  value: string;
  formula: string;
  tables: string[];
  note?: string;
}

export interface SourceDrawerProps {
  source: SourceInfo | null;
  onClose: () => void;
}

export const SourceDrawer: React.FC<SourceDrawerProps> = ({ source, onClose }) => {
  React.useEffect(() => {
    if (!source) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [source, onClose]);

  if (!source) return null;

  return (
    <div className="source-drawer-backdrop" onClick={onClose}>
      <aside
        className="source-drawer"
        role="dialog"
        aria-label={`مصدر الرقم: ${source.title}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="source-drawer-head">
          <h3>مصدر الرقم: {source.title}</h3>
          <button
            type="button"
            className="filters-close-btn"
            onClick={onClose}
            aria-label="إغلاق لوحة المصدر"
          >
            ✕
          </button>
        </div>
        <div className="source-drawer-body">
          <div className="source-metric-box">
            <span className="source-metric-label">القيمة المعروضة</span>
            <strong className="source-metric-val">{source.value}</strong>
          </div>
          <div className="source-section">
            <div className="source-section-title">المعادلة والمنهجية</div>
            <p className="source-section-text">{source.formula}</p>
          </div>
          <div className="source-section">
            <div className="source-section-title">الجداول والحقول المرجعية</div>
            <ul className="source-table-list">
              {source.tables.map((tbl, idx) => (
                <li key={idx}>
                  <code>{tbl}</code>
                </li>
              ))}
            </ul>
          </div>
          {source.note && <div className="alert-info">{source.note}</div>}
        </div>
      </aside>
    </div>
  );
};
