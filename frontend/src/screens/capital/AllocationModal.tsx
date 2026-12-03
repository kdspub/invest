import React from "react";
import { apiFetch } from "../../api";
import { SubmitGuard } from "../../hooks/useSubmitGuard";
import {
  DecisionRef,
  formatDzd,
  MoneyInput,
  SubmitReason,
} from "../../components/SharedComponents";
import { DateField } from "../../components/DateField";
import { formatDate } from "../../utils/format";

export interface AllocationModalProps {
  guard: SubmitGuard;
  showAllocModal: boolean;
  isAdmin: boolean;
  allocModalPartName: string;
  setShowAllocModal: React.Dispatch<React.SetStateAction<boolean>>;
  allocModalAvail: number;
  allocModalSum: number;
  allocModalMinDate: string;
  allocModalDate: string;
  setAllocModalDate: React.Dispatch<React.SetStateAction<string>>;
  allocModalRef: string;
  setAllocModalRef: React.Dispatch<React.SetStateAction<string>>;
  allocModalRows: { subsidiary_id: string; amount: string }[];
  setAllocModalRows: React.Dispatch<
    React.SetStateAction<{ subsidiary_id: string; amount: string }[]>
  >;
  subsidiaries: any[];
  clearMessages: () => void;
  allocModalPartId: string;
  allocModalSourceCmId: number | null;
  token: string | null;
  setSuccessMsg: React.Dispatch<React.SetStateAction<string>>;
  allocModalRemaining: number;
  setCapitalOverview: React.Dispatch<React.SetStateAction<any>>;
  globalFyLabel: string;
  loadCommonData: (activeToken: string | null) => Promise<void>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string>>;
}

