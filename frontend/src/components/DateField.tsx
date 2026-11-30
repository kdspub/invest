/**
 * A1 — Arabic date field: the user types day/month/year and the form keeps the
 * ISO `yyyy-mm-dd` value the API expects. Impossible dates (31/02) are refused
 * instead of being silently shifted, and day is never read as month.
 */
import React, { useEffect, useId, useRef, useState } from "react";

import { formatDateOrEmpty, parseDateText } from "../utils/format";

export interface DateFieldProps {
  id: string;
  label: string;
  /** ISO `yyyy-mm-dd`, or "" while empty. */
  value: string;
  onChange: (iso: string) => void;
  min?: string;
  disabled?: boolean;
  hint?: string;
}

export const DateField: React.FC<DateFieldProps> = ({
  id,
  label,
  value,
  onChange,
  min,
  disabled = false,
  hint = "يوم/شهر/سنة",
}) => {
  const [text, setText] = useState<string>(formatDateOrEmpty(value));
  const [error, setError] = useState<string>("");
  const lastEmitted = useRef<string>(value);
  const errorId = useId();

  // The form owns the value: resetting it (after save, on expiry, on tab switch)
  // must reset what the field shows.
  useEffect(() => {
    if (value === lastEmitted.current) return;
    lastEmitted.current = value;
    setText(formatDateOrEmpty(value));
    setError("");
  }, [value]);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const parsed = parseDateText(event.target.value);
    setText(parsed.display);

    if (!parsed.complete) {
      setError("");
      if (lastEmitted.current !== "") {
        lastEmitted.current = "";
        onChange("");
      }
      return;
    }
    if (parsed.invalid) {
      setError("تاريخ غير صحيح. اكتب يوماً/شهراً/سنة حقيقياً، مثل 02/03/2026.");
      if (lastEmitted.current !== "") {
        lastEmitted.current = "";
        onChange("");
      }
      return;
    }
    if (min && parsed.iso < min) {
      setError("التاريخ أسبق من الحد الأدنى المسموح.");
      if (lastEmitted.current !== "") {
        lastEmitted.current = "";
        onChange("");
      }
      return;
    }
    setError("");
    if (lastEmitted.current !== parsed.iso) {
      lastEmitted.current = parsed.iso;
      onChange(parsed.iso);
    }
  };

  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        data-date-field="true"
        inputMode="numeric"
        autoComplete="off"
        placeholder={hint}
        value={text}
        disabled={disabled}
        onChange={handleChange}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={error ? "input-invalid" : undefined}
      />
      <span className="field-hint">{hint}</span>
      {error && (
        <span className="field-error" id={errorId} role="alert">
          {error}
        </span>
      )}
    </div>
  );
};
