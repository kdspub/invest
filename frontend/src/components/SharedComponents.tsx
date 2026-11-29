/**
 * Shared RTL Arabic UI components (UI.md §4 & GLOSSARY.md).
 * All user-visible text is strictly in Arabic; numbers use Latin digits with 2 decimals and "د.ج".
 */
import React, { useState } from "react";

export function formatDzd(value: string | number): string {
  const num = typeof value === "number" ? value : Number(value || 0);
  if (Number.isNaN(num)) {
    return "0.00 د.ج";
  }
  return `${num.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} د.ج`;
}

export function formatRatioPercent(fractionValue: string | number): string {
  const num = typeof fractionValue === "number" ? fractionValue : Number(fractionValue || 0);
  if (Number.isNaN(num)) {
    return "0.00%";
  }
  return `${(num * 100).toFixed(2)}%`;
}

const STATUS_LABELS: Record<string, { label: string; css: string }> = {
  draft: { label: "مسودة", css: "badge-draft" },
  submitted: { label: "مقدَّمة", css: "badge-submitted" },
  reviewed: { label: "مراجَعة", css: "badge-reviewed" },
  approved: { label: "معتمدة", css: "badge-approved" },
  superseded: { label: "مستبدَلة", css: "badge-superseded" },
  draft_incomplete: { label: "مسودة غير مكتملة", css: "badge-incomplete" },
  active: { label: "قائمة", css: "badge-active" },
  settled: { label: "مسددة", css: "badge-approved" },
  completed: { label: "مكتملة", css: "badge-completed" },
};

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const info = STATUS_LABELS[status] ?? { label: status, css: "badge-draft" };
  return <span className={`badge ${info.css}`}>{info.label}</span>;
};

export interface MoneyInputProps {
  label: string;
  value: string;
  onChange: (newValue: string) => void;
  allowNegative?: boolean;
  disabled?: boolean;
  id?: string;
}

export const MoneyInput: React.FC<MoneyInputProps> = ({
  label,
  value,
  onChange,
  allowNegative = false,
  disabled = false,
  id,
}) => {
  const [error, setError] = useState<string>("");

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (!allowNegative && raw.startsWith("-")) {
      setError("لا يجوز إدخال مبلغ سالب في هذا الحقل.");
      return;
    }
    setError("");
    onChange(raw);
  };

  return (
    <div className="form-field">
      <label htmlFor={id}>{label} (د.ج)</label>
      <input
        id={id}
        type="number"
        step="0.01"
        value={value}
        disabled={disabled}
        onChange={handleChange}
      />
      {error && <span style={{ color: "#991b1b", fontSize: "0.8rem" }}>{error}</span>}
    </div>
  );
};

export interface PercentInputProps {
  label: string;
  fractionValue: string;
  onChangeFraction: (newFraction: string) => void;
  id?: string;
}

export const PercentInput: React.FC<PercentInputProps> = ({
  label,
  fractionValue,
  onChangeFraction,
  id,
}) => {
  const pctDisplay = (Number(fractionValue || 0) * 100).toString();

  const handlePctChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const pct = Number(e.target.value || 0);
    const fraction = (pct / 100).toFixed(8);
    onChangeFraction(fraction);
  };

  return (
    <div className="form-field">
      <label htmlFor={id}>{label} (%)</label>
      <input id={id} type="number" step="0.01" value={pctDisplay} onChange={handlePctChange} />
    </div>
  );
};

export const ImpactSummary: React.FC<{ summaryText: string }> = ({ summaryText }) => (
  <div className="alert-info" role="status">
    <strong>ملخص الأثر قبل التأكيد: </strong>
    <span>{summaryText}</span>
  </div>
);

export const BalanceCheck: React.FC<{
  poolTotal: number;
  allocatedTotal: number;
  unallocatedTotal?: number;
}> = ({ poolTotal, allocatedTotal, unallocatedTotal }) => {
  const unalloc =
    unallocatedTotal !== undefined ? unallocatedTotal : Math.max(0, poolTotal - allocatedTotal);
  const isBalanced = Math.abs(poolTotal - (allocatedTotal + unalloc)) < 0.005 && unalloc >= -0.005;
  return (
    <div className={isBalanced ? "alert-info" : "alert-error"}>
      <div>
        <strong>فحص توازن رأس المال: </strong>
        <span>
          إجمالي رأس المال في الشركة الأم: {formatDzd(poolTotal)} | المخصّص للفرعيات:{" "}
          {formatDzd(allocatedTotal)} | الرصيد غير المخصّص (صندوق الأم): {formatDzd(unalloc)}
        </span>
      </div>
      <div>
        {isBalanced
          ? unalloc > 0.005
            ? `التوازن متحقق (رأس مال المستثمرين = المخصص للفرعيات + ${formatDzd(unalloc)} في صندوق الشركة الأم بانتظار التخصيص)`
            : "التوازن متحقق (مجموع التخصيصات يساوي رأس المال المجمّع تماماً 100%)"
          : "تحذير: معادلة توازن رأس المال غير متحققة — العملية مرفوضة"}
      </div>
    </div>
  );
};

export interface TimelineItem {
  id: string | number;
  effective_from: string;
  effective_to?: string | null;
  description: string;
  decision_ref?: string;
}

export const Timeline: React.FC<{ title: string; items: TimelineItem[] }> = ({
  title,
  items,
}) => (
  <div className="panel">
    <h3>{title}</h3>
    {items.length === 0 ? (
      <p>لا توجد سجلات تاريخية بعد.</p>
    ) : (
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <span>من {item.effective_from}</span>
            {item.effective_to ? <span> إلى {item.effective_to}</span> : <span> (سارٍ)</span>}
            {" — "}
            <strong>{item.description}</strong>
            {item.decision_ref && <span> (مرجع القرار: {item.decision_ref})</span>}
          </li>
        ))}
      </ul>
    )}
  </div>
);

export const DecisionRef: React.FC<{
  value: string;
  onChange: (val: string) => void;
  id?: string;
}> = ({ value, onChange, id = "decision-ref" }) => (
  <div className="form-field">
    <label htmlFor={id}>مرجع القرار / المستند</label>
    <input
      id={id}
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="مثال: قرار-تخصيص-السنة"
    />
  </div>
);

export const ReasonDialog: React.FC<{
  title: string;
  reason: string;
  onChangeReason: (val: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
  isBusy?: boolean;
}> = ({ title, reason, onChangeReason, onConfirm, onCancel, isBusy = false }) => (
  <div className="panel" style={{ borderColor: "#f59e0b" }}>
    <h3>{title}</h3>
    <div className="form-field" style={{ marginBottom: "0.75rem" }}>
      <label htmlFor="mandatory-reason">السبب الإلزامي للتصحيح أو العكس</label>
      <textarea
        id="mandatory-reason"
        rows={3}
        value={reason}
        onChange={(e) => onChangeReason(e.target.value)}
      />
    </div>
    <div className="form-row">
      <button
        type="button"
        className="btn btn-warning"
        disabled={!reason.trim() || isBusy}
        onClick={onConfirm}
      >
        تأكيد العملية الموثقة
      </button>
      <button type="button" className="btn btn-secondary" onClick={onCancel}>
        إلغاء
      </button>
    </div>
  </div>
);
