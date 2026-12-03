import React from "react";
import { formatDzd, formatRatioPercent } from "./SharedComponents";

export interface GroupOrgMapProps {
  poolBalance: number;
  subsidiaries: any[];
  onSelectSubsidiary: (subId: string) => void;
}

export const GroupOrgMap: React.FC<GroupOrgMapProps> = ({
  poolBalance,
  subsidiaries,
  onSelectSubsidiary,
}) => {
  if (subsidiaries.length === 0) return null;

  return (
    <div className="panel org-map-panel">
      <div className="exec-side-head">
        <div>
          <h3 style={{ margin: 0 }}>خريطة هيكل المجموعة وتدفق رأس المال</h3>
          <span className="exec-card-sub">
            توزيع رأس المال المجمّع من الشركة الأم إلى الشركات الفرعية التشغيلية
          </span>
        </div>
        <span className="exec-pill is-pos">توازن 100%</span>
      </div>

      <div className="org-tree">
        <div className="org-parent-node">
          <div className="org-node-kicker">الشركة الأم القابضة</div>
          <strong className="org-node-title">مجموعة KDS</strong>
          <div className="org-node-amount">{formatDzd(poolBalance)}</div>
        </div>

        <div className="org-connector-line" aria-hidden="true" />

        <div className="org-children-grid">
          {subsidiaries.map((sub) => {
            const alloc = Number(sub.allocated_capital ?? 0);
            const sharePct = poolBalance > 0 ? (alloc / poolBalance) * 100 : 0;
            const effortPct = Number(sub.effort_share ?? 0) * 100;
            const moneyPct = Number(sub.money_share ?? 0) * 100;
            return (
              <button
                key={sub.id}
                type="button"
                className="org-child-node"
                onClick={() => onSelectSubsidiary(String(sub.id))}
              >
                <div className="org-child-head">
                  <strong>{sub.name}</strong>
                  <span className="exec-pill is-info">{sharePct.toFixed(1)}%</span>
                </div>
                <div className="org-child-amt">{formatDzd(alloc)}</div>
                <div className="org-split-bar" aria-hidden="true">
                  <span style={{ width: `${effortPct}%`, background: "var(--color-brass)" }} />
                  <span style={{ width: `${moneyPct}%`, background: "var(--color-primary)" }} />
                </div>
                <div className="org-child-meta">
                  جهد {formatRatioPercent(sub.effort_share || 0)} · مال{" "}
                  {formatRatioPercent(sub.money_share || 0)}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