export const AllocationModal: React.FC<AllocationModalProps> = ({
  guard,
  showAllocModal,
  isAdmin,
  allocModalPartName,
  setShowAllocModal,
  allocModalAvail,
  allocModalSum,
  allocModalMinDate,
  allocModalDate,
  setAllocModalDate,
  allocModalRef,
  setAllocModalRef,
  allocModalRows,
  setAllocModalRows,
  subsidiaries,
  clearMessages,
  allocModalPartId,
  allocModalSourceCmId,
  token,
  setSuccessMsg,
  allocModalRemaining,
  setCapitalOverview,
  globalFyLabel,
  loadCommonData,
  setErrorMsg,
}) => {
  if (!showAllocModal || !isAdmin) {
    return null;
  }

  const allocationReasons = [
    ...(allocModalDate ? [] : ["أدخل تاريخ السريان."]),
    ...(allocModalSum > 0 ? [] : ["أدخل مبالغ أكبر من صفر."]),
    ...(allocModalSum > allocModalAvail + 0.005
      ? [`مجموع التخصيص يتجاوز المتاح (${formatDzd(allocModalAvail)}).`]
      : []),
    ...(allocModalRows.some((r) => Number(r.amount || 0) <= 0 || !r.subsidiary_id)
      ? ["اختر شركة فرعية وأدخل مبلغاً لكل سطر."]
      : []),
  ];

  return (
    <div
      className="panel"
      role="dialog"
      aria-label="نافذة تخصيص رأس المال للفرعيات"
      style={{
        border: "2px solid #2b6cb0",
        background: "#f0f7ff",
        marginBottom: "1.25rem",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "0.5rem",
          marginBottom: "0.75rem",
        }}
      >
        <h3 style={{ margin: 0, color: "var(--color-primary)" }}>
          تخصيص رأس المال من صندوق الشركة الأم — المستثمر: {allocModalPartName}
        </h3>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => setShowAllocModal(false)}
        >
          تجاهل وإبقاء المبلغ في صندوق الأم
        </button>
      </div>

      <div className="alert-info" style={{ marginBottom: "0.85rem" }}>
        <div>
          <strong>الرصيد غير المخصّص المتاح للمستثمر: </strong>
          <span>{formatDzd(allocModalAvail)}</span>
          {" | "}
          <strong>مجموع التخصيص الحالي: </strong>
          <span>{formatDzd(allocModalSum)}</span>
          {" | "}
          <strong>المبلغ المتبقي في صندوق الأم بعد التخصيص: </strong>
          <span
            style={{
              fontWeight: 700,
              color: allocModalSum > allocModalAvail + 0.005 ? "#991b1b" : "var(--color-primary)",
            }}
          >
            {formatDzd(allocModalAvail - allocModalSum)}
          </span>
        </div>
        <div style={{ fontSize: "0.82rem", marginTop: "0.25rem" }}>
          يبدأ حساب الوزن الزمني في الشركة الفرعية من تاريخ التخصيص، بينما يبقى أي مبلغ غير
          مخصص في صندوق الشركة الأم بوزن زمني (0%) ولا يدخل في أرباح أو خسائر الفرعيات ولا في
          الزكاة.
        </div>
      </div>

      <div className="form-row">
        <DateField
          id="alloc-modal-date"
          label={`تاريخ التخصيص ${allocModalMinDate ? `(لا يسبق ${formatDate(allocModalMinDate)})` : ""}`}
          min={allocModalMinDate || undefined}
          value={allocModalDate}
          onChange={setAllocModalDate}
        />
        <DecisionRef
          id="alloc-modal-ref"
          value={allocModalRef}
          onChange={setAllocModalRef}
        />
      </div>

      {allocModalRows.map((row, idx) => (
        <div className="form-row" key={idx}>
          <div className="form-field">
            <label htmlFor={`alloc-sub-${idx}`}>الشركة الفرعية #{idx + 1}</label>
            <select
              id={`alloc-sub-${idx}`}
              value={row.subsidiary_id}
              onChange={(e) => {
                const next = [...allocModalRows];
                next[idx].subsidiary_id = e.target.value;
                setAllocModalRows(next);
              }}
            >
              {subsidiaries.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <MoneyInput
            id={`alloc-amt-${idx}`}
            label="مبلغ التخصيص للفرعية"
            value={row.amount}
            onChange={(val) => {
              const next = [...allocModalRows];
              next[idx].amount = val;
              setAllocModalRows(next);
            }}
          />
          {allocModalRows.length > 1 && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() =>
                setAllocModalRows(allocModalRows.filter((_, i) => i !== idx))
              }
            >
              حذف السطر
            </button>
          )}
        </div>
      ))}

      <div className="form-row">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            const rem = Math.max(0, allocModalAvail - allocModalSum);
            const nextSub =
              subsidiaries.find(
                (s) => !allocModalRows.some((r) => String(r.subsidiary_id) === String(s.id))
              ) || subsidiaries[0];
            setAllocModalRows([
              ...allocModalRows,
              {
                subsidiary_id: nextSub ? String(nextSub.id) : "",
                amount: rem.toFixed(2),
              },
            ]);
          }}
        >
          + توزيع على شركة فرعية أخرى
        </button>
        <button
          type="button"
          className="btn"
          disabled={
            !allocModalDate ||
            allocModalSum <= 0 ||
            allocModalSum > allocModalAvail + 0.005 ||
            allocModalRows.some((r) => Number(r.amount || 0) <= 0 || !r.subsidiary_id) ||
            guard.isBusy("capital-allocate")
          }
          aria-describedby="allocation-save-reason"
          onClick={() =>
            guard.run("capital-allocate", async () => {
            clearMessages();
            try {
              await apiFetch(
                "/api/capital/allocate/",
                {
                  method: "POST",
                  body: JSON.stringify({
                    participation_id: Number(allocModalPartId),
                    effective_on: allocModalDate,
                    decision_ref: allocModalRef,
                    source_capital_movement_id: allocModalSourceCmId,
                    allocations: allocModalRows.map((r) => ({
                      subsidiary_id: Number(r.subsidiary_id),
                      amount: r.amount,
                    })),
                  }),
                },
                token
              );
              setShowAllocModal(false);
              setSuccessMsg(
                `تم تخصيص مبلغ ${formatDzd(allocModalSum)} من رصيد ${allocModalPartName} بنجاح (المتبقي في صندوق الأم: ${formatDzd(
                  allocModalRemaining
                )}).`
              );
              setCapitalOverview(
                await apiFetch(
                  `/api/capital/${globalFyLabel ? `?fiscal_year=${encodeURIComponent(globalFyLabel)}` : ""}`,
                  {},
                  token
                )
              );
              await loadCommonData(token);
            } catch (err: any) {
              setErrorMsg(err.message);
            }
            })
          }
        >
          تأكيد وحفظ التخصيص
        </button>
      </div>
      <SubmitReason id="allocation-save-reason" reasons={allocationReasons} />
    </div>
  );
};
